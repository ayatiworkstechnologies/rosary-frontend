"""PHASES 3/4/5/7 - Admin, Teacher, Parent API regression + cross-portal flows,
with direct database verification against the isolated SQLite test DB."""
import datetime as dt

import pytest

from app.database import SessionLocal
from conftest import jid, ok, rows

TODAY = dt.date.today()
D = lambda n=0: (TODAY + dt.timedelta(days=n)).isoformat()  # noqa: E731


def db_one(model, **filt):
    db = SessionLocal()
    try:
        return db.query(model).filter_by(**filt).first()
    finally:
        db.close()


def db_count(model, **filt):
    db = SessionLocal()
    try:
        return db.query(model).filter_by(**filt).count()
    finally:
        db.close()


# ============================ ADMIN ==========================================

def test_admin_dashboard_matches_db(api):
    from app.models.student import Student
    from app.models.school_class import SchoolClass
    r = ok(api.get("/api/v1/admin/dashboard/stats", "admin")).json()
    flat = str(r)
    assert r, "empty dashboard"
    n_students = db_count(Student, is_active=True)
    n_classes = db_count(SchoolClass, is_active=True)
    assert str(n_students) in flat and str(n_classes) in flat, (r, n_students, n_classes)


def test_admin_classes_crud(api):
    from app.models.school_class import SchoolClass
    body = {"name": "QA", "section": "Z", "academic_year": "2026-2027"}
    cid = jid(ok(api.post("/api/v1/admin/classes", "admin", json=body)))
    assert db_one(SchoolClass, id=cid).section == "Z"
    dup = api.post("/api/v1/admin/classes", "admin", json=body)
    assert dup.status_code in (400, 409, 422), f"duplicate class accepted {dup.status_code}"
    assert any(c["id"] == cid for c in rows(ok(api.get("/api/v1/admin/classes?search=QA", "admin"))))
    ok(api.get(f"/api/v1/admin/classes/{cid}", "admin"))
    ok(api.put(f"/api/v1/admin/classes/{cid}", "admin", json={**body, "section": "Y"}))
    assert db_one(SchoolClass, id=cid).section == "Y"
    ok(api.patch(f"/api/v1/admin/classes/{cid}/status", "admin", json={"is_active": False}))
    assert db_one(SchoolClass, id=cid).is_active is False
    ok(api.delete(f"/api/v1/admin/classes/{cid}", "admin"), 200, 204)
    assert db_one(SchoolClass, id=cid) is None
    assert api.get(f"/api/v1/admin/classes/{cid}", "admin").status_code == 404


@pytest.mark.parametrize("bad", [
    {"section": "A", "academic_year": "2026-2027"},
    {"name": "", "section": "A", "academic_year": "2026-2027"},
    {"name": "X" * 51, "section": "A", "academic_year": "2026-2027"},
])
def test_admin_classes_validation(api, bad):
    assert api.post("/api/v1/admin/classes", "admin", json=bad).status_code in (400, 422)


def test_admin_delete_class_with_students_is_guarded(api):
    r = api.delete(f"/api/v1/admin/classes/{api.ids['class_a']}", "admin")
    assert r.status_code in (400, 409), f"class with students deletable: {r.status_code}"


def test_admin_student_admission_lifecycle(api):
    from app.models.student import Student
    from app.models.user import User
    body = {"admission_no": "QAADM100", "full_name": "QA Student Hundred",
            "date_of_birth": "2015-06-07", "class_id": api.ids["class_a"],
            "roll_no": "50", "gender": "F", "parent_email": "qa.parent100@example.com"}
    r = ok(api.post("/api/v1/admin/students", "admin", json=body))
    sid = jid(r)
    st = db_one(Student, id=sid)
    assert st.admission_no == "QAADM100" and st.class_id == api.ids["class_a"]
    # Generated parent login (DOB ddmmyyyy) must work end-to-end.
    parent = db_one(User, username="PARENT_QAADM100")
    assert parent is not None and parent.role == "PARENT"
    tok = api.login("QAADM100", "07062015", "PARENT")
    kids = rows(ok(api.get("/api/v1/parent/children", tok)))
    assert [k.get("id") or k.get("student_id") for k in kids] == [sid]
    # duplicate admission
    dup = api.post("/api/v1/admin/students", "admin", json=body)
    assert dup.status_code in (400, 409), f"duplicate admission -> {dup.status_code}"
    # search / filter
    assert any(s["id"] == sid for s in rows(ok(api.get("/api/v1/admin/students?search=QAADM100", "admin"))))
    assert any(s["id"] == sid for s in rows(ok(api.get(
        f"/api/v1/admin/students?class_id={api.ids['class_a']}&page_size=100", "admin"))))
    # update
    ok(api.put(f"/api/v1/admin/students/{sid}", "admin", json={**body, "full_name": "QA Student Renamed"}))
    assert db_one(Student, id=sid).full_name == "QA Student Renamed"
    # deactivate
    ok(api.patch(f"/api/v1/admin/students/{sid}/status", "admin", json={"is_active": False}))
    assert db_one(Student, id=sid).is_active is False
    api.ids["qa_student"] = sid


@pytest.mark.parametrize("bad", [
    {"full_name": "x", "date_of_birth": "2015-01-01"},
    {"admission_no": "QAX1", "date_of_birth": "2015-01-01"},
    {"admission_no": "QAX2", "full_name": "x"},
    {"admission_no": "QAX3", "full_name": "x", "date_of_birth": "not-a-date"},
    {"admission_no": "QAX4", "full_name": "x", "date_of_birth": "2015-01-01", "class_id": 999999},
    {"admission_no": "QAX5", "full_name": "x", "date_of_birth": "2015-01-01", "parent_email": "nope"},
    {"admission_no": "QAX6", "full_name": "x", "date_of_birth": "2099-01-01"},
])
def test_admin_student_validation(api, bad):
    r = api.post("/api/v1/admin/students", "admin", json=bad)
    assert r.status_code in (400, 404, 409, 422), f"{bad} -> {r.status_code} {r.text[:200]}"


def test_admin_teacher_lifecycle_and_assignment(api):
    from app.models.teacher_class import TeacherClass
    body = {"name": "QA Teacher", "username": "QA_TEACH1", "employee_id": "QAEMP1",
            "date_of_birth": "1988-01-02", "email": "qa_teach1@example.com"}
    tid = jid(ok(api.post("/api/v1/admin/teachers", "admin", json=body)))
    assert api.post("/api/v1/admin/teachers", "admin", json=body).status_code in (400, 409)
    assert api.post("/api/v1/admin/teachers", "admin", json={
        **body, "username": "QA_TEACH1B"}).status_code in (400, 409), "dup employee_id"
    # Flow 2: the admin assign-class API uses MySQL-only `<=>` (teachers.py:1396)
    # and cannot execute on the SQLite test DB -> covered by the BLOCKED test
    # below. The mapping row is inserted directly so the teacher-side flow runs.
    from app.models.teacher_class import TeacherClass as TC
    user_id = ok(api.get(f"/api/v1/admin/teachers/{tid}", "admin")).json()
    user_id = (user_id.get("data") or user_id).get("user_id")
    db = SessionLocal(); row = TC(teacher_user_id=user_id, class_id=api.ids["class_b"], subject="English")
    db.add(row); db.commit(); aid = row.id; db.close()
    assert db_count(TeacherClass, teacher_user_id=user_id, class_id=api.ids["class_b"]) == 1
    bad = api.post(f"/api/v1/admin/teachers/{tid}/classes", "admin", json={"class_id": 999999})
    assert bad.status_code in (400, 404, 422)
    tok = api.login("QA_TEACH1", "02011988", "TEACHER")
    classes = rows(ok(api.get("/api/v1/teacher/classes", tok)))
    assert [c.get("class_id", c.get("id")) for c in classes] == [api.ids["class_b"]]
    studs = rows(ok(api.get(f"/api/v1/teacher/classes/{api.ids['class_b']}/students", tok)))
    assert {s.get("student_id", s.get("id")) for s in studs} == {api.ids["s3"]}
    ok(api.patch(f"/api/v1/admin/teachers/{tid}/password", "admin", json={"password": "NewQA@pass9"}))
    api.login("QA_TEACH1", "NewQA@pass9", "TEACHER")
    ok(api.put(f"/api/v1/admin/teachers/{tid}", "admin", json={**body, "name": "QA Teacher R"}))
    ok(api.delete(f"/api/v1/admin/teachers/{tid}/classes/{aid}", "admin"), 200, 204)
    assert rows(ok(api.get("/api/v1/teacher/classes", tok))) == []
    ok(api.patch(f"/api/v1/admin/teachers/{tid}/status", "admin", json={"is_active": False}))
    assert api.get("/api/v1/teacher/classes", tok).status_code in (401, 403)


def test_admin_parent_crud_and_linking(api):
    from app.models.parent_student import ParentStudent
    body = {"name": "QA Parent", "username": "QA_PAR1", "password": "QaPar@123",
            "email": "qa_par1@example.com", "phone": "9000000001"}
    pid = jid(ok(api.post("/api/v1/admin/parents", "admin", json=body)))
    assert api.post("/api/v1/admin/parents", "admin", json=body).status_code in (400, 409)
    assert any(p["id"] == pid for p in rows(ok(api.get("/api/v1/admin/parents?search=QA_PAR1", "admin"))))
    upd = {k: v for k, v in body.items() if k != "password"}
    ok(api.put(f"/api/v1/admin/parents/{pid}", "admin", json={**upd, "city": "Chennai"}))
    # Flow 1: link -> parent sees the right child only
    puid = ok(api.get(f"/api/v1/admin/parents/{pid}", "admin")).json()
    puid = (puid.get("data") or puid)["user_id"]
    lid = jid(ok(api.post("/api/v1/admin/parent-links", "admin", json={
        "parent_user_id": puid, "student_id": api.ids["s3"], "relationship": "Guardian"})))
    assert db_count(ParentStudent, parent_user_id=puid, student_id=api.ids["s3"]) == 1
    assert api.post("/api/v1/admin/parent-links", "admin", json={
        "parent_user_id": puid, "student_id": api.ids["s3"]}).status_code in (400, 409)
    for bad in ({"parent_user_id": puid, "student_id": 999999},
                {"parent_user_id": 999999, "student_id": api.ids["s3"]},
                {"parent_user_id": api.ids["teacher"], "student_id": api.ids["s3"]}):
        assert api.post("/api/v1/admin/parent-links", "admin", json=bad).status_code in (400, 404, 422), bad
    tok = api.login("QA_PAR1", "QaPar@123", "PARENT")
    kids = rows(ok(api.get("/api/v1/parent/children", tok)))
    assert [k.get("id", k.get("student_id")) for k in kids] == [api.ids["s3"]]
    ok(api.put(f"/api/v1/admin/parent-links/{lid}", "admin", json={
        "parent_user_id": puid, "student_id": api.ids["s3"], "relationship": "Uncle"}))
    ok(api.delete(f"/api/v1/admin/parent-links/{lid}", "admin"), 200, 204)
    assert rows(ok(api.get("/api/v1/parent/children", tok))) == []
    assert api.get(f"/api/v1/parent/children/{api.ids['s3']}", tok).status_code in (403, 404)
    ok(api.patch(f"/api/v1/admin/parents/{pid}/password", "admin", json={"password": "QaPar@456"}))
    api.login("QA_PAR1", "QaPar@456", "PARENT")
    ok(api.delete(f"/api/v1/admin/parents/{pid}", "admin"), 200, 204)


def test_admin_users_module(api):
    lst = rows(ok(api.get("/api/v1/admin/users?role=TEACHER&page_size=100", "admin")))
    assert lst and all(u["role"].upper() == "TEACHER" for u in lst)
    uid = jid(ok(api.post("/api/v1/admin/users", "admin", json={
        "name": "QA User", "username": "QA_USER1", "password": "QaUser@123", "role": "ADMIN"})))
    assert api.post("/api/v1/admin/users", "admin", json={
        "name": "QA", "username": "QA_USER2", "password": "x", "role": "SUPERUSER"}).status_code in (400, 422)
    ok(api.put(f"/api/v1/admin/users/{uid}", "admin", json={"name": "QA User R"}))
    ok(api.patch(f"/api/v1/admin/users/{uid}/password", "admin", json={"new_password": "QaUser@456"}))
    api.login("QA_USER1", "QaUser@456", "ADMIN")
    ok(api.patch(f"/api/v1/admin/users/{uid}/status", "admin", json={"is_active": False}))
    r = api.delete(f"/api/v1/admin/users/{uid}", "admin")
    if r.status_code == 409 and "parent records" in r.text:
        from app.models.parent_profile import ParentProfile
        assert db_one(ParentProfile, user_id=uid) is not None
        pytest.skip("BLOCKED-ENV: orphan parent_profiles row left by an earlier parent "
                    "delete (SQLite does not enforce ON DELETE CASCADE; id reused)")
    ok(r, 200, 204)


def _disposable_admin(api, uname):
    uid = jid(ok(api.post("/api/v1/admin/users", "admin", json={
        "name": "QA Self Admin", "username": uname, "password": "QaSelf@123", "role": "ADMIN"})))
    return uid, api.login(uname, "QaSelf@123", "ADMIN")


def test_admin_cannot_deactivate_self(api):
    uid, tok = _disposable_admin(api, "QA_SELF_ADM1")
    a = api.patch(f"/api/v1/admin/users/{uid}/status", tok, json={"is_active": False})
    still = api.get("/api/v1/auth/me", tok).status_code
    assert a.status_code in (400, 403, 409) and still == 200, (
        f"self-deactivate -> {a.status_code}; own session afterwards -> {still}")


def test_admin_cannot_delete_self(api):
    uid, tok = _disposable_admin(api, "QA_SELF_ADM2")
    b = api.delete(f"/api/v1/admin/users/{uid}", tok)
    still = api.get("/api/v1/auth/me", tok).status_code
    assert b.status_code in (400, 403, 409) and still == 200, (
        f"self-delete -> {b.status_code}; own session afterwards -> {still}")


def test_admin_cannot_demote_self(api):
    uid, tok = _disposable_admin(api, "QA_SELF_ADM3")
    r = api.put(f"/api/v1/admin/users/{uid}", tok, json={"role": "PARENT"})
    still = api.get("/api/v1/admin/dashboard/stats", tok).status_code
    assert r.status_code in (400, 403, 409) and still == 200, (
        f"self-demote -> {r.status_code}; admin access afterwards -> {still}")


def test_admin_exam_and_schedule_crud(api):
    from app.models.exam_schedule import ExamSchedule
    eid = jid(ok(api.post("/api/v1/admin/exams", "admin", json={
        "name": "QA Midterm", "academic_year": "2026-2027", "start_date": D(1), "end_date": D(20)})))
    bad = api.post("/api/v1/admin/exams", "admin", json={
        "name": "QA Bad", "academic_year": "2026-2027", "start_date": D(10), "end_date": D(1)})
    assert bad.status_code in (400, 422), f"end<start exam accepted {bad.status_code}"
    assert any(e["id"] == eid for e in rows(ok(api.get("/api/v1/admin/exams?search=QA Midterm", "admin"))))
    ok(api.put(f"/api/v1/admin/exams/{eid}", "admin", json={"name": "QA Midterm R"}))
    sid = jid(ok(api.post("/api/v1/admin/exam-schedules", "admin", json={
        "exam_id": eid, "class_id": api.ids["class_a"], "subject": "Maths",
        "exam_date": D(3), "start_time": "09:00", "end_time": "11:00", "room": "R1"})))
    assert db_one(ExamSchedule, id=sid).room == "R1"
    for b in ({"exam_id": eid, "class_id": api.ids["class_a"], "subject": "Sci",
               "exam_date": D(3), "start_time": "11:00", "end_time": "09:00"},
              {"exam_id": 999999, "class_id": api.ids["class_a"], "subject": "Sci",
               "exam_date": D(3), "start_time": "09:00", "end_time": "10:00"},
              {"exam_id": eid, "class_id": 999999, "subject": "Sci",
               "exam_date": D(3), "start_time": "09:00", "end_time": "10:00"},
              ):
        r = api.post("/api/v1/admin/exam-schedules", "admin", json=b)
        assert r.status_code in (400, 404, 409, 422), f"{b} -> {r.status_code}"
    # parent of class_a child sees it; other family does not
    ps = ok(api.get(f"/api/v1/parent/children/{api.ids['s1']}/exam-schedule?exam_id={eid}", "parent")).text
    assert "Maths" in ps
    ok(api.put(f"/api/v1/admin/exam-schedules/{sid}", "admin", json={"room": "R2"}))
    assert db_one(ExamSchedule, id=sid).room == "R2"
    ok(api.delete(f"/api/v1/admin/exam-schedules/{sid}", "admin"), 200, 204)
    ok(api.patch(f"/api/v1/admin/exams/{eid}/status", "admin", json={"is_active": False}))
    ok(api.delete(f"/api/v1/admin/exams/{eid}", "admin"), 200, 204)


def test_admin_circulars_and_calendar(api):
    cid = jid(ok(api.post("/api/v1/admin/circulars", "admin", json={
        "title": "QA Circ ALL", "category": "General", "description": "d",
        "published_date": D(), "audience": "ALL"})))
    for bad in ({"title": "t", "category": "c", "description": "d", "published_date": D(), "audience": "ALIENS"},
                {"title": "t", "category": "c", "description": "d", "published_date": D(), "audience": "CLASS"},
                {"title": "", "category": "c", "description": "d", "published_date": D(), "audience": "ALL"}):
        r = api.post("/api/v1/admin/circulars", "admin", json=bad)
        assert r.status_code in (400, 422), f"{bad} -> {r.status_code}"
    assert any(c["id"] == cid for c in rows(ok(api.get("/api/v1/admin/circulars?audience=ALL&page_size=100", "admin"))))
    ok(api.put(f"/api/v1/admin/circulars/{cid}", "admin", json={
        "title": "QA Circ ALL R", "category": "General", "description": "d2",
        "published_date": D(), "audience": "ALL"}))
    ok(api.patch(f"/api/v1/admin/circulars/{cid}/status", "admin", json={"is_active": False}))
    assert "QA Circ ALL R" not in api.get("/api/v1/parent/circulars?page_size=100", "parent").text, \
        "inactive circular visible to parent"
    ok(api.delete(f"/api/v1/admin/circulars/{cid}", "admin"), 200, 204)

    eid = jid(ok(api.post("/api/v1/admin/calendar", "admin", json={
        "title": "QA Event", "event_type": "EVENT", "start_date": D(2), "end_date": D(2),
        "audience": "ALL"})))
    bad = api.post("/api/v1/admin/calendar", "admin", json={
        "title": "QA Bad Ev", "event_type": "EVENT", "start_date": D(5), "end_date": D(1), "audience": "ALL"})
    assert bad.status_code in (400, 422), f"end<start event accepted {bad.status_code}"
    assert "QA Event" in ok(api.get("/api/v1/parent/calendar", "parent")).text
    assert "QA Event" in ok(api.get("/api/v1/teacher/calendar", "teacher")).text
    ok(api.put(f"/api/v1/admin/calendar/{eid}", "admin", json={
        "title": "QA Event R", "event_type": "EVENT", "start_date": D(2), "audience": "ALL"}))
    ok(api.patch(f"/api/v1/admin/calendar/{eid}/status", "admin", json={"is_active": False}))
    ok(api.delete(f"/api/v1/admin/calendar/{eid}", "admin"), 200, 204)


def test_admin_downloads_crud_and_parent_visibility(api):
    r = ok(api.post("/api/v1/admin/downloads", "admin", data={
        "title": "QA Form", "category": "Forms", "audience": "PARENT",
        "published_date": D()}, files={"file": ("form.pdf", b"%PDF-1.4 qa", "application/pdf")}))
    did = jid(r)
    assert "QA Form" in ok(api.get("/api/v1/parent/download-forms?page_size=100", "parent")).text
    ok(api.put(f"/api/v1/admin/downloads/{did}", "admin", data={"title": "QA Form R"}))
    ok(api.patch(f"/api/v1/admin/downloads/{did}/status?is_active=false", "admin"))
    assert "QA Form R" not in api.get("/api/v1/parent/download-forms?page_size=100", "parent").text
    ok(api.delete(f"/api/v1/admin/downloads/{did}", "admin"), 200, 204)


# ============================ FEES (Flow 7) ==================================

def test_fees_flow(api):
    from app.models.student_fee import StudentFee
    fid = jid(ok(api.post("/api/v1/admin/fees", "admin", json={
        "student_id": api.ids["s2"], "academic_year": "2026-2027", "fee_title": "QA Bus",
        "fee_type": "TRANSPORT", "amount": 800, "due_date": D(10)})))
    pf = ok(api.get(f"/api/v1/parent/children/{api.ids['s2']}/fees", "parent")).text
    assert "QA Bus" in pf
    assert "QA Bus" not in api.get(f"/api/v1/parent/children/{api.ids['s3']}/fees", "other_parent").text
    for bad in ({"paid_amount": -1}, {"paid_amount": 801}):
        r = api.patch(f"/api/v1/admin/fees/{fid}/payment", "admin", json=bad)
        assert r.status_code in (400, 422), f"{bad} -> {r.status_code}"
    ok(api.patch(f"/api/v1/admin/fees/{fid}/payment", "admin", json={
        "paid_amount": 300, "paid_date": D(), "receipt_no": "QA-R1", "payment_mode": "CASH"}))
    fee = db_one(StudentFee, id=fid)
    assert float(fee.paid_amount) == 300.0
    unpaid = rows(ok(api.get(f"/api/v1/admin/fees?student_id={api.ids['s2']}&page_size=100", "admin")))
    me = next(f for f in unpaid if f["id"] == fid)
    assert str(me.get("payment_status", "")).upper() in ("PARTIAL", "PARTIALLY_PAID"), me
    pf = ok(api.get(f"/api/v1/parent/children/{api.ids['s2']}/fees", "parent")).json()
    assert "500" in str(pf), f"parent balance not 500: {pf}"
    bad = api.post("/api/v1/admin/fees", "admin", json={
        "student_id": 999999, "academic_year": "2026-2027", "fee_title": "x",
        "fee_type": "T", "amount": 1, "due_date": D()})
    assert bad.status_code in (400, 404, 422)
    neg = api.post("/api/v1/admin/fees", "admin", json={
        "student_id": api.ids["s2"], "academic_year": "2026-2027", "fee_title": "x",
        "fee_type": "T", "amount": -5, "due_date": D()})
    assert neg.status_code in (400, 422), f"negative fee accepted {neg.status_code}"
    ok(api.patch(f"/api/v1/admin/fees/{fid}/status", "admin", json={"is_active": False}))
    assert "QA Bus" not in api.get(f"/api/v1/parent/children/{api.ids['s2']}/fees", "parent").text


# ============================ TEACHER + Flows 3/4/5 ==========================

def test_teacher_dashboard_classes_roster(api):
    cls = rows(ok(api.get("/api/v1/teacher/classes", "teacher")))
    assert {c.get("class_id", c.get("id")) for c in cls} == {api.ids["class_a"]}
    studs = rows(ok(api.get(f"/api/v1/teacher/classes/{api.ids['class_a']}/students", "teacher")))
    ids = {s.get("student_id", s.get("id")) for s in studs}
    assert {api.ids["s1"], api.ids["s2"]} <= ids and api.ids["s3"] not in ids
    ok(api.get("/api/v1/teacher/profile", "teacher"))
    ok(api.get("/api/v1/teacher/exams", "teacher"))


def test_flow3_attendance(api):
    from app.models.attendance import Attendance
    ca = api.ids["class_a"]
    day = TODAY
    while day.weekday() == 6:  # avoid any Sunday rule
        day -= dt.timedelta(days=1)
    r = ok(api.post(f"/api/v1/teacher/classes/{ca}/attendance", "teacher", json={
        "attendance_date": day.isoformat(),
        "records": [{"student_id": api.ids["s1"], "status": "ABSENT", "remarks": "QA sick"},
                    {"student_id": api.ids["s2"], "status": "PRESENT"}]})).json()
    assert r["absent_count"] == 1 and r["present_count"] == 1
    a = db_one(Attendance, student_id=api.ids["s1"], attendance_date=day)
    assert a is not None and a.status.upper() == "ABSENT"
    sheet = ok(api.get(f"/api/v1/teacher/classes/{ca}/attendance?attendance_date={day}", "teacher")).text
    assert "ABSENT" in sheet.upper()
    pa = ok(api.get(f"/api/v1/parent/children/{api.ids['s1']}/attendance?year={day.year}&month={day.month}",
                    "parent")).text
    assert day.isoformat() in pa and "ABSENT" in pa.upper()
    # correction is an update, not a duplicate row
    ok(api.post(f"/api/v1/teacher/classes/{ca}/attendance", "teacher", json={
        "attendance_date": day.isoformat(),
        "records": [{"student_id": api.ids["s1"], "status": "PRESENT"}]}))
    assert db_count(Attendance, student_id=api.ids["s1"], attendance_date=day) == 1
    for bad in ({"attendance_date": D(5), "records": [{"student_id": api.ids["s1"], "status": "PRESENT"}]},
                {"attendance_date": day.isoformat(), "records": [{"student_id": api.ids["s1"], "status": "MAYBE"}]},
                {"attendance_date": day.isoformat(), "records": []}):
        assert api.post(f"/api/v1/teacher/classes/{ca}/attendance", "teacher",
                        json=bad).status_code in (400, 422), bad


def test_flow4_homework(api):
    from app.models.homework import Homework
    ca = api.ids["class_a"]
    hid = jid(ok(api.post(f"/api/v1/teacher/classes/{ca}/homework", "teacher", json={
        "subject": "Mathematics", "title": "QA HW fractions", "description": "p.12",
        "assigned_date": D(), "due_date": D(2)})))
    assert db_one(Homework, id=hid).class_id == ca
    assert "QA HW fractions" in ok(api.get(f"/api/v1/teacher/classes/{ca}/homework", "teacher")).text
    for sid in ("s1", "s2"):
        assert "QA HW fractions" in ok(api.get(
            f"/api/v1/parent/children/{api.ids[sid]}/homework", "parent")).text
    assert "QA HW fractions" not in api.get(
        f"/api/v1/parent/children/{api.ids['s3']}/homework", "other_parent").text
    notes = ok(api.get("/notifications", "parent")).text
    assert "QA HW fractions" in notes or "homework" in notes.lower()
    bad = api.post(f"/api/v1/teacher/classes/{ca}/homework", "teacher", json={
        "subject": "Mathematics", "title": "QA bad due", "assigned_date": D(3), "due_date": D(1)})
    assert bad.status_code in (400, 422), f"due<assigned accepted {bad.status_code}"
    assert api.post(f"/api/v1/teacher/classes/{ca}/homework", "teacher", json={
        "subject": "Mathematics", "assigned_date": D(), "due_date": D()}).status_code == 422


def test_flow5_exam_marks_publish_results(api):
    from app.models.student_result import StudentResult
    eid = jid(ok(api.post("/api/v1/admin/exams", "admin", json={
        "name": "QA Final", "academic_year": "2026-2027", "start_date": D(-5), "end_date": D(20)})))
    ok(api.post("/api/v1/admin/exam-schedules", "admin", json={
        "exam_id": eid, "class_id": api.ids["class_a"], "subject": "Mathematics",
        "exam_date": D(1), "start_time": "09:00", "end_time": "10:00"}))
    ca = api.ids["class_a"]
    over = api.post(f"/api/v1/teacher/classes/{ca}/results", "teacher", json={
        "exam_id": eid, "subject": "Mathematics",
        "results": [{"student_id": api.ids["s1"], "max_marks": 100, "obtained_marks": 101}]})
    assert over.status_code in (400, 422)
    ok(api.post(f"/api/v1/teacher/classes/{ca}/results", "teacher", json={
        "exam_id": eid, "subject": "Mathematics",
        "results": [{"student_id": api.ids["s1"], "max_marks": 100, "obtained_marks": 87},
                    {"student_id": api.ids["s2"], "max_marks": 100, "obtained_marks": 45}]}))
    r = db_one(StudentResult, student_id=api.ids["s1"], exam_id=eid)
    assert float(r.obtained_marks) == 87.0
    # unpublished -> parent must not see marks
    pre = api.get(f"/api/v1/parent/children/{api.ids['s1']}/results?exam_id={eid}", "parent")
    assert pre.status_code in (200, 403, 404) and "87" not in pre.text, f"unpublished leak: {pre.text[:200]}"
    exams_pre = ok(api.get(f"/api/v1/parent/children/{api.ids['s1']}/result-exams", "parent")).text
    assert "QA Final" not in exams_pre
    ok(api.patch(f"/api/v1/admin/exams/{eid}/publish-results", "admin", json={"results_published": True}))
    post = ok(api.get(f"/api/v1/parent/children/{api.ids['s1']}/results?exam_id={eid}", "parent")).text
    assert "87" in post and "45" not in post
    assert "QA Final" in ok(api.get(f"/api/v1/parent/children/{api.ids['s1']}/result-exams", "parent")).text
    # teacher edit after publication restricted
    edit = api.post(f"/api/v1/teacher/classes/{ca}/results", "teacher", json={
        "exam_id": eid, "subject": "Mathematics",
        "results": [{"student_id": api.ids["s1"], "max_marks": 100, "obtained_marks": 99}]})
    api.ids["post_publish_edit_status"] = edit.status_code
    ok(api.patch(f"/api/v1/admin/exams/{eid}/publish-results", "admin", json={"results_published": False}))
    hidden = api.get(f"/api/v1/parent/children/{api.ids['s1']}/results?exam_id={eid}", "parent")
    assert "87" not in hidden.text and "99" not in hidden.text
    api.ids["qa_final_exam"] = eid


def test_teacher_results_locked_after_publication(api):
    code = api.ids.get("post_publish_edit_status")
    assert code is not None
    assert code in (400, 403, 409), f"teacher changed marks after publication: HTTP {code}"


def test_admin_results_crud(api):
    eid = api.ids["exam2"]
    rid = jid(ok(api.post("/api/v1/admin/results", "admin", json={
        "student_id": api.ids["s3"], "exam_id": eid, "subject": "QA Art", "max_marks": 50,
        "obtained_marks": 40})))
    assert api.post("/api/v1/admin/results", "admin", json={
        "student_id": api.ids["s3"], "exam_id": eid, "subject": "QA Art2", "max_marks": 50,
        "obtained_marks": 60}).status_code in (400, 422)
    ok(api.put(f"/api/v1/admin/results/{rid}", "admin", json={"obtained_marks": 41}))
    assert any(x["id"] == rid for x in rows(ok(api.get(
        f"/api/v1/admin/results?exam_id={eid}&page_size=100", "admin"))))
    ok(api.delete(f"/api/v1/admin/results/{rid}", "admin"), 200, 204)


# ============================ PARENT =========================================

def test_parent_dashboard_multi_child(api):
    kids = rows(ok(api.get("/api/v1/parent/children", "parent")))
    ids = {k.get("id", k.get("student_id")) for k in kids}
    assert ids == {api.ids["s1"], api.ids["s2"]}
    for sid in ids:
        ok(api.get(f"/api/v1/parent/dashboard?student_id={sid}", "parent"))
        ok(api.get(f"/api/v1/parent/children/{sid}", "parent"))
    ok(api.get("/api/v1/parent/profile", "parent"))


def test_circular_audience_targeting(api):
    mk = lambda t, aud, cls=None: jid(ok(api.post("/api/v1/admin/circulars", "admin", json={  # noqa: E731
        "title": t, "category": "General", "description": "d", "published_date": D(),
        "audience": aud, "class_id": cls})))
    ids = [mk("QA-C-TEACHER", "TEACHER"), mk("QA-C-PARENT", "PARENT"),
           mk("QA-C-CLASSB", "CLASS", api.ids["class_b"]), mk("QA-C-CLASSA", "CLASS", api.ids["class_a"])]
    p = ok(api.get("/api/v1/parent/circulars?page_size=100", "parent")).text
    po = ok(api.get("/api/v1/parent/circulars?page_size=100", "other_parent")).text
    t = ok(api.get("/api/v1/teacher/circulars?page_size=100", "teacher")).text
    to = ok(api.get("/api/v1/teacher/circulars?page_size=100", "other_teacher")).text
    errs = []
    exp = {"parent": (p, {"QA-C-PARENT", "QA-C-CLASSA"}, {"QA-C-TEACHER", "QA-C-CLASSB"}),
           "other_parent": (po, {"QA-C-PARENT", "QA-C-CLASSB"}, {"QA-C-TEACHER", "QA-C-CLASSA"}),
           "teacher": (t, {"QA-C-TEACHER"}, {"QA-C-PARENT"}),
           "other_teacher": (to, {"QA-C-TEACHER"}, {"QA-C-PARENT"})}
    for who, (txt, yes, no) in exp.items():
        errs += [f"{who} missing {x}" for x in yes if x not in txt]
        errs += [f"{who} sees {x}" for x in no if x in txt]
    for i in ids:
        api.delete(f"/api/v1/admin/circulars/{i}", "admin")
    assert not errs, errs


def test_notification_read_unread(api):
    ok(api.post("/api/v1/admin/notifications/send", "admin", json={
        "target_type": "INDIVIDUAL_PARENT", "parent_user_id": api.ids["parent"],
        "title": "QA read-state", "message": "QA message", "send_in_app": True, "send_email": False}))
    before = ok(api.get("/notifications/unread-count", "parent")).json()
    n = next(x for x in rows(ok(api.get("/notifications", "parent"))) if x["title"] == "QA read-state")
    assert n["is_read"] is False
    ok(api.patch(f"/notifications/{n['id']}/read", "parent"))
    after = ok(api.get("/notifications/unread-count", "parent")).json()
    cnt = lambda j: j.get("unread_count", j.get("count", j)) if isinstance(j, dict) else j  # noqa: E731
    assert cnt(after) == cnt(before) - 1, (before, after)
    ok(api.patch(f"/notifications/{n['id']}/read", "parent"))  # idempotent
    assert cnt(ok(api.get("/notifications/unread-count", "parent")).json()) == cnt(after)


@pytest.mark.blocked_env
def test_admin_assign_class_api_on_sqlite(api):
    """BLOCKED (environment): assign/update teacher-class SQL uses MySQL `<=>`.
    Runs only to document behaviour; production MySQL could not be tested."""
    tid = rows(ok(api.get("/api/v1/admin/teachers?search=TESTEMP2", "admin")))[0]["id"]
    r = api.post(f"/api/v1/admin/teachers/{tid}/classes", "admin",
                 json={"class_id": api.ids["class_a"], "subject": "QA"})
    if r.status_code == 500:
        pytest.skip("BLOCKED-ENV: MySQL-only `<=>` operator not supported by SQLite test DB")
    ok(r)


def test_admin_schedule_rejects_date_outside_exam_window(api):
    eid = jid(ok(api.post("/api/v1/admin/exams", "admin", json={
        "name": "QA Window", "academic_year": "2026-2027", "start_date": D(1), "end_date": D(20)})))
    r = api.post("/api/v1/admin/exam-schedules", "admin", json={
        "exam_id": eid, "class_id": api.ids["class_a"], "subject": "Sci",
        "exam_date": D(60), "start_time": "09:00", "end_time": "10:00"})
    t = api.post("/api/v1/teacher/exam-schedule", "teacher", json={
        "exam_id": eid, "class_id": api.ids["class_a"], "subject": "Mathematics",
        "exam_date": D(60), "start_time": "09:00", "end_time": "10:00"})
    assert t.status_code in (400, 422), f"teacher path also accepts: {t.status_code}"
    assert r.status_code in (400, 422), (
        f"admin accepted exam_date outside exam window -> {r.status_code}; teacher path -> {t.status_code}")
