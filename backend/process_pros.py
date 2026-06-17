"""Run every pro clip through the analysis pipeline and add to the library."""
import json
import shutil
from pathlib import Path

from main import analyze_video, ANALYSIS_DIR, UPLOAD_DIR, _load_library, _save_library

manifest = json.load(open("pros/manifest.json"))
for entry in manifest:
    slug = Path(entry["file"]).stem
    vid = f"pro-{slug}"
    lib = _load_library()
    if any(e["video_id"] == vid for e in lib):
        print("skip (already in library):", vid, flush=True)
        continue
    src = Path("pros") / entry["file"]
    dest = UPLOAD_DIR / f"{vid}.mp4"
    shutil.copyfile(src, dest)
    print("analyzing", vid, flush=True)
    try:
        # 360p clips: complexity 1 is plenty and ~3x faster
        analysis = analyze_video(dest, complexity=1)
    except Exception as e:
        print("FAILED", vid, e, flush=True)
        continue
    with open(ANALYSIS_DIR / f"{vid}.json", "w") as f:
        json.dump(analysis, f)
    angle_label = "DTL" if entry["angle"] == "dtl" else "Face on"
    lib = _load_library()
    lib.append({
        "video_id": vid,
        "name": f"{entry['player']} ({angle_label})",
        "kind": "pro",
        "player": entry["player"],
        "angle": entry["angle"],
        "source": entry.get("source"),
        "video_url": f"/uploads/{vid}.mp4",
        "analysis_url": f"/analysis/{vid}",
        "meta": analysis["meta"],
        "saved_at": "2026-06-11",
    })
    _save_library(lib)
    sw = analysis["meta"]["swing"]
    print("done", vid, "tracking:", sw["club_tracking"],
          "coverage:", sw["club_trace_coverage"], flush=True)
print("PROS ALL DONE")
