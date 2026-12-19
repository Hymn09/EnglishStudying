#!/usr/bin/env python3
"""Verba 用户账号：注册 / 登录 / 会话 / 学习进度同步。

密码用 PBKDF2-HMAC-SHA256 加盐哈希，会话令牌只存 SHA-256 摘要，
数据库里不保存明文密码和原始令牌。

数据库二选一：
- 设置 DATABASE_URL（postgresql://…）时用云 Postgres（如 Neon 免费档），
  适合 Render 等文件系统不持久的免费云平台；
- 否则用本地 SQLite 文件，适合自有服务器 / 本机部署。

环境变量：
    DATABASE_URL          Postgres 连接串（优先于 VERBA_DB）
    VERBA_DB              SQLite 文件路径（默认 ./.verba.db）
    VERBA_ALLOW_REGISTER  设为 0 可关闭开放注册（建好账号后建议关闭）
    VERBA_SESSION_DAYS    登录会话有效天数（默认 30）
"""
import base64
import hashlib
import hmac
import os
import re
import secrets
import sqlite3
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("VERBA_DB", str(ROOT / ".verba.db")))
DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
USE_POSTGRES = DATABASE_URL.startswith(("postgres://", "postgresql://"))
ALLOW_REGISTER = os.environ.get("VERBA_ALLOW_REGISTER", "1") != "0"
SESSION_DAYS = max(1, int(os.environ.get("VERBA_SESSION_DAYS", "30")))
SESSION_COOKIE = "verba_session"

PBKDF2_ITERATIONS = 600_000
USERNAME_RE = re.compile(r"^[\w\u4e00-\u9fff.\-]{3,32}$", re.UNICODE)
MAX_STATE_BYTES = 4 * 1024 * 1024

# 用户名不存在时也跑一次同等耗时的校验，避免用响应时间枚举账号
_DUMMY_HASH = (
    "pbkdf2_sha256$600000$"
    "AAAAAAAAAAAAAAAAAAAAAA==$"
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
)


class _Conn:
    """统一 SQLite / Postgres 的最小接口：execute(sql, params) 用 ? 占位符，
    返回的行可用 row["列名"] 访问；with 块结束时提交并关闭连接。"""

    def __init__(self):
        if USE_POSTGRES:
            import psycopg
            from psycopg.rows import dict_row

            self._conn = psycopg.connect(
                DATABASE_URL, connect_timeout=15, row_factory=dict_row
            )
            self._pg = True
        else:
            DB_PATH.parent.mkdir(parents=True, exist_ok=True)
            self._conn = sqlite3.connect(DB_PATH, timeout=10)
            self._conn.row_factory = sqlite3.Row
            self._conn.execute("PRAGMA journal_mode=WAL")
            self._conn.execute("PRAGMA foreign_keys=ON")
            self._pg = False

    def execute(self, sql: str, params=()):
        if self._pg:
            return self._conn.execute(sql.replace("?", "%s"), params)
        return self._conn.execute(sql, params)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        try:
            if exc_type is None:
                self._conn.commit()
            else:
                self._conn.rollback()
        finally:
            self._conn.close()
        return False


def _connect() -> _Conn:
    return _Conn()


def _integrity_errors() -> tuple:
    errors = [sqlite3.IntegrityError]
    if USE_POSTGRES:
        import psycopg

        errors.append(psycopg.errors.UniqueViolation)
    return tuple(errors)


def init_db() -> None:
    id_type = "BIGSERIAL PRIMARY KEY" if USE_POSTGRES else "INTEGER PRIMARY KEY AUTOINCREMENT"
    ref_type = "BIGINT" if USE_POSTGRES else "INTEGER"
    statements = [
        f"""
        CREATE TABLE IF NOT EXISTS users (
            id {id_type},
            username TEXT NOT NULL,
            username_norm TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            created_at BIGINT NOT NULL
        )""",
        f"""
        CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY,
            user_id {ref_type} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            created_at BIGINT NOT NULL,
            expires_at BIGINT NOT NULL
        )""",
        "CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)",
        f"""
        CREATE TABLE IF NOT EXISTS user_state (
            user_id {ref_type} PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            state_json TEXT NOT NULL,
            updated_at BIGINT NOT NULL
        )""",
    ]
    with _connect() as conn:
        for stmt in statements:
            conn.execute(stmt)


def validate_credentials(username: str, password: str) -> str | None:
    """返回错误信息；合法时返回 None。"""
    if not USERNAME_RE.match(username or ""):
        return "用户名需为 3–32 位，可用中文、字母、数字和 _ . -"
    if not (8 <= len(password or "") <= 128):
        return "密码长度需为 8–128 位"
    return None


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS
    )
    return "pbkdf2_sha256${}${}${}".format(
        PBKDF2_ITERATIONS,
        base64.b64encode(salt).decode("ascii"),
        base64.b64encode(digest).decode("ascii"),
    )


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, iterations, salt_b64, digest_b64 = stored.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(digest_b64)
        actual = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt, int(iterations)
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(actual, expected)


def create_user(username: str, password: str) -> dict | None:
    """创建用户；用户名已被占用时返回 None。"""
    now = int(time.time())
    try:
        with _connect() as conn:
            cur = conn.execute(
                "INSERT INTO users (username, username_norm, password_hash, created_at)"
                " VALUES (?, ?, ?, ?) RETURNING id",
                (username, username.lower(), hash_password(password), now),
            )
            user_id = cur.fetchone()["id"]
    except _integrity_errors():
        return None
    return {"id": user_id, "username": username}


def authenticate(username: str, password: str) -> dict | None:
    with _connect() as conn:
        row = conn.execute(
            "SELECT id, username, password_hash FROM users WHERE username_norm = ?",
            ((username or "").lower(),),
        ).fetchone()
    stored = row["password_hash"] if row else _DUMMY_HASH
    if not verify_password(password or "", stored) or row is None:
        return None
    return {"id": row["id"], "username": row["username"]}


def change_password(user_id: int, current: str, new: str) -> bool:
    with _connect() as conn:
        row = conn.execute(
            "SELECT password_hash FROM users WHERE id = ?", (user_id,)
        ).fetchone()
        if row is None or not verify_password(current or "", row["password_hash"]):
            return False
        conn.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (hash_password(new), user_id),
        )
    return True


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_session(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    with _connect() as conn:
        conn.execute(
            "DELETE FROM sessions WHERE expires_at <= ?", (now,)
        )
        conn.execute(
            "INSERT INTO sessions (token_hash, user_id, created_at, expires_at)"
            " VALUES (?, ?, ?, ?)",
            (_token_hash(token), user_id, now, now + SESSION_DAYS * 86400),
        )
    return token


def user_for_token(token: str | None) -> dict | None:
    if not token:
        return None
    with _connect() as conn:
        row = conn.execute(
            "SELECT u.id, u.username FROM sessions s"
            " JOIN users u ON u.id = s.user_id"
            " WHERE s.token_hash = ? AND s.expires_at > ?",
            (_token_hash(token), int(time.time())),
        ).fetchone()
    return {"id": row["id"], "username": row["username"]} if row else None


def delete_session(token: str | None) -> None:
    if not token:
        return
    with _connect() as conn:
        conn.execute(
            "DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),)
        )


def delete_other_sessions(user_id: int, keep_token: str | None) -> None:
    """改密后让其他设备上的会话失效，只保留当前会话。"""
    with _connect() as conn:
        if keep_token:
            conn.execute(
                "DELETE FROM sessions WHERE user_id = ? AND token_hash != ?",
                (user_id, _token_hash(keep_token)),
            )
        else:
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))


def get_state(user_id: int) -> dict | None:
    with _connect() as conn:
        row = conn.execute(
            "SELECT state_json, updated_at FROM user_state WHERE user_id = ?",
            (user_id,),
        ).fetchone()
    if row is None:
        return None
    return {"state_json": row["state_json"], "updated_at": row["updated_at"]}


def put_state(user_id: int, state_json: str) -> int:
    now = int(time.time() * 1000)
    with _connect() as conn:
        conn.execute(
            "INSERT INTO user_state (user_id, state_json, updated_at) VALUES (?, ?, ?)"
            " ON CONFLICT(user_id) DO UPDATE SET"
            " state_json = excluded.state_json, updated_at = excluded.updated_at",
            (user_id, state_json, now),
        )
    return now
