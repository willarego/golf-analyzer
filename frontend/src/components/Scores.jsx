import { useState } from "react"
import { useStored, todayISO } from "../lib/store"

export default function Scores() {
  const [scores, setScores] = useStored("golf.scores", [])
  const [course, setCourse] = useState("")
  const [date, setDate] = useState(todayISO())
  const [score, setScore] = useState("")
  const [par, setPar] = useState("72")

  function add(e) {
    e.preventDefault()
    if (!course.trim() || !score) return
    setScores(prev => [
      { id: Date.now(), course: course.trim(), date, score: +score, par: +par || 72 },
      ...prev,
    ])
    setCourse("")
    setScore("")
  }

  function remove(id) {
    setScores(prev => prev.filter(s => s.id !== id))
  }

  return (
    <div>
      {scores.length === 0 && (
        <p style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
          No rounds logged yet — add your last round below.
        </p>
      )}
      {scores.slice(0, 8).map(s => {
        const diff = s.score - s.par
        return (
          <div className="scores__row" key={s.id}>
            <span className="scores__course">{s.course}</span>
            <span className="scores__date">{s.date}</span>
            <span className="scores__score">{s.score}</span>
            <span className={`scores__diff ${diff <= 0 ? "scores__diff--under" : "scores__diff--over"}`}>
              {diff === 0 ? "E" : diff > 0 ? `+${diff}` : diff}
            </span>
            <button className="bag__remove" onClick={() => remove(s.id)} title="Remove">×</button>
          </div>
        )
      })}

      <form className="scores__form" onSubmit={add}>
        <input placeholder="Course" value={course} onChange={e => setCourse(e.target.value)} />
        <input type="date" value={date} onChange={e => setDate(e.target.value)} />
        <input type="number" placeholder="Score" min="50" max="160" value={score} onChange={e => setScore(e.target.value)} />
        <input type="number" placeholder="Par" min="60" max="74" value={par} onChange={e => setPar(e.target.value)} />
        <button className="btn-line" type="submit">Log</button>
      </form>
    </div>
  )
}
