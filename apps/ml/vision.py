import time

import numpy as np
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
from core import POINTS, ROOT

class Tracker:
    def __init__(self, *, detection_confidence=.5, shoulder_visibility=.5):
        model_dir = ROOT / "models"
        for name in ["hand_landmarker.task", "pose_landmarker.task"]:
            if not (model_dir / name).exists():
                raise FileNotFoundError("MediaPipe models are missing.")
        self.hand = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
            base_options=python.BaseOptions(model_asset_buffer=(model_dir / "hand_landmarker.task").read_bytes()),
            running_mode=vision.RunningMode.VIDEO, num_hands=2,
            min_hand_detection_confidence=detection_confidence,
            min_hand_presence_confidence=detection_confidence))
        try:
            self.pose = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
                base_options=python.BaseOptions(model_asset_buffer=(model_dir / "pose_landmarker.task").read_bytes()),
                running_mode=vision.RunningMode.VIDEO, num_poses=1,
                min_pose_detection_confidence=detection_confidence,
                min_pose_presence_confidence=detection_confidence))
        except Exception:
            self.hand.close()
            raise
        self.timestamp = 0
        self.shoulder_visibility = shoulder_visibility

    def process(self, rgb):
        self.timestamp = max(self.timestamp + 1, int(time.monotonic() * 1000))
        image = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
        hands = self.hand.detect_for_video(image, self.timestamp)
        poses = self.pose.detect_for_video(image, self.timestamp)
        result = np.zeros((POINTS, 3), dtype=np.float32)
        drawing = [[(p.x, p.y) for p in hand] for hand in hands.hand_landmarks]
        if not poses.pose_landmarks:
            return result, drawing
        pose = poses.pose_landmarks[0]
        if min(pose[11].visibility, pose[12].visibility) < self.shoulder_visibility:
            return result, drawing
        origin = np.array([(pose[11].x + pose[12].x) / 2, (pose[11].y + pose[12].y) / 2])
        aspect = rgb.shape[1] / rgb.shape[0]
        correction = np.array([aspect, 1])
        shoulder = (np.array([pose[11].x - pose[12].x, pose[11].y - pose[12].y]) * correction)
        scale = max(float(np.linalg.norm(shoulder)), .08)
        for i, point in enumerate(pose[:13]):
            if point.visibility > .5:
                result[i, :2] = (np.array([point.x, point.y]) - origin) * correction / scale
                result[i, 2] = 1
        occupied = set()
        for points, handedness in zip(hands.hand_landmarks, hands.handedness):
            side = 0 if handedness[0].category_name == "Left" else 1
            if side in occupied:
                continue
            occupied.add(side)
            for j, point in enumerate(points):
                i = 13 + side * 21 + j
                result[i, :2] = (np.array([point.x, point.y]) - origin) * correction / scale
                result[i, 2] = 1
        return result, drawing

    def close(self):
        self.hand.close()
        self.pose.close()

