"""Regression harness: run clubtrack on both reference clips, check targets."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from clubtrack import track_club  # noqa: E402

CASES = [
    {
        "name": "driver-dusk-mat (ramped slo-mo)",
        "vid": "uploads/3fbbee66-f99a-446d-b2e5-67f24d3e7b0c.mov",
        "aj": "analyses/3fbbee66-f99a-446d-b2e5-67f24d3e7b0c.json",
        "ball": (850, 1465, 60),          # x, y, tolerance px
        "takeaway": (100, 150),
        "impact": (340, 350),
        "quality": 0.85,
    },
    {
        "name": "driver-daylight-grass (normal speed, hidden ball)",
        "vid": "uploads/83e3d419-c2df-4c0e-8abb-2bc8fa811198.mov",
        "aj": "analyses/83e3d419-c2df-4c0e-8abb-2bc8fa811198.json",
        "ball": (1490, 2850, 200),        # head-at-address anchor zone
        "takeaway": (5, 130),   # safe-side: may include address hover (cosmetic knot)
        "impact": (138, 154),
        "quality": 0.6,
    },
]


def load_pose(aj):
    a = json.load(open(aj))
    W, H = a["meta"]["width"], a["meta"]["height"]
    wr, body, sho = {}, {}, {}
    for fr in a["frames"]:
        lm = fr.get("landmarks") or {}
        ws = lm.get("wrists") or []
        if ws:
            p = max(ws, key=lambda q: q["y"])
            wr[fr["frame"]] = (p["x"] * W, p["y"] * H)
        hips = lm.get("hips") or []
        if hips:
            body[fr["frame"]] = (sum(p["x"] for p in hips) / len(hips) * W,
                                 sum(p["y"] for p in hips) / len(hips) * H)
        shs = lm.get("shoulders") or []
        if shs:
            sho[fr["frame"]] = (sum(p["x"] for p in shs) / len(shs) * W,
                                sum(p["y"] for p in shs) / len(shs) * H)
    return wr, body, sho


ok_all = True
for case in CASES:
    wr, body, sho = load_pose(case["aj"])
    res = track_club(case["vid"], wr, body_px_by_frame=body,
                     shoulders_px_by_frame=sho)
    if res is None:
        print(f"FAIL {case['name']}: tracking returned None")
        ok_all = False
        continue
    bx, by, br = res["ball"]
    tx, ty, tol = case["ball"]
    checks = {
        "ball": abs(bx - tx) <= tol and abs(by - ty) <= tol,
        "takeaway": case["takeaway"][0] <= res["takeaway"] <= case["takeaway"][1],
        "impact": case["impact"][0] <= res["impact"] <= case["impact"][1],
        "quality": res["quality"] >= case["quality"],
    }
    status = "PASS" if all(checks.values()) else "FAIL"
    if status == "FAIL":
        ok_all = False
    bad = [k for k, v in checks.items() if not v]
    print(f"{status} {case['name']}: ball=({bx:.0f},{by:.0f}) "
          f"tka={res['takeaway']} imp={res['impact']} q={res['quality']:.2f}"
          + (f"  [failed: {', '.join(bad)}]" if bad else ""))

sys.exit(0 if ok_all else 1)
