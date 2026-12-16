"""PHASE 8 - security & negative regression (non-destructive)."""
import re
import time

import jwt
import pytest

from app.main import app
from conftest import ok, rows

SECRET = __import__("os").environ["SECRET_KEY"]

# Build the authorization matrix from the live OpenAPI contract.
_OPS = []
for _path, _ops in app.openapi()["paths"].items():
    for _m, _op in _ops.items():
        if not _op.get("security"):
            continue
        if _path.startswith("/api/v1/admin"):
            allowed = {"admin"}
        elif _path.startswith("/api/v1/teacher"):
            allowed = {"teacher"}
        elif _path.startswith("/api/v1/parent"):
            allowed = {"parent"}
        elif _path.startswith("/api/v1/staff"):
            allowed = {"admin", "teacher"}
        else:  # /api/v1/auth/me and /notifications are any-authenticated
            allowed = {"admin", "teacher", "parent"}
        _OPS.append((_m.upper(), _path, frozenset(allowed)))

ROLES = ["admin", "teacher", "parent"]


def _concrete(path):
    return re.sub(r"\{[^}]+\}", "999999", path)


@pytest.mark.parametrize("method,path,allowed", _OPS,
                         ids=[f"{m} {p}" for m, p, _ in _OPS])
def test_unauthenticated_rejected(api, method, path, allowed):
    r = api.call(method, _concrete(path))
    assert r.status_code in (401, 403), f"{method} {path} -> {r.status_code}"


@pytest.mark.parametrize("method,path,allowed", _OPS,
                         ids=[f"{m} {p}" for m, p, _ in _OPS])
def test_wrong_role_rejected(api, method, path, allowed):
    for role in ROLES:
        if role in allowed:
            continue
        r = api.call(method, _concrete(path), role, json={})
        assert r.status_code == 403, (
            f"{role} on {method} {path} -> {r.status_code} {r.text[:200]}")


def _token(sub, **extra):
    return jwt.encode({"sub": str(sub), **extra}, SECRET, algorithm="HS256")


def test_expired_jwt_rejected(api):
    tok = _token(api.ids["admin"], exp=int(time.time()) - 60)
    assert api.get("/api/v1/auth/me", tok).status_code == 401


def test_tampered_signature_rejected(api):
    tok = jwt.encode({"sub": str(api.ids["admin"])}, "wrong-secret-xxxxxxxxxxxxxxxxxxxxxxxxx",
                     algorithm="HS256")
    assert api.get("/api/v1/admin/dashboard/stats", tok).status_code == 401


def test_alg_none_rejected(api):
    import base64
    import json as _j
    b = lambda d: base64.urlsafe_b64encode(_j.dumps(d).encode()).rstrip(b"=").decode()
    tok = f"{b({'alg': 'none', 'typ': 'JWT'})}.{b({'sub': str(api.ids['admin'])})}."
    assert api.get("/api/v1/admin/dashboard/stats", tok).status_code == 401


def test_token_for_missing_user_rejected(api):
    assert api.get("/api/v1/auth/me", _token(987654)).status_code == 401


def test_non_numeric_sub_rejected(api):
    assert api.get("/api/v1/auth/me", _token("abc")).status_code == 401


def test_jwt_has_expiry(api):
    claims = jwt.decode(api.tokens["parent"], SECRET, algorithms=["HS256"])
    assert "exp" in claims, f"token never expires: {claims}"


@pytest.mark.parametrize("username,password,role", [
    ("ADM_TEST", "wrong", "ADMIN"),
    ("NOPE_USER", "x", "PARENT"),
    ("TEACH_TEST", "Teach@Test1!", "ADMIN"),     # right pw, wrong role
    ("PAR_TEST", "Par@Test1!", "TEACHER"),
    ("", "", "PARENT"),
])
def test_invalid_logins(api, username, password, role):
    r = api.post("/api/v1/auth/login", json={
        "username": username, "password": password, "role": role})
    assert r.status_code in (400, 401, 403, 422), r.text
    assert "access_token" not in r.text


def test_login_error_does_not_enumerate_users(api):
    a = api.post("/api/v1/auth/login", json={
        "username": "ADM_TEST", "password": "bad", "role": "ADMIN"})
    b = api.post("/api/v1/auth/login", json={
        "username": "NO_SUCH_ADMIN", "password": "bad", "role": "ADMIN"})
    assert a.status_code == b.status_code
    assert a.json().get("detail") == b.json().get("detail")


def test_bruteforce_lockout(api):
    codes = [api.post("/api/v1/auth/login", json={
        "username": "TEACH_OTHER", "password": f"bad{i}", "role": "TEACHER"}).status_code
        for i in range(7)]
    assert 429 in codes, codes


def test_inactive_user_token_and_login_blocked(api):
    r = ok(api.post("/api/v1/admin/parents", "admin", json={
        "name": "QA Inactive Parent", "username": "QA_INACTIVE_PAR",
        "password": "Inact@Test1!", "email": "qa_inactive@example.com"}))
    pid = r.json().get("id") or r.json()["data"]["id"]
    tok = api.login("QA_INACTIVE_PAR", "Inact@Test1!", "PARENT")
    ok(api.patch(f"/api/v1/admin/parents/{pid}/status", "admin", json={"is_active": False}))
    assert api.get("/api/v1/parent/children", tok).status_code in (401, 403)
    r = api.post("/api/v1/auth/login", json={
        "username": "QA_INACTIVE_PAR", "password": "Inact@Test1!", "role": "PARENT"})
    assert r.status_code in (401, 403), r.text


# ---- data isolation --------------------------------------------------------

CHILD_SUBROUTES = ["", "/attendance?year=2026&month=1", "/exam-schedule",
                   "/fees", "/homework", "/result-exams",
                   "/results?exam_id={exam}"]


@pytest.mark.parametrize("sub", CHILD_SUBROUTES)
def test_parent_cannot_read_other_family_child(api, sub):
    path = f"/api/v1/parent/children/{api.ids['s3']}{sub}".format(exam=api.ids["exam"])
    r = api.get(path, "parent")
    assert r.status_code in (403, 404), f"{path} -> {r.status_code} {r.text[:200]}"


def test_parent_dashboard_other_child_blocked(api):
    r = api.get(f"/api/v1/parent/dashboard?student_id={api.ids['s3']}", "parent")
    assert r.status_code in (403, 404), r.text[:200]


@pytest.mark.parametrize("sub", ["students", "attendance?attendance_date={today}",
                                 "homework", "results?exam_id={exam}&subject=Science"])
def test_teacher_cannot_read_unassigned_class(api, sub):
    import datetime
    path = (f"/api/v1/teacher/classes/{api.ids['class_b']}/" + sub).format(
        today=datetime.date.today().isoformat(), exam=api.ids["exam"])
    r = api.get(path, "teacher")
    assert r.status_code in (403, 404), f"{path} -> {r.status_code}"


def test_teacher_cannot_write_unassigned_class(api):
    import datetime
    today = datetime.date.today().isoformat()
    cb = api.ids["class_b"]
    assert api.post(f"/api/v1/teacher/classes/{cb}/attendance", "teacher", json={
        "attendance_date": today,
        "records": [{"student_id": api.ids["s3"], "status": "PRESENT"}]}).status_code in (403, 404)
    assert api.post(f"/api/v1/teacher/classes/{cb}/homework", "teacher", json={
        "subject": "Science", "title": "QA intrusion", "assigned_date": today,
        "due_date": today}).status_code in (403, 404)
    assert api.post(f"/api/v1/teacher/classes/{cb}/results", "teacher", json={
        "exam_id": api.ids["exam"], "subject": "Science",
        "results": [{"student_id": api.ids["s3"], "max_marks": 100,
                     "obtained_marks": 1}]}).status_code in (403, 404)
    assert api.post("/api/v1/teacher/exam-schedule", "teacher", json={
        "class_id": cb, "exam_id": api.ids["exam"], "subject": "Science",
        "exam_date": today, "start_time": "09:00", "end_time": "10:00"}).status_code in (403, 404)


def test_teacher_cannot_mark_foreign_student_in_own_class(api):
    import datetime
    r = api.post(f"/api/v1/teacher/classes/{api.ids['class_a']}/attendance", "teacher", json={
        "attendance_date": datetime.date.today().isoformat(),
        "records": [{"student_id": api.ids["s3"], "status": "ABSENT"}]})
    assert r.status_code in (400, 403, 404, 422), r.text


def test_teacher_cannot_modify_other_teachers_schedule(api):
    import datetime
    d = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
    r = ok(api.post("/api/v1/teacher/exam-schedule", "other_teacher", json={
        "class_id": api.ids["class_b"], "exam_id": api.ids["exam"], "subject": "Science",
        "exam_date": d, "start_time": "09:00", "end_time": "10:00"}))
    sid = r.json().get("id") or r.json()["data"]["id"]
    assert api.put(f"/api/v1/teacher/exam-schedule/{sid}", "teacher",
                   json={"room": "HACK"}).status_code in (403, 404)
    assert api.delete(f"/api/v1/teacher/exam-schedule/{sid}", "teacher").status_code in (403, 404)
    ok(api.delete(f"/api/v1/teacher/exam-schedule/{sid}", "other_teacher"), 200, 204)


def test_cannot_mark_another_users_notification_read(api):
    ok(api.post("/api/v1/admin/notifications/send", "admin", json={
        "target_type": "INDIVIDUAL_PARENT", "parent_user_id": api.ids["other_parent"],
        "title": "QA isolation note", "message": "private", "send_in_app": True,
        "send_email": False}))
    other = rows(api.get("/notifications", "other_parent"))
    nid = next(n["id"] for n in other if n["title"] == "QA isolation note")
    r = api.patch(f"/notifications/{nid}/read", "parent")
    assert r.status_code in (403, 404), r.text
    mine = rows(api.get("/notifications", "parent"))
    assert all(n["title"] != "QA isolation note" for n in mine)


def test_staff_inbox_parent_blocked(api):
    assert api.get("/api/v1/staff/notifications", "parent").status_code == 403


# ---- sensitive data leakage ----------------------------------------------

LEAK = re.compile(r"password_hash|\$argon2|\$2[aby]\$|hashed_password|SECRET_KEY|SMTP_PASSWORD",
                  re.I)


def test_no_secret_leakage_in_get_endpoints(api):
    leaks = []
    for method, path, allowed in _OPS:
        if method != "GET" or "{" in path:
            continue
        role = sorted(allowed)[0]
        r = api.get(path, role)
        if LEAK.search(r.text):
            leaks.append(path)
    for path in ("/api/v1/admin/users", "/api/v1/admin/parents", "/api/v1/admin/teachers"):
        ident = rows(api.get(path, "admin"))[0]["id"]
        r = api.get(f"{path}/{ident}", "admin")
        if LEAK.search(r.text):
            leaks.append(f"{path}/{{id}}")
    assert not leaks, f"hash/secret material exposed by: {leaks}"


def test_email_metrics_masks_addresses(api):
    r = ok(api.get("/api/v1/admin/notifications/email-metrics", "admin"))
    assert "par_test@example.com" not in r.text


def test_server_errors_do_not_leak_tracebacks(api):
    r = api.get("/api/v1/admin/students?page=-5&page_size=99999", "admin")
    assert "Traceback" not in r.text and "sqlalchemy" not in r.text.lower()


# ---- unauthorized email triggers ----------------------------------------

@pytest.mark.parametrize("who", ["teacher", "parent", None])
def test_email_trigger_endpoints_admin_only(api, who):
    for path, body in [
        ("/api/v1/admin/notifications/send", {"target_type": "ALL_PARENTS",
                                               "title": "x", "message": "y",
                                               "send_email": True}),
        ("/api/v1/admin/notifications/preview", {"target_type": "ALL_PARENTS"}),
        ("/api/v1/admin/notifications/email-suppressions",
         {"email": "a@example.com", "reason": "x"}),
    ]:
        r = api.post(path, who, json=body)
        assert r.status_code in (401, 403), f"{who} {path} -> {r.status_code}"


# ---- file upload restrictions -------------------------------------------

@pytest.mark.parametrize("name,ctype", [
    ("evil.exe", "application/octet-stream"),
    ("page.html", "text/html"),
    ("script.svg", "image/svg+xml"),
    ("x.pdf.php", "application/x-php"),
    ("noext", "application/pdf"),
])
def test_upload_rejects_disallowed_types(api, name, ctype):
    r = api.post("/api/v1/admin/downloads", "admin", data={
        "title": "QA bad upload", "category": "Forms", "audience": "ALL",
        "published_date": "2026-12-01"}, files={"file": (name, b"MZ....", ctype)})
    assert r.status_code in (400, 415, 422), f"{name} accepted: {r.status_code}"


def test_upload_rejects_oversize(api):
    big = b"%PDF-1.4\n" + b"0" * (10 * 1024 * 1024 + 10)
    r = api.post("/api/v1/admin/downloads", "admin", data={
        "title": "QA big", "category": "Forms", "audience": "ALL",
        "published_date": "2026-12-01"}, files={"file": ("big.pdf", big, "application/pdf")})
    assert r.status_code in (400, 413, 422), r.status_code


def test_upload_traversal_filename_is_neutralised(api):
    r = ok(api.post("/api/v1/admin/downloads", "admin", data={
        "title": "QA traversal", "category": "Forms", "audience": "ALL",
        "published_date": "2026-12-01"},
        files={"file": ("../../../../evil.pdf", b"%PDF-1.4 qa", "application/pdf")}))
    body = r.json().get("data", r.json())
    url = body.get("file_url") or body.get("url") or ""
    assert ".." not in url and url.startswith("/uploads/download_forms/"), url
    ok(api.delete(f"/api/v1/admin/downloads/{body['id']}", "admin"), 200, 204)


def test_cors_rejects_unknown_origin(api):
    r = api.client.options("/api/v1/auth/login", headers={
        "Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert r.headers.get("access-control-allow-origin") != "https://evil.example"


def test_sql_injection_in_search_is_inert(api):
    r = ok(api.get("/api/v1/admin/students?search=' OR '1'='1", "admin"))
    assert rows(r) == [] or all("'" not in s.get("full_name", "") for s in rows(r))
