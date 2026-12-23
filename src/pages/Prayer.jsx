import { useEffect, useMemo, useState } from "react"
import {
  PRAYER_NAMES_TH,
  THAI_PRESET_CITIES,
  calculatePrayerMinutes,
  calculateQiblaBearing,
  formatCountdownTh,
  formatHijriDateTh,
  formatMinutes,
} from "../utils/prayerTimes.js"

export default function Prayer({ go }) {
  const [coords, setCoords] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("talib_prayer_loc") || "null")
      if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lng)) return saved
    } catch { /* ignore */ }
    return THAI_PRESET_CITIES[0]
  })
  const [hijriOffset, setHijriOffset] = useState(() => Number(localStorage.getItem("talib_hijri_offset") || 0))
  const [now, setNow] = useState(() => new Date())
  const [gpsStatus, setGpsStatus] = useState("")
  const [heading, setHeading] = useState(null)
  const [compassActive, setCompassActive] = useState(false)

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(id)
  }, [])

  const prayerMinutes = useMemo(
    () => calculatePrayerMinutes(now, coords.lat, coords.lng),
    [now, coords.lat, coords.lng]
  )
  const qiblaBearing = useMemo(
    () => calculateQiblaBearing(coords.lat, coords.lng),
    [coords.lat, coords.lng]
  )
  const hijriDate = useMemo(() => formatHijriDateTh(now, hijriOffset), [now, hijriOffset])

  const curMin = now.getHours() * 60 + now.getMinutes()
  let nextIndex = 0
  let diffMinutes = 0
  let foundNext = false
  for (let i = 0; i < 5; i++) {
    if (prayerMinutes[i] > curMin) {
      nextIndex = i
      diffMinutes = prayerMinutes[i] - curMin
      foundNext = true
      break
    }
  }
  if (!foundNext) {
    const tom = new Date(now.getTime() + 86400000)
    const tomMins = calculatePrayerMinutes(tom, coords.lat, coords.lng)
    nextIndex = 0
    diffMinutes = 1440 - curMin + tomMins[0]
  }

  const selectCity = (cityId) => {
    const found = THAI_PRESET_CITIES.find((c) => c.id === cityId)
    if (!found) return
    setCoords(found)
    localStorage.setItem("talib_prayer_loc", JSON.stringify(found))
    setGpsStatus("")
  }

  const detectGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus("เบราว์เซอร์ไม่รองรับ GPS")
      return
    }
    setGpsStatus("กำลังค้นหาตำแหน่ง GPS...")
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          id: "gps",
          name: `ตำแหน่ง GPS (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }
        setCoords(next)
        localStorage.setItem("talib_prayer_loc", JSON.stringify(next))
        setGpsStatus("อัปเดตตำแหน่งจาก GPS เรียบร้อย")
      },
      () => setGpsStatus("ไม่สามารถเข้าถึง GPS — กรุณาเลือกจังหวัดแทน"),
      { enableHighAccuracy: false, timeout: 8000 }
    )
  }

  const adjustHijri = (delta) => {
    const next = Math.max(-2, Math.min(2, hijriOffset + delta))
    setHijriOffset(next)
    localStorage.setItem("talib_hijri_offset", String(next))
  }

  const enableCompass = async () => {
    try {
      const OrientationEvent = typeof window !== "undefined" ? window.DeviceOrientationEvent : null
      if (OrientationEvent && typeof OrientationEvent.requestPermission === "function") {
        const res = await OrientationEvent.requestPermission()
        if (res !== "granted") return
      }
      setCompassActive(true)
    } catch {
      setCompassActive(true)
    }
  }

  useEffect(() => {
    if (!compassActive) return
    const onOrientation = (e) => {
      const h = typeof e.webkitCompassHeading === "number"
        ? e.webkitCompassHeading
        : (typeof e.alpha === "number" ? (360 - e.alpha) % 360 : null)
      if (h != null) setHeading(h)
    }
    window.addEventListener("deviceorientationabsolute", onOrientation, true)
    window.addEventListener("deviceorientation", onOrientation, true)
    return () => {
      window.removeEventListener("deviceorientationabsolute", onOrientation, true)
      window.removeEventListener("deviceorientation", onOrientation, true)
    }
  }, [compassActive])

  const arrowRotation = heading != null ? (qiblaBearing - heading + 360) % 360 : qiblaBearing

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "20px 16px 80px" }}>
      <div className="card" style={{ padding: 20, marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--teal)" }}>
              {hijriDate}
            </div>
            <h1 style={{ fontSize: 22, margin: "4px 0 4px" }}>เวลาละหมาด &amp; ทิศกิบลัต</h1>
            <div style={{ fontSize: 12, color: "var(--t3)" }}>
              สูตรมาตรฐานสำนักจุฬาราชมนตรี (20° / 18°) · {coords.name}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-teal btn-sm" onClick={detectGps}>
              <i className="ti ti-current-location" style={{ marginRight: 5 }} />
              ใช้ GPS อัตโนมัติ
            </button>
            <select
              value={coords.id === "gps" ? "" : coords.id}
              onChange={(e) => selectCity(e.target.value)}
              style={{ borderRadius: 10, padding: "6px 10px", fontSize: 12, border: "1px solid var(--br2)", background: "var(--bg)", color: "var(--text)" }}
            >
              <option value="" disabled>เลือกจังหวัด</option>
              {THAI_PRESET_CITIES.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>
        {gpsStatus && <div style={{ fontSize: 12, color: "var(--teal)", marginTop: 8 }}>{gpsStatus}</div>}

        {/* Next prayer highlight */}
        <div style={{
          marginTop: 16, padding: 16, borderRadius: 16,
          background: "var(--teal-bg)", border: "1px solid rgba(15,110,86,0.2)",
          display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12,
        }}>
          <div>
            <div style={{ fontSize: 12, color: "var(--t2)" }}>เวลาละหมาดถัดไป</div>
            <div style={{ fontSize: 26, fontWeight: 700, color: "var(--teal)" }}>
              {PRAYER_NAMES_TH[nextIndex]} · {formatMinutes(prayerMinutes[nextIndex])}
            </div>
          </div>
          <div style={{
            padding: "6px 14px", borderRadius: 999,
            background: "var(--teal)", color: "#fff", fontSize: 13, fontWeight: 600,
          }}>
            {formatCountdownTh(diffMinutes)}
          </div>
        </div>

        {/* 5 Prayer Times */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 8, marginTop: 14 }}>
          {PRAYER_NAMES_TH.map((name, i) => {
            const active = i === nextIndex
            return (
              <div key={name} style={{
                textAlign: "center", padding: "12px 6px", borderRadius: 14,
                background: active ? "var(--teal)" : "var(--bg2)",
                color: active ? "#fff" : "var(--text)",
                border: active ? "1px solid var(--teal)" : "1px solid var(--br2)",
              }}>
                <div style={{ fontSize: 11, opacity: active ? 0.92 : 0.7 }}>{name}</div>
                <div style={{ fontSize: 15, fontWeight: 700, marginTop: 4 }}>{formatMinutes(prayerMinutes[i])}</div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Qibla Compass + Hijri Adjustment */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
        <div className="card" style={{ padding: 20, textAlign: "center" }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>เข็มทิศกิบลัต (Qibla)</div>
          <div style={{ fontSize: 12, color: "var(--t3)", marginBottom: 14 }}>
            ทิศทางจากตำแหน่งของคุณสู่กะอ์บะฮ์: <strong>{qiblaBearing}°</strong>
          </div>
          <div style={{
            width: 140, height: 140, borderRadius: "50%", margin: "0 auto 14px",
            border: "2px solid var(--teal)", background: "var(--bg2)",
            display: "flex", alignItems: "center", justifyContent: "center", position: "relative",
          }}>
            <span style={{ position: "absolute", top: 6, fontSize: 11, fontWeight: 700, color: "var(--t3)" }}>N</span>
            <svg width="56" height="56" viewBox="0 0 24 24" style={{ transform: `rotate(${arrowRotation}deg)`, transition: "transform 0.2s ease-out" }}>
              <path d="M12 2L17 20L12 16.5L7 20L12 2Z" fill="var(--teal)" />
            </svg>
          </div>
          {!compassActive ? (
            <button type="button" className="btn btn-outline btn-sm" onClick={enableCompass}>
              <i className="ti ti-compass" style={{ marginRight: 5 }} />
              เปิดเข็มทิศหมุนสด (มือถือ)
            </button>
          ) : (
            <div style={{ fontSize: 12, color: "var(--teal)" }}>
              {heading != null ? `เข็มทิศทำงานอยู่ (ทิศเหนือ ${Math.round(heading)}°)` : "ถือมือถือขนานกับพื้นเพื่อหมุนเข็มทิศ"}
            </div>
          )}
        </div>

        <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>ปฏิทินฮิจเราะห์</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: "var(--teal)", margin: "6px 0" }}>{hijriDate}</div>
            <div style={{ fontSize: 12, color: "var(--t3)" }}>
              ปรับบวก/ลบวันได้เพื่อให้ตรงกับประกาศดูดวงจันทร์ของสำนักจุฬาราชมนตรี
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => adjustHijri(-1)}>-1 วัน</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => adjustHijri(0 - hijriOffset)}>รีเซ็ต</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => adjustHijri(1)}>+1 วัน</button>
            </div>
          </div>

          <button type="button" className="btn btn-teal" onClick={() => go?.("duas")}>
            <i className="ti ti-book-2" style={{ marginRight: 6 }} />
            เปิดอัซการ์ &amp; ดุอาอ์หลังละหมาด
          </button>
        </div>
      </div>
    </div>
  )
}
