import json
from main import analyze_video, ANALYSIS_DIR, UPLOAD_DIR, _load_library, _save_library

ids = ["3fbbee66-f99a-446d-b2e5-67f24d3e7b0c", "83e3d419-c2df-4c0e-8abb-2bc8fa811198"]
for vid in ids:
    src = next(UPLOAD_DIR.glob(vid + ".*"))
    print("analyzing", src, flush=True)
    analysis = analyze_video(src)
    with open(ANALYSIS_DIR / (vid + ".json"), "w") as f:
        json.dump(analysis, f)
    lib = _load_library()
    for e in lib:
        if e["video_id"] == vid:
            e["meta"] = analysis["meta"]
    _save_library(lib)
    print("done", vid, json.dumps(analysis["meta"]["swing"], default=str)[:400], flush=True)
print("ALL DONE")
