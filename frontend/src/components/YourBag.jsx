import { useState } from "react"
import { useStored } from "../lib/store"
import { CLUB_DB, CLUB_CATEGORIES } from "../data/clubs"
import "./YourBag.css"

// Display groups (App.css owns these styles) and picker-category mapping.
const GROUPS = ["Woods", "Hybrids", "Irons", "Wedges", "Putter"]
const CAT_TO_GROUP = {
  Driver: "Woods",
  Fairway: "Woods",
  Hybrid: "Hybrids",
  Irons: "Irons",
  Wedge: "Wedges",
  Putter: "Putter",
}

const STARTER_BAG = [
  { id: 1, cat: "Woods", name: "Driver", spec: "10.5°" },
  { id: 2, cat: "Woods", name: "3 Wood", spec: "15°" },
  { id: 3, cat: "Irons", name: "5–PW Iron Set", spec: "" },
  { id: 4, cat: "Wedges", name: "Sand Wedge", spec: "56°" },
  { id: 5, cat: "Putter", name: "Putter", spec: "34\"" },
]

export default function YourBag() {
  const [clubs, setClubs] = useStored("golf.bag", STARTER_BAG)

  // Picker state
  const [cat, setCat] = useState("Driver")
  const [brand, setBrand] = useState("")
  const [model, setModel] = useState("")
  const [spec, setSpec] = useState("")

  // Custom / other state
  const [custom, setCustom] = useState(false)
  const [customName, setCustomName] = useState("")
  const [customSpec, setCustomSpec] = useState("")

  const brands = Object.keys(CLUB_DB).filter(
    b => (CLUB_DB[b][cat] || []).length > 0
  )
  const models = (brand && CLUB_DB[brand]?.[cat]) || []
  const specs = models.find(m => m.model === model)?.specs || []

  function pickCat(next) {
    setCat(next)
    setBrand("")
    setModel("")
    setSpec("")
  }

  function pickBrand(next) {
    setBrand(next)
    setModel("")
    setSpec("")
  }

  function pickModel(next) {
    setModel(next)
    const m = models.find(x => x.model === next)
    setSpec(m?.specs?.[0] || "")
  }

  const canAdd = custom ? customName.trim() !== "" : brand !== "" && model !== ""

  function add(e) {
    e.preventDefault()
    if (!canAdd) return
    const name = custom ? customName.trim() : `${brand} ${model}`
    const entrySpec = custom ? customSpec.trim() : spec
    setClubs(prev => [
      ...prev,
      { id: Date.now(), cat: CAT_TO_GROUP[cat], name, spec: entrySpec },
    ])
    if (custom) {
      setCustomName("")
      setCustomSpec("")
    } else {
      setModel("")
      setSpec("")
    }
  }

  function remove(id) {
    setClubs(prev => prev.filter(c => c.id !== id))
  }

  const grouped = GROUPS.map(g => [g, clubs.filter(k => k.cat === g)])
    .filter(([, list]) => list.length > 0)

  return (
    <div>
      {grouped.map(([groupName, list]) => (
        <div className="bag__group" key={groupName}>
          <div className="bag__group-label">{groupName}</div>
          {list.map(club => (
            <div className="bag__row" key={club.id}>
              <span className="bag__club">{club.name}</span>
              <span className="bag__spec">{club.spec}</span>
              <button className="bag__remove" onClick={() => remove(club.id)} title="Remove">
                ×
              </button>
            </div>
          ))}
        </div>
      ))}

      <div className="bag__count">{clubs.length} / 14 clubs</div>

      <form className="bagpicker" onSubmit={add}>
        <label className="bagpicker__label" htmlFor="bag-cat">Category</label>
        <select
          id="bag-cat"
          className="bagpicker__select"
          value={cat}
          onChange={e => pickCat(e.target.value)}
        >
          {CLUB_CATEGORIES.map(c => <option key={c}>{c}</option>)}
        </select>

        {!custom ? (
          <>
            <label className="bagpicker__label" htmlFor="bag-brand">Brand</label>
            <select
              id="bag-brand"
              className="bagpicker__select"
              value={brand}
              onChange={e => pickBrand(e.target.value)}
            >
              <option value="">Select brand…</option>
              {brands.map(b => <option key={b}>{b}</option>)}
            </select>

            <label className="bagpicker__label" htmlFor="bag-model">Model</label>
            <select
              id="bag-model"
              className="bagpicker__select"
              value={model}
              disabled={!brand}
              onChange={e => pickModel(e.target.value)}
            >
              <option value="">{brand ? "Select model…" : "Pick a brand first"}</option>
              {models.map(m => <option key={m.model}>{m.model}</option>)}
            </select>

            <label className="bagpicker__label" htmlFor="bag-spec">Spec</label>
            <select
              id="bag-spec"
              className="bagpicker__select"
              value={spec}
              disabled={!model || specs.length === 0}
              onChange={e => setSpec(e.target.value)}
            >
              {specs.length === 0 && <option value="">—</option>}
              {specs.map(s => <option key={s}>{s}</option>)}
            </select>
          </>
        ) : (
          <>
            <label className="bagpicker__label" htmlFor="bag-custom-name">Club name</label>
            <input
              id="bag-custom-name"
              className="bagpicker__input"
              placeholder="e.g. Persimmon driver"
              value={customName}
              onChange={e => setCustomName(e.target.value)}
            />
            <label className="bagpicker__label" htmlFor="bag-custom-spec">Spec / loft</label>
            <input
              id="bag-custom-spec"
              className="bagpicker__input"
              placeholder="e.g. 10.5°"
              value={customSpec}
              onChange={e => setCustomSpec(e.target.value)}
            />
          </>
        )}

        <div className="bagpicker__actions">
          <button className="btn-line" type="submit" disabled={!canAdd}>Add</button>
          <button
            type="button"
            className="bagpicker__toggle"
            onClick={() => setCustom(v => !v)}
          >
            {custom ? "← Pick from database" : "Custom / other"}
          </button>
        </div>
      </form>
    </div>
  )
}
