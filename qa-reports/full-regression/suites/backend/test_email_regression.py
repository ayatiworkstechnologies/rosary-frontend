"""PHASE 6 - automatic email notification regression.

Evidence levels recorded per test (never conflated):
  TRIGGER   business action executed (API 2xx)
  QUEUED    EmailNotificationBatch + EmailDelivery rows created
  ACCEPTED  transport accepted the message (delivery status SENT)
  SANDBOX   message captured by the local 127.0.0.1 SMTP sink
  REAL      real-inbox delivery -> NEVER attempted (no authorised inbox)
"""
import datetime as dt
import email
import os
import socket
import threading
from contextlib import contextmanager
from email import policy
from unittest.mock import patch

import pytest

from app.database import SessionLocal
from app.models.email_notification import EmailDelivery, EmailNotificationBatch, EmailSuppression
from app.models.notification import Notification
from app.models.user import User
from app.services.parent_email_service import MockEmailTransport, process_email_queue
from conftest import jid, ok, rows

TODAY = dt.date.today()
D = lambda n=0: (TODAY + dt.timedelta(days=n)).isoformat()  # noqa: E731
PAR = "par_test@example.com"
OTHER = "par_other@example.com"
NOW = lambda: dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)  # noqa: E731


def env(*cats, test_mode=False, **extra):
    e = {"EMAIL_NOTIFICATIONS_ENABLED": "true", "EMAIL_TRANSPORT": "mock",
         "EMAIL_AUTOMATION_TEST_MODE": "true" if test_mode else "false"}
    for c in cats:
        e[f"EMAIL_{c}_NOTIFICATIONS_ENABLED"] = "true"
    e.update(extra)
    return patch.dict(os.environ, e, clear=False)


def max_batch():
    db = SessionLocal()
    try:
        b = db.query(EmailNotificationBatch).order_by(EmailNotificationBatch.id.desc()).first()
        return b.id if b else 0
    finally:
        db.close()


def batches_since(bid):
    db = SessionLocal()
    try:
        out = []
        for b in (db.query(EmailNotificationBatch).filter(EmailNotificationBatch.id > bid)
                  .order_by(EmailNotificationBatch.id).all()):
            dels = db.query(EmailDelivery).filter_by(batch_id=b.id).all()
            out.append({"id": b.id, "target": b.target_type, "category": b.category,
                        "title": b.title, "emails": sorted(d.email for d in dels),
                        "status": b.status})
        return out
    finally:
        db.close()


def drain():
    db = SessionLocal()
    try:
        with env():
            process_email_queue(db, MockEmailTransport(), now=NOW() + dt.timedelta(days=1), limit=10000)
    finally:
        db.close()


def recipients(bs):
    return sorted(e for b in bs for e in b["emails"])


# ======================= A. parent automatic triggers ========================

def test_homework_email_class_scoped_and_deduped(api):
    b0 = max_batch()
    with env("HOMEWORK"):
        ok(api.post(f"/api/v1/teacher/classes/{api.ids['class_a']}/homework", "teacher", json={
            "subject": "Mathematics", "title": "QA-EMAIL homework", "assigned_date": D(),
            "due_date": D(2)}))
    bs = batches_since(b0)
    assert len(bs) == 1 and bs[0]["target"] == "AUTOMATIC_HOMEWORK", bs
    assert bs[0]["emails"] == [PAR], "two children, one parent -> exactly one email"


def test_attendance_absent_and_correction(api):
    ca, day = api.ids["class_a"], TODAY - dt.timedelta(days=1)
    post = lambda st: ok(api.post(f"/api/v1/teacher/classes/{ca}/attendance", "teacher", json={  # noqa: E731
        "attendance_date": day.isoformat(), "records": [{"student_id": api.ids["s2"], "status": st}]}))
    with env("ATTENDANCE"):
        b0 = max_batch(); post("PRESENT")
        assert batches_since(b0) == [], "PRESENT must not email"
        b1 = max_batch(); post("ABSENT")
        bs = batches_since(b1)
        assert recipients(bs) == [PAR] and bs[0]["target"] == "AUTOMATIC_ATTENDANCE", bs
        b2 = max_batch(); post("ABSENT")
        assert batches_since(b2) == [], "repeat ABSENT duplicated email"
        b3 = max_batch(); post("PRESENT")
        assert recipients(batches_since(b3)) == [PAR], "correction email missing"


def test_results_publication_email(api):
    eid = jid(ok(api.post("/api/v1/admin/exams", "admin", json={
        "name": "QA-EMAIL exam", "academic_year": "2026-2027", "start_date": D(-3), "end_date": D(10)})))
    ok(api.post("/api/v1/admin/exam-schedules", "admin", json={
        "exam_id": eid, "class_id": api.ids["class_b"], "subject": "Science",
        "exam_date": D(1), "start_time": "09:00", "end_time": "10:00"}))
    ok(api.post(f"/api/v1/teacher/classes/{api.ids['class_b']}/results", "other_teacher", json={
        "exam_id": eid, "subject": "Science",
        "results": [{"student_id": api.ids["s3"], "max_marks": 50, "obtained_marks": 33}]}))
    with env("RESULTS"):
        b0 = max_batch()
        ok(api.patch(f"/api/v1/admin/exams/{eid}/publish-results", "admin", json={"results_published": True}))
        bs = batches_since(b0)
        assert recipients(bs) == [OTHER], f"only class-B family expected: {bs}"
        b1 = max_batch()
        ok(api.patch(f"/api/v1/admin/exams/{eid}/publish-results", "admin", json={"results_published": True}))
        ok(api.patch(f"/api/v1/admin/exams/{eid}/publish-results", "admin", json={"results_published": False}))
        assert batches_since(b1) == [], "republish/unpublish must not email"


@pytest.mark.parametrize("aud,cls,expect", [
    ("ALL", None, [OTHER, PAR]), ("PARENT", None, [OTHER, PAR]),
    ("CLASS", "class_b", [OTHER]), ("CLASS", "class_a", [PAR]), ("TEACHER", None, []),
])
def test_circular_email_audience(api, aud, cls, expect):
    b0 = max_batch()
    with env("CIRCULAR"):
        cid = jid(ok(api.post("/api/v1/admin/circulars", "admin", json={
            "title": f"QA-EMAIL circ {aud}{cls}", "category": "General", "description": "body text",
            "published_date": D(), "audience": aud,
            "class_id": api.ids[cls] if cls else None})))
    assert recipients(batches_since(b0)) == expect
    if aud == "TEACHER":
        db = SessionLocal()
        try:
            got = {n.user_id for n in db.query(Notification).filter(
                Notification.notification_type == "CIRCULAR", Notification.reference_id == cid).all()}
        finally:
            db.close()
        assert {api.ids["teacher"], api.ids["other_teacher"]} <= got, "teacher in-app missing"
        assert not ({api.ids["parent"], api.ids["other_parent"]} & got), "parents got teacher circular"
    # (not deleted: SQLite reuses freed ids, which would collide idempotency keys)


def test_event_email(api):
    b0 = max_batch()
    with env("EVENT"):
        ok(api.post("/api/v1/admin/calendar", "admin", json={
            "title": "QA-EMAIL sports day", "event_type": "EVENT", "start_date": D(4),
            "audience": "CLASS", "class_id": api.ids["class_a"]}))
    assert recipients(batches_since(b0)) == [PAR]


def test_fee_payment_confirmation_email(api):
    fid = jid(ok(api.post("/api/v1/admin/fees", "admin", json={
        "student_id": api.ids["s3"], "academic_year": "2026-2027", "fee_title": "QA-EMAIL fee",
        "fee_type": "TUITION", "amount": 900, "due_date": D(9)})))
    with env("FEE_PAYMENT"):
        b0 = max_batch()
        ok(api.patch(f"/api/v1/admin/fees/{fid}/payment", "admin", json={"paid_amount": 400, "paid_date": D()}))
        assert recipients(batches_since(b0)) == [OTHER]
        b1 = max_batch()
        ok(api.patch(f"/api/v1/admin/fees/{fid}/payment", "admin", json={"paid_amount": 400, "paid_date": D()}))
        ok(api.put(f"/api/v1/admin/fees/{fid}", "admin", json={
            "student_id": api.ids["s3"], "academic_year": "2026-2027", "fee_title": "QA-EMAIL fee R",
            "fee_type": "TUITION", "amount": 900, "due_date": D(9)}))
        assert batches_since(b1) == [], "no-change payment / metadata edit emailed"


def test_flags_off_means_no_email_but_in_app_kept(api):
    b0 = max_batch()
    with env():  # all categories disabled
        hid = jid(ok(api.post(f"/api/v1/teacher/classes/{api.ids['class_a']}/homework", "teacher", json={
            "subject": "Mathematics", "title": "QA-EMAIL flags-off", "assigned_date": D(), "due_date": D(1)})))
    assert batches_since(b0) == []
    db = SessionLocal()
    try:
        assert db.query(Notification).filter_by(reference_id=hid, notification_type="HOMEWORK").count() >= 1
    finally:
        db.close()


def test_test_mode_allowlist_fail_closed(api):
    mk = lambda t: ok(api.post("/api/v1/admin/circulars", "admin", json={  # noqa: E731
        "title": t, "category": "General", "description": "d", "published_date": D(), "audience": "ALL"}))
    b0 = max_batch()
    with env("CIRCULAR", test_mode=True, EMAIL_CIRCULAR_TEST_RECIPIENTS=""):
        mk("QA-EMAIL tm empty")
    assert recipients(batches_since(b0)) == [], "empty allowlist must send to nobody"
    b1 = max_batch()
    with env("CIRCULAR", test_mode=True, EMAIL_CIRCULAR_TEST_RECIPIENTS=OTHER):
        mk("QA-EMAIL tm one")
    assert recipients(batches_since(b1)) == [OTHER]


def _make_parent_for_s1(api, uname, email, verified, opted):
    db = SessionLocal()
    try:
        from app.core.security import hash_password
        from app.models.parent_profile import ParentProfile
        from app.models.parent_student import ParentStudent
        u = User(name=uname, username=uname, email=email, role="PARENT", is_active=True,
                 password_hash=hash_password("X@x12345"),
                 email_verified_at=NOW() if verified else None,
                 email_notifications_enabled=opted)
        db.add(u); db.flush()
        db.add(ParentProfile(user_id=u.id))
        db.add(ParentStudent(parent_user_id=u.id, student_id=api.ids["s1"], relationship="Guardian"))
        db.commit()
        return u.id
    finally:
        db.close()


def test_ineligible_recipients_excluded(api):
    _make_parent_for_s1(api, "QA_UNVERIFIED", "qa_unverified@example.com", False, True)
    _make_parent_for_s1(api, "QA_OPTOUT", "qa_optout@example.com", True, False)
    _make_parent_for_s1(api, "QA_SUPPRESSED", "qa_suppressed@example.com", True, True)
    _make_parent_for_s1(api, "QA_BADMAIL", "not-an-email", True, True)
    ok(api.post("/api/v1/admin/notifications/email-suppressions", "admin",
                json={"email": "qa_suppressed@example.com", "reason": "QA bounce"}))
    b0 = max_batch()
    with env("HOMEWORK"):
        ok(api.post(f"/api/v1/teacher/classes/{api.ids['class_a']}/homework", "teacher", json={
            "subject": "Mathematics", "title": "QA-EMAIL eligibility", "assigned_date": D(), "due_date": D(1)}))
    assert recipients(batches_since(b0)) == [PAR]


# ================ B/C. teacher & admin email (verify NOT implemented) ========

def test_account_creation_generates_no_email(api):
    """Teacher/parent account creation, password changes: documented as having no
    email workflow. Verify nothing is queued (so nothing is silently sent)."""
    b0 = max_batch()
    tid = jid(ok(api.post("/api/v1/admin/teachers", "admin", json={
        "name": "QA Mail Teacher", "username": "QA_MAIL_T", "employee_id": "QAMAILT",
        "date_of_birth": "1985-05-05", "email": "qa_mail_t@example.com"})))
    ok(api.patch(f"/api/v1/admin/teachers/{tid}/password", "admin", json={"password": "QaMail@123"}))
    ok(api.post("/api/v1/admin/parents", "admin", json={
        "name": "QA Mail Parent", "username": "QA_MAIL_P", "password": "QaMail@123",
        "email": "qa_mail_p@example.com"}))
    assert batches_since(b0) == []


def test_no_email_ever_addressed_to_staff(api):
    db = SessionLocal()
    try:
        staff = {u.email for u in db.query(User).filter(User.role.in_(["ADMIN", "TEACHER"])).all() if u.email}
        hit = db.query(EmailDelivery).filter(EmailDelivery.email.in_(staff)).count()
    finally:
        db.close()
    assert hit == 0


# ============================ D. bulk notifications ==========================

def _send(api, **body):
    base = {"title": "QA-BULK", "message": "Bulk QA message", "send_in_app": True, "send_email": True}
    base.update(body)
    pv = ok(api.post("/api/v1/admin/notifications/preview", "admin", json={
        k: v for k, v in base.items() if k in ("target_type", "class_ids", "student_ids", "parent_user_id")})).json()
    cnt = pv.get("email_recipient_count", (pv.get("data") or {}).get("email_recipient_count"))
    base.setdefault("confirmed_email_recipient_count", cnt)
    base.setdefault("idempotency_key", f"qa-{__import__('uuid').uuid4().hex}")
    return pv, api.post("/api/v1/admin/notifications/send", "admin", json=base)


def test_bulk_all_parents(api):
    drain()
    b0 = max_batch()
    with env(test_mode=False):
        pv, r = _send(api, target_type="ALL_PARENTS", title="QA-BULK all", idempotency_key="qa-bulk-all-1")
        ok(r)
        bs = batches_since(b0)
        assert len(bs) == 1
        em = bs[0]["emails"]
        assert len(em) == len(set(em)), "duplicate deliveries"
        assert {PAR, OTHER} <= set(em)
        assert not any(e.startswith(("teach", "adm", "qa_mail_t")) for e in em), em
        db = SessionLocal()
        try:
            notified = {n.user_id for n in db.query(Notification).filter_by(title="QA-BULK all").all()}
            roles = {u.role for u in db.query(User).filter(User.id.in_(notified)).all()}
        finally:
            db.close()
        assert roles == {"PARENT"}, roles
        b1 = max_batch()
        r2 = api.post("/api/v1/admin/notifications/send", "admin", json={
            "target_type": "ALL_PARENTS", "title": "QA-BULK all", "message": "Bulk QA message",
            "send_in_app": True, "send_email": True, "idempotency_key": "qa-bulk-all-1",
            "confirmed_email_recipient_count": len(em)})
        assert r2.status_code in (200, 201, 409)
        assert batches_since(b1) == [], "same idempotency key created a second batch"


def test_bulk_class_and_student_targeting(api):
    with env(test_mode=False):
        b0 = max_batch()
        ok(_send(api, target_type="CLASSES", class_ids=[api.ids["class_b"]], title="QA-BULK classB")[1])
        assert recipients(batches_since(b0)) == [OTHER]
        b1 = max_batch()
        ok(_send(api, target_type="STUDENTS", student_ids=[api.ids["s1"], api.ids["s2"]],
                 title="QA-BULK siblings")[1])
        em = recipients(batches_since(b1))
        assert em.count(PAR) == 1 and OTHER not in em, em


def test_bulk_count_mismatch_refused(api):
    with env(test_mode=False):
        b0 = max_batch()
        _, r = _send(api, target_type="ALL_PARENTS", title="QA-BULK stale",
                     confirmed_email_recipient_count=9999)
        assert r.status_code in (400, 409, 422), r.text
        assert batches_since(b0) == []


def test_bulk_test_mode_admin_allowlist(api):
    with env(test_mode=True, EMAIL_ADMIN_TEST_RECIPIENTS=OTHER):
        b0 = max_batch()
        ok(_send(api, target_type="ALL_PARENTS", title="QA-BULK tm")[1])
        assert recipients(batches_since(b0)) == [OTHER]


def test_fee_reminder_gate(api):
    with env(test_mode=False, EMAIL_FEE_REMINDERS_ENABLED="false"):
        _, r = _send(api, target_type="STUDENTS", student_ids=[api.ids["s1"]],
                     title="QA-FEE rem", category="FEE_REMINDER")
        assert r.status_code in (400, 403, 409), "fee reminder sent with gate off"
    with env(test_mode=False, EMAIL_FEE_REMINDERS_ENABLED="true"):
        b0 = max_batch()
        ok(_send(api, target_type="STUDENTS", student_ids=[api.ids["s1"]],
                 title="QA-FEE rem2", category="FEE_REMINDER")[1])
        bs = batches_since(b0)
        assert recipients(bs) == [PAR] and bs[0]["category"] == "FEE_REMINDER"


# ================== E. worker / SMTP sandbox / failure handling ==============

class _Sink:
    def __init__(self):
        self.messages = []

    async def handle_RCPT(self, server, session, envelope, address, rcpt_options):
        if address.startswith("reject"):
            return "550 5.1.1 QA sandbox rejects this mailbox"
        envelope.rcpt_tos.append(address)
        return "250 OK"

    async def handle_DATA(self, server, session, envelope):
        self.messages.append((envelope.rcpt_tos[:], envelope.content))
        return "250 Message accepted for delivery"


@contextmanager
def smtp_sandbox():
    from aiosmtpd.controller import Controller
    sink = _Sink()
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    from aiosmtpd.smtp import AuthResult
    c = Controller(sink, hostname="127.0.0.1", port=port, auth_require_tls=False,
                   authenticator=lambda *a, **k: AuthResult(success=True))
    c.start()
    try:
        yield sink, port
    finally:
        c.stop()


def smtp_env(port, **extra):
    return env(test_mode=False, EMAIL_TRANSPORT="smtp", SMTP_HOST="127.0.0.1", SMTP_PORT=str(port),
               SMTP_USE_TLS="false", SMTP_USE_SSL="false", SMTP_USERNAME="qa-sandbox", SMTP_PASSWORD="qa-sandbox-pw",
               SMTP_FROM_EMAIL="school@example.com", **extra)


def _queue_individual(api, parent_key, title):
    with env(test_mode=False):
        ok(_send(api, target_type="INDIVIDUAL_PARENT", parent_user_id=api.ids[parent_key], title=title)[1])


def test_worker_delivers_to_local_smtp_sandbox(api):
    drain()
    b0 = max_batch()
    with env("HOMEWORK", test_mode=False):
        ok(api.post(f"/api/v1/teacher/classes/{api.ids['class_b']}/homework", "other_teacher", json={
            "subject": "Science", "title": "QA-SANDBOX photosynthesis", "assigned_date": D(), "due_date": D(3)}))
    bs = batches_since(b0)
    assert recipients(bs) == [OTHER]
    with smtp_sandbox() as (sink, port), smtp_env(port, EMAIL_HOMEWORK_NOTIFICATIONS_ENABLED="true"):
        assert os.environ["SMTP_HOST"] == "127.0.0.1"
        db = SessionLocal()
        try:
            res = process_email_queue(db)
        finally:
            db.close()
    if not res["sent"]:
        db = SessionLocal(); errs = [(d.status, d.last_error) for d in db.query(EmailDelivery).filter_by(batch_id=bs[0]["id"]).all()]; db.close()
        raise AssertionError(f"{res} {errs}")
    assert len(sink.messages) == res["sent"]
    rcpts, raw = sink.messages[0]
    assert rcpts == [OTHER]
    msg = email.message_from_bytes(raw, policy=policy.default)
    body = msg.get_body(("plain",)).get_content() + msg.get_body(("html",)).get_content()
    assert msg["To"] == OTHER and "Rosary" in msg["From"]
    assert "QA-SANDBOX photosynthesis" in msg["Subject"] + body
    assert "Test Student One" not in body and "Test Student Two" not in body, "other family's data"
    assert msg["Message-ID"]
    db = SessionLocal()
    try:
        d = db.query(EmailDelivery).filter_by(batch_id=bs[0]["id"]).one()
        assert d.status == "SENT" and d.provider_message_id and d.sent_at
    finally:
        db.close()


def test_smtp_connection_failure_retries_then_fails(api):
    drain()
    _queue_individual(api, "parent", "QA-SMTP down")
    s = socket.socket(); s.bind(("127.0.0.1", 0)); dead = s.getsockname()[1]; s.close()
    statuses = []
    with smtp_env(dead, EMAIL_MAX_ATTEMPTS="3"):
        for i in range(4):
            db = SessionLocal()
            try:
                process_email_queue(db, now=NOW() + dt.timedelta(hours=i + 1))
                d = (db.query(EmailDelivery).join(EmailNotificationBatch)
                     .filter(EmailNotificationBatch.title == "QA-SMTP down").one())
                statuses.append((d.status, d.attempt_count))
                assert d.last_error and "password" not in (d.last_error or "").lower()
            finally:
                db.close()
    assert statuses[0] == ("RETRY", 1), statuses
    assert statuses[-1][0] == "FAILED" and statuses[-1][1] == 3, statuses


def test_smtp_recipient_rejection_is_permanent(api):
    drain()
    pid = _make_parent_for_s1(api, "QA_REJECT", "reject.me@example.com", True, True)
    with env(test_mode=False):
        ok(_send(api, target_type="INDIVIDUAL_PARENT", parent_user_id=pid, title="QA-SMTP reject")[1])
    with smtp_sandbox() as (sink, port), smtp_env(port):
        db = SessionLocal()
        try:
            process_email_queue(db)
            d = (db.query(EmailDelivery).join(EmailNotificationBatch)
                 .filter(EmailNotificationBatch.title == "QA-SMTP reject").one())
            st, att = d.status, d.attempt_count
            sup = db.query(EmailSuppression).filter_by(email="reject.me@example.com").first()
        finally:
            db.close()
    assert st == "FAILED" and att == 1, (st, att)
    assert not sink.messages
    assert sup is not None and sup.is_active, "hard bounce not auto-suppressed"


def test_provider_rejection_mock_retry_and_metrics(api):
    drain()
    _queue_individual(api, "other_parent", "QA-MOCK reject")
    with env(test_mode=False):
        db = SessionLocal()
        try:
            process_email_queue(db, MockEmailTransport(fail_recipients={OTHER}), now=NOW())
            d = (db.query(EmailDelivery).join(EmailNotificationBatch)
                 .filter(EmailNotificationBatch.title == "QA-MOCK reject").one())
            assert d.status == "RETRY" and d.next_attempt_at is not None
        finally:
            db.close()
    m = ok(api.get("/api/v1/admin/notifications/email-metrics", "admin"))
    assert OTHER not in m.text
    drain()


def test_duplicate_event_single_batch(api):
    """Duplicate notification event: same idempotency key submitted twice."""
    with env(test_mode=False):
        body = {"target_type": "INDIVIDUAL_PARENT", "parent_user_id": api.ids["parent"],
                "title": "QA-DUP", "message": "Dup QA message", "send_in_app": True,
                "send_email": True, "idempotency_key": "qa-dup-key-1", "confirmed_email_recipient_count": 1}
        b0 = max_batch()
        codes = [api.post("/api/v1/admin/notifications/send", "admin", json=body).status_code for _ in range(2)]
    assert codes[0] in (200, 201) and codes[1] in (200, 201, 409), codes
    assert len(batches_since(b0)) == 1, codes


def test_worker_kill_switch_cancels_queued_category(api):
    """Disabling a category after queueing must stop delivery at send time."""
    drain()
    b0 = max_batch()
    with env("EVENT"):
        ok(api.post("/api/v1/admin/calendar", "admin", json={
            "title": "QA-KILL event", "event_type": "EVENT", "start_date": D(6), "audience": "ALL"}))
    bs = batches_since(b0)
    assert recipients(bs) == [OTHER, PAR]
    with env():  # EVENT flag now off
        db = SessionLocal()
        try:
            mt = MockEmailTransport()
            process_email_queue(db, mt)
            st = {d.status for d in db.query(EmailDelivery).filter_by(batch_id=bs[0]["id"]).all()}
        finally:
            db.close()
    assert mt.sent == [] and st == {"FAILED"}, st
