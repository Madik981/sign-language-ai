import json
from pathlib import Path
import time

import numpy as np

ROOT = Path(__file__).resolve().parent
DATA = ROOT.parents[1] / "data/recognition"
SIGNS = json.loads((DATA / "signs.json").read_text(encoding="utf8"))
BUKVA_IDS = {key for key, sign in SIGNS.items() if sign["kind"] == "letter"}
POINTS = 55
FRAMES = 24


def resample(sequence, count=FRAMES):
    values = np.asarray(sequence, dtype=np.float32)
    if values.ndim != 3 or values.shape[1:] != (POINTS, 3) or len(values) < 4:
        raise ValueError("Кемінде 4 кадр және дұрыс координаталар қажет.")
    if not np.isfinite(values).all():
        raise ValueError("Координаталарда жарамсыз мән бар.")
    active = np.flatnonzero((values[:, 13:, 2] > .5).any(axis=1))
    if len(active) >= 4:
        values = values[active[0]:active[-1]+1]
    # Nearest-frame sampling preserves visibility masks and finger configurations.
    return values[np.rint(np.linspace(0, len(values) - 1, count)).astype(int)]


class SubtitleGate:
    def __init__(self, hold_seconds=.75):
        self.last = None
        self.count = 0
        self.text = ""
        self.hold_seconds = hold_seconds
        self.confirmed_at = float('-inf')

    def update(self, label, now=None):
        now = time.monotonic() if now is None else now
        self.count = self.count + 1 if label and label == self.last else 1
        self.last = label
        if label and self.count >= 2:
            self.text = label
            self.confirmed_at = now
        elif now - self.confirmed_at > self.hold_seconds:
            self.text = ""
        return self.text
