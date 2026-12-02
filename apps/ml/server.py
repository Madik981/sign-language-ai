"""Qolym live inference. Only the WebSocket route is exposed through the web app."""
import asyncio
import base64
import io
import json
import os
import secrets
import time
from uuid import uuid4

from aiohttp import WSMsgType, web
import numpy as np
from PIL import Image, UnidentifiedImageError

from bukva_rgb import LetterRecognizer, MixedStream
from core import DATA, ROOT, SIGNS
from slovo96_model import Slovo96Recognizer
from vision import Tracker

VERSION = "qolym-rsl-128-v1"
DICTIONARIES = {"kk": "rsl-kk-128-v1", "ru": "rsl-ru-128-v1"}
LESSON_BINDING = {"user_id", "lesson_id", "version", "client_id", "step"}


def decode_frame(payload, max_size=1280):
    with Image.open(io.BytesIO(payload), formats=["JPEG"]) as image:
        if max(image.size) > max_size or min(image.size) < 16:
            raise ValueError("Invalid frame dimensions")
        return np.asarray(image.convert("RGB"))


class Session:
    def __init__(self, model, locale="kk", lesson=False):
        self.stream = MixedStream(model, LetterRecognizer())
        self.tracker = Tracker()
        self.locale = locale
        self.lesson = lesson
        self.last = None
        self.seen = float("-inf")
        self.started = time.monotonic()
        self.next_sign_sample = self.started
        self.committed = set()

    def frame(self, payload):
        rgb = decode_frame(payload, 480 if self.lesson else 1280)
        now = time.monotonic()
        points, hands = self.tracker.process(rgb)
        event = {"type": "frame", "hands": hands}
        # Track every frame; preserve the sign classifier's 12 Hz input cadence.
        if now < self.next_sign_sample:
            return event
        self.next_sign_sample = max(now, self.next_sign_sample + 1 / 12)
        label, _ = self.stream.update(rgb, points, now)
        if self.lesson:
            # A new lesson stream ends on its first stable recognition.
            return {"sign_id": label} if label else event
        if label:
            if label != self.last or now - self.seen > 1.2:
                sign = SIGNS[label]
                end = round((now - self.started) * 1000)
                start = self.stream.window[0][0] if self.stream.window else now
                text = sign["text_ru"] if self.locale == "ru" and sign["kind"] == "word" else sign["text"]
                token = dict(id=str(uuid4()), kind=sign["kind"], signId=label, text=text,
                             startMs=max(0, round((start-self.started)*1000)), endMs=end,
                             modelVersion=VERSION, dictionaryVersion=DICTIONARIES[self.locale])
                audio_dir = DATA / "audio"
                if self.locale == "ru":
                    audio_dir /= "ru"
                audio = audio_dir / (sign["file"] + ".wav")
                preview = DATA / "previews" / (sign["file"] + ".mp4")
                event = dict(type="token_committed", hands=hands, id=token["id"], token=token,
                             audio=base64.b64encode(audio.read_bytes()).decode() if audio.is_file() else None,
                             preview=preview.is_file())
                self.committed.add(label)
            self.last, self.seen = label, now
        return event


def create_app():
    app = web.Application(client_max_size=512*1024)
    model = Slovo96Recognizer.load(ROOT / "models/combined_bukva.npz")
    # Report readiness only after both recognition paths and landmark assets load.
    probe = Session(model)
    probe.tracker.close()
    tickets = {}
    results = {}
    active = 0
    active_lessons = 0

    async def health(request):
        return web.json_response(dict(version=VERSION, dictionary=DICTIONARIES["kk"],
                                      dictionaries=DICTIONARIES, signs=len(SIGNS)))

    async def lesson_request(request):
        if request.headers.get("Origin") or request.headers.get("X-Qolym-Internal") != "lesson":
            raise web.HTTPForbidden()
        try:
            data = await request.json()
        except ValueError:
            raise web.HTTPBadRequest() from None
        if (not isinstance(data, dict) or not LESSON_BINDING.issubset(data)
                or not all(isinstance(value, str) and 0 < len(value) <= 100 for value in data.values())):
            raise web.HTTPBadRequest()
        return data

    def issue_ticket(locale, binding=None):
        now = time.monotonic()
        for key in [k for k, (expiry, _, _) in tickets.items() if expiry <= now]:
            del tickets[key]
        if active >= 8 or len(tickets) >= 64 or (binding and active_lessons >= 4):
            raise web.HTTPServiceUnavailable()
        key = secrets.token_urlsafe(32)
        tickets[key] = (now + 30, locale, binding)
        return key

    async def lesson_ticket(request):
        binding = await lesson_request(request)
        if set(binding) != LESSON_BINDING:
            raise web.HTTPBadRequest()
        return web.json_response({"ticket": issue_ticket("kk", binding)},
                                 headers={"Cache-Control": "no-store"})

    async def lesson_result(request):
        binding = await lesson_request(request)
        key = binding.pop("ticket", None)
        saved = results.get(key)
        if not saved or saved[0] <= time.monotonic() or saved[1] != binding:
            raise web.HTTPNotFound()
        sign_id = saved[2]
        sign = SIGNS[sign_id]
        result = {"sign_id": sign_id, "labels": {
            "ru": sign.get("text_ru") or sign["text"], "kk": sign["text"],
        }}
        return web.json_response(result, headers={"Cache-Control": "no-store"})

    async def ticket(request):
        if request.headers.get("Origin") or request.headers.get("X-Qolym-Internal") != "session":
            raise web.HTTPForbidden()
        locale = request.query.get("output_locale", "kk")
        if locale not in DICTIONARIES:
            raise web.HTTPBadRequest()
        key = issue_ticket(locale)
        return web.json_response({"ticket": key, "model_version": VERSION, "output_locale": locale},
                                 headers={"Cache-Control": "no-store"})

    async def stream(request):
        nonlocal active, active_lessons
        ws = web.WebSocketResponse(max_msg_size=512*1024, receive_timeout=15, compress=False)
        await ws.prepare(request)
        session = None
        counted = False
        binding = None
        try:
            hello = await ws.receive_json(timeout=5)
            if not isinstance(hello, dict) or not isinstance(hello.get("ticket"), str):
                await ws.close(code=1008)
                return ws
            key = hello["ticket"]
            ticket_data = tickets.pop(key, None)
            if not ticket_data or ticket_data[0] <= time.monotonic() or active >= 8:
                await ws.close(code=1008)
                return ws
            _, locale, binding = ticket_data
            if binding and active_lessons >= 4:
                await ws.close(code=1013)
                return ws
            active += 1
            if binding:
                active_lessons += 1
            counted = True
            session = await asyncio.to_thread(Session, model, locale, binding is not None)
            await ws.send_json({"type": "ready"})
            async for msg in ws:
                if msg.type == WSMsgType.BINARY:
                    event = await asyncio.to_thread(session.frame, msg.data)
                    if binding and "sign_id" in event:
                        now = time.monotonic()
                        for expired in [k for k, (expiry, _, _) in results.items() if expiry <= now]:
                            del results[expired]
                        if len(results) >= 256:
                            del results[next(iter(results))]
                        results[key] = (now + 300, binding, event["sign_id"])
                        await ws.send_json({"type": "gesture_detected"})
                        break
                    await ws.send_json(event)
                elif msg.type == WSMsgType.TEXT and not binding:
                    command = json.loads(msg.data)
                    if (not isinstance(command, dict) or command.get("preview") not in session.committed):
                        raise ValueError("Unknown preview")
                    path = DATA / "previews" / (SIGNS[command["preview"]]["file"] + ".mp4")
                    if path.is_file():
                        await ws.send_bytes(path.read_bytes())
                    else:
                        await ws.send_json({"type": "preview_missing"})
                else:
                    break
        except (ValueError, TypeError, UnidentifiedImageError, Image.DecompressionBombError):
            await ws.close(code=1003)
        except (TimeoutError, ConnectionResetError):
            pass
        finally:
            if counted:
                active -= 1
                if binding:
                    active_lessons -= 1
            if session:
                session.tracker.close()
            await ws.close()
        return ws

    app.router.add_get("/health", health)
    app.router.add_post("/ticket", ticket)
    app.router.add_post("/lesson-ticket", lesson_ticket)
    app.router.add_post("/lesson-result", lesson_result)
    app.router.add_get("/stream", stream)
    return app


if __name__ == "__main__":
    web.run_app(create_app(), host="127.0.0.1", port=int(os.environ.get("ML_PORT", 8765)), access_log=None)
