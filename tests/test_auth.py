"""账号系统测试：注册 / 登录 / 进度隔离 / 改密 / 未登录拦截。

运行：.venv/bin/python -m unittest discover -s tests -v
"""
import os
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ["VERBA_DB"] = str(Path(tempfile.mkdtemp()) / "test-verba.db")

from aiohttp.test_utils import AioHTTPTestCase, unittest_run_loop  # noqa: E402

import auth  # noqa: E402
import server  # noqa: E402

HDR = {"X-Verba-Auth": "1"}


class AuthTest(AioHTTPTestCase):
    async def get_application(self):
        return server.build_app()

    async def register(self, username, password):
        return await self.client.post(
            "/api/auth/register",
            json={"username": username, "password": password},
            headers=HDR,
        )

    @unittest_run_loop
    async def test_unauthenticated_is_redirected_and_api_401(self):
        resp = await self.client.get("/", allow_redirects=False)
        self.assertEqual(resp.status, 302)
        self.assertIn("/login", resp.headers["Location"])
        resp = await self.client.get("/api/auth/me", headers=HDR)
        self.assertEqual(resp.status, 401)
        resp = await self.client.get("/assets/js/core.js", allow_redirects=False)
        self.assertEqual(resp.status, 302)
        resp = await self.client.get("/server.py", allow_redirects=False)
        self.assertEqual(resp.status, 404)
        resp = await self.client.get("/healthz")
        self.assertEqual(resp.status, 200)

    @unittest_run_loop
    async def test_register_login_and_state_isolation(self):
        resp = await self.register("alice", "alice-pass-1")
        self.assertEqual(resp.status, 201)
        self.assertIn("verba_session", resp.cookies)
        cookie = resp.cookies["verba_session"]
        self.assertTrue(cookie["httponly"])

        # 重复注册 / 弱密码 / 非法用户名
        resp = await self.register("Alice", "another-pass-1")
        self.assertEqual(resp.status, 409)
        resp = await self.register("bob", "short")
        self.assertEqual(resp.status, 400)
        resp = await self.register("x", "long-enough-1")
        self.assertEqual(resp.status, 400)

        # alice 保存进度
        resp = await self.client.put(
            "/api/state", json={"xp": 42, "words": {}}, headers=HDR
        )
        self.assertEqual(resp.status, 200)
        resp = await self.client.get("/api/state", headers=HDR)
        data = await resp.json()
        self.assertEqual(data["state"]["xp"], 42)

        # 退出后访问被拦，错密码登录失败，对密码成功
        resp = await self.client.post("/api/auth/logout", json={}, headers=HDR)
        self.assertEqual(resp.status, 200)
        resp = await self.client.get("/api/auth/me", headers=HDR)
        self.assertEqual(resp.status, 401)
        resp = await self.client.post(
            "/api/auth/login",
            json={"username": "alice", "password": "wrong-pass-1"},
            headers=HDR,
        )
        self.assertEqual(resp.status, 401)

        # bob 是独立账号，看不到 alice 的进度
        resp = await self.register("bob", "bob-pass-123")
        self.assertEqual(resp.status, 201)
        resp = await self.client.get("/api/state", headers=HDR)
        data = await resp.json()
        self.assertIsNone(data["state"])
        await self.client.post("/api/auth/logout", json={}, headers=HDR)

        resp = await self.client.post(
            "/api/auth/login",
            json={"username": "alice", "password": "alice-pass-1"},
            headers=HDR,
        )
        self.assertEqual(resp.status, 200)
        resp = await self.client.get("/api/state", headers=HDR)
        data = await resp.json()
        self.assertEqual(data["state"]["xp"], 42)

    @unittest_run_loop
    async def test_change_password_and_csrf_header(self):
        resp = await self.register("carol", "carol-pass-1")
        self.assertEqual(resp.status, 201)

        # 缺少同源自定义请求头时拒绝（防 CSRF）
        resp = await self.client.post(
            "/api/auth/change-password",
            json={"current": "carol-pass-1", "new": "carol-pass-2"},
        )
        self.assertEqual(resp.status, 403)

        resp = await self.client.post(
            "/api/auth/change-password",
            json={"current": "not-the-pass", "new": "carol-pass-2"},
            headers=HDR,
        )
        self.assertEqual(resp.status, 401)
        resp = await self.client.post(
            "/api/auth/change-password",
            json={"current": "carol-pass-1", "new": "carol-pass-2"},
            headers=HDR,
        )
        self.assertEqual(resp.status, 200)
        await self.client.post("/api/auth/logout", json={}, headers=HDR)
        resp = await self.client.post(
            "/api/auth/login",
            json={"username": "carol", "password": "carol-pass-1"},
            headers=HDR,
        )
        self.assertEqual(resp.status, 401)
        resp = await self.client.post(
            "/api/auth/login",
            json={"username": "carol", "password": "carol-pass-2"},
            headers=HDR,
        )
        self.assertEqual(resp.status, 200)

    def test_passwords_are_hashed_in_db(self):
        auth.init_db()
        auth.create_user("dave", "dave-secret-1")
        conn = sqlite3.connect(auth.DB_PATH)
        (stored,) = conn.execute(
            "SELECT password_hash FROM users WHERE username = 'dave'"
        ).fetchone()
        self.assertTrue(stored.startswith("pbkdf2_sha256$"))
        self.assertNotIn("dave-secret-1", stored)


if __name__ == "__main__":
    unittest.main()
