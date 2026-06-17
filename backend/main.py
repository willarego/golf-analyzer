import json
import uuid
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
from fastapi import Body, FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from clubtrack import track_club
from smoothing import smooth_points

app = FastAPI(title="Golf Swing Analyzer")

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1):\d+",
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = Path("uploads")
ANALYSIS_DIR = Path("analyses")
LIBRARY_FILE = Path("library.json")
UPLOAD_DIR.mkdir(exist_ok=True)
ANALYSIS_DIR.mkdir(exist_ok=True)
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")


def _load_library() -> list:
    if not LIBRARY_FILE.exists():
        return []
    with open(LIBRARY_FILE) as f:
        return json.load(f)


def _save_library(entries: list):
    with open(LIBRARY_FILE, "w") as f:
        json.dump(entries, f, indent=2)

PL = mp.solutions.pose.PoseLandmark

# Visibility below this is treated as MISSING (None) rather than trusted.
# MediaPipe emits a guessed position for occluded joints with low visibility;
# those guesses are usually wrong, so we interpolate across them instead.
VIS = 0.5

# Every landmark we track, smoothed independently across the whole trajectory.
TRACK = {
    "left_wrist":    PL.LEFT_WRIST,    "right_wrist":   PL.RIGHT_WRIST,
    "left_index":    PL.LEFT_INDEX,    "right_index":   PL.RIGHT_INDEX,
    "left_pinky":    PL.LEFT_PINKY,    "right_pinky":   PL.RIGHT_PINKY,
    "left_hip":      PL.LEFT_HIP,      "right_hip":     PL.RIGHT_HIP,
    "left_shoulder": PL.LEFT_SHOULDER, "right_shoulder": PL.RIGHT_SHOULDER,
    "left_knee":     PL.LEFT_KNEE,     "right_knee":    PL.RIGHT_KNEE,
    "left_ankle":    PL.LEFT_ANKLE,    "right_ankle":   PL.RIGHT_ANKLE,
    "left_foot":     PL.LEFT_FOOT_INDEX, "right_foot":  PL.RIGHT_FOOT_INDEX,
}

# Frontend overlay groups, assembled from smoothed landmarks.
GROUPS = {
    "wrists":    ["left_wrist", "right_wrist"],
    "hands":     ["left_index", "right_index", "left_pinky", "right_pinky"],
    "hips":      ["left_hip", "right_hip"],
    "shoulders": ["left_shoulder", "right_shoulder"],
    "knees":     ["left_knee", "right_knee"],
    "ankles":    ["left_ankle", "right_ankle"],
}

# Smoothing windows (frames, odd). Body tolerates a wider window. The club tracer
# uses a wide window on purpose: the product goal is a clean, smooth tracer line
# (especially through the slow apex/transition), not raw per-frame positions.
BODY_WINDOW = 9
CLUB_TRACE_WINDOW = 11


def compute_phases(mean_wx, mean_wy, fps):
    """
    Label each frame with a swing phase, anchored on IMPACT.

    The real swing is the fastest hand motion in the clip — faster than any waggle,
    practice swing, or the finish. So we find impact = peak 2D hand speed, then derive
    the rest: the top of backswing is the hands-highest point in the ~2 s before
    impact (using height BEFORE impact avoids the finish, where hands also rise high).

    setup -> address -> backswing -> top -> downswing -> impact -> follow -> finish
    Returns (phases list, key_frames dict). All body-based; no club needed.
    """
    x = np.asarray(mean_wx, dtype=float)
    y = np.asarray(mean_wy, dtype=float)
    n = len(y)
    phases = ["—"] * n
    if n < 12 or np.isnan(y).all():
        return phases, {"address_ref": 0, "bs_start": 0, "top": 0,
                        "impact": max(0, n - 1), "follow_end": max(0, n - 1)}

    med_x, med_y = np.nanmedian(x), np.nanmedian(y)
    xv = np.where(np.isnan(x), med_x, x)
    yv = np.where(np.isnan(y), med_y, y)

    # Impact = hands LOWEST (at the ball). This is robust: the global hands-highest
    # point is the finish (hands over the shoulder), and hand SPEED peaks mid-downswing
    # before the ball, so neither of those locates impact. Hands-lowest does.
    impact = int(np.argmax(yv))

    # Top of backswing = hands highest in the ~2.5 s before impact (excludes the finish).
    lo = max(0, impact - int(2.5 * fps))
    top = lo + int(np.argmin(yv[lo:impact + 1])) if impact > lo else impact

    # Backswing start derived from the data, NOT from a fixed-seconds tempo
    # assumption (which breaks on slow-motion clips, where the swing spans far
    # more frames than real time suggests). Walking backward from the top, the
    # takeaway is the most recent frame where the hands were still down near
    # address height — and address hand height ~= impact hand height.
    span = yv[impact] - yv[top]            # vertical hand travel, bottom -> top
    if span > 1e-4:
        thresh = yv[impact] - 0.12 * span  # "still within 12% of the bottom"
        lo2 = max(0, top - int(10 * fps))
        cands = [i for i in range(lo2, top) if yv[i] >= thresh]
        bs_start = cands[-1] if cands else max(0, top - int(0.8 * fps))
    else:
        bs_start = max(0, top - int(0.8 * fps))
    address_ref = max(0, bs_start - 3)
    follow_end = min(n - 1, impact + int(1.2 * fps))

    for i in range(n):
        if i < address_ref:
            phases[i] = "Setup"
        elif i < bs_start:
            phases[i] = "Address"
        elif i < top - 2:
            phases[i] = "Backswing"
        elif abs(i - top) <= 2:
            phases[i] = "Top"
        elif abs(i - impact) <= 2:
            phases[i] = "Impact"
        elif i < impact:
            phases[i] = "Downswing"
        elif i <= follow_end:
            phases[i] = "Follow-through"
        else:
            phases[i] = "Finish"
    return phases, {"address_ref": address_ref, "bs_start": bs_start,
                    "top": top, "impact": impact, "follow_end": follow_end}


def analyze_video(video_path: Path, complexity: int = 2) -> dict:
    cap = cv2.VideoCapture(str(video_path))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    # Per-landmark time series (raw, pre-smoothing).
    series = {name: [] for name in TRACK}
    n_frames = 0

    with mp.solutions.pose.Pose(
        static_image_mode=True,        # per-frame detection: no temporal lag
        model_complexity=complexity,   # 2 = most accurate
        enable_segmentation=False,
        min_detection_confidence=0.5,
    ) as pose:
        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            results = pose.process(rgb)

            raw_frame = {}
            if results.pose_landmarks:
                lms = results.pose_landmarks.landmark
                for name, pl in TRACK.items():
                    lm = lms[pl.value]
                    raw_frame[name] = (
                        {"x": lm.x, "y": lm.y} if lm.visibility >= VIS else None
                    )
            for name in TRACK:
                series[name].append(raw_frame.get(name))
            n_frames += 1

    cap.release()

    # ---- Pass 2: smooth every channel over the full trajectory ----
    smoothed = {name: smooth_points(series[name], BODY_WINDOW) for name in TRACK}

    # ---- Hand-based phase estimate (fallback when club tracking fails) ----
    mean_wx, mean_wy = [], []
    for i in range(n_frames):
        lw = smoothed["left_wrist"][i]; rw = smoothed["right_wrist"][i]
        if lw and rw:
            mean_wx.append((lw["x"] + rw["x"]) / 2)
            mean_wy.append((lw["y"] + rw["y"]) / 2)
        elif lw or rw:
            p = lw or rw
            mean_wx.append(p["x"]); mean_wy.append(p["y"])
        else:
            mean_wx.append(np.nan); mean_wy.append(np.nan)
    phases, key = compute_phases(mean_wx, mean_wy, fps)
    address_ref = key["address_ref"]

    # ---- Clubhead: ball-anchored global tracking (clubtrack.py) ----
    wrists_px, body_px, shoulders_px = {}, {}, {}
    for i in range(n_frames):
        ws = [p for p in (smoothed["left_wrist"][i], smoothed["right_wrist"][i]) if p]
        if ws:
            p = max(ws, key=lambda q: q["y"])      # lower wrist ~ the grip
            wrists_px[i] = (p["x"] * w, p["y"] * h)
        lh, rh = smoothed["left_hip"][i], smoothed["right_hip"][i]
        if lh and rh:
            body_px[i] = ((lh["x"] + rh["x"]) / 2 * w, (lh["y"] + rh["y"]) / 2 * h)
        ls, rs = smoothed["left_shoulder"][i], smoothed["right_shoulder"][i]
        if ls and rs:
            shoulders_px[i] = ((ls["x"] + rs["x"]) / 2 * w, (ls["y"] + rs["y"]) / 2 * h)

    club = None
    try:
        club = track_club(video_path, wrists_px,
                          body_px_by_frame=body_px,
                          shoulders_px_by_frame=shoulders_px)
    except Exception:
        club = None

    club_trace = [None] * n_frames
    ball_norm = None
    if club:
        tka, imp = club["takeaway"], club["impact"]
        for t, (px_, py_) in club["positions"].items():
            if tka <= t <= imp and 0 <= t < n_frames:
                club_trace[t] = {"x": round(px_ / w, 4), "y": round(py_ / h, 4)}
        bx, by, br = club["ball"]
        ball_norm = {"x": round(bx / w, 4), "y": round(by / h, 4),
                     "r": round(br / w, 4)}
        # Club-derived phases beat wrist heuristics: the apex is where the
        # clubHEAD is highest, impact is the tracked return to the ball.
        trace_ts = sorted(t for t in club["positions"] if tka <= t <= imp)
        top_t = min(trace_ts, key=lambda t: club["positions"][t][1])
        key = {"address_ref": max(0, tka - 5), "bs_start": tka,
               "top": top_t, "impact": imp,
               "follow_end": min(n_frames - 1, imp + int(1.2 * fps))}
        address_ref = key["address_ref"]
        phases = ["—"] * n_frames
        for i in range(n_frames):
            if i < key["address_ref"]:
                phases[i] = "Setup"
            elif i < tka:
                phases[i] = "Address"
            elif i < top_t - 2:
                phases[i] = "Backswing"
            elif abs(i - top_t) <= 2:
                phases[i] = "Top"
            elif abs(i - imp) <= 1:
                phases[i] = "Impact"
            elif i < imp:
                phases[i] = "Downswing"
            elif i <= key["follow_end"]:
                phases[i] = "Follow-through"
            else:
                phases[i] = "Finish"

    def spine_at(i):
        lh = smoothed["left_hip"][i]; rh = smoothed["right_hip"][i]
        ls = smoothed["left_shoulder"][i]; rs = smoothed["right_shoulder"][i]
        if lh and rh and ls and rs:
            hipx = (lh["x"] + rh["x"]) / 2; hipy = (lh["y"] + rh["y"]) / 2
            shox = (ls["x"] + rs["x"]) / 2; shoy = (ls["y"] + rs["y"]) / 2
            return float(np.degrees(np.arctan2(abs(shox - hipx), abs(shoy - hipy))))
        return None
    spine_ref = spine_at(address_ref)

    def hip_x_at(i):
        lh = smoothed["left_hip"][i]; rh = smoothed["right_hip"][i]
        if lh and rh:
            return (lh["x"] + rh["x"]) / 2
        return None
    hip_ref = hip_x_at(address_ref)

    # ---- Assemble per-frame output ----
    frames = []
    for i in range(n_frames):
        landmarks = {}

        for group, names in GROUPS.items():
            pts = []
            for name in names:
                s = smoothed[name][i] if i < len(smoothed[name]) else None
                if s:
                    pts.append({"x": s["x"], "y": s["y"],
                                "visibility": 0.0 if s["interpolated"] else 1.0})
            landmarks[group] = pts

        # Spine: mid-hip to mid-shoulder from smoothed joints
        lh = smoothed["left_hip"][i];  rh = smoothed["right_hip"][i]
        ls = smoothed["left_shoulder"][i]; rs = smoothed["right_shoulder"][i]
        spine_angle = None
        if lh and rh and ls and rs:
            hip = ((lh["x"] + rh["x"]) / 2, (lh["y"] + rh["y"]) / 2)
            sho = ((ls["x"] + rs["x"]) / 2, (ls["y"] + rs["y"]) / 2)
            spine_angle = round(float(np.degrees(np.arctan2(
                abs(sho[0] - hip[0]), abs(sho[1] - hip[1])))), 1)
            landmarks["spine"] = {
                "mid_hip": {"x": round(hip[0], 4), "y": round(hip[1], 4)},
                "mid_shoulder": {"x": round(sho[0], 4), "y": round(sho[1], 4)},
            }

        # Toe alignment line from smoothed feet
        lf = smoothed["left_foot"][i]; rf = smoothed["right_foot"][i]
        if lf and rf:
            landmarks["toe_line"] = {
                "left":  {"x": lf["x"], "y": lf["y"], "visibility": 1.0},
                "right": {"x": rf["x"], "y": rf["y"], "visibility": 1.0},
            }

        # Club tracer point: present only between swing start and impact.
        ch = club_trace[i] if i < len(club_trace) else None
        landmarks["club_head"] = {"x": ch["x"], "y": ch["y"]} if ch else None

        derived = {"phase": phases[i] if i < len(phases) else "—"}
        if spine_angle is not None:
            derived["spine_angle_deg"] = spine_angle
            if spine_ref is not None:
                derived["spine_delta_deg"] = round(spine_angle - spine_ref, 1)
        hx = hip_x_at(i)
        if hx is not None and hip_ref is not None:
            derived["hip_sway_px"] = int(round((hx - hip_ref) * w))

        frames.append({
            "frame": i,
            "time": round(i / fps, 3),
            "landmarks": landmarks if any(landmarks.values()) else None,
            "derived": derived,
        })

    # ---- Swing summary: key frames + coach-facing metrics ----
    bs, top, imp = key["bs_start"], key["top"], key["impact"]
    tempo = round((top - bs) / max(1, imp - top), 2) if imp > top > bs else None
    if tempo is not None and tempo < 1.2:
        # Physically impossible (the backswing is always slower than the
        # downswing), which means the clip is ramped slow motion — iPhone slo-mo
        # slows only a middle window, typically the downswing. A frame-count
        # ratio is meaningless there, so report nothing rather than a wrong number.
        tempo = None

    deltas, sways = [], []
    for i in range(bs, min(imp + 1, len(frames))):
        d = frames[i]["derived"]
        if "spine_delta_deg" in d:
            deltas.append(d["spine_delta_deg"])
        if "hip_sway_px" in d:
            sways.append(d["hip_sway_px"])

    # The tracked club path through impact, for the data-driven overhead view:
    # real positions for the approach, plus the impact-exit velocity so the
    # frontend can extrapolate "where the club goes immediately after".
    impact_dir = None
    impact_segment = None
    impact_exit = None
    if club:
        seg = [
            {"f": i, "x": club_trace[i]["x"], "y": club_trace[i]["y"]}
            for i in range(max(0, imp - 30), imp + 1)
            if i < len(club_trace) and club_trace[i]
        ]
        if len(seg) >= 6:
            impact_segment = seg
            p0, p1 = seg[-min(8, len(seg))], seg[-1]
            steps = max(1, p1["f"] - p0["f"])
            vx = (p1["x"] - p0["x"]) / steps
            vy = (p1["y"] - p0["y"]) / steps
            impact_exit = {"vx": round(vx, 5), "vy": round(vy, 5)}
            if abs(vx) + abs(vy) > 1e-9:
                impact_dir = round(float(np.degrees(np.arctan2(vy, vx))), 1)

    summary = {
        "start_frame": bs,
        "top_frame": top,
        "impact_frame": imp,
        "follow_end_frame": key["follow_end"],
        "takeaway_frame": club["takeaway"] if club else None,
        "tempo_ratio": tempo,
        "max_spine_delta_deg": round(max(deltas, key=abs), 1) if deltas else None,
        "max_hip_sway_px": int(max(sways, key=abs)) if sways else None,
        "impact_dir_deg": impact_dir,
        "impact_segment": impact_segment,
        "impact_exit": impact_exit,
        "ball": ball_norm,
        "club_tracking": "ball-anchored" if club else "unavailable",
        "club_trace_coverage": round(club["quality"], 2) if club else 0.0,
    }

    return {
        "meta": {
            "fps": round(fps, 2),
            "total_frames": len(frames),
            "width": w,
            "height": h,
            "duration_sec": round(len(frames) / fps, 2),
            "swing": summary,
        },
        "frames": frames,
    }


@app.post("/upload")
async def upload_video(file: UploadFile = File(...)):
    if not file.content_type.startswith("video/"):
        raise HTTPException(400, "File must be a video")

    video_id = str(uuid.uuid4())
    suffix = Path(file.filename).suffix or ".mp4"
    dest = UPLOAD_DIR / f"{video_id}{suffix}"
    with open(dest, "wb") as f:
        f.write(await file.read())

    analysis = analyze_video(dest)
    with open(ANALYSIS_DIR / f"{video_id}.json", "w") as f:
        json.dump(analysis, f)

    # Upload analyzes but does NOT save to the library — that's the user's call
    # (POST /library/{video_id} when they choose to keep it).
    return {
        "video_id": video_id,
        "video_url": f"/uploads/{video_id}{suffix}",
        "analysis_url": f"/analysis/{video_id}",
        "meta": analysis["meta"],
        "original_filename": file.filename,
    }


@app.get("/analysis/{video_id}")
def get_analysis(video_id: str):
    path = ANALYSIS_DIR / f"{video_id}.json"
    if not path.exists():
        raise HTTPException(404, "Analysis not found")
    with open(path) as f:
        return json.load(f)


@app.get("/library")
def get_library():
    return _load_library()


@app.post("/library/{video_id}")
async def save_to_library(video_id: str, payload: dict = Body(default={})):
    """Explicitly save an already-analyzed upload into the swing library."""
    matches = list(UPLOAD_DIR.glob(f"{video_id}.*"))
    analysis_path = ANALYSIS_DIR / f"{video_id}.json"
    if not matches or not analysis_path.exists():
        raise HTTPException(404, "Video or analysis not found")
    with open(analysis_path) as f:
        meta = json.load(f)["meta"]

    library = _load_library()
    if any(e["video_id"] == video_id for e in library):
        return {"ok": True, "already_saved": True}
    library.insert(0, {
        "video_id": video_id,
        "name": payload.get("name") or payload.get("original_filename") or "Untitled swing",
        "original_filename": payload.get("original_filename"),
        "saved_at": payload.get("saved_at"),
        "video_url": f"/uploads/{matches[0].name}",
        "analysis_url": f"/analysis/{video_id}",
        "meta": meta,
    })
    _save_library(library)
    return {"ok": True}


@app.delete("/library/{video_id}")
def delete_from_library(video_id: str):
    library = _load_library()
    library = [e for e in library if e["video_id"] != video_id]
    _save_library(library)
    return {"ok": True}


@app.get("/health")
def health():
    return {"status": "ok"}
