import { useState } from "react"
import Dashboard from "./components/Dashboard"
import Analyzer from "./components/Analyzer"
import Coach from "./components/Coach"
import "./App.css"

// Tiny, thin, minimal flag-on-a-green icon.
export function FlagIcon({ size = 26 }) {
  return (
    <svg
      className="masthead__flag"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="#5c6e51"
      strokeWidth="1"
      strokeLinecap="round"
    >
      <line x1="11" y1="3" x2="11" y2="17" />
      <path d="M11 4 L17.5 6.2 L11 8.4" fill="none" />
      <path d="M3 20 Q12 16.5 21 20" />
    </svg>
  )
}

export default function App() {
  const [view, setView] = useState("dashboard")
  // Current (unsaved) analyzed swing lives at app level so switching
  // between dashboard / analyzer / coach never loses it.
  const [swing, setSwing] = useState(null)

  return (
    <div className="app">
      {view === "dashboard" && (
        <>
          <header className="masthead">
            <FlagIcon />
            <h1 className="masthead__title">PERSONAL GOLF DASHBOARD</h1>
            <p className="masthead__sub">swing · bag · rounds · conditions</p>
          </header>
          <Dashboard onOpen={setView} />
        </>
      )}

      {view === "analyzer" && (
        <>
          <div className="crumb-bar">
            <button className="crumb-back" onClick={() => setView("dashboard")}>
              ← Dashboard
            </button>
            <span className="crumb-title">Swing Analyzer</span>
          </div>
          <Analyzer swing={swing} setSwing={setSwing} />
        </>
      )}

      {view === "coach" && (
        <>
          <div className="crumb-bar">
            <button className="crumb-back" onClick={() => setView("dashboard")}>
              ← Dashboard
            </button>
            <span className="crumb-title">Swing Coach</span>
          </div>
          <Coach currentSwing={swing} />
        </>
      )}

      <footer className="foot">fairways &amp; greens</footer>
    </div>
  )
}
