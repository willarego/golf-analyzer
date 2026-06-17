import { useEffect, useMemo, useRef, useState } from "react"

/*
 * Overhead (bird's-eye) view of THIS swing's club path through impact,
 * reconstructed from the tracked clubhead positions in the analyzed video.
 *
 * Reconstruction: the camera sees the swing in the image plane (x = along
 * the target line, y = height). Overhead depth (in/out relative to the ball
 * line) is not directly observable from one camera, so we project the real
 * path onto an assumed inclined swing plane (~55°): the higher the clubhead
 * is above the ball, the farther inside the ball-line it sits. The lateral
 * (along-target) motion is measured directly. Labeled accordingly — this is
 * a reconstruction, not a second camera.
 */

const PLANE_DEG = 55
const VB = { w: 420, h: 300 }
const BALL_PT = { x: 285, y: 150 }   // ball fixed on canvas, path flows in

function reconstruct(swing) {
  const seg = swing?.impact_segment
  const ball = swing?.ball
  if (!seg || seg.length < 6 || !ball) return null

  const tanP = Math.tan((PLANE_DEG * Math.PI) / 180)
  // overhead coords relative to ball: X lateral (image x), Z depth (inside +)
  const pts = seg.map(p => ({
    f: p.f,
    X: p.x - ball.x,
    Z: (ball.y - p.y) / tanP,
  }))

  const exit = swing.impact_exit
  const exitVec = exit
    ? { X: exit.vx, Z: -exit.vy / tanP }
    : null

  // direction of play: at impact the club moves toward the target
  const dir = exitVec && exitVec.X !== 0 ? Math.sign(exitVec.X) : -1

  // path angle vs target line at impact (in-to-out positive)
  let pathDeg = null
  if (exitVec && (Math.abs(exitVec.X) + Math.abs(exitVec.Z)) > 1e-9) {
    // angle between exit direction and pure-lateral (target) direction
    pathDeg = (Math.atan2(-exitVec.Z * dir, Math.abs(exitVec.X)) * 180) / Math.PI
    // positive = exiting toward the far side (in-to-out for the reconstruction)
    pathDeg = Math.round(pathDeg * 10) / 10
  }

  // attack angle straight from the image plane (no assumption needed)
  let attackDeg = null
  if (exit && Math.abs(exit.vx) > 1e-9) {
    attackDeg = (Math.atan2(exit.vy, Math.abs(exit.vx)) * 180) / Math.PI
    attackDeg = Math.round(attackDeg * 10) / 10   // + = still descending
  }

  return { pts, exitVec, dir, pathDeg, attackDeg }
}

function buildGeometry(rec) {
  const { pts, exitVec, dir } = rec
  // scale: fit approach extent; close-up on the strike zone
  const lastN = pts.slice(-Math.min(pts.length, 26))
  const maxAbs = Math.max(
    ...lastN.map(p => Math.abs(p.X)),
    ...lastN.map(p => Math.abs(p.Z)),
    0.05
  )
  const scale = 165 / maxAbs                      // px per normalized unit
  const toCanvas = p => ({
    x: BALL_PT.x + p.X * scale * -dir,            // flow approach from the left
    y: BALL_PT.y - p.Z * scale,                   // inside (golfer) = below
  })

  const approach = lastN.map(toCanvas)
  // exit: extrapolate ~10 frames of motion past impact
  const exitPts = []
  if (exitVec) {
    for (let k = 1; k <= 10; k++) {
      exitPts.push(toCanvas({
        X: exitVec.X * k * 1.0,
        Z: exitVec.Z * k * 1.0,
      }))
    }
  }
  return { approach, exitPts, scale }
}

// Overhead driver head: face edge + rounded crown, drawn at origin pointing +x.
function ClubHead({ x, y, angle }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      {/* hosel + shaft stub pointing back toward the golfer (below) */}
      <line x1="-2" y1="0" x2="-30" y2="34" stroke="#5a554a" strokeWidth="2.6" strokeLinecap="round" />
      {/* head: face is the flat leading edge (right side), crown bulges behind */}
      <path
        d="M 7 -11
           L 8.5 11
           C 4 16, -10 17, -18 10
           C -24 4, -24 -6, -17 -11
           C -10 -16, 2 -15, 7 -11 Z"
        fill="#3d382e"
        stroke="#2a2620"
        strokeWidth="1"
      />
      {/* face line */}
      <line x1="7" y1="-11" x2="8.5" y2="11" stroke="#9caf88" strokeWidth="2.4" />
      {/* face grooves hint */}
      <line x1="3.5" y1="-8" x2="4.6" y2="8" stroke="#6b6354" strokeWidth="0.8" />
    </g>
  )
}

export default function ImpactView({ analysis }) {
  const swing = analysis?.meta?.swing
  const rec = useMemo(() => (swing ? reconstruct(swing) : null), [swing])
  const geo = useMemo(() => (rec ? buildGeometry(rec) : null), [rec])

  const [t, setT] = useState(72)                 // 0..100, impact at 72
  const [playing, setPlaying] = useState(false)
  const rafRef = useRef(null)

  useEffect(() => {
    if (!playing) return
    let start = null
    const DUR = 3000
    function step(ts) {
      if (start === null) start = ts - (t / 100) * DUR
      const next = ((ts - start) / DUR) * 100
      if (next >= 100) { setT(100); setPlaying(false); return }
      setT(next)
      rafRef.current = requestAnimationFrame(step)
    }
    rafRef.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  if (!rec || !geo) {
    return (
      <div className="impact-view">
        <h2 className="card__title">Impact — Overhead View</h2>
        <p className="impact-view__note">
          The clubhead path could not be tracked through impact on this video,
          so there is no overhead reconstruction to show. Body overlays are
          unaffected.
        </p>
      </div>
    )
  }

  const { approach, exitPts } = geo
  const IMPACT_T = 72
  const total = approach.length - 1

  // club position along approach (t<=72) or exit (t>72)
  let club, tangent
  if (t <= IMPACT_T) {
    const u = (t / IMPACT_T) * total
    const i = Math.min(Math.floor(u), total - 1)
    const frac = u - i
    const a = approach[i], b = approach[i + 1]
    club = { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac }
    tangent = Math.atan2(b.y - a.y, b.x - a.x)
  } else {
    const u = ((t - IMPACT_T) / (100 - IMPACT_T)) * (exitPts.length - 1)
    const i = Math.min(Math.floor(u), Math.max(0, exitPts.length - 2))
    const frac = u - i
    const a = exitPts[i] || BALL_PT
    const b = exitPts[i + 1] || a
    club = { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac }
    tangent = Math.atan2(b.y - a.y, b.x - a.x)
  }

  const struck = t >= IMPACT_T
  // ball departs along the exit direction, slightly faster than the club
  let ballPos = BALL_PT
  if (struck && exitPts.length) {
    const u = ((t - IMPACT_T) / (100 - IMPACT_T)) * (exitPts.length - 1) * 1.6
    const i = Math.min(Math.floor(u), exitPts.length - 1)
    const a = exitPts[Math.max(0, i - 1)] || BALL_PT
    const b = exitPts[i] || a
    const frac = Math.min(1, u - (i - 1))
    ballPos = i === 0 ? BALL_PT : { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac }
  }

  const approachD = approach.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ")
  const traveledCount = t <= IMPACT_T ? Math.floor((t / IMPACT_T) * total) + 1 : approach.length
  const traveledD = approach.slice(0, traveledCount)
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ")

  const phase = t < IMPACT_T - 6 ? "Approach" : t <= IMPACT_T + 6 ? "Impact" : "Release"
  const tangentDeg = (tangent * 180) / Math.PI

  return (
    <div className="impact-view">
      <h2 className="card__title">
        Impact — Overhead View
        <span className="hint">from this swing's tracked path</span>
      </h2>

      <div className="impact-view__svg-wrap">
        <svg viewBox={`0 0 ${VB.w} ${VB.h}`} width="100%">
          {/* target line through the ball (lateral axis) */}
          <line x1="14" y1={BALL_PT.y} x2={VB.w - 14} y2={BALL_PT.y}
                stroke="#b6ab8d" strokeWidth="1" strokeDasharray="5 5" />
          <polygon points={`${VB.w - 14},${BALL_PT.y - 4} ${VB.w - 14},${BALL_PT.y + 4} ${VB.w - 5},${BALL_PT.y}`}
                   fill="#8c8268" />
          <text x={VB.w - 64} y={BALL_PT.y - 8} fontSize="9" fill="#8c8268" letterSpacing="1.5">TARGET</text>
          <text x="16" y={VB.h - 12} fontSize="8" fill="#a59a7e" letterSpacing="1">GOLFER SIDE ↓</text>

          {/* full approach path, faint; traveled portion solid */}
          <path d={approachD} fill="none" stroke="#cfc4a6" strokeWidth="1.5" strokeDasharray="3 4" />
          <path d={traveledD} fill="none" stroke="#7d6a4d" strokeWidth="2.2" />

          {/* exit (extrapolated from impact velocity) */}
          {struck && exitPts.length > 0 && (
            <path
              d={exitPts.map((p, i) => `${i === 0 ? `M ${BALL_PT.x} ${BALL_PT.y} L` : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ")}
              fill="none" stroke="#76876a" strokeWidth="1.4" strokeDasharray="4 4"
            />
          )}

          {/* impact flash */}
          {Math.abs(t - IMPACT_T) < 5 && (
            <g stroke="#a4574a" strokeWidth="1.4">
              {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => {
                const r = (deg * Math.PI) / 180
                return (
                  <line key={deg}
                        x1={BALL_PT.x + Math.cos(r) * 10} y1={BALL_PT.y + Math.sin(r) * 10}
                        x2={BALL_PT.x + Math.cos(r) * 17} y2={BALL_PT.y + Math.sin(r) * 17} />
                )
              })}
            </g>
          )}

          {/* ball */}
          <circle cx={ballPos.x} cy={ballPos.y} r="6" fill="#fff" stroke="#8c8268" strokeWidth="1" />

          {/* the club */}
          <ClubHead x={club.x} y={club.y} angle={tangentDeg} />
        </svg>
      </div>

      <div className="impact-view__controls">
        <button
          className="btn-line"
          onClick={() => {
            if (!playing && t >= 100) setT(0)
            setPlaying(p => !p)
          }}
        >
          {playing ? "Pause" : t >= 100 ? "Replay" : "Play"}
        </button>
        <input
          type="range" min="0" max="100" step="0.5" value={t}
          onChange={e => { setPlaying(false); setT(+e.target.value) }}
        />
        <span className="impact-view__phase">{phase}</span>
      </div>

      <div style={{ marginTop: "0.8rem" }}>
        {rec.pathDeg !== null && (
          <div className="metric-row">
            <span>Path through impact</span>
            <span>
              {Math.abs(rec.pathDeg) > 12
                ? "view-dependent — read the shape"
                : Math.abs(rec.pathDeg) < 1.5 ? "≈ square"
                : rec.pathDeg > 0 ? `~${rec.pathDeg}° in-to-out` : `~${Math.abs(rec.pathDeg)}° out-to-in`}
            </span>
          </div>
        )}
        {rec.attackDeg !== null && (
          <div className="metric-row">
            <span>Approach (camera view)</span>
            <span>{rec.attackDeg > 0 ? `${rec.attackDeg}° downward` : `${Math.abs(rec.attackDeg)}° upward`}</span>
          </div>
        )}
      </div>

      <p className="impact-view__note">
        Built from the clubhead positions tracked in this video — the curve is
        your club's real approach into the ball as the camera saw it. Depth
        (in/out) is reconstructed assuming a {PLANE_DEG}° swing plane and a
        face-on camera; from other camera angles, trust the shape over the
        numbers.
      </p>
    </div>
  )
}
