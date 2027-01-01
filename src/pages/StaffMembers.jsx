import React, { useEffect, useState, useMemo } from "react"
import { createPortal } from "react-dom"
import { 
  collection, getDocs, getDoc, doc, updateDoc, query, where, limit, getCountFromServer
} from "firebase/firestore"
import { db } from "../lib/firebase.js"
import { toast } from "react-hot-toast"
import { Z } from "../utils/ui.js"
import { formatFirebaseDate } from "../utils/format.js"
import { safeDateNow } from "../utils/time.js"
import { getEffectiveStreakCount, getMs } from "../utils/streak.js"
import { getShelfBook } from "../utils/bookshelf.js"
import { useContentCollection } from "../lib/contentStore.js"
import { BOOKS } from "../data/index.js"
import AppSelect from "../components/AppSelect.jsx"
import SEOHead from "../components/SEOHead.jsx"

const USERS_CACHE_TTL = 5 * 60 * 1000
const USERS_LS_KEY = "talib_staff_members_cache_v1"
const USER_STATS_CACHE_TTL = 60 * 1000
const PAGE_SIZE = 40
let cachedUsersList = null
let cachedUsersListAt = 0
const cachedUserStatsMap = new Map()

function readStoredUsersCache() {
  try {
    const raw = localStorage.getItem(USERS_LS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed?.list) || !parsed?.at) return null
    return parsed
  } catch {
    return null
  }
}

function writeStoredUsersCache(list, at) {
  try {
    const compact = list.map((u) => ({
      id: u.id,
      displayName: u.displayName || "",
      email: u.email || "",
      photoURL: u.photoURL || "",
      role: u.role || "member",
      createdAt: u.createdAt?.seconds ? { seconds: u.createdAt.seconds } : (u.createdAt || null),
    }))
    localStorage.setItem(USERS_LS_KEY, JSON.stringify({ at, list: compact }))
  } catch { /* ignore quota errors */ }
}

export default function StaffMembers({ authState, go }) {
  const { profile } = authState
  const initialCache = cachedUsersList || readStoredUsersCache()?.list || []
  const [users, setUsers] = useState(initialCache)
  const [loading, setLoading] = useState(initialCache.length === 0)
  const [refreshing, setRefreshing] = useState(false)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [search, setSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState("all") // "all" | "member" | "staff" | "admin"
  const [sortBy, setSortBy] = useState("newest") // "newest" | "oldest" | "az" | "za"

  // Stats Modal state
  const [selectedUser, setSelectedUser] = useState(null)
  const [userStats, setUserStats] = useState(null)
  const [loadingStats, setLoadingStats] = useState(false)

  // Confirmation modal state for role change
  const [confirmRoleChange, setConfirmRoleChange] = useState({
    isOpen: false,
    userToChange: null,
    targetRole: ""
  })

  const currentUser = authState?.profile?.displayName || authState?.user?.displayName || ""
  const isSuperAdmin = profile?.role === "admin" || profile?.role === "owner"

  const readOnlyBooksOptions = useMemo(() => ({ live: false }), [])
  const { items: libraryBooks } = useContentCollection("books", BOOKS, null, readOnlyBooksOptions)

  const fetchUsers = async (force = false) => {
    const now = safeDateNow()
    if (!force && cachedUsersList && now - cachedUsersListAt < USERS_CACHE_TTL) {
      setUsers(cachedUsersList)
      setLoading(false)
      return
    }

    const stored = !force ? readStoredUsersCache() : null
    if (stored && stored.list.length > 0) {
      cachedUsersList = stored.list
      cachedUsersListAt = stored.at
      setUsers(stored.list)
      setLoading(false)
      if (now - stored.at < USERS_CACHE_TTL) return
      setRefreshing(true)
    } else if (users.length === 0) {
      setLoading(true)
    } else {
      setRefreshing(true)
    }

    try {
      const snap = await getDocs(collection(db, "users"))
      const list = snap.docs.map(d => {
        const data = d.data()
        return {
          id: d.id,
          displayName: data.displayName || "",
          email: data.email || "",
          photoURL: data.photoURL || "",
          role: data.role || "member",
          createdAt: data.createdAt || null,
        }
      })
      const freshAt = safeDateNow()
      cachedUsersList = list
      cachedUsersListAt = freshAt
      writeStoredUsersCache(list, freshAt)
      setUsers(list)
    } catch (err) {
      console.error("Failed to fetch users:", err)
      if (users.length === 0) toast.error("โหลดข้อมูลรายชื่อสมาชิกล้มเหลว")
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  // Fetch users on mount (stale-while-revalidate for instant render)
  useEffect(() => {
    fetchUsers(false)
  }, [])

  // Reset pagination when filter/search/sort changes
  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [search, roleFilter, sortBy])

  useEffect(() => {
    if (!selectedUser && !confirmRoleChange.isOpen) return
    const onKey = (e) => {
      if (e.key === "Escape") {
        if (confirmRoleChange.isOpen) setConfirmRoleChange({ isOpen: false, userToChange: null, targetRole: "" })
        else if (selectedUser) setSelectedUser(null)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [selectedUser, confirmRoleChange.isOpen])

  // Filter and sort users
  const filteredUsers = useMemo(() => {
    let result = users.filter(u => {
      const matchesSearch = 
        (u.displayName || "").toLowerCase().includes(search.toLowerCase()) ||
        (u.email || "").toLowerCase().includes(search.toLowerCase())
      
      if (roleFilter === "all") return matchesSearch
      if (roleFilter === "member") return matchesSearch && (u.role === "member" || !u.role)
      return matchesSearch && u.role === roleFilter
    })

    result.sort((a, b) => {
      if (sortBy === "az") {
        return (a.displayName || a.email || "").localeCompare(b.displayName || b.email || "", "th")
      } else if (sortBy === "za") {
        return (b.displayName || b.email || "").localeCompare(a.displayName || a.email || "", "th")
      } else {
        // default to sorting by createdAt
        const tA = a.createdAt?.seconds || 0
        const tB = b.createdAt?.seconds || 0
        if (sortBy === "oldest") return tA - tB
        return tB - tA // newest
      }
    })

    return result
  }, [users, search, roleFilter, sortBy])

  // Load detailed learning stats for a selected user
  const loadUserStats = async (member) => {
    setSelectedUser(member)
    setLoadingStats(true)
    setUserStats(null)

    try {
      const uid = member.id || member.uid
      const cached = cachedUserStatsMap.get(uid)
      if (cached && safeDateNow() - cached.at < USER_STATS_CACHE_TTL) {
        setUserStats(cached.data)
        return
      }

      // 1. Fetch reading streak settings
      let streakData = { streakCount: 0, storedStreakCount: 0, bestStreak: 0, gems: 0, freezeCredits: 0, leaveCredits: 0, lastActiveMs: 0 }
      let rawStreakDoc = null
      const streakDoc = await getDoc(doc(db, "content_reading_streaks", uid))
      if (streakDoc.exists()) {
        rawStreakDoc = streakDoc.data()
      } else {
        const legacySnap = await getDocs(query(collection(db, "content_reading_streaks"), where("uid", "==", uid), limit(1)))
        if (!legacySnap.empty) {
          rawStreakDoc = legacySnap.docs[0].data()
        }
      }

      if (rawStreakDoc) {
        const storedCount = Number(rawStreakDoc.streakCount || 0)
        const effectiveCount = getEffectiveStreakCount({
          streakCount: storedCount,
          lastActiveDay: rawStreakDoc.lastActiveDay,
          updatedAt: rawStreakDoc.updatedAt,
          protectedDays: rawStreakDoc.protectedDays,
        })
        streakData = {
          streakCount: effectiveCount,
          storedStreakCount: storedCount,
          bestStreak: Number(rawStreakDoc.bestStreak || 0),
          gems: Number(rawStreakDoc.gems || 0),
          freezeCredits: rawStreakDoc.freezeCredits ?? 0,
          leaveCredits: rawStreakDoc.leaveCredits ?? 0,
          lastActiveMs: getMs(rawStreakDoc.updatedAt),
        }
      }

      // 2. Fetch bookshelf, reading sessions, and Quran bookmarks resiliently (allSettled)
      const [shelfRes, sessionTotalRes, sessionVerifiedRes, quranBookmarksRes] = await Promise.allSettled([
        getDocs(query(collection(db, "content_bookshelf"), where("uid", "==", uid))),
        getCountFromServer(query(collection(db, "content_reading_sessions"), where("uid", "==", uid))),
        getCountFromServer(query(collection(db, "content_reading_sessions"), where("uid", "==", uid), where("verified", "==", true))),
        getDocs(query(collection(db, "content_quran_bookmarks"), where("uid", "==", uid))),
      ])

      const bookshelfData = { total: 0, finished: 0, recentBooks: [] }
      let totalSeconds = 0
      if (shelfRes.status === "fulfilled") {
        const activeDocs = shelfRes.value.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(item => !item.deleted)
        bookshelfData.total = activeDocs.length
        bookshelfData.finished = activeDocs.filter(
          d => d.progressStatus === "finished" || d.completed || d.status === "finished"
        ).length
        activeDocs.forEach(d => {
          totalSeconds += Number(d.totalReadSeconds || 0)
        })
        bookshelfData.recentBooks = activeDocs
          .map(item => {
            const book = getShelfBook(item, libraryBooks)
            const isFinished = item.progressStatus === "finished" || item.completed || item.status === "finished"
            const lastReadMs = getMs(item.lastReadAt) || getMs(item.updatedAt) || getMs(item.createdAt)
            return {
              id: item.id,
              title: book?.title || item.bookTitle || item.title || "หนังสือไม่มีชื่อ",
              author: book?.author || item.customBook?.author || "",
              currentPage: Number(item.currentPage || 0),
              totalPages: Number(item.totalPages || book?.pages || item.customBook?.pages || 0),
              progress: Math.min(100, Math.max(0, Math.round(Number(item.progress || 0)))),
              totalReadMinutes: Math.round(Number(item.totalReadSeconds || 0) / 60),
              isFinished,
              lastReadMs,
            }
          })
          .sort((a, b) => (b.lastReadMs - a.lastReadMs) || (b.totalReadMinutes - a.totalReadMinutes))
          .slice(0, 6)
      }

      const sessionsData = {
        total: sessionTotalRes.status === "fulfilled" ? sessionTotalRes.value.data().count : 0,
        totalSeconds,
        verifiedCount: sessionVerifiedRes.status === "fulfilled" ? sessionVerifiedRes.value.data().count : 0,
      }

      const quranBookmarksCount = quranBookmarksRes.status === "fulfilled"
        ? quranBookmarksRes.value.docs.filter(d => !d.data()?.deleted).length
        : 0

      if (
        shelfRes.status === "rejected" &&
        sessionTotalRes.status === "rejected" &&
        quranBookmarksRes.status === "rejected"
      ) {
        throw shelfRes.reason || sessionTotalRes.reason || quranBookmarksRes.reason
      }

      const statsData = {
        streak: streakData,
        bookshelf: bookshelfData,
        sessions: sessionsData,
        quranBookmarksCount
      }
      setUserStats(statsData)
      cachedUserStatsMap.set(uid, {
        at: safeDateNow(),
        data: statsData
      })
    } catch (err) {
      console.error("Failed to load user stats:", err)
      toast.error("ไม่สามารถดึงข้อมูลสถิติของสมาชิกได้")
    } finally {
      setLoadingStats(false)
    }
  }

  // Handle promoting/demoting user roles
  const handleRoleChangeConfirm = async () => {
    const { userToChange, targetRole } = confirmRoleChange
    if (!userToChange) return

    try {
      const userRef = doc(db, "users", userToChange.id)
      await updateDoc(userRef, { role: targetRole })
      toast.success(`อัปเดตสิทธิ์ของ "${userToChange.displayName || userToChange.email}" เป็น ${targetRole === "staff" ? "สตาฟ" : "สมาชิกทั่วไป"} สำเร็จ`)
      
      // Update local state & cache
      setUsers(prev => {
        const next = prev.map(u => u.id === userToChange.id ? { ...u, role: targetRole } : u)
        cachedUsersList = next
        writeStoredUsersCache(next, safeDateNow())
        return next
      })
    } catch (err) {
      console.error("Failed to update role:", err)
      toast.error("ไม่สามารถเปลี่ยนแปลงสิทธิ์ผู้ใช้งานได้")
    } finally {
      setConfirmRoleChange({ isOpen: false, userToChange: null, targetRole: "" })
    }
  }

  const hasAdmins = useMemo(() => users.some(u => u.role === "admin"), [users])
  const roleOptions = useMemo(() => {
    const base = [
      { id: "all", label: `ทั้งหมด (${users.length})` },
      { id: "member", label: `สมาชิก (${users.filter(u => u.role === "member" || !u.role).length})` },
      { id: "staff", label: `สตาฟ (${users.filter(u => u.role === "staff").length})` },
    ]
    if (hasAdmins) {
      base.push({ id: "admin", label: `แอดมิน (${users.filter(u => u.role === "admin").length})` })
    }
    return base
  }, [users, hasAdmins])

  return (
    <div className="animate-fade-in" style={{ maxWidth: "1000px", margin: "0 auto" }}>
      <SEOHead title="ดูแลสมาชิก (Member Care) | Talib Club" description="ระบบจัดการและดูแลสมาชิก Talib Club" noIndex />
      {/* Unified Workspace Header — Back button naturally anchored on top-left */}
      <header className="workspace-hero-bar" style={{ flexDirection: "column", alignItems: "stretch", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ borderRadius: 999, padding: "6px 14px", height: 34, display: "inline-flex", alignItems: "center", gap: 6 }}
            onClick={() => go("staff", null, { back: true })}
          >
            <i className="ti ti-arrow-left" />
            <span>กลับพื้นที่สตาฟ</span>
          </button>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ borderRadius: 999, padding: "6px 12px", height: 34, display: "inline-flex", alignItems: "center", gap: 6 }}
            disabled={refreshing}
            onClick={() => fetchUsers(true)}
            title="อัปเดตรายชื่อสมาชิกใหม่ล่าสุด"
          >
            <i className={`ti ${refreshing ? "ti-loader-2 spin" : "ti-refresh"}`} />
            <span>{refreshing ? "กำลังอัปเดต..." : "รีเฟรช"}</span>
          </button>
        </div>

        <div className="admin-header-info">
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span className="badge badge-teal" style={{ padding: "3px 10px", fontSize: 11.5 }}>Member Care</span>
            <span style={{ fontSize: 12, color: "var(--t3)" }}>สมาชิกทั้งหมด {users.length.toLocaleString("th-TH")} คน</span>
          </div>
          <h1 className="admin-header-title">
            <span className="workspace-hero-icon">
              <i className="ti ti-users" />
            </span>
            <span>ระบบจัดการและดูแลสมาชิก</span>
          </h1>
          <p className="admin-header-desc">ค้นหารายชื่อ ตรวจสอบสถิติการเรียนรู้ และจัดการสิทธิ์สตาฟของผู้ใช้งานในระบบ</p>
        </div>
      </header>

      {/* Balanced Filter & Search Bar */}
      <div className="card staff-members-toolbar">
        <div className="staff-members-search-row">
          <div className="dl-search-wrap">
            <i className="ti ti-search dl-search-icon" aria-hidden="true" />
            <input
              type="text"
              placeholder="ค้นหาด้วยชื่อแสดงผล หรือ อีเมล..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="dl-search-input"
              aria-label="ค้นหารายชื่อสมาชิก"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="dl-search-clear"
                aria-label="ล้างคำค้นหา"
              >
                <i className="ti ti-x" />
              </button>
            )}
          </div>

          <div className="staff-members-sort">
            <AppSelect
              value={sortBy}
              onChange={(val) => setSortBy(val)}
              ariaLabel="เรียงลำดับสมาชิก"
              icon="ti-arrows-sort"
              size="md"
              radius={10}
              fullWidth
              minMenuWidth={180}
              align="right"
              options={[
                { value: "newest", label: "ใหม่สุด - เก่าสุด" },
                { value: "oldest", label: "เก่าสุด - ใหม่สุด" },
                { value: "az", label: "ก - ฮ (A - Z)" },
                { value: "za", label: "ฮ - ก (Z - A)" },
              ]}
            />
          </div>
        </div>

        <div
          className="staff-members-role-bar"
          role="tablist"
          aria-label="กรองตามสิทธิ์ผู้ใช้งาน"
          style={{ gridTemplateColumns: `repeat(${roleOptions.length}, minmax(0, 1fr))` }}
        >
          {roleOptions.map((opt) => {
            const active = roleFilter === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRoleFilter(opt.id)}
                className={`dl-range-pill ${active ? "active" : ""}`}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Members Grid / List */}
      {loading ? (
        <div className="empty" style={{ padding: "60px 0" }}>
          <i className="ti ti-loader-2 spin" style={{ fontSize: 32, color: "var(--teal)" }}></i>
          <p style={{ marginTop: 12 }}>กำลังดึงข้อมูลสมาชิก...</p>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="empty card" style={{ padding: "40px" }}>
          ไม่พบสมาชิกที่ตรงกับเงื่อนไขการค้นหา
        </div>
      ) : (
        <div style={{ display: "grid", gap: "10px" }}>
          {filteredUsers.slice(0, visibleCount).map(u => {
            const isSelf = u.id === authState?.user?.uid
            const roleLabel = u.role === "owner" ? "เจ้าของระบบ" : u.role === "admin" ? "แอดมิน" : u.role === "staff" ? "สตาฟ" : "สมาชิกทั่วไป"
            const roleBadgeClass = u.role === "owner" || u.role === "admin" ? "badge-acc" : u.role === "staff" ? "badge-teal" : ""
            const canToggleRole = !isSelf && (u.role === "staff" || (u.role !== "admin" && u.role !== "owner"))

            return (
              <div
                key={u.id}
                className="card staff-member-row"
                style={{
                  border: isSelf ? "1px solid var(--teal)" : "0.5px solid var(--br)",
                }}
              >
                <div className="staff-member-info">
                  <div className="staff-member-avatar">
                    {u.photoURL ? (
                      <img src={u.photoURL} alt={u.displayName || ""} loading="lazy" decoding="async" />
                    ) : (
                      <i className="ti ti-user" />
                    )}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 14.5, color: "var(--text)" }}>{u.displayName || "ไม่ระบุชื่อ"}</strong>
                      {u.role && u.role !== "member" && (
                        <span className={`badge ${roleBadgeClass}`} style={{ fontSize: 10.5, padding: "2px 8px" }}>{roleLabel}</span>
                      )}
                      {isSelf && <span className="badge" style={{ fontSize: 10.5, padding: "2px 8px", background: "var(--bg2)" }}>บัญชีของคุณ</span>}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--t3)", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {u.email} · เข้าร่วม {formatFirebaseDate(u.createdAt)}
                    </div>
                  </div>
                </div>

                <div className={`staff-member-actions ${canToggleRole ? "two-col" : "one-col"}`}>
                  <button
                    type="button"
                    className="btn btn-outline staff-member-btn"
                    onClick={() => loadUserStats(u)}
                  >
                    <i className="ti ti-chart-bar" style={{ fontSize: 14 }} />
                    <span>ดูสถิติเรียนรู้</span>
                  </button>

                  {!isSelf && (
                    <>
                      {u.role === "staff" ? (
                        <button
                          type="button"
                          className="btn btn-outline staff-member-btn danger"
                          style={{ borderColor: "rgba(224, 85, 85, 0.35)", color: "var(--red)" }}
                          disabled={!isSuperAdmin}
                          onClick={() => setConfirmRoleChange({ isOpen: true, userToChange: u, targetRole: "member" })}
                          title={!isSuperAdmin ? "ต้องใช้สิทธิ์แอดมินในการเปลี่ยนตำแหน่ง" : ""}
                        >
                          <i className="ti ti-user-down" style={{ fontSize: 14 }} />
                          <span>ลดสิทธิ์สมาชิก</span>
                        </button>
                      ) : (
                        u.role !== "admin" && u.role !== "owner" && (
                          <button
                            type="button"
                            className="btn btn-teal staff-member-btn"
                            disabled={!isSuperAdmin}
                            onClick={() => setConfirmRoleChange({ isOpen: true, userToChange: u, targetRole: "staff" })}
                            title={!isSuperAdmin ? "ต้องใช้สิทธิ์แอดมินในการเปลี่ยนตำแหน่ง" : ""}
                          >
                            <i className="ti ti-user-up" style={{ fontSize: 14 }} />
                            <span>แต่งตั้งสตาฟ</span>
                          </button>
                        )
                      )}
                    </>
                  )}
                </div>
              </div>
            )
          })}
          {filteredUsers.length > visibleCount && (
            <div style={{ textAlign: "center", padding: "12px 0 6px" }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ borderRadius: 999, padding: "8px 22px" }}
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                แสดงเพิ่มเติม ({visibleCount.toLocaleString("th-TH")} / {filteredUsers.length.toLocaleString("th-TH")})
              </button>
            </div>
          )}
        </div>
      )}

      {/* Dynamic Stats Modal */}
      {selectedUser && createPortal(
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: Z.modal, padding: '20px' }}>
          <div className="card animate-fade-in" style={{ background: 'var(--bg)', padding: '24px', width: '100%', maxWidth: '500px', borderRadius: '20px', boxShadow: '0 20px 40px rgba(0,0,0,0.3)', position: 'relative', maxHeight: '90vh', overflowY: 'auto' }}>
            <button 
              onClick={() => setSelectedUser(null)} 
              style={{ position: 'absolute', right: 20, top: 20, background: 'none', border: 'none', color: 'var(--t3)', cursor: 'pointer', fontSize: 22 }}
            >
              <i className="ti ti-x"></i>
            </button>

            <h3 style={{ fontSize: 18, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
              <i className="ti ti-chart-bar" style={{ color: "var(--teal)" }}></i> สถิติข้อมูลการอ่านสะสม
            </h3>
            <p style={{ color: 'var(--t3)', fontSize: 12, marginBottom: 20 }}>
              สมาชิก: <strong>{selectedUser.displayName || selectedUser.email}</strong>
            </p>

            {loadingStats ? (
              <div style={{ textAlign: "center", padding: "40px 0" }}>
                <i className="ti ti-loader-2 spin" style={{ fontSize: 24, color: "var(--teal)" }}></i>
                <p style={{ marginTop: 8, fontSize: 12, color: "var(--t3)" }}>กำลังโหลดและคำนวณสถิติจากคลาวด์...</p>
              </div>
            ) : userStats ? (
              <div style={{ display: "grid", gap: "16px" }}>
                
                {/* Streak and Point Stats */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                  <div style={{ background: "var(--bg2)", padding: "14px", borderRadius: "12px", textAlign: "center" }}>
                    <div style={{ fontSize: 11, color: "var(--t3)", marginBottom: 4 }}>Streak ปัจจุบัน / สูงสุด</div>
                    <div style={{ fontSize: 20, fontWeight: 700, color: userStats.streak.streakCount > 0 ? "var(--teal)" : "var(--t3)" }}>
                      🔥 {userStats.streak.streakCount} / {userStats.streak.bestStreak} วัน
                    </div>
                    {userStats.streak.streakCount === 0 && userStats.streak.storedStreakCount > 0 && (
                      <div style={{ fontSize: 10.5, color: "var(--t3)", marginTop: 4 }}>
                        ขาดอ่านเกินเมื่อวาน (เดิมค้าง {userStats.streak.storedStreakCount} วัน)
                      </div>
                    )}
                  </div>
                  <div style={{ background: "var(--bg2)", padding: "14px", borderRadius: "12px", textAlign: "center" }}>
                    <div style={{ fontSize: 11, color: "var(--t3)", marginBottom: 4 }}>คะแนนสะสม (Gems)</div>
                    <div style={{ fontSize: 20, fontWeight: 700, color: "#eab308" }}>
                      💎 {userStats.streak.gems} แต้ม
                    </div>
                  </div>
                </div>

                {/* Items & Freeze count */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                  <div style={{ background: "var(--bg2)", padding: "12px", borderRadius: "10px", fontSize: 12 }}>
                    ❄️ บัตรน้ำแข็งป้องกัน: <strong>{userStats.streak.freezeCredits} ใบ</strong>
                  </div>
                  <div style={{ background: "var(--bg2)", padding: "12px", borderRadius: "10px", fontSize: 12 }}>
                    🏖️ เครดิตวันลากิจ: <strong>{userStats.streak.leaveCredits} วัน</strong>
                  </div>
                </div>

                {/* Library Bookshelf status */}
                <div style={{ borderTop: "0.5px solid var(--br2)", paddingTop: "14px" }}>
                  <h4 style={{ fontSize: 13, marginBottom: 8, color: "var(--t2)" }}>📚 สถานะบนชั้นหนังสือ</h4>
                  <div style={{ background: "var(--bg3)", padding: "12px", borderRadius: "12px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontSize: 12 }}>
                      <span>หนังสือทั้งหมดที่หยิบอ่าน:</span>
                      <strong>{userStats.bookshelf.total} เล่ม</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                      <span>อ่านจบสมบูรณ์ (ควิซ/ความคืบหน้า):</span>
                      <strong style={{ color: "var(--teal)" }}>{userStats.bookshelf.finished} เล่ม</strong>
                    </div>
                  </div>

                  {userStats.bookshelf.recentBooks?.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <div style={{ fontSize: 11.5, color: "var(--t3)", marginBottom: 6 }}>
                        หนังสือที่กำลังอ่าน / อ่านล่าสุด:
                      </div>
                      <div style={{ display: "grid", gap: 6, maxHeight: 200, overflowY: "auto" }}>
                        {userStats.bookshelf.recentBooks.map(book => (
                          <div
                            key={book.id}
                            style={{
                              background: "var(--bg2)",
                              padding: "9px 11px",
                              borderRadius: 10,
                              border: "0.5px solid var(--br2)",
                              display: "flex",
                              flexDirection: "column",
                              gap: 4,
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                              <strong style={{ fontSize: 12.5, color: "var(--text)", lineHeight: 1.4 }}>
                                {book.title}
                              </strong>
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 600,
                                  padding: "2px 7px",
                                  borderRadius: 999,
                                  whiteSpace: "nowrap",
                                  flexShrink: 0,
                                  background: book.isFinished ? "var(--teal-bg)" : "var(--bg3)",
                                  color: book.isFinished ? "var(--teal)" : "var(--t2)",
                                }}
                              >
                                {book.isFinished ? "อ่านจบแล้ว" : "กำลังอ่าน"}
                              </span>
                            </div>
                            <div style={{ fontSize: 11, color: "var(--t3)", display: "flex", flexWrap: "wrap", gap: "6px 10px" }}>
                              {book.currentPage > 0 && (
                                <span>
                                  หน้า {book.currentPage}{book.totalPages > 0 ? `/${book.totalPages}` : ""}
                                </span>
                              )}
                              {book.progress > 0 && <span>{book.progress}%</span>}
                              {book.totalReadMinutes > 0 && <span>{book.totalReadMinutes} นาที</span>}
                              {book.lastReadMs > 0 && (
                                <span>
                                  ล่าสุด {new Date(book.lastReadMs).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" })}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Reading Sessions stats */}
                <div>
                  <h4 style={{ fontSize: 13, marginBottom: 8, color: "var(--t2)" }}>⏱️ บันทึกการฝึกอ่าน</h4>
                  <div style={{ background: "var(--bg3)", padding: "12px", borderRadius: "12px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontSize: 12 }}>
                      <span>เวลาอ่านสะสมทั้งหมด:</span>
                      <strong>{Math.round(userStats.sessions.totalSeconds / 60)} นาที</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontSize: 12 }}>
                      <span>ส่งบันทึกการอ่าน (Sessions):</span>
                      <strong>{userStats.sessions.total} ครั้ง</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                      <span>บันทึกที่ผ่านเกณฑ์ยืนยัน (Verified):</span>
                      <strong style={{ color: "var(--teal)" }}>{userStats.sessions.verifiedCount} ครั้ง</strong>
                    </div>
                  </div>
                </div>

                {/* Quran bookmarks count */}
                <div>
                  <h4 style={{ fontSize: 13, marginBottom: 8, color: "var(--t2)" }}>📖 อัลกุรอานและการจดบันทึก</h4>
                  <div style={{ background: "var(--bg3)", padding: "12px", borderRadius: "12px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                      <span>อายะฮ์ที่บันทึกข้อคิด / บุ๊กมาร์กไว้:</span>
                      <strong>{userStats.quranBookmarksCount} รายการ</strong>
                    </div>
                  </div>
                </div>

              </div>
            ) : null}

            <div style={{ marginTop: "24px", display: "flex", justifyContent: "flex-end" }}>
              <button className="btn btn-teal" onClick={() => setSelectedUser(null)} style={{ borderRadius: 20 }}>
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Role Change Confirmation Modal */}
      {confirmRoleChange.isOpen && createPortal(
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: Z.modal, padding: '20px' }}>
          <div className="card animate-fade-in" style={{ background: 'var(--bg)', padding: '24px', width: '100%', maxWidth: '420px', borderRadius: '16px', boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px', color: 'var(--teal)' }}>
              <i className="ti ti-user-check" style={{ fontSize: '28px' }}></i>
              <h2 style={{ fontSize: '20px', color: 'var(--text)' }}>ยืนยันการเปลี่ยนสิทธิ์</h2>
            </div>
            <p style={{ color: 'var(--t2)', marginBottom: '24px', lineHeight: '1.6', fontSize: 13 }}>
              คุณแน่ใจหรือไม่ที่ต้องการเปลี่ยนสิทธิ์ของสมาชิก <strong>{confirmRoleChange.userToChange?.displayName || confirmRoleChange.userToChange?.email}</strong> ให้เป็น <strong>{confirmRoleChange.targetRole === "staff" ? "สตาฟ (มีสิทธิ์เข้าตรวจงานและแปลบทความ)" : "สมาชิกทั่วไป"}</strong>?
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button className="btn btn-outline" onClick={() => setConfirmRoleChange({ isOpen: false, userToChange: null, targetRole: "" })}>ยกเลิก</button>
              <button className="btn btn-teal" onClick={handleRoleChangeConfirm}>ยืนยันการเปลี่ยนสิทธิ์</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
