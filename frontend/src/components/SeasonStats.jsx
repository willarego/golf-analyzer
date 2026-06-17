export default function SeasonStats({ scores, practice }) {
  const diffs = scores.map(s => s.score - s.par)
  const best = scores.length ? Math.min(...diffs) : null
  const avg = scores.length
    ? (scores.reduce((a, s) => a + s.score, 0) / scores.length).toFixed(1)
    : null
  const last5 = diffs.slice(0, 5)
  const trend =
    last5.length >= 2 ? last5[0] - last5[last5.length - 1] : null

  const fmt = d =>
    d === null ? "—" : d === 0 ? "E" : d > 0 ? `+${d}` : `${d}`

  return (
    <div className="season">
      <div className="season__cell">
        <div className="season__num">{scores.length}</div>
        <div className="season__label">rounds logged</div>
      </div>
      <div className="season__cell">
        <div className="season__num">{avg ?? "—"}</div>
        <div className="season__label">avg score</div>
      </div>
      <div className="season__cell">
        <div className="season__num">{fmt(best)}</div>
        <div className="season__label">best vs par</div>
      </div>
      <div className="season__cell">
        <div className="season__num">{practice.length}</div>
        <div className="season__label">sessions logged</div>
      </div>
      {trend !== null && (
        <div className="season__cell" style={{ gridColumn: "span 2" }}>
          <div className="season__num">{trend < 0 ? "↓ improving" : trend > 0 ? "↑ climbing" : "→ steady"}</div>
          <div className="season__label">last 5 rounds vs par</div>
        </div>
      )}
    </div>
  )
}
