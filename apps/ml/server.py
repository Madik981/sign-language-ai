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


class Session:
    def __init__(self, model, locale="kk"):
        self.stream = MixedStream(model, LetterRecognizer())
        self.tracker = Tracker()
        self.locale = locale
        self.last = None
        self.seen = float("-inf")
        self.started = time.monotonic()
        self.next_sign_sample = self.started
        self.committed = set()

    def frame(self, payload):
        with Image.open(io.BytesIO(payload), formats=["JPEG"]) as image:
            if max(image.size) > 1280 or min(image.size) < 16:
                raise ValueError("Invalid frame dimensions")
            rgb = np.asarray(image.convert("RGB"))
        now = time.monotonic()
        points, hands = self.tracker.process(rgb)
        event = {"type": "frame", "hands": hands}
        # Track every frame; preserve the sign classifier's 12 Hz input cadence.
        if now < self.next_sign_sample:
            return event
        self.next_sign_sample = max(now, self.next_sign_sample + 1 / 12)
        label, _ = self.stream.update(rgb, points, now)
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
    active = 0

    async def health(request):
        return web.json_response(dict(version=VERSION, dictionary=DICTIONARIES["kk"],
                                      dictionaries=DICTIONARIES, signs=len(SIGNS)))

    async def ticket(request):
        if request.headers.get("Origin") or request.headers.get("X-Qolym-Internal") != "session":
            raise web.HTTPForbidden()
        locale = request.query.get("output_locale", "kk")
        if locale not in DICTIONARIES:
            raise web.HTTPBadRequest()
        now = time.monotonic()
        for key in [k for k, (expiry, _) in tickets.items() if expiry <= now]:
            del tickets[key]
        if active >= 8 or len(tickets) >= 64:
            raise web.HTTPServiceUnavailable()
        key = secrets.token_urlsafe(32)
        tickets[key] = (now + 30, locale)
        return web.json_response({"ticket": key, "model_version": VERSION, "output_locale": locale},
                                 headers={"Cache-Control": "no-store"})

    async def stream(request):
        nonlocal active
        ws = web.WebSocketResponse(max_msg_size=512*1024, receive_timeout=15, compress=False)
        await ws.prepare(request)
        session = None
        counted = False
        try:
            hello = await ws.receive_json(timeout=5)
            if not isinstance(hello, dict) or not isinstance(hello.get("ticket"), str):
                await ws.close(code=1008)
                return ws
            ticket_data = tickets.pop(hello["ticket"], None)
            if not ticket_data or ticket_data[0] <= time.monotonic() or active >= 8:
                await ws.close(code=1008)
                return ws
            active += 1
            counted = True
            session = await asyncio.to_thread(Session, model, ticket_data[1])
            await ws.send_json({"type": "ready"})
            async for msg in ws:
                if msg.type == WSMsgType.BINARY:
                    event = await asyncio.to_thread(session.frame, msg.data)
                    await ws.send_json(event)
                elif msg.type == WSMsgType.TEXT:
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
            if session:
                session.tracker.close()
            await ws.close()
        return ws

    app.router.add_get("/health", health)
    app.router.add_post("/ticket", ticket)
    app.router.add_get("/stream", stream)
    return app


if __name__ == "__main__":
    web.run_app(create_app(), host="127.0.0.1", port=int(os.environ.get("ML_PORT", 8765)), access_log=None)
