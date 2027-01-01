import { useState, useEffect } from "react"

export function useTheme() {
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("talib-theme") || "dark" } catch { return "dark" }
  })
  useEffect(() => {
    try { localStorage.setItem("talib-theme", theme) } catch { /* ignore */ }
    document.documentElement.classList.remove("light", "dark")
    document.documentElement.classList.add(theme)
    document.body.classList.remove("light", "dark")
    document.body.classList.add(theme)
  }, [theme])
  return { theme, setTheme }
}
