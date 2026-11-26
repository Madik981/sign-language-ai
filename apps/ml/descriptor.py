import numpy as np


def describe(sequence):
    groups = [[], [], []]
    for start in (13, 34):
        hand = sequence[:, start:start + 21]
        visible = hand[:, :, 2].min(axis=1) > .5
        xy = hand[visible, :, :2]
        if len(xy):
            local = xy - xy[:, :1]
            scale = np.maximum(np.linalg.norm(local[:, [5, 9, 13, 17]], axis=-1).mean(axis=1), .04)
            local = np.clip(local / scale[:, None, None], -4, 4)
            # Preserve image-plane orientation: it can distinguish different signs.
            for target, values in zip(groups[:2], (xy, local)):
                target.extend(np.quantile(values, [.2, .5, .8], axis=0).ravel())
            # Temporal thirds retain movement direction, unlike a bag of frames.
            for part in np.array_split(xy[:, 0], 3):
                groups[2].extend(part.mean(axis=0) if len(part) else xy[:, 0].mean(axis=0))
        else:
            groups[0].extend(np.zeros(126))
            groups[1].extend(np.zeros(126))
            groups[2].extend(np.zeros(6))
        groups[2].append(visible.mean())
    return tuple(np.asarray(group, dtype=np.float32) for group in groups)
