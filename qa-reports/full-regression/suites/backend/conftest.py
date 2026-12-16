"""Full-regression backend harness.

Boots the real FastAPI app in-process against the project's isolated
in-memory SQLite test database (tests._env guard) and the synthetic
TEST_* seed. Email transport is forced to mock unless a test explicitly
points SMTP at the local 127.0.0.1 sandbox sink. Nothing here can reach
MySQL, production, or a real mailbox.
"""
import os
import sys
from pathlib import Path

BACKEND = Path(os.environ.get(
    "ROSARY_BACKEND_DIR",
    Path(__file__).resolve().parents[5] / "rosary-backend",
)).resolve()
sys.path.insert(0, str(BACKEND))
os.chdir(BACKEND)  # app mounts StaticFiles(directory="uploads")

import tests._env  # noqa: E402,F401  (DB + email isolation guard: keep first)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.routes import auth as auth_module  # noqa: E402
from tests.fixtures import (  # noqa: E402
    ADMIN_PW, OTHER_PW, PARENT_PW, TEACHER_PW, init_test_db,
)

assert os.environ["DATABASE_URL"].startswith("sqlite"), "isolation guard"
assert os.environ["EMAIL_TRANSPORT"] == "mock", "email isolation guard"


class Api:
    def __init__(self):
        self.ids = init_test_db()
        self.client = TestClient(app)
        self.tokens = {}
        for key, (user, pw, role) in {
            "admin": ("ADM_TEST", ADMIN_PW, "ADMIN"),
            "teacher": ("TEACH_TEST", TEACHER_PW, "TEACHER"),
            "other_teacher": ("TEACH_OTHER", OTHER_PW, "TEACHER"),
            "parent": ("PAR_TEST", PARENT_PW, "PARENT"),
            "other_parent": ("PAR_OTHER", OTHER_PW, "PARENT"),
        }.items():
            self.tokens[key] = self.login(user, pw, role)

    def login(self, username, password, role):
        auth_module._reset_login_limiter_for_tests()
        r = self.client.post("/api/v1/auth/login", json={
            "username": username, "password": password, "role": role})
        assert r.status_code == 200, f"login {username}: {r.status_code} {r.text}"
        return r.json()["access_token"]

    def call(self, method, path, who=None, **kw):
        headers = kw.pop("headers", {})
        if who:
            tok = self.tokens.get(who, who)
            headers["Authorization"] = f"Bearer {tok}"
        return self.client.request(method, path, headers=headers, **kw)

    def get(self, path, who=None, **kw):
        return self.call("GET", path, who, **kw)

    def post(self, path, who=None, **kw):
        return self.call("POST", path, who, **kw)

    def put(self, path, who=None, **kw):
        return self.call("PUT", path, who, **kw)

    def patch(self, path, who=None, **kw):
        return self.call("PATCH", path, who, **kw)

    def delete(self, path, who=None, **kw):
        return self.call("DELETE", path, who, **kw)


def jid(resp):
    body = resp.json()
    if isinstance(body, dict):
        if "id" in body:
            return body["id"]
        data = body.get("data")
        if isinstance(data, dict) and "id" in data:
            return data["id"]
        for v in body.values():
            if isinstance(v, dict) and "id" in v:
                return v["id"]
    raise AssertionError(f"no id in response: {body}")


def rows(resp):
    body = resp.json()
    if isinstance(body, list):
        return body
    for key in ("items", "data", "results", "records", "notifications",
                "children", "students", "classes", "circulars", "events",
                "homework", "fees", "exams", "schedules", "forms"):
        v = body.get(key)
        if isinstance(v, list):
            return v
        if isinstance(v, dict):
            for vv in v.values():
                if isinstance(vv, list):
                    return vv
    for v in body.values():
        if isinstance(v, list):
            return v
    raise AssertionError(f"no list in response: {str(body)[:300]}")


def ok(resp, *codes):
    codes = codes or (200, 201)
    assert resp.status_code in codes, f"{resp.status_code}: {resp.text[:500]}"
    return resp


@pytest.fixture(scope="session")
def api():
    return Api()


@pytest.fixture(autouse=True)
def _reset_login_limiter():
    auth_module._reset_login_limiter_for_tests()
    yield
