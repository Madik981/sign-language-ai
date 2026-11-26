from collections import deque

import numpy as np

from core import POINTS, SIGNS, SubtitleGate, resample
from descriptor import describe

BACKGROUND = "__background__"
MODEL_VERSION = 1


def gesture_features(frames):
    """Keep absolute hand position, hand shape, and the order of movements."""
    frames = np.asarray(frames, dtype=np.float32)
    if frames.ndim != 3 or frames.shape[1:] != (POINTS, 3) or len(frames) < 4:
        return None
    active = (frames[:, 13:, 2] > .5).any(axis=1)
    if active.sum() < 4:
        return None
    start, end = np.flatnonzero(active)[[0, -1]]
    if active[start:end + 1].mean() < .38:
        return None
    seq = resample(frames)
    hands = [seq[:, n:n + 21].copy() for n in (13, 34)]
    visible = [(hand[:, :, 2] > .5).all(axis=1) for hand in hands]
    # Align one-handed signs by the hand that performed them.
    if visible[0].mean() > visible[1].mean() + .3:
        seq[:, 13:34], seq[:, 34:] = hands[1], hands[0]
        seq[:, :, 0] *= -1
        hands = [seq[:, n:n + 21] for n in (13, 34)]
        visible.reverse()
    position, shape, rough_motion = describe(seq)
    blocks = []
    landmarks = [0, 4, 8, 12, 16, 20]
    time = np.linspace(0, len(seq) - 1, 5)
    for hand, seen in zip(hands, visible):
        if seen.sum() < 2:
            blocks.append(np.zeros(75, dtype=np.float32))
            continue
        xy = hand[seen, :, :2].clip(-4, 4)
        wrist = xy[:, 0]
        palm = (xy[:, 9] - wrist)
        scale = np.maximum(np.linalg.norm(xy[:, [5, 9, 13, 17]] - wrist[:, None],
                                          axis=-1).mean(axis=1), .045)
        fingers = ((xy[:, landmarks[1:]] - wrist[:, None]) / scale[:, None, None]).clip(-4, 4)
        stream = np.column_stack((wrist, palm / scale[:, None], fingers.reshape(len(xy), 10)))
        observed = np.flatnonzero(seen)
        interpolated = np.column_stack([np.interp(time, observed, feature) for feature in stream.T])
        coverage = np.interp(time, np.arange(len(seq)), seen.astype(np.float32))
        blocks.append(np.column_stack((interpolated, coverage)).ravel())
    return np.concatenate((position.clip(-4, 4), shape, rough_motion.clip(-4, 4), *blocks)).astype(np.float32)


def squared_distance(left, right):
    return np.maximum((left * left).sum(axis=1)[:, None] + (right * right).sum(axis=1)
                      - 2 * (left @ right.T), 0.)


def kernel(distances, bandwidth):
    return .6 * np.exp(-distances / bandwidth) + .4 * np.exp(-distances / (.28 * bandwidth))


class Slovo96Recognizer:

    def __init__(self, classes, support, labels, center, scale, bandwidth, alpha,
                 coefficients, minimum_score, minimum_margin, pair_refiner=None):
        self.classes, self.support, self.support_labels = classes, support, labels
        self.center, self.scale, self.bandwidth = center, scale, float(bandwidth)
        self.alpha, self.coefficients = float(alpha), coefficients
        self.minimum_score, self.minimum_margin = float(minimum_score), float(minimum_margin)
        self.counts = {label: int((labels == label).sum()) for label in classes if label != BACKGROUND}
        self.pair_refiner = pair_refiner

    def class_scores(self, features):
        values = (np.atleast_2d(features) - self.center) / self.scale
        return kernel(squared_distance(values, self.support), self.bandwidth) @ self.coefficients

    def predict(self, frames):
        features = gesture_features(frames)
        if features is None:
            return None, None
        scores = self.class_scores(features)[0]
        order = np.argsort(scores)
        best, second = order[-1], order[-2]
        label = str(self.classes[best])
        strength = float(scores[best])
        if label == BACKGROUND or strength < self.minimum_score:
            return None, strength
        refine = self.pair_refiner is not None and label in self.pair_refiner.labels
        if refine and self.classes[second] in self.pair_refiner.labels:
            # The pair model resolves the margin between its own two signs.
            second = order[-3]
        if strength - scores[second] < self.minimum_margin:
            return None, strength
        if refine:
            label = self.pair_refiner.predict(frames)
        return label, strength

    def predict_window(self, frames):
        return self.predict(frames)

    @classmethod
    def load(cls, path):
        with np.load(path, allow_pickle=False) as state:
            if int(state["version"]) != MODEL_VERSION:
                raise ValueError("Unsupported SLOVO model version.")
            fields = ("classes", "support", "support_labels", "center", "scale", "bandwidth",
                      "alpha", "coefficients", "minimum_score", "minimum_margin")
            model = cls(*(state[field] for field in fields))
            if "pair_face_center" in state:
                from slovo_pair import SlovoPair

                model.pair_refiner = SlovoPair.load(state)
        if set(model.classes) != set(SIGNS) | {BACKGROUND}:
            raise ValueError("SLOVO model vocabulary does not match the configured signs.")
        return model


class Slovo96Stream:
    """Use one recognition window and subtitle gate for camera and offline replay."""
    def __init__(self, recognizer):
        self.recognizer = recognizer
        self.window = deque()
        self.gate = SubtitleGate()
        self.last_hand = float("-inf")
        self.last_check = float("-inf")

    def update(self, frame, now, refine=None):
        self.window.append((now, frame))
        while len(self.window) and now - self.window[0][0] > 2.5:
            self.window.popleft()
        if not (frame[13:, 2] > .5).any():
            if now - self.last_hand > .40:
                self.window.clear()
            return self.gate.update(None, now), False
        self.last_hand = now
        if len(self.window) < 8 or now - self.last_check < .23:
            return self.gate.text, bool(self.gate.last)
        self.last_check = now
        label, _ = self.recognizer.predict_window([value for _, value in self.window])
        if label is not None and refine is not None:
            label = refine(label)
        return self.gate.update(label, now), label is not None
