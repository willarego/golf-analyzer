import { useState } from "react"
import SwingPlayer from "./SwingPlayer"
import { API } from "../lib/store"

/*
 * Reference swings from the best players in the world — local slow-motion
 * MP4 clips run through the same analysis pipeline as your swings, so they
 * carry the same body overlays and clubhead tracer, live in your library,
 * and can be put side-by-side with your own swings in Compare.
 */

const ANGLE_LABEL = { dtl: "Behind (down the line)", "face-on": "Straight on (face on)" }
const PLAYER_ORDER = [
  "Scottie Scheffler", "Rory McIlroy", "Jon Rahm", "Xander Schauffele", "Justin Thomas",
]

function ProClip({ entry }) {
  const [swing, setSwing] = useState(null)
  const [loading, setLoading] = useState(false)

  async function open() {
    setLoading(true)
    try {
      const analysis = await (await fetch(`${API}${entry.analysis_url}`)).json()
      setSwing({ videoUrl: `${API}${entry.video_url}`, analysis })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="pro-clip">
      <div className="pro-card__angle">{ANGLE_LABEL[entry.angle] || entry.angle}</div>
      {swing ? (
        <SwingPlayer videoUrl={swing.videoUrl} analysis={swing.analysis} compact />
      ) : (
        <button className="pro-clip__load" onClick={open} disabled={loading}>
          {loading ? "Loading analysis…" : "▶ Load swing + tracers"}
        </button>
      )}
    </div>
  )
}

export default function ProPortfolio({ library }) {
  const pros = library.filter(e => e.kind === "pro")

  if (pros.length === 0) {
    return (
      <div className="library-empty">
        Pro swings are still being processed through the analysis pipeline —
        check back in a few minutes. They'll appear here and in Compare.
      </div>
    )
  }

  const byPlayer = new Map()
  for (const e of pros) {
    if (!byPlayer.has(e.player)) byPlayer.set(e.player, [])
    byPlayer.get(e.player).push(e)
  }
  const players = [...byPlayer.keys()].sort(
    (a, b) => PLAYER_ORDER.indexOf(a) - PLAYER_ORDER.indexOf(b)
  )

  return (
    <div className="pros-grid">
      {players.map(player => (
        <div className="pro-card" key={player}>
          <h3 className="pro-card__name">{player}</h3>
          <p className="pro-card__tag">
            Slow-motion reference swing{byPlayer.get(player).length > 1 ? "s" : ""} —
            same overlays and tracer as your own. Pick them in Compare to go
            head-to-head.
          </p>
          <div className="pro-card__videos">
            {byPlayer.get(player).map(e => <ProClip entry={e} key={e.video_id} />)}
          </div>
        </div>
      ))}
    </div>
  )
}
