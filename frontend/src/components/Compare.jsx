import { useEffect, useRef, useState } from "react"
import SwingPlayer from "./SwingPlayer"
import { API } from "../lib/store"

/*
 * Side-by-side comparison, SYNCED AT IMPACT.
 *
 * Each analyzed swing knows its impact frame. The master slider scrubs both
 * videos in lockstep on an impact-relative timeline: 0 = the moment each club
 * strikes the ball, negative = seconds before impact, positive = after.
 * "Play both" starts the videos aligned so they reach impact together.
 * The per-video controls still work for driving one side alone.
 */

function entryLabel(e) {
  const base = e.name || e.original_filename || e.video_id.slice(0, 8)
  return e.kind === "pro" ? `★ ${base}` : base
}

function Slot({ library, value, onPick, exclude }) {
  return (
    <select value={value} onChange={e => onPick(e.target.value)}>
      <option value="">— pick a swing —</option>
      {library.filter(e => e.video_id !== exclude).map(e => (
        <option key={e.video_id} value={e.video_id}>{entryLabel(e)}</option>
      ))}
    </select>
  )
}

export default function Compare({ library }) {
  const [leftId, setLeftId] = useState("")
  const [rightId, setRightId] = useState("")
  const [left, setLeft] = useState(null)
  const [right, setRight] = useState(null)
  const [offset, setOffset] = useState(0)        // seconds relative to impact
  const leftVid = useRef(null)
  const rightVid = useRef(null)

  useEffect(() => { load(leftId, setLeft) }, [leftId])      // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(rightId, setRight) }, [rightId])   // eslint-disable-line react-hooks/exhaustive-deps

  async function load(id, set) {
    if (!id) return set(null)
    const entry = library.find(e => e.video_id === id)
    if (!entry) return set(null)
    const analysis = await (await fetch(`${API}${entry.analysis_url}`)).json()
    set({ videoUrl: `${API}${entry.video_url}`, analysis, name: entryLabel(entry) })
  }

  function impactTime(side) {
    const m = side?.analysis?.meta
    if (!m) return 0
    const imp = m.swing?.impact_frame ?? Math.floor(m.total_frames * 0.6)
    return imp / m.fps
  }

  // master slider range: impact-relative seconds available on BOTH videos
  let lo = -3, hi = 2
  if (left && right) {
    const li = impactTime(left), ri = impactTime(right)
    const lDur = left.analysis.meta.duration_sec, rDur = right.analysis.meta.duration_sec
    lo = -Math.min(li, ri)
    hi = Math.min(lDur - li, rDur - ri)
    lo = Math.max(lo, -12)
    hi = Math.min(hi, 8)
  }

  function seekBoth(off) {
    setOffset(off)
    if (left && leftVid.current) {
      leftVid.current.currentTime = Math.max(0, impactTime(left) + off)
    }
    if (right && rightVid.current) {
      rightVid.current.currentTime = Math.max(0, impactTime(right) + off)
    }
  }

  function playBoth() {
    if (!leftVid.current || !rightVid.current) return
    seekBoth(offset)
    leftVid.current.play()
    rightVid.current.play()
  }

  function pauseBoth() {
    leftVid.current?.pause()
    rightVid.current?.pause()
  }

  const JUMPS = [
    ["Takeaway", s => -(impactTime(s) - (s.analysis.meta.swing?.takeaway_frame ?? 0) / s.analysis.meta.fps)],
    ["Top", s => -(impactTime(s) - (s.analysis.meta.swing?.top_frame ?? 0) / s.analysis.meta.fps)],
    ["Impact", () => 0],
  ]

  return (
    <div>
      {library.length < 2 ? (
        <div className="library-empty">
          Save at least two swings (yours or the pros') to compare them side by side.
        </div>
      ) : (
        <>
          <div className="compare__pickers">
            <Slot library={library} value={leftId} onPick={setLeftId} exclude={rightId} />
            <Slot library={library} value={rightId} onPick={setRightId} exclude={leftId} />
          </div>

          {left && right && (
            <div className="compare-sync">
              <div className="compare__controls">
                <button className="btn-solid" onClick={playBoth}>Play both</button>
                <button className="btn-line" onClick={pauseBoth}>Pause both</button>
                {JUMPS.map(([label, fn]) => (
                  <button
                    key={label}
                    className="btn-line"
                    onClick={() => {
                      pauseBoth()
                      // jump to the LEFT swing's phase moment; both stay impact-aligned
                      seekBoth(Math.max(lo, Math.min(hi, fn(left))))
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="compare-sync__slider">
                <span className="compare-sync__label">−{Math.abs(lo).toFixed(1)}s</span>
                <input
                  type="range"
                  min={lo}
                  max={hi}
                  step="0.02"
                  value={Math.max(lo, Math.min(hi, offset))}
                  onChange={e => { pauseBoth(); seekBoth(+e.target.value) }}
                />
                <span className="compare-sync__label">+{hi.toFixed(1)}s</span>
              </div>
              <div className="compare-sync__hint">
                {offset === 0
                  ? "⬥ IMPACT — both clubs on the ball"
                  : `${offset > 0 ? "+" : ""}${offset.toFixed(2)}s from impact (synced)`}
              </div>
            </div>
          )}

          <div className="compare__grid">
            {left && (
              <SwingPlayer
                videoUrl={left.videoUrl}
                analysis={left.analysis}
                compact
                onVideoEl={el => { leftVid.current = el }}
              />
            )}
            {right && (
              <SwingPlayer
                videoUrl={right.videoUrl}
                analysis={right.analysis}
                compact
                onVideoEl={el => { rightVid.current = el }}
              />
            )}
          </div>
        </>
      )}
    </div>
  )
}
