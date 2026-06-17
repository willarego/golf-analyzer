import { useState } from "react"
import { useStored, todayISO } from "../lib/store"

export default function Notes() {
  const [notes, setNotes] = useStored("golf.notes", [])
  const [text, setText] = useState("")

  function add(e) {
    e.preventDefault()
    if (!text.trim()) return
    setNotes(prev => [{ id: Date.now(), text: text.trim(), date: todayISO() }, ...prev])
    setText("")
  }

  return (
    <div>
      {notes.length === 0 && (
        <p style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
          Swing thoughts, lesson takeaways, things to remember on the first tee.
        </p>
      )}
      {notes.slice(0, 6).map(n => (
        <div className="notes__item" key={n.id}>
          <span>{n.text}</span>
          <span className="notes__date">{n.date}</span>
        </div>
      ))}
      <form className="notes__form" onSubmit={add}>
        <input
          placeholder="e.g. slow takeaway, finish high"
          value={text}
          onChange={e => setText(e.target.value)}
        />
        <button className="btn-line" type="submit">Save</button>
      </form>
    </div>
  )
}
