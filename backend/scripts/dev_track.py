"""Dev harness: run clubtrack on a clip, render verification contact sheets."""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from clubtrack import track_club  # noqa: E402

VID = sys.argv[1] if len(sys.argv) > 1 else "uploads/3fbbee66-f99a-446d-b2e5-67f24d3e7b0c.mov"
AJ = sys.argv[2] if len(sys.argv) > 2 else "analyses/3fbbee66-f99a-446d-b2e5-67f24d3e7b0c.json"

with open(AJ) as f:
    analysis = json.load(f)
W = analysis["meta"]["width"]
H = analysis["meta"]["height"]

wrists = {}
body = {}
shoulders = {}
for fr in analysis["frames"]:
    lm = fr.get("landmarks") or {}
    ws = lm.get("wrists") or []
    if len(ws) >= 1:
        # lower wrist = closest to the actual grip; immune to the occasional
        # garbage high reading from the occluded arm
        p = max(ws, key=lambda q: q["y"])
        wrists[fr["frame"]] = (p["x"] * W, p["y"] * H)
    hips = lm.get("hips") or []
    if len(hips) >= 1:
        body[fr["frame"]] = (sum(p["x"] for p in hips) / len(hips) * W,
                             sum(p["y"] for p in hips) / len(hips) * H)
    shs = lm.get("shoulders") or []
    if len(shs) >= 1:
        shoulders[fr["frame"]] = (sum(p["x"] for p in shs) / len(shs) * W,
                                  sum(p["y"] for p in shs) / len(shs) * H)

print("tracking...")
res = track_club(VID, wrists, body_px_by_frame=body,
                 shoulders_px_by_frame=shoulders, progress=print)
if res is None:
    print("TRACKING FAILED")
    sys.exit(1)

bx, by, br = res["ball"]
print(f"ball: ({bx:.0f},{by:.0f}) r={br:.0f}  pair={res['ball_pair']}")
print(f"takeaway={res['takeaway']} impact={res['impact']} "
      f"path nodes={len(res['path_frames'])} quality={res['quality']:.2f}")

with open("debug/track_result.json", "w") as f:
    json.dump({"ball": res["ball"], "takeaway": res["takeaway"],
               "impact": res["impact"], "quality": res["quality"],
               "positions": {str(k): v for k, v in res["positions"].items()}}, f)

# ---- render contact sheets ----
pos = res["positions"]
tka, imp = res["takeaway"], res["impact"]

def draw(frame, t):
    vis = frame.copy()
    cv2.circle(vis, (int(bx), int(by)), int(br) + 4, (60, 220, 255), 2)
    pts = [pos[i] for i in range(tka, min(t, imp) + 1) if i in pos]
    if len(pts) > 1:
        arr = np.array(pts, dtype=np.int32)
        cv2.polylines(vis, [arr], False, (0, 176, 255), 4, cv2.LINE_AA)
    if tka <= t <= imp and t in pos:
        x, y = pos[t]
        cv2.circle(vis, (int(x), int(y)), 12, (255, 255, 255), -1)
        cv2.circle(vis, (int(x), int(y)), 12, (0, 0, 0), 2)
    return vis

# frame ranges to verify, (name, list-of-frames)
span = imp - tka
ranges = [
    ("takeaway", list(range(max(0, tka - 4), tka + 21, 2))),
    ("backswing", list(range(tka + 20, tka + int(span * 0.45), 5))),
    ("apex", None),   # filled below
    ("downswing", None),
    ("impactzone", list(range(imp - 9, imp + 4))),
]
apex_lo = tka + int(span * 0.35)
apex_hi = tka + int(span * 0.75)
ranges[2] = ("apex", list(range(apex_lo, apex_hi, max(2, (apex_hi - apex_lo) // 12))))
ranges[3] = ("downswing", list(range(apex_hi, imp - 8, max(2, (imp - 8 - apex_hi) // 12))))

need = sorted(set(t for _, fr in ranges for t in fr if 0 <= t))
cap = cv2.VideoCapture(VID)
fr_cache = {}
i = 0
while True:
    ret, f = cap.read()
    if not ret:
        break
    if i in need:
        fr_cache[i] = f
    i += 1
cap.release()

for name, fl in ranges:
    fl = [t for t in fl if t in fr_cache]
    if not fl:
        continue
    cols = 4
    rows = (len(fl) + cols - 1) // cols
    tw = 300
    th = int(tw * H / W)
    sheet = np.zeros((th * rows, tw * cols, 3), dtype=np.uint8)
    for k, t in enumerate(fl):
        r, c = divmod(k, cols)
        vis = draw(fr_cache[t], t)
        thumb = cv2.resize(vis, (tw, th))
        cv2.putText(thumb, str(t), (6, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 4)
        cv2.putText(thumb, str(t), (6, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 255, 255), 2)
        sheet[r * th:(r + 1) * th, c * tw:(c + 1) * tw] = thumb
    out = f"debug/check_{name}.jpg"
    cv2.imwrite(out, sheet, [cv2.IMWRITE_JPEG_QUALITY, 86])
    print("wrote", out)
