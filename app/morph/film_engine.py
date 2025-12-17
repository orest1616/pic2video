from __future__ import annotations

from typing import List, Optional

import cv2
import numpy as np

from .base import MorphEngine
from app.core.config import settings


class FilmInterpolationEngine(MorphEngine):
    """Frame interpolation using TensorFlow Hub FILM model.

    This engine is wired as the implementation for the `rife` method, since both
    solve the same problem (high-quality in-between frames). It requires
    `tensorflow` and `tensorflow_hub` to be installed and the model to be
    downloadable from TF Hub (or present in cache).
    """

    def __init__(self, model_handle: Optional[str] = None) -> None:
        self.model_handle = model_handle or settings.film_model_handle
        self._model = None  # lazy-loaded TF Hub module

    def _ensure_model(self):
        if self._model is not None:
            return
        try:
            import tensorflow as tf  # noqa: F401
            import tensorflow_hub as hub
        except ImportError as e:  # pragma: no cover - env dependent
            raise RuntimeError(
                "TensorFlow and tensorflow_hub are required for FILM engine. "
                "Install with: pip install 'pic2video-morph-service[film]' or "
                "pip install tensorflow-cpu tensorflow-hub"
            ) from e
        try:
            # hub.load caches under ~/.cache by default; can be controlled via TFHUB_CACHE_DIR
            self._model = hub.load(self.model_handle)
        except (OSError, ValueError, ConnectionError) as e:  # pragma: no cover - requires network/cache
            raise RuntimeError(
                f"Failed to load FILM model from TF Hub: {self.model_handle}. "
                "Ensure network access or pre-cache the model. "
                f"Error: {type(e).__name__}: {e}"
            ) from e

    def morph_pair(self, img_a: np.ndarray, img_b: np.ndarray, frames: int) -> List[np.ndarray]:
        self._ensure_model()

        import tensorflow as tf

        h, w = img_a.shape[:2]
        if img_b.shape[:2] != (h, w):
            img_b = cv2.resize(img_b, (w, h), interpolation=cv2.INTER_LINEAR)

        # Convert to RGB float32 in [0, 1]
        a_rgb = cv2.cvtColor(img_a, cv2.COLOR_BGR2RGB)
        b_rgb = cv2.cvtColor(img_b, cv2.COLOR_BGR2RGB)
        a_tf = tf.convert_to_tensor(a_rgb, dtype=tf.float32) / 255.0
        b_tf = tf.convert_to_tensor(b_rgb, dtype=tf.float32) / 255.0
        # Add batch dim
        a_tf = a_tf[None, ...]
        b_tf = b_tf[None, ...]

        outputs: List[np.ndarray] = []
        for i in range(frames):
            t = (i + 1) / (frames + 1)
            # Some FILM modules accept dict inputs; time as [1] tensor
            inputs = {"x0": a_tf, "x1": b_tf, "time": tf.convert_to_tensor([t], dtype=tf.float32)}
            pred = self._model(inputs, training=False)
            # Handle possible dict output
            if isinstance(pred, dict):
                # Common key names in FILM examples
                img = pred.get("image") or pred.get("output") or list(pred.values())[0]
            else:
                img = pred

            # Remove batch and convert back to uint8 BGR
            img = tf.clip_by_value(img[0], 0.0, 1.0)
            img_np = (img.numpy() * 255.0 + 0.5).astype(np.uint8)
            img_bgr = cv2.cvtColor(img_np, cv2.COLOR_RGB2BGR)
            outputs.append(img_bgr)

        return outputs

