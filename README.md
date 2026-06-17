# golf-analyzer

A personal golf dashboard with a computer-vision swing analyzer at its core. Upload a swing video and get frame-by-frame body overlay — hips, shoulders, spine angle, hands, and a smooth clubhead tracer clipped from takeaway to impact. Compare any two saved swings side by side, or stack your swing against a pro reference.

Built with FastAPI + MediaPipe Pose on the backend and React + Vite on the frontend.

![Swing Analyzer](frontend/src/assets/hero.png)

## Modules

- **Dashboard** — Your Bag (clubs, x/14 fairways), Recent Scores (± to par), Practice & Play log (12-week chart), live Conditions (Open-Meteo, geolocation with fallback, playability badge), Season at a Glance, Notes to Self. All personal data persists in localStorage.
- **Swing Analyzer** — upload a video and get every overlay without any toggles: hips, shoulders, spine, hands, and a smooth clubhead tracer that starts at the takeaway and stops at impact. Includes an overhead impact simulation with a scrub slider and in-to-out / square / out-to-in path shapes. Swings can be saved to a local library and compared side by side.
- **Pro Portfolio** — compare your swing against professional reference clips. Scheffler, McIlroy, Rahm, Schauffele, Thomas — DTL and face-on angles. *See note below on why the pro clips aren't in this repo.*
- **Swing Coach** — reads your latest analyzed swing metrics (tempo, spine-angle hold, hip sway, tracer coverage) and gives drill recommendations. Includes a pick-your-trouble list across driving / irons / approach / short game / sand / putting.

## Stack

- **Backend**: FastAPI + MediaPipe Pose (port 8000)
- **Frontend**: React + Vite (port 5173)

## Setup

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

## How the analysis works

**Pose tracking** — MediaPipe Pose at `model_complexity=2` with `static_image_mode=True` (per-frame detection, no temporal lag). Landmarks below a visibility threshold of 0.5 are treated as missing rather than trusted — MediaPipe emits guessed positions for occluded joints that are usually wrong, so we interpolate across them instead.

**Smoothing** — A two-pass pipeline: detect every frame, then smooth every landmark trajectory with a centered Savitzky-Golay filter (zero lag, zero jitter — possible because the full video is available before any rendering). Body landmarks use a 9-frame window; the club tracer uses 11 frames for a deliberately smooth line through the slow apex and transition.

**Clubhead tracking** — Motion-based detection with outlier and blur-frame rejection, then full interpolation and wide smoothing into one continuous tracer. Tracking is clipped from swing start to the moment of impact by design — the tracer stops at the strike.

**Phase detection** — Impact is anchored to the frame where hands reach their lowest point. Backswing start is derived from hand height, which is robust to ramped iPhone slow-motion capture. Tempo ratio is suppressed (not reported wrong) when the ratio is physically impossible due to frame-rate ramping.

## Pro comparison videos

The Pro Portfolio tab is designed to let you overlay your swing against professional references (Scheffler, McIlroy, Rahm, Schauffele, Thomas — DTL and face-on). The clips would be included in this repo if they weren't broadcast footage owned by the PGA Tour and rights holders. They're widely available on YouTube and golf coaching sites; download your own and drop `.mp4` files into `backend/pros/` matching the names in `backend/pros/manifest.json`.

## Personal swing data

Uploaded swings land in `backend/uploads/` and analyses in `backend/analyses/` — both are gitignored. Your swing library is local-only.

## Roadmap

- [ ] Phase-synced side-by-side compare (auto-align at top of backswing / impact)
- [ ] True clubhead detection via trained YOLO model, or 240fps capture guidance
- [ ] Live webcam mode
- [ ] GHIN handicap index integration (`api2.ghin.com`)
