"""
Ball-anchored clubhead tracking.

The one thing we know for certain about any swing video: the clubhead starts
at the ball, travels up over the body to the apex, and returns to the ball at
impact. So instead of trusting any single-frame detector, we:

  1. Find the BALL (white circle near the bottom that vanishes after impact).
  2. Generate clubhead CANDIDATES per frame from multi-scale frame differencing
     (k=1 catches fast motion; k=4 catches the slow drift at the apex).
  3. Solve a GLOBAL shortest path through the candidates across time, anchored
     to start near the ball, forced to pass above the hands (the apex), and
     anchored to end near the ball. Greedy per-frame picks latch onto noise;
     the global path cannot.
  4. Smooth the result (centered Savitzky-Golay) and clip to
     [takeaway, impact] derived from the path itself.

All thresholds scale with frame height, nothing is tuned to one clip.
"""

import cv2
import numpy as np
from scipy.signal import savgol_filter


# ---------------------------------------------------------------- ball

def detect_ball(gray_address, stability_frames, grip_y=None, topk=8):
    """
    Ball CANDIDATES: locally bright (top-hat transform — absolute brightness
    fails at dusk), roughly circular, BELOW the hands, and PERFECTLY STATIC
    through the address/backswing. Body parts move (fail static); range balls
    in the back grass sit above the hands.

    Final validation happens in the caller by PHYSICS, not appearance: the
    true ball is the candidate whose local-contrast signal collapses
    permanently mid-clip (ball_impact_estimate succeeds). Tee markers, sticks
    and stray range balls never collapse. End-frame "is it gone" checks proved
    brittle (bodies and shoes wander through the closing frames).

    Returns up to topk candidates [(x, y, r), ...] best-first, input scale.
    """
    h, w = gray_address.shape[:2]
    y0 = int(h * 0.52)
    if grip_y is not None:
        y0 = max(y0, int(grip_y + 0.04 * h))
    if y0 >= h - 10:
        return []
    ga = gray_address[y0:]

    stack = np.stack([g[y0:] for g in stability_frames]).astype(np.float32)
    static = stack.std(axis=0) < 18.0   # loose: a hovering clubhead at address must qualify

    # local contrast: white ball pops against mat/grass regardless of exposure
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31))
    tophat = cv2.morphologyEx(ga, cv2.MORPH_TOPHAT, k)
    thr = max(16.0, float(np.percentile(tophat, 99.3)))
    mask = ((tophat >= thr) & static).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))

    n, labels, stats, cents = cv2.connectedComponentsWithStats(mask)
    r_min, r_max = 0.0035 * h, 0.022 * h
    a_min, a_max = np.pi * r_min ** 2 * 0.5, np.pi * r_max ** 2 * 1.6

    out = []
    for i in range(1, n):
        area = stats[i, cv2.CC_STAT_AREA]
        if not (a_min <= area <= a_max):
            continue
        bw = stats[i, cv2.CC_STAT_WIDTH]
        bh = stats[i, cv2.CC_STAT_HEIGHT]
        if max(bw, bh) > 3.2 * min(bw, bh):       # very elongated -> edge
            continue
        comp = (labels == i).astype(np.uint8)
        cnts, _ = cv2.findContours(comp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if not cnts:
            continue
        per = cv2.arcLength(cnts[0], True)
        circ = 4 * np.pi * area / (per * per) if per > 0 else 0
        if circ < 0.28:
            continue
        cx, cy = cents[i]
        r = max(bw, bh) / 2.0
        pop = float(tophat[int(max(0, cy - r)):int(cy + r + 1),
                           int(max(0, cx - r)):int(cx + r + 1)].max())
        out.append((pop * (0.5 + circ), (float(cx), float(cy) + y0, float(r))))
    out.sort(key=lambda t: -t[0])
    return [b for _s, b in out[:topk]]


def ball_impact_estimate(grays, ball, n):
    """
    Impact, measured directly from the ball's own pixels.

    NOT naive frame differencing: the golfer's shadow sweeping over the ball
    mid-downswing changes the patch persistently and looks like departure.
    Instead we track the ball's LOCAL CONTRAST (top-hat response): a white
    ball under a shadow still pops against shadowed turf; a ball that's GONE
    doesn't pop at all. Impact = first sustained collapse of that response.
    Returns the frame index or None.
    """
    bx, by, br = ball
    # tight patch: stray range balls nearby must not hold the signal up
    R = max(3, int(br * 1.5))
    y0, y1 = max(0, int(by - R)), int(by + R + 1)
    x0, x1 = max(0, int(bx - R)), int(bx + R + 1)
    if y1 <= y0 + 2 or x1 <= x0 + 2:
        return None
    ksz = max(5, (int(br * 3)) | 1)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (ksz, ksz))
    sig = np.empty(n, dtype=np.float32)
    for t in range(n):
        roi = grays[t][y0:y1, x0:x1]
        tophat = cv2.morphologyEx(roi, cv2.MORPH_TOPHAT, k)
        sig[t] = float(tophat.max())
    base = float(np.median(sig[:max(10, int(n * 0.25))]))
    if base < 12:
        return None                      # ball never popped — unreliable
    thr = base * 0.35
    SUSTAIN = 8
    below = sig < thr
    for t in range(int(n * 0.15), n - SUSTAIN):
        if below[t:t + SUSTAIN].all():
            return t
    return None


def ball_takeaway_estimate(grays, ball, imp_est, n):
    """
    Takeaway, measured from the pixels around the ball: at address the
    clubhead sits next to the ball; from the takeaway on, that neighborhood
    never matches its address baseline again (the head is gone until impact).
    Waggles return to baseline, so they don't fool the 'last quiet frame'
    definition. Returns the last addressed frame before impact, or None.
    """
    bx, by, br = ball
    h = grays[0].shape[0]
    # The patch must cover the CLUBHEAD resting beside the ball, not just the
    # ball itself — size it by frame scale, since the detected ball radius
    # can run small.
    R = max(10, int(br * 5), int(0.035 * h))
    y0, y1 = max(0, int(by - R)), int(by + R + 1)
    x0, x1 = max(0, int(bx - R)), int(bx + R + 1)
    if y1 <= y0 + 3 or x1 <= x0 + 3:
        return None
    lim = imp_est if imp_est is not None else n
    lim = max(20, min(lim - 10, n))
    patches = np.stack([grays[t][y0:y1, x0:x1].astype(np.float32)
                        for t in range(lim)])
    base = np.median(patches[:max(5, int(n * 0.08))], axis=0)
    sig = np.abs(patches - base).mean(axis=(1, 2))
    early = sig[:max(10, int(lim * 0.2))]
    thr = max(9.0, float(early.mean() + 5.0 * early.std()))
    quiet = np.nonzero(sig < thr)[0]
    if len(quiet) == 0:
        return None
    return int(quiet[-1])


# ---------------------------------------------------------------- candidates

def _components(mask, min_area):
    n, labels, stats, cents = cv2.connectedComponentsWithStats(mask)
    out = []
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= min_area:
            out.append((i, stats[i, cv2.CC_STAT_AREA]))
    out.sort(key=lambda t: -t[1])
    return labels, out


def gen_candidates(grays, t, grip_px, h, max_per_frame=16, exclude_box=None):
    """
    Clubhead candidates for frame t from temporal differencing at three time
    scales (k=1 fast motion, k=4/10 the slow drift at the apex).

    Each moving component contributes BOTH endpoints of its principal axis as
    candidates (a moving club is a streak: one end is the head, the other the
    hands). We deliberately do NOT decide which end is the head here — pose
    data can be wrong, and a bad grip prior poisons every frame. The global
    path solver decides: only the head end can connect down to the ball
    anchors at takeaway and impact.
    """
    cands = []
    for k in (1, 4, 10):
        if t - k < 0 or t + k >= len(grays):
            continue
        d1 = cv2.absdiff(grays[t], grays[t - k])
        d2 = cv2.absdiff(grays[t], grays[t + k])
        d = cv2.min(d1, d2)            # moving NOW (kills ghosting)
        thr = max(10.0, float(d.mean() + 3.0 * d.std()))
        _, m = cv2.threshold(d, thr, 255, cv2.THRESH_BINARY)
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        m = cv2.dilate(m, np.ones((3, 3), np.uint8))
        labels, comps = _components(m, min_area=20)
        kept = 0
        for li, area in comps:
            if kept >= max_per_frame:
                break
            ys, xs = np.nonzero(labels == li)
            if exclude_box is not None:
                cx_, cy_ = float(xs.mean()), float(ys.mean())
                x0e, y0e, x1e, y1e = exclude_box
                if x0e <= cx_ <= x1e and y0e <= cy_ <= y1e:
                    continue        # torso/arms blob — wastes the budget
            kept += 1
            pts = np.column_stack([xs, ys]).astype(np.float32)
            mean = pts.mean(axis=0)
            centered = pts - mean
            if len(pts) >= 8:
                cov = (centered.T @ centered) / len(pts)
                evals, evecs = np.linalg.eigh(cov)
                axis = evecs[:, -1]                 # principal direction
                proj = centered @ axis
                lo, hi = np.percentile(proj, 2), np.percentile(proj, 98)
                for cut, side in ((lo, proj <= lo + 2.0), (hi, proj >= hi - 2.0)):
                    if side.sum() == 0:
                        continue
                    ex = float(np.median(pts[side, 0]))
                    ey = float(np.median(pts[side, 1]))
                    cands.append((ex, ey, float(area), k))
            else:
                cands.append((float(mean[0]), float(mean[1]), float(area), k))
    return cands


# ---------------------------------------------------------------- DP path

def solve_path(cand_by_frame, ball, apex_y, n_frames, h,
               source_frames, sink_frames, body_by_frame=None, max_skip=24,
               max_skip_top=110):
    """
    Globally optimal clubhead path:
      virtual SOURCE -> candidate near ball (takeaway)
      ... smooth candidate-to-candidate hops (frame skips allowed) ...
      must pass through a node ABOVE the hands' highest point (the apex)
      ... -> candidate near ball again (impact) -> virtual SINK.

    Returns list of (frame, x, y) along the best path, or None.
    """
    anchor_r = max(ball[2] * 4.0, h * 0.03)
    # The clubhead is genuinely FAST mid-downswing — speed must be cheap, or
    # the optimal path defects to the slow-moving hands and bridges with two
    # long skips. So: generous per-frame speed tolerance, but skipped frames
    # (unobserved motion) are taxed hard. Smoothness comes from Savitzky-Golay
    # afterwards; the DP's job is choosing the RIGHT points, not pretty ones.
    speed_scale = 0.07 * h           # tolerated px/frame before quadratic cost
    skip_cost = 2.2                  # per skipped frame
    unary_w = 1.0
    # The decisive discriminator between the club and anything attached to
    # the golfer (hands lane, the bright cap on his head): the clubhead is
    # ALWAYS farther from the body than body parts are. Penalize proximity to
    # the body line (mid-hip AND mid-shoulder), strongly enough that parking
    # on a body feature costs more than the evidence reward pays.
    body_w = 2.5
    body_sat = 0.25 * h

    # Node reward: the optimal path should COLLECT as much real clubhead
    # evidence as possible — a real swing traverses hundreds of detections,
    # junk shortcuts (a flare node "apex", a shadow near the ball) only a few.
    # Net-negative unary is safe here because the sink window is pinned to the
    # measured impact frame, so the path cannot loiter past the strike to
    # farm reward.
    path_reward = 1.6

    nodes = []                       # (frame, x, y, unary, k)
    for t, cands in cand_by_frame.items():
        body_pts = body_by_frame.get(t) if body_by_frame else None
        for (x, y, area, k) in cands:
            conf = min(1.0, area / 400.0)
            u = unary_w * (1.0 - conf) - path_reward
            if body_pts:
                d_body = min(np.hypot(x - bx_, y - by_) for bx_, by_ in body_pts)
                u += body_w * (1.0 - min(d_body / body_sat, 1.0))
            nodes.append((t, x, y, u, k))
    if not nodes:
        return None
    nodes.sort(key=lambda n: n[0])
    N = len(nodes)
    frames_of = np.array([n[0] for n in nodes])
    xs = np.array([n[1] for n in nodes])
    ys = np.array([n[2] for n in nodes])
    un = np.array([n[3] for n in nodes])
    kof = np.array([n[4] for n in nodes])

    near_ball = np.hypot(xs - ball[0], ys - ball[1]) <= anchor_r
    is_source = near_ball & np.isin(frames_of, source_frames)
    is_sink = near_ball & np.isin(frames_of, sink_frames)
    if not is_source.any() or not is_sink.any():
        return None

    INF = 1e18

    # Long skips are allowed ONLY high in the frame: a slo-mo apex can take the
    # clubhead out of frame for dozens of frames (tall portrait iron swings),
    # so exit/re-entry must be bridgeable up near the top edge — but allowing
    # long jumps everywhere would let degenerate 3-node "swings" through.
    top_y = 0.30 * h

    def run_dp(seed_cost, fr, xx, yy, uu):
        """Forward DP: best cost to reach each node, with parent pointers."""
        cost = np.where(seed_cost < INF, seed_cost + uu, INF)
        parent = np.full(N, -1, dtype=int)
        start = 0
        for j in range(N):
            tj = fr[j]
            while start < N and fr[start] < tj - max_skip_top:
                start += 1
            prev = np.arange(start, j)
            if len(prev) == 0:
                continue
            prev = prev[fr[prev] < tj]
            if len(prev) == 0:
                continue
            kk = (tj - fr[prev]).astype(float)
            d = np.hypot(xx[prev] - xx[j], yy[prev] - yy[j])
            trans = np.minimum((d / (speed_scale * kk)) ** 2, 60.0) + skip_cost * (kk - 1)
            # gate long skips to the top zone (both endpoints high)
            long_ok = (yy[prev] < top_y) & (yy[j] < top_y)
            trans = np.where((kk > max_skip) & ~long_ok, INF, trans)
            tot = cost[prev] + trans + uu[j]
            bi = int(np.argmin(tot))
            if tot[bi] < cost[j]:
                cost[j] = tot[bi]
                parent[j] = prev[bi]
        return cost, parent

    # source pass
    seed = np.where(is_source, 0.0, INF)
    cost_f, parent_f = run_dp(seed, frames_of, xs, ys, un)

    # sink pass (run DP on the time-reversed problem)
    order = np.argsort(-frames_of, kind="stable")
    inv = np.empty(N, dtype=int)
    inv[order] = np.arange(N)
    frames_r = (frames_of.max() - frames_of)[order]
    xs_r, ys_r, un_r = xs[order], ys[order], un[order]
    is_sink_r = is_sink[order]

    seed_b = np.where(is_sink_r, 0.0, INF)
    cost_b, parent_b = run_dp(seed_b, frames_r, xs_r, ys_r, un_r)

    cost_b_orig = cost_b[inv]        # back to original node order

    # The path must pass through a true apex (threshold computed by the
    # caller: above the ball AND above the golfer's head).
    is_apex = ys < apex_y
    total = np.where(is_apex, cost_f + cost_b_orig, INF)
    if not np.isfinite(total).any() or total.min() >= INF:
        return None
    m = int(np.argmin(total))

    # reconstruct: source -> m
    path_a = []
    j = m
    while j != -1:
        path_a.append(j)
        j = parent_f[j]
    path_a.reverse()
    # m -> sink (walk reversed-problem parents)
    path_b = []
    j = inv[m]
    j = parent_b[j]
    while j != -1:
        path_b.append(order[j])
        j = parent_b[j]

    seq = path_a + path_b
    return [(int(frames_of[j]), float(xs[j]), float(ys[j]), int(kof[j]))
            for j in seq]


# ---------------------------------------------------------------- main entry

def track_club(video_path, wrists_px_by_frame, hands_min_y=None,
               body_px_by_frame=None, shoulders_px_by_frame=None,
               progress=None):
    """
    Full tracking pass over a swing video.

    wrists_px_by_frame:    {frame: (x, y)} grip estimate, FULL-RES px (sparse /
                           partially wrong is fine; only a prior).
    body_px_by_frame:      {frame: (x, y)} mid-hip, FULL-RES px.
    shoulders_px_by_frame: {frame: (x, y)} mid-shoulder, FULL-RES px. Together
                           with mid-hip this forms the body line that the path
                           is penalized for hugging, and sets the apex height
                           requirement (a real apex clears the head).
    Returns dict with ball, per-frame smoothed positions, takeaway, impact.
    """
    cap = cv2.VideoCapture(str(video_path))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    # Downscale big videos for speed; small ones (360p pro clips) keep full
    # resolution — at half scale their ball shrinks below detectability.
    SCALE = 0.5 if min(w, h) >= 720 else 1.0
    grays, frames_keep = [], {}
    idx = 0
    while True:
        ret, f = cap.read()
        if not ret:
            break
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
        g = cv2.resize(g, None, fx=SCALE, fy=SCALE)
        g = cv2.GaussianBlur(g, (5, 5), 0)
        grays.append(g)
        if idx % 40 == 0 or idx < 3:
            frames_keep[idx] = f          # sparse full frames for ball detect
        idx += 1
    cap.release()
    n = len(grays)
    if n < 30:
        return None

    # --- ball candidates by appearance; FINAL validation is the path solve
    #     itself: the true ball is the one from which a real swing path
    #     (ball -> apex -> ball) actually exists. Per-signal end-frame or
    #     collapse heuristics each have a failure mode somewhere (dusk, dark
    #     head on dark mat, shadows); "does a swing hang together" doesn't. ---
    ball_cands = []
    for a_frac in (0.04, 0.12, 0.20):
        a_idx = max(0, int(n * a_frac))
        stab_idx = np.linspace(a_idx, min(n - 2, a_idx + int(n * 0.30)), 8).astype(int)
        grip = wrists_px_by_frame.get(a_idx)
        grip_y_s = grip[1] * SCALE if grip else None
        for b in detect_ball(grays[a_idx], [grays[i] for i in stab_idx],
                             grip_y=grip_y_s):
            if not any(np.hypot(b[0] - s[0], b[1] - s[1]) < 4 * max(b[2], s[2])
                       for s in ball_cands):
                ball_cands.append(b)
    if not ball_cands:
        return None

    # --- motion candidates for every frame (ball-independent). The torso
    #     region is excluded: body components are the biggest movers and eat
    #     the whole per-frame budget, starving the thin club blade. The head
    #     and the over-the-shoulder apex zone stay INSIDE the search area. ---
    cand_by_frame = {}
    for t in range(n):
        grip = wrists_px_by_frame.get(t)
        grip_s = (grip[0] * SCALE, grip[1] * SCALE) if grip else None
        box = None
        bpt = body_px_by_frame.get(t) if body_px_by_frame else None
        spt = shoulders_px_by_frame.get(t) if shoulders_px_by_frame else None
        if bpt and spt:
            hx_, hy_ = bpt[0] * SCALE, bpt[1] * SCALE
            sx_, sy_ = spt[0] * SCALE, spt[1] * SCALE
            mrg = 0.055 * (h * SCALE)
            box = (min(hx_, sx_) - mrg, sy_ - 0.2 * mrg,
                   max(hx_, sx_) + mrg, hy_ + 1.5 * mrg)
        c = gen_candidates(grays, t, grip_s, h, exclude_box=box)
        if c:
            cand_by_frame[t] = c
        if progress and t % 100 == 0:
            progress(f"candidates {t}/{n}")

    # --- permanent-flicker suppression. Lens-flare bands, waving trees and
    # blinking watermarks emit motion candidates at the SAME spot for the
    # whole clip — far from the body, tall, and tireless. The club never
    # stays anywhere that long: ban grid cells producing candidates in BOTH
    # the first and last 15% of frames. ---
    cell = max(8.0, (h * SCALE) / 45.0)
    early_t, late_t = n * 0.15, n * 0.85
    early_cells, late_cells = set(), set()
    for t, cands in cand_by_frame.items():
        for (x, y, _a, _k) in cands:
            key2 = (int(x / cell), int(y / cell))
            if t < early_t:
                early_cells.add(key2)
            elif t > late_t:
                late_cells.add(key2)
    banned = early_cells & late_cells
    if banned:
        for t in list(cand_by_frame.keys()):
            kept = [c for c in cand_by_frame[t]
                    if (int(c[0] / cell), int(c[1] / cell)) not in banned]
            if kept:
                cand_by_frame[t] = kept
            else:
                del cand_by_frame[t]

    body_s = {}
    for t in range(n):
        pts = []
        if body_px_by_frame and t in body_px_by_frame:
            p = body_px_by_frame[t]
            pts.append((p[0] * SCALE, p[1] * SCALE))
        if shoulders_px_by_frame and t in shoulders_px_by_frame:
            p = shoulders_px_by_frame[t]
            pts.append((p[0] * SCALE, p[1] * SCALE))
        if pts:
            body_s[t] = pts

    sh5 = None
    if shoulders_px_by_frame:
        sh_y = np.array([p[1] for p in shoulders_px_by_frame.values()]) * SCALE
        if len(sh_y) >= 10:
            sh5 = float(np.percentile(sh_y, 5))

    def ball_pop(b):
        """Per-frame local-contrast (top-hat) peak at the ball spot."""
        bx_, by_, br_ = b
        # tight patch + MEAN response: a present anchor (ball / clubhead
        # sole) fills the patch, sparse white debris (clover, grass bits)
        # after the strike does not — and a max would latch onto the debris
        R = max(3, int(br_ * 1.2))
        ksz = max(5, (int(br_ * 3)) | 1)
        y0p, y1p = max(0, int(by_ - R)), int(by_ + R + 1)
        x0p, x1p = max(0, int(bx_ - R)), int(bx_ + R + 1)
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (ksz, ksz))
        sig = np.empty(n, dtype=np.float32)
        for t in range(n):
            roi = grays[t][y0p:y1p, x0p:x1p]
            sig[t] = float(cv2.morphologyEx(roi, cv2.MORPH_TOPHAT, k).mean())
        return sig

    def try_ball(b, loose=False):
        """
        Anchor windows from this candidate's pixel measurements (or loose
        windows when loose=True — needed when the ball hides behind the
        clubhead at address and the anchor is really the head's address
        spot, whose signal collapses at TAKEAWAY rather than impact).
        Then VALIDATE with the one un-fakeable check: the anchor's local
        contrast, present through the address, must be GONE after the strike.
        Returns (path_nodes, impact_frame) or None.
        """
        imp_est = ball_impact_estimate(grays, b, n) if not loose else None
        tk_est = ball_takeaway_estimate(grays, b, imp_est, n) if not loose else None
        lim = imp_est if imp_est is not None else n
        if tk_est is not None and lim - tk_est < 20:
            tk_est = None        # degenerate (e.g. dark head on dark mat)
        if imp_est is not None:
            source = np.arange(0, max(10, imp_est - 20))
            sink = np.arange(max(0, imp_est - 10), min(n, imp_est + 14))
        else:
            source = np.arange(0, int(n * 0.7))
            sink = np.arange(int(n * 0.3), n)
        if tk_est is not None:
            hi = imp_est - 10 if imp_est is not None else n
            source = np.arange(max(0, tk_est - 3),
                               max(min(tk_est + 18, hi), tk_est + 2))
        # apex: well above the ball AND above the golfer's head
        apex_y = b[1] - 0.30 * (h * SCALE)
        if sh5 is not None:
            apex_y = min(apex_y, sh5 - 0.10 * (h * SCALE))
        p = solve_path(cand_by_frame, b, apex_y, n, h * SCALE,
                       source, sink, body_by_frame=body_s)
        if not p or len(p) < 12 or (p[-1][0] - p[0][0]) < 20:
            if progress:
                progress(f"   stage: path={'none' if not p else (len(p), p[0][0], p[-1][0])}")
            return None
        # impact = a return to the anchor AFTER the path has cleared the
        # apex threshold (NOT "after the path's highest point" — an iron
        # follow-through finishes higher than the backswing top). The path
        # may hover near the anchor pre-swing and junk spikes can fake an
        # early apex, so EVERY post-apex return is checked against the
        # un-fakeable signal: the anchor's local contrast, present through
        # the address, must be GONE after the strike. The first return that
        # validates is the impact.
        near_r = max(4.0 * b[2], 0.032 * h * SCALE)   # >= the sink anchor radius
        sig = ball_pop(b)
        pre_med = float(np.median(sig[:max(1, p[0][0] - 2)])) if p[0][0] > 9 else None
        # All post-apex returns to the anchor are impact candidates; the
        # strike is the one where the anchor's signal collapses HARDEST
        # (ball/clubhead gone). Strong anchors must collapse outright; weak
        # anchors (small in patch, littered ground) use relative collapse.
        seen_apex = False
        returns = []
        for j in range(len(p)):
            if p[j][2] < apex_y:
                seen_apex = True
                continue
            if seen_apex and np.hypot(p[j][1] - b[0], p[j][2] - b[1]) <= near_r:
                t_try = p[j][0]
                post = sig[min(n - 1, t_try + 5):min(n, t_try + 40)]
                if len(post) >= 6 and pre_med and pre_med > 1e-6:
                    returns.append((float(np.median(post)) / pre_med, j))
                else:
                    returns.append((1.0, j))
        if not returns:
            if progress:
                progress(f"   stage: path {len(p)} span {p[0][0]}..{p[-1][0]} no post-apex return")
            return None
        strong = pre_med is not None and pre_med >= 35
        if strong:
            # the strike is where the anchor signal collapses hardest
            ratio, imp_j = min(returns)
        else:
            # weak signal: collapse is noise — the strike is the LAST return
            # (the path's sink ends at the anchor by construction)
            ratio, imp_j = returns[-1]
        if strong and ratio > 0.55:
            if progress:
                progress(f"   stage: strong anchor, best collapse only {ratio:.2f} — no strike")
            return None
        return p[:imp_j + 1], p[imp_j][0], ratio

    # Synthesized anchor from motion density: the strike zone is where
    # ground-level motion CONCENTRATES across the first 3/4 of the clip (the
    # clubhead hovers, waggles, leaves and returns to one spot). Catches the
    # hidden-ball case — ball occluded behind the clubhead at address, where
    # no appearance candidate exists at the strike point.
    dens = {}
    cell_a = max(10.0, (h * SCALE) / 40.0)
    # ground band = clearly below the hips (the club rests at ground level;
    # a fixed fraction of frame height catches the hands on tight framings)
    if body_px_by_frame:
        hip_med = float(np.median([p[1] for p in body_px_by_frame.values()])) * SCALE
        ground_y = hip_med + 0.10 * (h * SCALE)
    else:
        ground_y = 0.60 * (h * SCALE)
    for t, cands in cand_by_frame.items():
        if t > n * 0.75:
            continue
        for (x, y, _a, _k) in cands:
            if y > ground_y:
                key3 = (int(x / cell_a), int(y / cell_a))
                dens[key3] = dens.get(key3, 0) + 1
    if dens:
        (kx, ky), cnt = max(dens.items(), key=lambda kv: kv[1])
        if cnt >= 6:
            mb = ((kx + 0.5) * cell_a, (ky + 0.5) * cell_a, 0.006 * (h * SCALE))
            if not any(np.hypot(mb[0] - s[0], mb[1] - s[1]) < 4 * max(mb[2], s[2])
                       for s in ball_cands):
                ball_cands.insert(0, mb)   # most physical anchor: try first

    # Try every anchor config, keep ALL accepted ones, choose the config with
    # the STRONGEST anchor collapse at impact (with path size as tiebreak).
    # First-accept order proved fragile: a weak junk config must never shadow
    # a strong true one.
    ball_s, path, t_impact = None, None, None
    if progress:
        progress(f"anchors: {[(round(b[0]), round(b[1]), round(b[2],1)) for b in ball_cands]}")
    accepted = []
    for b in ball_cands[:7]:
        for loose in (False, True):
            r = try_ball(b, loose=loose)
            if progress:
                progress(f"try ({round(b[0])},{round(b[1])}) loose={loose}: "
                         f"{'ACCEPT imp=' + str(r[1]) + f' collapse={r[2]:.2f}' if r else 'reject'}")
            if r is not None:
                accepted.append((b, r))
                break               # measured + loose for same anchor agree enough
    if accepted:
        def score(item):
            _b, (p_, _t, ratio_) = item
            return (1.0 - ratio_) + 0.0015 * len(p_)
        ball_s, (path, t_impact, _ratio) = max(accepted, key=score)
    if path is None or len(path) < 8:
        return None
    ball_pair = None
    bx, by, br = (ball_s[0] / SCALE, ball_s[1] / SCALE, ball_s[2] / SCALE)

    # --- fill skipped frames + upscale + smooth ---
    pf = np.array([p[0] for p in path])
    px = np.array([p[1] for p in path]) / SCALE
    py = np.array([p[2] for p in path]) / SCALE
    t0, t1 = int(pf[0]), int(pf[-1])
    ts = np.arange(t0, t1 + 1)
    fx = np.interp(ts, pf, px)
    fy = np.interp(ts, pf, py)
    win = min(11, len(ts) if len(ts) % 2 == 1 else len(ts) - 1)
    if win >= 5:
        fx = savgol_filter(fx, win, 2)
        fy = savgol_filter(fy, win, 2)

    # --- takeaway & impact from the path itself ---
    dist_ball = np.hypot(fx - bx, fy - by)
    leave_r = max(3.0 * br, 0.02 * h)
    # takeaway: the last frame before the apex where the head is both SLOW
    # and at GROUND level — i.e. still addressing. A waggling hover pauses
    # repeatedly; the swing, once started, never stops until impact. (The
    # slo-mo hover at the TOP is slow too, but it isn't at ground level.)
    apex_i = int(np.argmin(fy))
    # last pre-apex frame still in the anchor's neighborhood — safe-side:
    # may start during a pre-swing hover (a small knot at the ball), but
    # never cuts away real swing
    nr = max(5.0 * br, 0.05 * h)
    near_early = np.nonzero(dist_ball[:max(1, apex_i)] <= nr)[0]
    takeaway = int(ts[near_early[-1]]) if len(near_early) else t0
    # impact: validated during candidate acceptance (the ball's contrast pop
    # collapses there); refine to the closest approach on the smoothed trace
    # within a few frames of it.
    w0 = max(0, int(t_impact - t0) - 6)
    w1 = min(len(ts), int(t_impact - t0) + 7)
    impact = int(ts[w0 + int(np.argmin(dist_ball[w0:w1]))]) if w1 > w0 else int(t_impact)

    pos = {int(t): (float(x), float(y)) for t, x, y in zip(ts, fx, fy)}
    quality = len(pf) / max(1, (t1 - t0 + 1))
    return {
        "ball": (float(bx), float(by), float(br)),
        "positions": pos,            # full-res px, frames takeaway..impact++
        "takeaway": takeaway,
        "impact": impact,
        "path_frames": [int(t) for t in pf],
        "quality": float(quality),
        "ball_pair": ball_pair,
    }
