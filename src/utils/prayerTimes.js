/**
 * Offline Prayer Times (Thailand Chularatchamontri / Singapore 20°/18°),
 * Qibla bearing, and Thai Hijri Date utilities.
 */

export const KAABA_LAT = 21.422487
export const KAABA_LNG = 39.826206

export const PRAYER_NAMES_TH = ["ฟัจญ์ริ", "ซุฮ์ริ", "อัศริ", "มัฆริบ", "อิชาอ์"]

export const HIJRI_MONTHS_TH = [
  "มุฮัรรอม", "เศาะฟัร", "เราะบีอุลเอาวัล", "เราะบีอุษษานี",
  "ญุมาดัลอูลา", "ญุมาดัลอาคิเราะฮ์", "เราะญับ", "ชะอ์บาน",
  "เราะมะฎอน", "เชาวาล", "ซุลกิอ์ดะฮ์", "ซุลฮิจญะฮ์",
]

export const THAI_PRESET_CITIES = [
  { id: "bkk", name: "กรุงเทพมหานคร", lat: 13.7563, lng: 100.5018 },
  { id: "ptn", name: "ปัตตานี", lat: 6.8695, lng: 101.2505 },
  { id: "yla", name: "ยะลา", lat: 6.5411, lng: 101.2804 },
  { id: "nwt", name: "นราธิวาส", lat: 6.4255, lng: 101.8253 },
  { id: "ska", name: "สงขลา (หาดใหญ่)", lat: 7.0087, lng: 100.4747 },
  { id: "stn", name: "สตูล", lat: 6.6238, lng: 100.0674 },
  { id: "kbi", name: "กระบี่", lat: 8.0863, lng: 98.9063 },
  { id: "pkt", name: "ภูเก็ต", lat: 7.8804, lng: 98.3923 },
  { id: "cnx", name: "เชียงใหม่", lat: 18.7883, lng: 98.9853 },
  { id: "kkn", name: "ขอนแก่น", lat: 16.4322, lng: 102.8236 },
]

const d2r = (d) => (d * Math.PI) / 180
const r2d = (r) => (r * 180) / Math.PI
const dsin = (d) => Math.sin(d2r(d))
const dcos = (d) => Math.cos(d2r(d))
const dtan = (d) => Math.tan(d2r(d))
const fixAngle = (a) => ((a % 360) + 360) % 360
const fixHour = (h) => ((h % 24) + 24) % 24

function julianDate(y, m, d) {
  let yr = y
  let mo = m
  if (mo <= 2) {
    yr -= 1
    mo += 12
  }
  const A = Math.floor(yr / 100)
  const B = 2 - A + Math.floor(A / 4)
  return Math.floor(365.25 * (yr + 4716)) + Math.floor(30.6001 * (mo + 1)) + d + B - 1524.5
}

function hourAngle(angle, lat, decl) {
  const cosH = Math.max(-1, Math.min(1, (-dsin(angle) - dsin(lat) * dsin(decl)) / (dcos(lat) * dcos(decl))))
  return r2d(Math.acos(cosH)) / 15
}

export function calculatePrayerMinutes(date, lat, lng, tzOffsetHours = -date.getTimezoneOffset() / 60) {
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()

  const jd = julianDate(year, month, day) - lng / (15 * 24)
  const d = jd - 2451545.0

  const g = fixAngle(357.529 + 0.98560028 * d)
  const q = fixAngle(280.459 + 0.98564736 * d)
  const L = fixAngle(q + 1.915 * dsin(g) + 0.02 * dsin(2 * g))
  const e = 23.439 - 0.00000036 * d
  const ra = r2d(Math.atan2(dcos(e) * dsin(L), dcos(L))) / 15
  const decl = r2d(Math.asin(dsin(e) * dsin(L)))
  const eqt = q / 15 - fixHour(ra)

  const dhuhr = 12 + tzOffsetHours - lng / 15 - eqt + 2 / 60
  const fajr = dhuhr - hourAngle(20, lat, decl)
  const maghrib = dhuhr + hourAngle(0.833, lat, decl)
  const isha = dhuhr + hourAngle(18, lat, decl)
  const asrAngle = -r2d(Math.atan(1 / (1 + dtan(Math.abs(lat - decl)))))
  const asr = dhuhr + hourAngle(asrAngle, lat, decl)

  const toMin = (h) => ((Math.round(fixHour(h) * 60) % 1440) + 1440) % 1440
  return [toMin(fajr), toMin(dhuhr), toMin(asr), toMin(maghrib), toMin(isha)]
}

export function calculateQiblaBearing(lat, lng) {
  const phi1 = d2r(lat)
  const phi2 = d2r(KAABA_LAT)
  const dLambda = d2r(KAABA_LNG - lng)
  const y = Math.sin(dLambda)
  const x = Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(dLambda)
  return Math.round(fixAngle(r2d(Math.atan2(y, x))))
}

export function formatMinutes(totalMinutes) {
  const m = ((totalMinutes % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`
}

export function formatCountdownTh(diffMinutes) {
  const h = Math.floor(diffMinutes / 60)
  const m = diffMinutes % 60
  if (h > 0 && m > 0) return `อีก ${h} ชม. ${m} นาที`
  if (h > 0) return `อีก ${h} ชม.`
  return `อีก ${Math.max(1, m)} นาที`
}

export function formatHijriDateTh(date = new Date(), dayOffset = 0, maghribMinutes = null) {
  const d = new Date(date.getTime())
  const nowMinutes = d.getHours() * 60 + d.getMinutes()
  const maghribShift =
    Number.isFinite(maghribMinutes) && nowMinutes >= maghribMinutes ? 1 : 0
  d.setDate(d.getDate() + dayOffset + maghribShift)
  const jd = Math.floor(julianDate(d.getFullYear(), d.getMonth() + 1, d.getDate()) + 0.5)
  let l = jd - 1948440 + 10632
  const n = Math.floor((l - 1) / 10631)
  l = l - 10631 * n + 354
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238)
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29
  const hMonth = Math.floor((24 * l) / 709)
  const hDay = l - Math.floor((709 * hMonth) / 24)
  const hYear = 30 * n + j - 30
  const monthName = HIJRI_MONTHS_TH[hMonth - 1] || ""
  return `${hDay} ${monthName} ${hYear} ฮ.ศ.`
}
