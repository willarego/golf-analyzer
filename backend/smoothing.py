"""
Non-causal trajectory smoothing.

Because the swing video is fully recorded before analysis, we can smooth each
landmark's path using BOTH past and future frames (a centered window). This is
the crucial advantage over live tracking: a centered Savitzky-Golay filter has
zero phase lag AND removes jitter, while preserving sharp peaks (essential so the
club-through-impact frame is not flattened).

Pipeline per coordinate channel:
  1. Mark low-confidence / missing samples as NaN.
  2. Linearly interpolate interior gaps; hold endpoints.
  3. Savitzky-Golay smooth (centered, peak-preserving).
"""

import numpy as np
from scipy.signal import savgol_filter


def _interpolate_nans(arr):
    """Linear-interpolate interior NaNs; clamp leading/trailing NaNs to nearest."""
    arr = arr.astype(float).copy()
    n = len(arr)
    idx = np.arange(n)
    good = ~np.isnan(arr)
    if good.sum() == 0:
        return arr  # all missing — leave as NaN, caller decides
    if good.sum() == 1:
        arr[:] = arr[good][0]
        return arr
    arr[~good] = np.interp(idx[~good], idx[good], arr[good])
    return arr


def smooth_channel(values, window, polyorder=2):
    """
    values: 1-D array-like with np.nan for missing samples.
    window: odd int, centered Savitzky-Golay window length (frames).
    Returns a smoothed float array of the same length.
    """
    arr = np.asarray(values, dtype=float)
    n = len(arr)
    if n == 0:
        return arr

    arr = _interpolate_nans(arr)
    if np.isnan(arr).all():
        return arr

    # Window must be odd and <= n, and > polyorder.
    w = min(window, n if n % 2 == 1 else n - 1)
    if w < polyorder + 2:
        return arr  # too short to filter meaningfully
    if w % 2 == 0:
        w -= 1
    return savgol_filter(arr, w, polyorder)


def smooth_points(points, window, polyorder=2):
    """
    points: list of dicts {"x","y", ...} or None, length N (frame-aligned).
    Smooths x and y channels independently. Frames that were None stay None
    only if there is no usable data anywhere; otherwise they are interpolated.

    Returns: list of dicts {"x","y","interpolated":bool} length N, or None where
    the entire channel had no data.
    """
    n = len(points)
    xs = np.array([p["x"] if p else np.nan for p in points], dtype=float)
    ys = np.array([p["y"] if p else np.nan for p in points], dtype=float)

    was_missing = np.array([p is None for p in points])

    if np.isnan(xs).all():
        return [None] * n

    sx = smooth_channel(xs, window, polyorder)
    sy = smooth_channel(ys, window, polyorder)

    out = []
    for i in range(n):
        if np.isnan(sx[i]) or np.isnan(sy[i]):
            out.append(None)
        else:
            out.append({
                "x": round(float(sx[i]), 4),
                "y": round(float(sy[i]), 4),
                "interpolated": bool(was_missing[i]),
            })
    return out


def reject_outliers(points, max_jump):
    """
    Temporal outlier rejection for a noisy trajectory (used for the club head).
    Any frame whose position jumps more than `max_jump` (normalized distance)
    from BOTH neighbors is marked None so it gets interpolated downstream.
    """
    n = len(points)
    cleaned = list(points)
    for i in range(1, n - 1):
        if not (points[i] and points[i - 1] and points[i + 1]):
            continue
        d_prev = np.hypot(points[i]["x"] - points[i - 1]["x"],
                          points[i]["y"] - points[i - 1]["y"])
        d_next = np.hypot(points[i]["x"] - points[i + 1]["x"],
                          points[i]["y"] - points[i + 1]["y"])
        if d_prev > max_jump and d_next > max_jump:
            cleaned[i] = None
    return cleaned
