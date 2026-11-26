import numpy as np

from slovo96_model import kernel, squared_distance

PAIR_LABELS = ("slovo_12", "slovo_17")
MINIMUM_DECISION = .05


def pair_features(frames):
    frames = np.asarray(frames, dtype=np.float32)
    face_visible = (frames[:, [0, 3, 6, 9, 10], 2] > .5).all(axis=1)
    if face_visible.sum() < 4:
        return None
    body = frames[:, :, :2]
    mouth = body[:, [9, 10]].mean(axis=1)
    eyes = body[:, 6] - body[:, 3]
    width = np.maximum(np.linalg.norm(eyes, axis=1), .08)
    horizontal = eyes / width[:, None]
    horizontal[horizontal[:, 0] < 0] *= -1
    vertical = np.column_stack((-horizontal[:, 1], horizontal[:, 0]))

    hands = []
    for offset in (13, 34):
        hand = frames[:, offset:offset + 21]
        seen = face_visible & (hand[:, :, 2] > .5).all(axis=1)
        if seen.sum() < 4:
            continue
        coordinates = hand[seen, :, :2]
        relative = (coordinates - mouth[seen, None]) / width[seen, None, None]
        x = np.einsum("fji,fi->fj", relative, horizontal[seen])
        y = np.einsum("fji,fi->fj", relative, vertical[seen])
        points = np.stack((x, y), axis=-1)
        distance = np.linalg.norm(points[:, 8], axis=1)
        hands.append((np.quantile(distance, .35), points, coordinates, seen, distance))
    if not hands:
        return None

    # Use the hand that approaches the mouth, even if both hands are visible.
    _, points, coordinates, seen, distance = min(hands, key=lambda hand: hand[0])
    near = distance <= max(1.1, float(np.quantile(distance, .65)))
    if near.sum() < 4:
        near[:] = True
    points[:, :, 0] *= np.sign(np.median(points[near, 5, 0])) or 1.

    palm = np.linalg.norm(coordinates[:, [5, 9, 13, 17]] - coordinates[:, :1], axis=-1)
    palm_scale = np.maximum(palm.mean(axis=1), .045)
    tips, joints = [4, 8, 12, 16, 20], [2, 5, 9, 13, 17]
    fingers = points[:, tips] - points[:, joints]
    stretches = np.linalg.norm(coordinates[:, tips] - coordinates[:, joints], axis=2) / palm_scale[:, None]
    direction = fingers / np.maximum(np.linalg.norm(fingers, axis=2)[:, :, None], .02)
    gap = np.linalg.norm(coordinates[:, 4] - coordinates[:, 8], axis=1) / palm_scale
    shape = np.column_stack((stretches, gap, direction[:, :2].reshape(-1, 4)))
    shape = np.quantile(shape[near], [.15, .5, .85], axis=0).ravel().clip(-3, 3)

    lip_width = np.linalg.norm(body[seen, 9] - body[seen, 10], axis=1) / width[seen]
    nose = (body[seen, 0] - mouth[seen]) / width[seen, None]
    mouth_height = -np.einsum("fi,fi->f", nose, vertical[seen])
    face = np.quantile(np.column_stack((lip_width, mouth_height))[near], [.15, .5, .85], axis=0).ravel()

    start, end = np.flatnonzero(near)[[0, -1]]
    trace = points[start:end + 1][:, [0, 8]].clip(-4, 4)
    change = trace[-1] - trace[0]
    travel = np.abs(np.diff(trace, axis=0)).sum(axis=0)
    low, high = np.quantile(trace, [.15, .85], axis=0)
    reversal = np.maximum(0, (travel - np.abs(change)) / np.maximum(travel, .05))
    motion = np.stack((change, high - low, reversal), axis=-1).ravel()
    return face, shape, motion


class PairHead:

    fields = ("center", "scale", "support", "bandwidth", "coefficients")

    def __init__(self, center, scale, support, bandwidth, coefficients):
        self.center, self.scale, self.support = center, scale, support
        self.bandwidth, self.coefficients = float(bandwidth), coefficients

    def score(self, static, motion):
        query = (np.concatenate((static, motion))[None, :] - self.center) / self.scale
        return float((kernel(squared_distance(query, self.support), self.bandwidth) @ self.coefficients)[0])


class SlovoPair:

    labels = PAIR_LABELS

    def __init__(self, face_head, shape_head):
        self.face_head = face_head
        self.shape_head = shape_head

    def predict(self, frames):
        features = pair_features(frames)
        if features is None:
            return None
        face, shape, motion = features
        first = self.face_head.score(face, motion)
        second = self.shape_head.score(shape, motion)
        if min(first, second) >= MINIMUM_DECISION:
            return PAIR_LABELS[1]
        if max(first, second) <= -MINIMUM_DECISION:
            return PAIR_LABELS[0]
        return None

    @classmethod
    def load(cls, state):
        return cls(*(PairHead(*(state[f"pair_{name}_{field}"] for field in PairHead.fields))
                     for name in ("face", "shape")))
