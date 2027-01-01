import { doc, updateDoc, increment, collection, addDoc, serverTimestamp } from "firebase/firestore"
import { db } from "../lib/firebase.js"
import { CONTENT_COLLECTIONS } from "../lib/contentStore.js"
import { safeDateNow } from "./time.js"

// How long one person's bump counts for. Dedup used to live in sessionStorage,
// which is per TAB and dies with it — so refreshing did not double count, but
// opening the article in a new tab, or closing and reopening it, did. That is
// about as much effort as pressing F5. localStorage is shared across tabs and
// survives a restart, so a repeat only lands after the window has passed.
const BUMP_WINDOW_MS = {
  views: 24 * 60 * 60 * 1000,      // once a day per reader
  downloads: 60 * 60 * 1000,       // an hour — re-downloading a file is normal
  shares: 60 * 60 * 1000,
}
const DEFAULT_WINDOW_MS = 24 * 60 * 60 * 1000

// Fallback when localStorage is unavailable (private mode, storage disabled).
// Per tab, like the old behaviour — the best that can be done without storage.
const memoryBumpCache = new Map()

function readLastBump(key) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? Number(raw) || 0 : 0
  } catch {
    return memoryBumpCache.get(key) || 0
  }
}

function writeLastBump(key, at) {
  try {
    localStorage.setItem(key, String(at))
  } catch {
    memoryBumpCache.set(key, at)
  }
}

/**
 * Atomic counter bump, deduplicated per browser per time window.
 *
 * This is a client-side counter and cannot be made tamper proof: anyone willing
 * to clear their storage, use a private window or a second browser can still
 * add to it. What this does stop is the accidental and the effortless — a
 * refresh, a second tab, a link opened twice. Numbers that have to be
 * trustworthy need a server-side endpoint or a real analytics product.
 */
export async function bumpContentMetric(collectionKey, id, field) {
  const collectionName = CONTENT_COLLECTIONS[collectionKey]
  if (!collectionName || !id || !field) return

  const key = `talib_bumped_${collectionKey}_${id}_${field}`
  const window = BUMP_WINDOW_MS[field] ?? DEFAULT_WINDOW_MS
  const now = safeDateNow()
  const last = readLastBump(key)
  if (last && now - last < window) return

  // Written before the request, not after: two rapid calls (a double click, a
  // remounting effect) used to both pass the check while the first was still in
  // flight and bump twice.
  writeLastBump(key, now)

  try {
    await updateDoc(doc(db, collectionName, String(id)), { [field]: increment(1) })
  } catch (err) {
    console.error(`bumpContentMetric(${collectionKey}, ${field}):`, err)
    // Let a genuine failure be retried rather than sitting out the whole window.
    writeLastBump(key, last)
  }
}

/**
 * Records a file download event in `site_visits` so staff can see which member
 * downloaded which file and how many times in AdminDashboard.
 * Uses the existing `site_visits` schema (path < 256 chars, staff-only read).
 */
export async function logFileDownload({ id, title = "", type = "book", user = null } = {}) {
  if (!id) return
  const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64)
  const safeType = String(type || "book").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24)
  const prefix = `/download/${safeType}/${safeId}`

  // Keep total encoded path strictly under 250 chars (firestore.rules enforces < 256)
  let rawTitle = String(title || "").trim()
  let path = prefix
  if (rawTitle) {
    while (rawTitle.length > 0) {
      const candidate = `${prefix}?title=${encodeURIComponent(rawTitle)}`
      if (candidate.length <= 248) {
        path = candidate
        break
      }
      rawTitle = rawTitle.slice(0, Math.max(0, rawTitle.length - 6))
    }
  }

  const ua = typeof navigator !== "undefined" ? String(navigator.userAgent || "").slice(0, 500) : "unknown"
  const uid = user?.uid ? String(user.uid).slice(0, 120) : "unknown"
  const displayName = user?.displayName
    ? String(user.displayName).slice(0, 240)
    : user?.uid
      ? String(user.email?.split("@")[0] || "สมาชิก").slice(0, 240)
      : "ผู้เยี่ยมชมทั่วไป"
  const email = user?.email ? String(user.email).slice(0, 240) : "-"

  try {
    await addDoc(collection(db, "site_visits"), {
      createdAt: serverTimestamp(),
      userAgent: ua,
      path,
      uid,
      displayName,
      email,
    })
  } catch (err) {
    console.error("logFileDownload failed:", err)
  }
}

/**
 * Records an outbound partner link click (e.g. Al-Maktabah Al-Athariyah) in `site_visits`
 * so staff can track which members clicked the external link in AdminDashboard.
 */
export async function logExternalLinkClick({ id = "almaktabah", label = "อัลมักตะบะฮ์ อัษรียะฮ์", source = "library", user = null, displayNameOverride = "" } = {}) {
  const safeId = String(id || "partner").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48)
  const safeSource = String(source || "web").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32)
  const prefix = `/outbound/${safeId}?from=${safeSource}`
  let rawLabel = String(label || "").trim()
  let path = prefix
  if (rawLabel) {
    while (rawLabel.length > 0) {
      const candidate = `${prefix}&label=${encodeURIComponent(rawLabel)}`
      if (candidate.length <= 248) {
        path = candidate
        break
      }
      rawLabel = rawLabel.slice(0, Math.max(0, rawLabel.length - 6))
    }
  }

  const ua = typeof navigator !== "undefined" ? String(navigator.userAgent || "").slice(0, 500) : "unknown"
  const uid = user?.uid ? String(user.uid).slice(0, 120) : "unknown"
  const displayName = (displayNameOverride || user?.displayName)
    ? String(displayNameOverride || user.displayName).slice(0, 240)
    : user?.uid
      ? String(user.email?.split("@")[0] || "สมาชิก").slice(0, 240)
      : "ผู้เยี่ยมชมทั่วไป"
  const email = user?.email ? String(user.email).slice(0, 240) : "-"

  try {
    await addDoc(collection(db, "site_visits"), {
      createdAt: serverTimestamp(),
      userAgent: ua,
      path,
      uid,
      displayName,
      email,
    })
  } catch (err) {
    console.error("logExternalLinkClick failed:", err)
  }
}
