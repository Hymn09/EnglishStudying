#!/usr/bin/env python3
"""Verba 线上服务：静态站点 + 用户账号 + 云端神经语音代理。

每个用户用自己的用户名和密码注册登录，学习进度按账号保存在服务器
（SQLite），换设备登录同一账号即可继续。密码只存加盐哈希，见 auth.py。

语音用微软 Edge 神经网络语音（免 API Key，播音腔接近高考听力），
由本服务代理并缓存，浏览器端无需任何密钥。

用法：
    pip install -r requirements.txt
    python3 server.py --host 0.0.0.0 --port 8080
环境变量：
    VERBA_TTS_CACHE       磁盘缓存目录（默认 ./.tts-cache）
    DATABASE_URL          Postgres 连接串（云部署用，优先于 VERBA_DB）
    VERBA_DB              SQLite 数据库路径（默认 ./.verba.db，部署时请挂持久卷）
    VERBA_ALLOW_REGISTER  设为 0 关闭开放注册
    VERBA_COOKIE_SECURE   设为 1 强制会话 Cookie 只走 HTTPS
"""
import argparse
import asyncio
import hashlib
import json
import os
import time
from collections import deque
from pathlib import Path
from urllib.parse import quote

import edge_tts
from aiohttp import web

import auth

ROOT = Path(__file__).resolve().parent
CACHE_DIR = Path(os.environ.get("VERBA_TTS_CACHE", str(ROOT / ".tts-cache")))

# 与前端 core.js 的 CLOUD_VOICES 保持一致（id, 展示名）
VOICES = [
    ("en-US-AriaNeural", "美音女声 · Aria"),
    ("en-US-GuyNeural", "美音男声 · Guy"),
    ("en-US-JennyNeural", "美音女声 · Jenny"),
    ("en-US-AndrewNeural", "美音男声 · Andrew"),
    ("en-GB-HollieNeural", "英音女声 · Hollie"),
    ("en-GB-OliverNeural", "英音男声 · Oliver"),
]
VOICE_IDS = {v[0] for v in VOICES}
MAX_TEXT = 3000          # 单次朗读字符上限
MAX_CONCURRENCY = 4      # 同时合成的请求数
MEM_LIMIT = 64           # 内存缓存条数（约 8~12 MB）
RATE_LIMIT = 90          # 每 IP 每分钟最多合成次数
RATE_WINDOW = 60.0

SEM = asyncio.Semaphore(MAX_CONCURRENCY)
MEM: dict[str, bytes] = {}
INFLIGHT: dict[str, asyncio.Task] = {}
HITS: dict[str, deque] = {}
AUTH_HITS: dict[str, deque] = {}
AUTH_RATE_LIMIT = 30        # 每 IP 每 5 分钟最多尝试登录/注册次数
AUTH_RATE_WINDOW = 300.0
# 未登录也能访问的路径；其余页面跳登录页，API 返回 401
PUBLIC_PATHS = {"/login", "/healthz", "/api/auth/login", "/api/auth/register"}
USER_KEY = web.RequestKey("user", dict)
BLOCKED_PATHS = {
    "/server.py", "/auth.py", "/requirements.txt", "/Dockerfile",
    "/README.md", "/login.html",
}


def _key(voice: str, rate: int, text: str) -> str:
    return hashlib.sha1(f"{voice}|{rate}|{text}".encode("utf-8")).hexdigest()


def _remember(key: str, data: bytes) -> None:
    MEM[key] = data
    while len(MEM) > MEM_LIMIT:
        MEM.pop(next(iter(MEM)))


async def _do_synth(voice: str, rate: int, text: str, fp: Path) -> bytes:
    async with SEM:
        if fp.exists():
            return fp.read_bytes()
        last_err = None
        data = b""
        for attempt in range(3):  # Edge 接口偶发断连，重试几次
            try:
                comm = edge_tts.Communicate(text, voice, rate=f"{rate:+d}%", max_retries=2)
                buf = bytearray()
                async for chunk in comm.stream():
                    if chunk.get("type") == "audio":
                        buf.extend(chunk["data"])
                if not buf:
                    raise RuntimeError("empty audio")
                data = bytes(buf)
                last_err = None
                break
            except Exception as e:  # noqa: BLE001
                last_err = e
                await asyncio.sleep(0.4 * (attempt + 1))
        if last_err is not None:
            raise last_err
        try:
            CACHE_DIR.mkdir(parents=True, exist_ok=True)
            tmp = fp.with_suffix(".tmp")
            tmp.write_bytes(data)
            tmp.replace(fp)
        except OSError:
            pass  # 磁盘不可写时仅用内存缓存
        return data


async def synth(voice: str, rate: int, text: str) -> bytes:
    key = _key(voice, rate, text)
    if key in MEM:
        MEM[key] = MEM.pop(key)  # LRU
        return MEM[key]
    fp = CACHE_DIR / (key + ".mp3")
    task = INFLIGHT.get(key)
    if task is None:
        task = asyncio.create_task(_do_synth(voice, rate, text, fp))
        INFLIGHT[key] = task
    try:
        data = await asyncio.shield(task)
    finally:
        if INFLIGHT.get(key) is task and task.done():
            INFLIGHT.pop(key, None)
    _remember(key, data)
    return data


def _client_ip(request: web.Request) -> str:
    fwd = request.headers.get("X-Forwarded-For", "")
    return (fwd.split(",")[0].strip() if fwd else request.remote) or "?"


def _rate_ok(ip: str, hits=None, limit=RATE_LIMIT, window=RATE_WINDOW) -> bool:
    hits = HITS if hits is None else hits
    now = time.monotonic()
    q = hits.setdefault(ip, deque())
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= limit:
        return False
    q.append(now)
    if len(hits) > 4096:  # 防止字典无限增长
        for k in list(hits)[:512]:
            hits.pop(k, None)
    return True


def _current_user(request: web.Request):
    return auth.user_for_token(request.cookies.get(auth.SESSION_COOKIE))


@web.middleware
async def guard(request: web.Request, handler):
    p = request.path
    # 不暴露服务端源码、依赖清单、数据库与缓存目录
    if (
        any(seg.startswith(".") for seg in p.split("/") if seg)
        or p in BLOCKED_PATHS
        or p.startswith("/tools/")
        or p.startswith("/tests/")
    ):
        raise web.HTTPNotFound()
    if p not in PUBLIC_PATHS:
        user = _current_user(request)
        if user is None:
            if p.startswith("/api/"):
                return web.json_response(
                    {"error": "请先登录"}, status=401
                )
            nxt = quote(p + (("?" + request.query_string) if request.query_string else ""), safe="")
            raise web.HTTPFound(f"/login?next={nxt}")
        request[USER_KEY] = user
    resp = await handler(request)
    if p.startswith("/api/") or p == "/healthz":
        resp.headers.setdefault("Cache-Control", "no-store")
    elif p in ("/", "/login") or p.endswith(".html"):
        resp.headers.setdefault("Cache-Control", "no-cache")
    else:
        # 登录后才能拿到的资源也不能进共享缓存
        resp.headers.setdefault("Cache-Control", "private, max-age=86400")
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    return resp


async def index(request: web.Request):
    return web.FileResponse(ROOT / "index.html")


async def login_page(request: web.Request):
    return web.FileResponse(ROOT / "login.html")


async def healthz(request: web.Request):
    return web.json_response({"ok": True})


def _cookie_secure(request: web.Request) -> bool:
    if os.environ.get("VERBA_COOKIE_SECURE") == "1":
        return True
    return request.secure or request.headers.get("X-Forwarded-Proto") == "https"


def _session_response(request: web.Request, user: dict, status: int = 200):
    resp = web.json_response(
        {"ok": True, "username": user["username"]}, status=status
    )
    resp.set_cookie(
        auth.SESSION_COOKIE,
        auth.create_session(user["id"]),
        max_age=auth.SESSION_DAYS * 86400,
        path="/",
        httponly=True,
        samesite="Lax",
        secure=_cookie_secure(request),
    )
    return resp


async def _auth_body(request: web.Request):
    """校验同源自定义请求头（防 CSRF）并解析 JSON；失败返回 (None, 响应)。"""
    if request.headers.get("X-Verba-Auth") != "1":
        return None, web.json_response({"error": "请求不合法"}, status=403)
    try:
        body = await request.json()
    except Exception:
        return None, web.json_response({"error": "请求格式不正确"}, status=400)
    if not isinstance(body, dict):
        return None, web.json_response({"error": "请求格式不正确"}, status=400)
    return body, None


def _auth_rate_limited(request: web.Request) -> bool:
    return not _rate_ok(
        _client_ip(request), AUTH_HITS, AUTH_RATE_LIMIT, AUTH_RATE_WINDOW
    )


async def register(request: web.Request):
    if not auth.ALLOW_REGISTER:
        return web.json_response({"error": "注册已关闭，请联系管理员"}, status=403)
    if _auth_rate_limited(request):
        return web.json_response({"error": "尝试太频繁，请稍后再试"}, status=429)
    body, err = await _auth_body(request)
    if err:
        return err
    username = str(body.get("username") or "").strip()
    password = str(body.get("password") or "")
    problem = auth.validate_credentials(username, password)
    if problem:
        return web.json_response({"error": problem}, status=400)
    # 哈希是 CPU 密集操作，放线程池避免阻塞事件循环
    user = await asyncio.to_thread(auth.create_user, username, password)
    if user is None:
        return web.json_response({"error": "这个用户名已被占用"}, status=409)
    return _session_response(request, user, status=201)


async def login(request: web.Request):
    if _auth_rate_limited(request):
        return web.json_response({"error": "尝试太频繁，请稍后再试"}, status=429)
    body, err = await _auth_body(request)
    if err:
        return err
    username = str(body.get("username") or "").strip()
    password = str(body.get("password") or "")
    user = await asyncio.to_thread(auth.authenticate, username, password)
    if user is None:
        return web.json_response({"error": "用户名或密码不正确"}, status=401)
    return _session_response(request, user)


async def logout(request: web.Request):
    body, err = await _auth_body(request)
    if err:
        return err
    auth.delete_session(request.cookies.get(auth.SESSION_COOKIE))
    resp = web.json_response({"ok": True})
    resp.del_cookie(auth.SESSION_COOKIE, path="/")
    return resp


async def me(request: web.Request):
    return web.json_response({"username": request[USER_KEY]["username"]})


async def change_password(request: web.Request):
    body, err = await _auth_body(request)
    if err:
        return err
    current = str(body.get("current") or "")
    new = str(body.get("new") or "")
    if not (8 <= len(new) <= 128):
        return web.json_response({"error": "新密码长度需为 8–128 位"}, status=400)
    ok = await asyncio.to_thread(
        auth.change_password, request[USER_KEY]["id"], current, new
    )
    if not ok:
        return web.json_response({"error": "当前密码不正确"}, status=401)
    auth.delete_other_sessions(
        request[USER_KEY]["id"], request.cookies.get(auth.SESSION_COOKIE)
    )
    return web.json_response({"ok": True})


async def get_state(request: web.Request):
    saved = auth.get_state(request[USER_KEY]["id"])
    if saved is None:
        return web.json_response({"state": None, "updated_at": 0})
    return web.json_response(
        {"state": json.loads(saved["state_json"]), "updated_at": saved["updated_at"]}
    )


async def put_state(request: web.Request):
    if request.headers.get("X-Verba-Auth") != "1":
        return web.json_response({"error": "请求不合法"}, status=403)
    raw = await request.read()
    if len(raw) > auth.MAX_STATE_BYTES:
        return web.json_response({"error": "进度数据太大"}, status=413)
    try:
        state = json.loads(raw)
    except Exception:
        return web.json_response({"error": "请求格式不正确"}, status=400)
    if not isinstance(state, dict):
        return web.json_response({"error": "请求格式不正确"}, status=400)
    updated_at = auth.put_state(
        request[USER_KEY]["id"], json.dumps(state, ensure_ascii=False)
    )
    return web.json_response({"ok": True, "updated_at": updated_at})


async def ping(request: web.Request):
    return web.json_response(
        {"ok": True, "engine": "edge-tts", "voices": [[i, n] for i, n in VOICES]}
    )


async def tts(request: web.Request):
    if request.method == "POST":
        try:
            body = await request.json()
        except Exception:
            return web.json_response({"error": "bad json"}, status=400)
        if not isinstance(body, dict):
            return web.json_response({"error": "bad json"}, status=400)
        text = str(body.get("text") or "").strip()
        voice = str(body.get("voice") or VOICES[0][0])
        try:
            rate = int(body.get("rate") or 0)
        except (TypeError, ValueError):
            rate = 0
    else:
        text = (request.query.get("text") or "").strip()
        voice = request.query.get("voice") or VOICES[0][0]
        try:
            rate = int(request.query.get("rate") or 0)
        except ValueError:
            rate = 0

    if not text:
        return web.json_response({"error": "empty text"}, status=400)
    if len(text) > MAX_TEXT:
        return web.json_response({"error": "text too long", "max": MAX_TEXT}, status=413)
    if voice not in VOICE_IDS:
        voice = VOICES[0][0]
    rate = max(-40, min(40, rate))

    if not _rate_ok(_client_ip(request)):
        return web.json_response({"error": "rate limited"}, status=429)

    try:
        data = await synth(voice, rate, text)
    except Exception as e:  # 上游网络/接口异常
        return web.json_response({"error": "synth failed", "detail": str(e)[:160]}, status=502)

    resp = web.Response(body=data, content_type="audio/mpeg")
    resp.headers["Cache-Control"] = "public, max-age=604800"
    resp.headers["X-TTS-Voice"] = voice
    return resp


def build_app() -> web.Application:
    auth.init_db()
    app = web.Application(
        middlewares=[guard], client_max_size=auth.MAX_STATE_BYTES + 64 * 1024
    )
    app.router.add_get("/healthz", healthz)
    app.router.add_get("/login", login_page)
    app.router.add_post("/api/auth/register", register)
    app.router.add_post("/api/auth/login", login)
    app.router.add_post("/api/auth/logout", logout)
    app.router.add_get("/api/auth/me", me)
    app.router.add_post("/api/auth/change-password", change_password)
    app.router.add_get("/api/state", get_state)
    app.router.add_put("/api/state", put_state)
    app.router.add_get("/api/tts/ping", ping)
    app.router.add_route("*", "/api/tts", tts)
    app.router.add_get("/", index)
    app.router.add_static("/", ROOT, show_index=False)  # 站点资源（不会覆盖上面已注册的 /api 与 /）
    return app


def main():
    ap = argparse.ArgumentParser(description="Verba 线上服务（用户账号 + 静态站点 + 云端神经语音）")
    ap.add_argument("--host", default="0.0.0.0")
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8080")))
    args = ap.parse_args()
    print(f"Verba 服务启动：http://{args.host}:{args.port}/  （用户数据库 {"Postgres" if auth.USE_POSTGRES else auth.DB_PATH}，开放注册 {'开' if auth.ALLOW_REGISTER else '关'}，语音 {len(VOICES)} 个音色）", flush=True)
    web.run_app(build_app(), host=args.host, port=args.port, print=None)


if __name__ == "__main__":
    main()
