"""
Render one verification card per pro analysis: three frames (mid-backswing,
pre-impact, impact) with the tracer drawn, stacked into one sheet for a
single visual review. Pros whose tracer is junk get curated off.
"""
import glob
import json
from pathlib import Path

import cv2
import numpy as np

cards = []
for aj in sorted(glob.glob("analyses/pro-*.json")):
    vid = Path(aj).stem
    a = json.load(open(aj))
    W, H = a["meta"]["width"], a["meta"]["height"]
    sw = a["meta"].get("swing") or {}
    if sw.get("club_tracking") != "ball-anchored":
        print(f"{vid}: no tracer ({sw.get('club_tracking')}) — body overlays only")
        continue
    trace = {f["frame"]: f["landmarks"].get("club_head") for f in a["frames"]
             if f.get("landmarks")}
    tka, top, imp = sw["takeaway_frame"], sw["top_frame"], sw["impact_frame"]
    mid_bs = (tka + top) // 2
    mid_ds = (top + imp) // 2
    targets = [mid_bs, mid_ds, imp]
    src = Path("uploads") / f"{vid}.mp4"
    cap = cv2.VideoCapture(str(src))
    cache = {}
    i = 0
    while True:
        ret, f = cap.read()
        if not ret:
            break
        if i in targets:
            cache[i] = f
        i += 1
    cap.release()

    ball = sw.get("ball")
    thumbs = []
    for t in targets:
        if t not in cache:
            continue
        vis = cache[t].copy()
        if ball:
            cv2.circle(vis, (int(ball["x"] * W), int(ball["y"] * H)), 8, (60, 220, 255), 2)
        pts = [(trace[j]["x"] * W, trace[j]["y"] * H)
               for j in range(tka, min(t, imp) + 1) if j in trace and trace[j]]
        if len(pts) > 1:
            cv2.polylines(vis, [np.array(pts, dtype=np.int32)], False, (0, 176, 255), 2, cv2.LINE_AA)
        if t in trace and trace[t] and t <= imp:
            x, y = trace[t]["x"] * W, trace[t]["y"] * H
            cv2.circle(vis, (int(x), int(y)), 6, (255, 255, 255), -1)
        th_h = 300
        th_w = int(th_h * W / H)
        thumb = cv2.resize(vis, (th_w, th_h))
        cv2.putText(thumb, f"{vid[4:]} f{t}", (4, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 0, 0), 3)
        cv2.putText(thumb, f"{vid[4:]} f{t}", (4, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 255, 255), 1)
        thumbs.append(thumb)
    if thumbs:
        row = cv2.hconcat([cv2.resize(t, (thumbs[0].shape[1], 300)) for t in thumbs])
        cards.append(row)
        print(f"{vid}: tka {tka} top {top} imp {imp} cov {sw['club_trace_coverage']}")

if cards:
    wmax = max(c.shape[1] for c in cards)
    cards = [cv2.copyMakeBorder(c, 0, 4, 0, wmax - c.shape[1], cv2.BORDER_CONSTANT) for c in cards]
    sheet = cv2.vconcat(cards)
    cv2.imwrite("debug/pros_verify.jpg", sheet, [cv2.IMWRITE_JPEG_QUALITY, 85])
    print("wrote debug/pros_verify.jpg", sheet.shape)
