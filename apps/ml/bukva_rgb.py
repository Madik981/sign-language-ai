from collections import deque

import cv2
import numpy as np

from core import BUKVA_IDS, ROOT, SubtitleGate
from slovo96_model import BACKGROUND, Slovo96Stream

ENCODER = ROOT / "models/bukva_encoder.onnx"
HEAD = ROOT / "models/bukva_letters.npz"
MEAN = np.array([123.675, 116.28, 103.53], dtype=np.float32)
STD = np.array([58.395, 57.12, 57.375], dtype=np.float32)


def rgb_tensor(rgb):
    h, w = rgb.shape[:2]
    ratio = 224 / max(h, w)
    w, h = max(1, round(w * ratio)), max(1, round(h * ratio))
    image = np.full((224, 224, 3), 114, dtype=np.uint8)
    x, y = (224-w)//2, (224-h)//2
    image[y:y+h, x:x+w] = cv2.resize(rgb, (w, h))
    return ((image - MEAN) / STD).transpose(2, 0, 1)


class Encoder:
    def __init__(self):
        self.net = cv2.dnn.readNetFromONNX(np.frombuffer(ENCODER.read_bytes(), np.uint8))

    def encode(self, tensors):
        self.net.setInput(np.stack(tensors)[None])
        prob, embedding = self.net.forward(["output", "onnx_node!/cls_head/Flatten"])
        return prob[0], embedding.mean(axis=0)


class LetterRecognizer:

    def __init__(self):
        self.encoder = Encoder()
        with np.load(HEAD, allow_pickle=False) as model:
            self.classes = model["classes"]
            self.mean = model["mean"]
            self.weights = model["weights"]
            self.bias = model["bias"]
            self.threshold = float(model["threshold"])
        if set(self.classes) != BUKVA_IDS | {BACKGROUND}:
            raise ValueError("Incomplete alphabet model")

    def classify(self, embedding):
        scores = (embedding - self.mean) @ self.weights + self.bias
        i = int(scores.argmax())
        return None if self.classes[i] == BACKGROUND or scores[i] < self.threshold else str(self.classes[i])


class LetterStream:

    def __init__(self, recognizer):
        self.recognizer = recognizer
        self.window = deque(maxlen=16)
        self.last_check = float("-inf")
        self.gate = SubtitleGate()

    def window_embedding(self):
        sample = [self.window[i] for i in np.linspace(0, len(self.window)-1, 8).round().astype(int)]
        return self.recognizer.encoder.encode(sample)[1]


class MixedStream(Slovo96Stream):
    def __init__(self, recognizer, alphabet):
        super().__init__(recognizer)
        self.letters = LetterStream(alphabet)

    def update(self, rgb, points, now):
        if (points[13:, 2] > .5).any():
            self.letters.window.append(rgb_tensor(rgb))
        else:
            self.letters.window.clear()

        def refine(label):
            if label in BUKVA_IDS and len(self.letters.window) >= 6:
                return self.letters.recognizer.classify(self.letters.window_embedding())
            return label

        return super().update(points, now, refine)
