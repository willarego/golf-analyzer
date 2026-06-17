import { useEffect, useState } from "react"
import { API, useStored } from "../lib/store"

const yt = q => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`

/* ---------- rule-based analysis of the latest swing ---------- */

function buildAdvice(swing) {
  const out = []
  if (!swing) return out
  const s = swing

  if (s.tempo_ratio != null) {
    if (s.tempo_ratio < 2.2) {
      out.push({
        warn: true,
        title: `Tempo ${s.tempo_ratio}:1 — backswing is rushed`,
        body:
          "Tour players average close to 3:1 (backswing three times longer than the downswing). " +
          "A hurried backswing steals your transition sequence and costs both contact and speed. " +
          "Count “one-two-three” going back, “one” coming down.",
        links: [
          ["3:1 tempo drills", yt("golf 3 to 1 tempo drill")],
          ["Tour Tempo explained", yt("tour tempo golf swing explained")],
        ],
      })
    } else if (s.tempo_ratio > 3.8) {
      out.push({
        warn: true,
        title: `Tempo ${s.tempo_ratio}:1 — backswing drifts`,
        body:
          "Your backswing is long and slow relative to the downswing, which often means a pause " +
          "or drift at the top and a downswing that has to play catch-up. Feel a continuous, " +
          "connected turn back and through.",
        links: [["Smooth transition drills", yt("golf transition drill smooth tempo")]],
      })
    } else {
      out.push({
        title: `Tempo ${s.tempo_ratio}:1 — right in the window`,
        body: "Backswing-to-downswing ratio is close to the 3:1 tour benchmark. Keep it.",
        links: [],
      })
    }
  }

  if (s.max_spine_delta_deg != null) {
    if (Math.abs(s.max_spine_delta_deg) > 8) {
      out.push({
        warn: true,
        title: `Spine angle moves ${Math.abs(s.max_spine_delta_deg)}° during the swing`,
        body:
          "Your spine tilt changes a lot between address and impact — usually early extension " +
          "(standing up through the ball) or a dip. That changes the low point and forces your " +
          "hands to rescue contact. Practice keeping your belt buckle back through impact.",
        links: [
          ["Early extension fixes", yt("golf early extension drill")],
          ["Maintain posture drill", yt("golf maintain spine angle drill chair")],
        ],
      })
    } else {
      out.push({
        title: `Posture holds (±${Math.abs(s.max_spine_delta_deg)}°)`,
        body: "Spine angle stays close to its address value through the strike — a big consistency win.",
        links: [],
      })
    }
  }

  if (s.max_hip_sway_px != null && s.frame_width) {
    const pct = Math.abs(s.max_hip_sway_px) / s.frame_width
    if (pct > 0.06) {
      out.push({
        warn: true,
        title: "Hips slide more than they turn",
        body:
          "Your hip center moves laterally a long way during the swing. Some shift is good, but a " +
          "slide past the trail foot makes low-point control and sequencing hard. Feel the trail " +
          "hip turn behind you rather than away from the target.",
        links: [
          ["Stop swaying drills", yt("golf hip sway drill")],
          ["Turn vs slide", yt("golf hip turn vs slide drill")],
        ],
      })
    } else {
      out.push({
        title: "Lower body is stable",
        body: "Hip center stays centered — pressure shift without sway. That's the foundation working.",
        links: [],
      })
    }
  }

  return out
}

/* ---------- trouble areas ---------- */

const TROUBLE = {
  Driving: [
    { label: "Slice", tip: "Almost always an out-to-in path with an open face. Strengthen the grip slightly and rehearse swinging out to right field.", q: "fix golf slice driver drill" },
    { label: "Hook", tip: "Club face closing too fast relative to path. Quiet the hands; feel the chest keep turning through.", q: "fix golf hook drill" },
    { label: "Low launch / spin", tip: "Tee it higher, ball more forward, and hit up on it — positive attack angle adds carry for free.", q: "hit up on driver drill launch angle" },
    { label: "Distance", tip: "Speed comes from sequence (ground → hips → torso → arms), not effort. Train speed separately from technique.", q: "golf swing speed training drills" },
    { label: "Consistency off the tee", tip: "Shorten the backswing slightly and prioritize center-face contact — strike beats speed.", q: "driver consistency drill center strike" },
  ],
  Irons: [
    { label: "Fat shots", tip: "Low point is behind the ball — usually weight hanging back. Drill: pressure to lead side before the arms swing down.", q: "golf fat shot fix drill low point" },
    { label: "Thin shots", tip: "Often the same low-point problem as fat shots, rescued at the last instant. Fix the low point, not the lift.", q: "golf thin shot fix drill" },
    { label: "Pulls", tip: "Out-to-in path with a square face. Check alignment first, then path.", q: "golf pulled iron shots fix" },
    { label: "Distance control", tip: "Build a 3/4 swing you trust for each iron — most amateurs have one speed: max.", q: "iron distance control drill" },
  ],
  Approach: [
    { label: "Wedge distances", tip: "Build a clock system: 3 backswing lengths × 3 wedges = 9 stock numbers you actually know.", q: "wedge distance clock system drill" },
    { label: "Spin control", tip: "Clean grooves, fresh-ish ball, ball slightly back, strike first. Spin is mostly strike quality.", q: "how to spin wedges strike drill" },
    { label: "Trajectory windows", tip: "Learn one flight first (mid). Add the low one by moving ball back and finishing short.", q: "golf flight wedge lower trajectory drill" },
  ],
  "Short Game": [
    { label: "Chipping contact", tip: "Weight left, shaft neutral, rock the shoulders. Eliminate the wrist flick and the fat/thin two-miss pattern goes away.", q: "chipping contact drill weight forward" },
    { label: "Chunked chips", tip: "Usually trying to help the ball up. Trust loft: ball back of center, hands ahead, brush the grass.", q: "stop chunking chips drill" },
    { label: "Tight lies", tip: "Use the bounce — slight open face, shallow entry. A putter or hybrid is also a real option.", q: "tight lie chip shot technique" },
    { label: "Distance on pitches", tip: "Control distance with backswing length and rotation speed, never with deceleration.", q: "pitch shot distance control drill" },
  ],
  Sand: [
    { label: "Getting out reliably", tip: "Open face, enter the sand 2 inches behind, and commit — the splash carries the ball out.", q: "bunker basics drill splash sand" },
    { label: "Fried egg / buried", tip: "Square or close the face slightly, dig steeper, expect rollout with no spin.", q: "buried lie bunker shot technique" },
    { label: "Distance from sand", tip: "Same splash, vary follow-through length. Never change the entry point.", q: "bunker distance control drill" },
    { label: "Thin out of bunker", tip: "Usually lifting out of the shot. Keep your chest down through the splash.", q: "thin bunker shot fix drill" },
  ],
  Putting: [
    { label: "Lag putting", tip: "Distance beats line outside 20 feet. Drill: ladder putts to 20/30/40 feet, eyes on the hole.", q: "lag putting drill ladder" },
    { label: "Short putt misses", tip: "Most 3-6 footers miss from face angle. Use a gate drill and a dead-straight 4-footer routine.", q: "putting gate drill short putts" },
    { label: "Green reading", tip: "Read from the low side, pick an apex point, and commit. Indecision moves the hands.", q: "green reading basics aimpoint" },
    { label: "Start line", tip: "A chalk line or two tees teaches you whether aim or stroke is the problem — they need different fixes.", q: "putting start line chalk line drill" },
  ],
}

/* ---------- component ---------- */

export default function Coach({ currentSwing }) {
  const [latest, setLatest] = useState(null)
  const [source, setSource] = useState(null)
  const [openCat, setOpenCat] = useState("Driving")
  const [selected, setSelected] = useStored("golf.trouble", [])

  useEffect(() => {
    // Prefer the swing open in the analyzer; fall back to newest library entry.
    if (currentSwing?.analysis?.meta?.swing) {
      setLatest({
        ...currentSwing.analysis.meta.swing,
        frame_width: currentSwing.analysis.meta.width,
      })
      setSource(currentSwing.filename || "current analyzer session")
      return
    }
    fetch(`${API}/library`)
      .then(r => r.json())
      .then(async lib => {
        if (!lib.length) return
        const a = await (await fetch(`${API}${lib[0].analysis_url}`)).json()
        if (a?.meta?.swing) {
          setLatest({ ...a.meta.swing, frame_width: a.meta.width })
          setSource(lib[0].name || lib[0].original_filename || "latest saved swing")
        }
      })
      .catch(() => {})
  }, [currentSwing])

  const advice = buildAdvice(latest)

  function toggle(cat, label) {
    const key = `${cat} › ${label}`
    setSelected(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    )
  }

  const selectedItems = []
  for (const [cat, items] of Object.entries(TROUBLE)) {
    for (const item of items) {
      if (selected.includes(`${cat} › ${item.label}`)) {
        selectedItems.push({ cat, ...item })
      }
    }
  }

  return (
    <main className="module">
      <div className="coach-grid">
        <section className="card">
          <h2 className="card__title">
            Swing Read
            {source && <span className="hint">based on: {source}</span>}
          </h2>

          {!latest && (
            <p style={{ fontSize: "0.8rem", color: "var(--muted)", lineHeight: 1.6 }}>
              No analyzed swing found yet. Run a video through the Swing
              Analyzer (and save it to your library) and the coach will read
              tempo, posture, and lower-body movement from it.
            </p>
          )}

          {latest && (
            <>
              <div style={{ marginBottom: "1rem" }}>
                <div className="metric-row"><span>Tempo (backswing : downswing)</span><span>{latest.tempo_ratio ?? "—"}{latest.tempo_ratio ? ":1" : ""}</span></div>
                <div className="metric-row"><span>Max spine-angle change</span><span>{latest.max_spine_delta_deg ?? "—"}°</span></div>
                <div className="metric-row"><span>Max hip sway</span><span>{latest.max_hip_sway_px ?? "—"} px</span></div>
                <div className="metric-row"><span>Clubhead tracking coverage</span><span>{latest.club_trace_coverage != null ? `${Math.round(latest.club_trace_coverage * 100)}%` : "—"}</span></div>
              </div>

              {advice.map((a, i) => (
                <div className={`advice ${a.warn ? "advice--warn" : ""}`} key={i}>
                  <h3 className="advice__title">{a.title}</h3>
                  <p className="advice__body">{a.body}</p>
                  {a.links.length > 0 && (
                    <div className="advice__links">
                      {a.links.map(([label, href]) => (
                        <a key={href} href={href} target="_blank" rel="noreferrer">▶ {label}</a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
        </section>

        <section className="card">
          <h2 className="card__title">What's giving you trouble?</h2>

          {Object.entries(TROUBLE).map(([cat, items]) => (
            <div className="trouble__cat" key={cat}>
              <button
                className="trouble__cat-head"
                onClick={() => setOpenCat(openCat === cat ? null : cat)}
              >
                {cat}
                <span>{openCat === cat ? "—" : "+"}</span>
              </button>
              {openCat === cat && (
                <div className="trouble__items">
                  {items.map(item => (
                    <label className="trouble__item" key={item.label}>
                      <input
                        type="checkbox"
                        checked={selected.includes(`${cat} › ${item.label}`)}
                        onChange={() => toggle(cat, item.label)}
                      />
                      {item.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}

          {selectedItems.length > 0 && (
            <div className="trouble__selected">
              <h2 className="card__title">Your focus list</h2>
              {selectedItems.map(item => (
                <div className="advice advice--warn" key={`${item.cat}-${item.label}`}>
                  <h3 className="advice__title">{item.cat} › {item.label}</h3>
                  <p className="advice__body">{item.tip}</p>
                  <div className="advice__links">
                    <a href={yt(item.q)} target="_blank" rel="noreferrer">▶ Drill videos</a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
