import { useState } from "react"
import { useStored, todayISO } from "../lib/store"

const TYPES = ["Range session", "Full round", "Short game", "Putting", "Sim / indoor"]

// Sessions per week for the last 12 weeks (oldest -> newest).
function weeklyCounts(entries) {
  const now = new Date()
  const weeks = Array.from({ length: 12 }, () => 0)
  for (const e of entries) {
    const days = (now - new Date(e.date)) / 86400000
    const w = Math.floor(days / 7)
    if (w >= 0 && w < 12) weeks[11 - w] += 1
  }
  return weeks
}

export default function PracticeLog() {
  const [entries, setEntries] = useStored("golf.practice", [])
  const [type, setType] = useState(TYPES[0])
  const [date, setDate] = useState(todayISO())

  function add(e) {
    e.preventDefault()
    setEntries(prev => [{ id: Date.now(), type, date }, ...prev])
  }

  const weeks = weeklyCounts(entries)
  const maxW = Math.max(1, ...weeks)
  const last30 = entries.filter(e => (new Date() - new Date(e.date)) / 86400000 <= 30).length
  const last7 = entries.filter(e => (new Date() - new Date(e.date)) / 86400000 <= 7).length

  return (
    <div>
      <div className="practice__stats">
        <div className="practice__stat"><b>{last7}</b><span>this week</span></div>
        <div className="practice__stat"><b>{last30}</b><span>last 30 days</span></div>
        <div className="practice__stat"><b>{entries.length}</b><span>all time</span></div>
      </div>

      <div className="practice__chart" title="Sessions per week, last 12 weeks">
        {weeks.map((n, i) => (
          <div className="practice__bar-wrap" key={i}>
            <div
              className={`practice__bar ${n === 0 ? "practice__bar--empty" : ""}`}
              style={n > 0 ? { height: `${(n / maxW) * 100}%` } : undefined}
            />
            {i === 0 && <span className="practice__wk">12w</span>}
            {i === 11 && <span className="practice__wk">now</span>}
          </div>
        ))}
      </div>

      <form className="practice__form" onSubmit={add}>
        <select value={type} onChange={e => setType(e.target.value)}>
          {TYPES.map(t => <option key={t}>{t}</option>)}
        </select>
        <input type="date" value={date} onChange={e => setDate(e.target.value)} />
        <button className="btn-line" type="submit">Log it</button>
      </form>

      {entries.length > 0 && (
        <div className="practice__recent">
          {entries.slice(0, 4).map(e => (
            <div key={e.id}><span>{e.type}</span><span>{e.date}</span></div>
          ))}
        </div>
      )}
    </div>
  )
}
