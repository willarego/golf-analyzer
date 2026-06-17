import { useEffect, useState } from "react"
import UploadZone from "./UploadZone"
import SwingPlayer from "./SwingPlayer"
import ImpactView from "./ImpactView"
import Compare from "./Compare"
import ProPortfolio from "./ProPortfolio"
import { API, todayISO } from "../lib/store"

const TABS = ["Analyze", "Library", "Compare", "Pros"]

export default function Analyzer({ swing, setSwing }) {
  const [tab, setTab] = useState("Analyze")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [library, setLibrary] = useState([])
  const [saveName, setSaveName] = useState("")
  const [saved, setSaved] = useState(false)

  function refreshLibrary() {
    fetch(`${API}/library`)
      .then(r => r.json())
      .then(setLibrary)
      .catch(() => {})
  }
  useEffect(refreshLibrary, [])

  async function handleUpload(file) {
    setLoading(true)
    setError(null)
    setSaved(false)
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await fetch(`${API}/upload`, { method: "POST", body: form })
      if (!res.ok) throw new Error(await res.text())
      const { video_id, video_url, analysis_url, meta, original_filename } = await res.json()
      const analysis = await (await fetch(`${API}${analysis_url}`)).json()
      setSwing({
        videoId: video_id,
        videoUrl: `${API}${video_url}`,
        analysis,
        meta,
        filename: original_filename,
        inLibrary: false,
      })
      setSaveName(original_filename?.replace(/\.[^.]+$/, "") || "My swing")
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function saveToLibrary() {
    if (!swing?.videoId) return
    const res = await fetch(`${API}/library/${swing.videoId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: saveName || "Untitled swing",
        original_filename: swing.filename,
        saved_at: todayISO(),
      }),
    })
    if (res.ok) {
      setSaved(true)
      setSwing({ ...swing, inLibrary: true })
      refreshLibrary()
    }
  }

  async function loadFromLibrary(entry) {
    setLoading(true)
    setError(null)
    setTab("Analyze")
    try {
      const analysis = await (await fetch(`${API}${entry.analysis_url}`)).json()
      setSwing({
        videoId: entry.video_id,
        videoUrl: `${API}${entry.video_url}`,
        analysis,
        meta: entry.meta,
        filename: entry.name || entry.original_filename,
        inLibrary: true,
      })
      setSaved(true)
    } catch (e) {
      setError("Could not load that swing: " + e.message)
    } finally {
      setLoading(false)
    }
  }

  async function removeFromLibrary(videoId) {
    await fetch(`${API}/library/${videoId}`, { method: "DELETE" })
    refreshLibrary()
  }

  return (
    <main className="module">
      <div className="module__tabs">
        {TABS.map(t => (
          <button
            key={t}
            className={`module__tab ${tab === t ? "module__tab--active" : ""}`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {error && (
        <div className="error">
          {error} <button className="btn-line" onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      {tab === "Analyze" && (
        <>
          {loading && (
            <div className="loading">
              <div className="spinner" />
              <p>Analyzing swing — pose, tracer, phases…</p>
            </div>
          )}

          {!loading && !swing && <UploadZone onUpload={handleUpload} />}

          {!loading && swing && (
            <div className="analyze-layout">
              <div>
                <SwingPlayer videoUrl={swing.videoUrl} analysis={swing.analysis} />
                {/* save bar below */}
                <div className="save-bar">
                  {swing.inLibrary || saved ? (
                    <>
                      <span className="save-bar__saved">✓ In your library</span>
                      <span style={{ flex: 1 }} />
                      <button className="btn-line" onClick={() => { setSwing(null); setSaved(false) }}>
                        Analyze another
                      </button>
                    </>
                  ) : (
                    <>
                      <input
                        value={saveName}
                        onChange={e => setSaveName(e.target.value)}
                        placeholder="Name this swing"
                      />
                      <button className="btn-solid" onClick={saveToLibrary}>
                        Save to library
                      </button>
                      <button className="btn-line" onClick={() => setSwing(null)}>
                        Discard
                      </button>
                    </>
                  )}
                </div>
              </div>
              <ImpactView analysis={swing.analysis} />
            </div>
          )}
        </>
      )}

      {tab === "Library" && (() => {
        const mine = library.filter(e => e.kind !== "pro")
        return mine.length === 0 ? (
          <div className="library-empty">
            Nothing saved yet. Analyze a swing, then choose “Save to library”.
          </div>
        ) : (
          <div className="library-grid">
            {mine.map(entry => (
              <div className="library-card" key={entry.video_id}>
                <p className="library-card__name">{entry.name || entry.original_filename || "Untitled swing"}</p>
                <p className="library-card__meta">
                  {entry.saved_at ? `${entry.saved_at} · ` : ""}
                  {entry.meta?.duration_sec}s · {Math.round(entry.meta?.fps || 0)} fps
                </p>
                <div className="library-card__actions">
                  <button className="btn-solid" onClick={() => loadFromLibrary(entry)}>Open</button>
                  <button className="btn-line btn-line--danger" onClick={() => removeFromLibrary(entry.video_id)}>
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      })()}

      {tab === "Compare" && <Compare library={library} />}

      {tab === "Pros" && <ProPortfolio library={library} />}
    </main>
  )
}
