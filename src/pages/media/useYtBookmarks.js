import { useState, useEffect, useCallback } from "react"
import { doc, getDoc, updateDoc } from "firebase/firestore"
import { db } from "../../lib/firebase.js"
import toast from "react-hot-toast"

const STORAGE_PREFIX = "talib_yt_search_bookmarks_v2:"
const MAX_BOOKMARKS = 120

function getStorageKey(uid) {
  return `${STORAGE_PREFIX}${uid || "guest"}`
}

export function getBookmarkKey(videoId, start) {
  return `${videoId}:${Math.floor(Number(start) || 0)}`
}

function readLocalBookmarks(uid) {
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeLocalBookmarks(uid, items) {
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(items.slice(0, MAX_BOOKMARKS)))
  } catch {
    // ignore quota errors
  }
}

export function useYtBookmarks(authState) {
  const uid = authState?.user?.uid || null
  const [bookmarks, setBookmarks] = useState(() => readLocalBookmarks(uid))
  const [guestCount, setGuestCount] = useState(() => (uid ? readLocalBookmarks(null).length : 0))
  const [syncing, setSyncing] = useState(false)

  // Switch & hydrate strictly scoped to the active uid (never bleed across accounts on the same browser)
  useEffect(() => {
    setBookmarks(readLocalBookmarks(uid))
    setGuestCount(uid ? readLocalBookmarks(null).length : 0)

    if (!uid) {
      setSyncing(false)
      return
    }

    let cancelled = false
    setSyncing(true)

    getDoc(doc(db, "users", uid))
      .then((snap) => {
        if (cancelled) return
        const remote =
          snap.exists() && Array.isArray(snap.data()?.ytSearchBookmarks)
            ? snap.data().ytSearchBookmarks
            : []
        setBookmarks(remote)
        writeLocalBookmarks(uid, remote)
      })
      .catch(() => {
        // Offline fallback: keep this uid's own local cache
      })
      .finally(() => {
        if (!cancelled) setSyncing(false)
      })

    return () => {
      cancelled = true
    }
  }, [uid])

  const persist = useCallback(
    (nextList) => {
      const capped = nextList.slice(0, MAX_BOOKMARKS)
      setBookmarks(capped)
      writeLocalBookmarks(uid, capped)
      if (uid) {
        updateDoc(doc(db, "users", uid), { ytSearchBookmarks: capped }).catch(() => {})
      }
    },
    [uid]
  )

  const isBookmarked = useCallback(
    (videoId, start) => {
      const key = getBookmarkKey(videoId, start)
      return bookmarks.some((b) => getBookmarkKey(b.video_id, b.start) === key)
    },
    [bookmarks]
  )

  const toggleBookmark = useCallback(
    ({ videoId, videoTitle, text, start, timestamp }) => {
      const key = getBookmarkKey(videoId, start)
      const exists = bookmarks.some((b) => getBookmarkKey(b.video_id, b.start) === key)
      if (exists) {
        persist(bookmarks.filter((b) => getBookmarkKey(b.video_id, b.start) !== key))
        toast.success("ลบออกจากบุ๊กมาร์กแล้ว")
        return false
      }
      const next = [
        {
          video_id: videoId,
          video_title: videoTitle || "วิดีโอการบรรยาย",
          text: String(text || "").slice(0, 400),
          start: Math.floor(Number(start) || 0),
          timestamp: timestamp || "",
          bookmarked_at: Date.now(),
        },
        ...bookmarks,
      ]
      persist(next)
      toast.success(uid ? "บันทึกช่วงเวลาลงบัญชีตอลิบแล้ว" : "บันทึกช่วงเวลาไว้ในเครื่องนี้แล้ว")
      return true
    },
    [bookmarks, persist, uid]
  )

  const removeBookmark = useCallback(
    (videoId, start) => {
      const key = getBookmarkKey(videoId, start)
      persist(bookmarks.filter((b) => getBookmarkKey(b.video_id, b.start) !== key))
      toast.success("ลบออกจากบุ๊กมาร์กแล้ว")
    },
    [bookmarks, persist]
  )

  const removeManyBookmarks = useCallback(
    (keys = []) => {
      const keySet = new Set(keys)
      if (keySet.size === 0) return
      persist(bookmarks.filter((b) => !keySet.has(getBookmarkKey(b.video_id, b.start))))
      toast.success(`ลบ ${keySet.size} รายการแล้ว`)
    },
    [bookmarks, persist]
  )

  const clearAllBookmarks = useCallback(() => {
    persist([])
    toast.success("ล้างบุ๊กมาร์กทั้งหมดแล้ว")
  }, [persist])

  const importGuestBookmarks = useCallback(() => {
    if (!uid) return
    const guestItems = readLocalBookmarks(null)
    if (guestItems.length === 0) {
      setGuestCount(0)
      return
    }
    const map = new Map()
    for (const item of [...bookmarks, ...guestItems]) {
      if (!item?.video_id) continue
      const k = getBookmarkKey(item.video_id, item.start)
      if (!map.has(k)) map.set(k, item)
    }
    const merged = Array.from(map.values()).sort(
      (a, b) => (b.bookmarked_at || 0) - (a.bookmarked_at || 0)
    )
    persist(merged)
    writeLocalBookmarks(null, [])
    setGuestCount(0)
    toast.success(`ย้าย ${guestItems.length} รายการจากเครื่องนี้เข้าบัญชีแล้ว`)
  }, [uid, bookmarks, persist])

  return {
    bookmarks,
    isBookmarked,
    toggleBookmark,
    removeBookmark,
    removeManyBookmarks,
    clearAllBookmarks,
    importGuestBookmarks,
    guestBookmarkCount: guestCount,
    syncing,
    isCloudSynced: Boolean(uid),
    accountLabel: authState?.user?.displayName || authState?.user?.email || null,
  }
}
