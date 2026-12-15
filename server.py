#!/usr/bin/env python3
"""Verba 线上服务：静态站点 + 云端神经语音代理。

语音用微软 Edge 神经网络语音（免 API Key，播音腔接近高考听力），
由本服务代理并缓存，浏览器端无需任何密钥。

用法：
    pip install -r requirements.txt
    python3 server.py --host 0.0.0.0 --port 8080
环境变量：
    VERBA_TTS_CACHE  磁盘缓存目录（默认 ./.tts-cache）
"""
import argparse
import asyncio
import hashlib
import os
import time
from collections import deque
from pathlib import Path

import edge_tts
from aiohttp import web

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


def _rate_ok(ip: str) -> bool:
    now = time.monotonic()
    q = HITS.setdefault(ip, deque())
    while q and now - q[0] > RATE_WINDOW:
        q.popleft()
    if len(q) >= RATE_LIMIT:
        return False
    q.append(now)
    if len(HITS) > 4096:  # 防止字典无限增长
        for k in list(HITS)[:512]:
            HITS.pop(k, None)
    return True


@web.middleware
async def guard(request: web.Request, handler):
    p = request.path
    # 不暴露服务端源码、依赖清单与缓存目录
    if any(seg.startswith(".") for seg in p.split("/") if seg) or p in ("/server.py", "/requirements.txt", "/Dockerfile"):
        raise web.HTTPNotFound()
    resp = await handler(request)
    if p.startswith("/api/"):
        resp.headers.setdefault("Cache-Control", "no-store")
    elif p == "/" or p.endswith(".html"):
        resp.headers.setdefault("Cache-Control", "no-cache")
    else:
        resp.headers.setdefault("Cache-Control", "public, max-age=86400")
    return resp


async def index(request: web.Request):
    return web.FileResponse(ROOT / "index.html")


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
    app = web.Application(middlewares=[guard], client_max_size=64 * 1024)
    app.router.add_get("/api/tts/ping", ping)
    app.router.add_route("*", "/api/tts", tts)
    app.router.add_get("/", index)
    app.router.add_static("/", ROOT, show_index=False)  # 站点资源（不会覆盖上面已注册的 /api 与 /）
    return app


def main():
    ap = argparse.ArgumentParser(description="Verba 线上服务（静态站点 + 云端神经语音）")
    ap.add_argument("--host", default="0.0.0.0")
    ap.add_argument("--port", type=int, default=8080)
    args = ap.parse_args()
    print(f"Verba 服务启动：http://{args.host}:{args.port}/  （语音：Edge 神经网络语音，{len(VOICES)} 个音色，磁盘缓存 {CACHE_DIR}）", flush=True)
    web.run_app(build_app(), host=args.host, port=args.port, print=None)


if __name__ == "__main__":
    main()
