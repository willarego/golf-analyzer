"""
Curation pass: disable the club tracer on analyses where visual verification
showed the tracked path is not the club (keeps body overlays + phases).
Usage: python scripts/curate.py <video_id> [<video_id> ...]
"""
import json
import sys
from pathlib import Path

for vid in sys.argv[1:]:
    p = Path("analyses") / f"{vid}.json"
    a = json.load(open(p))
    n = 0
    for fr in a["frames"]:
        lm = fr.get("landmarks")
        if lm and lm.get("club_head"):
            lm["club_head"] = None
            n += 1
    sw = a["meta"].get("swing", {})
    sw["club_tracking"] = "curated-off"
    sw["impact_segment"] = None
    sw["impact_exit"] = None
    sw["club_trace_coverage"] = 0.0
    json.dump(a, open(p, "w"))
    print(f"{vid}: cleared {n} trace frames, tracking=curated-off")

    lib_path = Path("library.json")
    lib = json.load(open(lib_path))
    for e in lib:
        if e["video_id"] == vid:
            e["meta"] = a["meta"]
    json.dump(lib, open(lib_path, "w"), indent=2)
