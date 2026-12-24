import { useState, useEffect, useCallback, useRef } from "react"
import { doc, getDoc, updateDoc } from "firebase/firestore"
import { db } from "../../lib/firebase.js"
import toast from "react-hot-toast"

const STORAGE_KEY = "talib_yt_search_bookmarks_v1"
const MAX_BOOKMARKS = 120

function bookmarkKey(videoId, start) {
  return `${videoId}:${Math.floor(Number(start) || 0)}`
}

function readLocalBookmarks() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeLocalBookmarks(items) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_BOOKMARKS)))
  } catch {
    // ignore quota errors
  }
}

function mergeBookmarks(localList, remoteList) {
  const map = new Map()
  for (const item of [...remoteList, ...localList]) {
    if (!item?.video_id) continue
    const key = bookmarkKey(item.video_id, item.start)
    const existing = map.get(key)
    if (!existing || (item.bookmarked_at || 0) > (existing.bookmarked_at || 0)) {
      map.set(key, item)
    }
  }
  return Array.from(map.values())
    .sort((a, b) => (b.bookmarked_at || 0) - (a.bookmarked_at || 0))
    .slice(0, MAX_BOOKMARKS)
}

export function useYtBookmarks(authState) {
  const uid = authState?.user?.uid || null
  const [bookmarks, setBookmarks] = useState(() => readLocalBookmarks())
  const [syncing, setSyncing] = useState(false)
  const syncedUidRef = useRef(null)

  // Hydrate & merge from Firestore when signed in
  useEffect(() => {
    if (!uid || syncedUidRef.current === uid) return
    let cancelled = false
    setSyncing(true)

    getDoc(doc(db, "users", uid))
      .then((snap) => {
        if (cancelled) return
        syncedUidRef.current = uid
        const remote = snap.exists() && Array.isArray(snap.data()?.ytSearchBookmarks)
          ? snap.data().ytSearchBookmarks
          : []
        const local = readLocalBookmarks()
        const merged = mergeBookmarks(local, remote)
        setBookmarks(merged)
        writeLocalBookmarks(merged)
        // Push local-only bookmarks up to Firestore if we had new ones
        if (snap.exists() && merged.length !== remote.length) {
          updateDoc(doc(db, "users", uid), { ytSearchBookmarks: merged }).catch(() => {})
        }
      })
      .catch(() => {
        // Fallback silently to localStorage if offline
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
      writeLocalBookmarks(capped)
      if (uid) {
        updateDoc(doc(db, "users", uid), { ytSearchBookmarks: capped }).catch(() => {})
      }
    },
    [uid]
  )

  const isBookmarked = useCallback(
    (videoId, start) => {
      const key = bookmarkKey(videoId, start)
      return bookmarks.some((b) => bookmarkKey(b.video_id, b.start) === key)
    },
    [bookmarks]
  )

  const toggleBookmark = useCallback(
    ({ videoId, videoTitle, text, start, timestamp }) => {
      const key = bookmarkKey(videoId, start)
      const exists = bookmarks.some((b) => bookmarkKey(b.video_id, b.start) === key)
      if (exists) {
        persist(bookmarks.filter((b) => bookmarkKey(b.video_id, b.start) !== key))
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
      toast.success(uid ? "บันทึกช่วงเวลาลงบัญชีตอลิบแล้ว" : "บันทึกช่วงเวลาไว้ในเครื่องแล้ว")
      return true
    },
    [bookmarks, persist, uid]
  )

  const removeBookmark = useCallback(
    (videoId, start) => {
      const key = bookmarkKey(videoId, start)
      persist(bookmarks.filter((b) => bookmarkKey(b.video_id, b.start) !== key))
      toast.success("ลบออกจากบุ๊กมาร์กแล้ว")
    },
    [bookmarks, persist]
  )

  return { bookmarks, isBookmarked, toggleBookmark, removeBookmark, syncing, isCloudSynced: Boolean(uid) }
}
