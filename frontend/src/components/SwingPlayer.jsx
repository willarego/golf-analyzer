import { useRef, useEffect, useState, useCallback } from "react"

// Always-on overlay palette. Vivid on purpose — these sit on top of video.
const C = {
  hips:      "#ff9d2e",
  shoulders: "#c77dff",
  spine:     "#ff4d4d",
  hands:     "#35e0c8",
  tracer:    "#ffb000",
  tracerTip: "#ffffff",
}

// Visibility threshold — matches backend VIS semantics
const VIS = 0.65

export default function SwingPlayer({ videoUrl, analysis, compact = false, onVideoEl }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const rafRef = useRef(null)
  const [currentFrame, setCurrentFrame] = useState(0)
  const totalFrames = analysis.meta.total_frames
  const fps = analysis.meta.fps
  const impactFrame = analysis.meta.swing?.impact_frame ?? totalFrames - 1

  const syncCanvasSize = useCallback(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return
    const w = video.clientWidth
    const h = video.clientHeight
    if (w > 0 && h > 0 && (canvas.width !== w || canvas.height !== h)) {
      canvas.width = w
      canvas.height = h
    }
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const ro = new ResizeObserver(syncCanvasSize)
    ro.observe(video)
    return () => ro.disconnect()
  }, [syncCanvasSize])

  const drawFrame = useCallback((frameData, frameIdx) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    const w = canvas.width
    const h = canvas.height
    ctx.clearRect(0, 0, w, h)
    if (!frameData?.landmarks) return
    const lms = frameData.landmarks

    function dot(x, y, color, r = 4.5) {
      ctx.beginPath()
      ctx.arc(x * w, y * h, r, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
    }
    function line(x1, y1, x2, y2, color, lw = 2) {
      ctx.beginPath()
      ctx.moveTo(x1 * w, y1 * h)
      ctx.lineTo(x2 * w, y2 * h)
      ctx.strokeStyle = color
      ctx.lineWidth = lw
      ctx.stroke()
    }
    function pair(group, color, connect = true) {
      const pts = lms[group]
      if (!pts) return
      for (const p of pts) if (p.visibility > VIS) dot(p.x, p.y, color)
      if (connect && pts.length === 2 &&
          pts[0].visibility > VIS && pts[1].visibility > VIS) {
        line(pts[0].x, pts[0].y, pts[1].x, pts[1].y, color, 1.5)
      }
    }

    // --- Clubhead tracer: accumulates from swing start, frozen at impact ---
    // Points exist only on frames [swing start, impact]; we draw every point
    // up to the current frame as one smooth curve (midpoint quadratic).
    const upto = Math.min(frameIdx, impactFrame)
    const pts = []
    for (let i = 0; i <= upto; i++) {
      const ch = analysis.frames[i]?.landmarks?.club_head
      if (ch) pts.push(ch)
    }
    if (pts.length > 1) {
      ctx.beginPath()
      ctx.moveTo(pts[0].x * w, pts[0].y * h)
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2
        const my = (pts[i].y + pts[i + 1].y) / 2
        ctx.quadraticCurveTo(pts[i].x * w, pts[i].y * h, mx * w, my * h)
      }
      ctx.strokeStyle = C.tracer
      ctx.lineWidth = 3
      ctx.lineCap = "round"
      ctx.lineJoin = "round"
      ctx.shadowColor = "rgba(255,176,0,0.55)"
      ctx.shadowBlur = 6
      ctx.stroke()
      ctx.shadowBlur = 0
    }
    // Tip dot only while the club is still being tracked (pre-impact)
    if (frameIdx <= impactFrame && pts.length > 0) {
      const tip = pts[pts.length - 1]
      dot(tip.x, tip.y, C.tracerTip, 5.5)
    }

    // --- Body overlays, always on ---
    pair("hips", C.hips)
    pair("shoulders", C.shoulders)
    pair("wrists", C.hands, false)
    if (lms.hands) for (const p of lms.hands) if (p.visibility > VIS) dot(p.x, p.y, C.hands, 3)

    if (lms.spine) {
      const { mid_hip, mid_shoulder } = lms.spine
      line(mid_hip.x, mid_hip.y, mid_shoulder.x, mid_shoulder.y, C.spine, 2.5)
    }

    // --- HUD (skipped in compact/compare mode) ---
    if (!compact && frameData.derived) {
      const d = frameData.derived
      const pad = 12
      const rows = []
      if (d.spine_angle_deg !== undefined) {
        const delta = d.spine_delta_deg !== undefined
          ? ` (${d.spine_delta_deg >= 0 ? "+" : ""}${d.spine_delta_deg}°)` : ""
        rows.push(["Spine", `${d.spine_angle_deg}°${delta}`])
      }
      if (d.hip_sway_px !== undefined) {
        rows.push(["Hip sway", `${d.hip_sway_px >= 0 ? "+" : ""}${d.hip_sway_px}px`])
      }
      const boxW = 196
      const boxH = 28 + rows.length * 19 + 8
      ctx.fillStyle = "rgba(20,18,14,0.6)"
      ctx.fillRect(pad, pad, boxW, boxH)
      ctx.fillStyle = "#fff"
      ctx.font = "600 16px -apple-system, sans-serif"
      ctx.fillText((d.phase || "—").toUpperCase(), pad + 10, pad + 22)
      ctx.font = "12px monospace"
      rows.forEach(([label, val], k) => {
        const y = pad + 42 + k * 19
        ctx.fillStyle = "#b9b2a3"
        ctx.fillText(label, pad + 10, y)
        ctx.fillStyle = "#fff"
        ctx.fillText(val, pad + 96, y)
      })
    }
  }, [analysis, impactFrame, compact])

  useEffect(() => {
    function tick() {
      const video = videoRef.current
      if (!video) return
      syncCanvasSize()
      const frame = Math.min(Math.round(video.currentTime * fps), totalFrames - 1)
      setCurrentFrame(frame)
      drawFrame(analysis.frames[frame], frame)
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, [fps, totalFrames, analysis, drawFrame, syncCanvasSize])

  return (
    <div className="swing-player">
      <div className="swing-player__video-wrap">
        <video
          ref={el => {
            videoRef.current = el
            if (onVideoEl) onVideoEl(el)
          }}
          src={videoUrl}
          controls
          playsInline
          className="swing-player__video"
        />
        <canvas ref={canvasRef} className="swing-player__canvas" />
      </div>
      {!compact && (
        <div className="swing-player__meta">
          Frame {currentFrame} / {totalFrames - 1} · {fps} fps · {analysis.meta.duration_sec}s
          {analysis.meta.swing?.tempo_ratio
            ? ` · tempo ${analysis.meta.swing.tempo_ratio}:1`
            : ""}
        </div>
      )}
    </div>
  )
}
