import { useEffect, useState } from "react"

// Tiny persisted-state hook: useState backed by localStorage.
export function useStored(key, initial) {
  const [val, setVal] = useState(() => {
    try {
      const s = localStorage.getItem(key)
      return s !== null ? JSON.parse(s) : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(val))
    } catch {
      /* storage full / private mode — state still works in-memory */
    }
  }, [key, val])
  return [val, setVal]
}

export const API = "http://localhost:8000"

export function todayISO() {
  return new Date().toISOString().slice(0, 10)
}
