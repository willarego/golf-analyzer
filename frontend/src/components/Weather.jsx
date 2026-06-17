import { useEffect, useState } from "react"

// Spring, TX — default when browser geolocation is unavailable/denied.
const FALLBACK = { lat: 30.0799, lon: -95.4172, label: "Spring, TX (default)" }

const WMO = {
  0: "Clear sky", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast",
  45: "Fog", 48: "Rime fog",
  51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle",
  61: "Light rain", 63: "Rain", 65: "Heavy rain",
  66: "Freezing rain", 67: "Freezing rain",
  71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains",
  80: "Light showers", 81: "Showers", 82: "Heavy showers",
  85: "Snow showers", 86: "Snow showers",
  95: "Thunderstorm", 96: "Thunderstorm + hail", 99: "Thunderstorm + hail",
}

function playability(w) {
  const rain = w.precipitation > 0 || [61, 63, 65, 80, 81, 82, 95, 96, 99].includes(w.weather_code)
  if (rain) return { label: "Tough day for golf", rough: true }
  if (w.wind_speed_10m > 22) return { label: "Very windy — flight it down", rough: true }
  if (w.wind_speed_10m > 13) return { label: "Breezy — club up", rough: false }
  return { label: "Great day to play", rough: false }
}

export default function Weather() {
  const [data, setData] = useState(null)
  const [place, setPlace] = useState(FALLBACK.label)
  const [err, setErr] = useState(null)

  useEffect(() => {
    let cancelled = false

    function load(lat, lon, label) {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        `&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,relative_humidity_2m` +
        `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
        `&temperature_unit=fahrenheit&wind_speed_unit=mph&forecast_days=1&timezone=auto`
      fetch(url)
        .then(r => r.json())
        .then(j => {
          if (!cancelled) {
            setData(j)
            setPlace(label)
          }
        })
        .catch(() => !cancelled && setErr("Weather unavailable"))
    }

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        pos => load(pos.coords.latitude.toFixed(3), pos.coords.longitude.toFixed(3), "Your location"),
        () => load(FALLBACK.lat, FALLBACK.lon, FALLBACK.label),
        { timeout: 6000 }
      )
    } else {
      load(FALLBACK.lat, FALLBACK.lon, FALLBACK.label)
    }
    return () => { cancelled = true }
  }, [])

  if (err) return <p style={{ fontSize: "0.78rem", color: "var(--muted)" }}>{err}</p>
  if (!data?.current) return <p style={{ fontSize: "0.78rem", color: "var(--muted)" }}>Checking the sky…</p>

  const c = data.current
  const d = data.daily
  const play = playability(c)

  return (
    <div>
      <div className="weather__now">
        <span className="weather__temp">{Math.round(c.temperature_2m)}°</span>
        <span className="weather__desc">
          {WMO[c.weather_code] || "—"} · feels {Math.round(c.apparent_temperature)}°
        </span>
      </div>

      <div style={{ marginTop: "0.7rem" }}>
        <div className="weather__row"><span>Wind</span><span>{Math.round(c.wind_speed_10m)} mph, gusts {Math.round(c.wind_gusts_10m)}</span></div>
        <div className="weather__row"><span>Humidity</span><span>{c.relative_humidity_2m}%</span></div>
        <div className="weather__row"><span>Today</span><span>{Math.round(d.temperature_2m_min[0])}° – {Math.round(d.temperature_2m_max[0])}°</span></div>
        <div className="weather__row"><span>Rain chance</span><span>{d.precipitation_probability_max[0]}%</span></div>
      </div>

      <span className={`weather__badge ${play.rough ? "weather__badge--rough" : ""}`}>
        {play.label}
      </span>
      <div className="weather__loc">{place} · open-meteo</div>
    </div>
  )
}
