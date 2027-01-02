import { useEffect, useState } from "react"
import toast from 'react-hot-toast'
import Quran from "./Quran.jsx"
import SEOHead from "../components/SEOHead.jsx"

// Sub-panels
import Overview from "../components/dashboard/Overview.jsx"
import SavedArticlesPanel from "../components/dashboard/SavedArticlesPanel.jsx"
import ProfilePanel from "../components/dashboard/ProfilePanel.jsx"
import SavedVersesPanel from "../components/dashboard/SavedVersesPanel.jsx"
import LeaderboardPanel from "../components/dashboard/LeaderboardPanel.jsx"
import ReflectionsPanel from "../components/dashboard/ReflectionsPanel.jsx"
import NotebookGalleryPanel from "../components/dashboard/NotebookGalleryPanel.jsx"

function resolveDashboardView(initialView) {
  if (!initialView || initialView === "bookshelf" || initialView === "streak") return "overview"
  return initialView
}

export default function MemberDashboard({ authState, go, initialView = "overview", ctx, theme }) {
  const [view, setCurrentView] = useState(() => resolveDashboardView(initialView))
  const [copied, setCopied] = useState("")
  const [quranSura, setQuranSura] = useState(() => {
    const searchParams = new URLSearchParams(window.location.search)
    return Number(searchParams.get("sura") || ctx?.sura || 1)
  })
  const [quranAyah, setQuranAyah] = useState(() => {
    const searchParams = new URLSearchParams(window.location.search)
    const ayah = searchParams.get("ayah") || ctx?.ayah
    return ayah ? Number(ayah) : null
  })
  const user = authState?.user
  const profile = authState?.profile || {}
  const name = profile.displayName || user?.displayName || user?.email || "สมาชิก"
  const role = profile.role || "member"

  useEffect(() => {
    if (initialView === "bookshelf" || initialView === "streak") {
      go("reader", ctx?.shelfItemId ? { shelfItemId: ctx.shelfItemId } : null)
      return
    }

    const resolved = resolveDashboardView(initialView)
    setCurrentView(resolved)

    const searchParams = new URLSearchParams(window.location.search)
    const sura = searchParams.get("sura") || ctx?.sura
    const ayah = searchParams.get("ayah") || ctx?.ayah
    if (sura) setQuranSura(Number(sura))
    if (ayah) setQuranAyah(Number(ayah))
    else setQuranAyah(null)
  }, [initialView, ctx, go])

  const setView = (newView) => {
    if (newView === "quran") {
      go("quran", { sura: quranSura, ayah: quranAyah })
    } else if (newView === "bookshelf" || newView === "streak") {
      go("reader")
    } else {
      setCurrentView(newView)
      go("member", { view: newView }, { replace: newView === view, noScroll: true })
    }
  }

  async function copyText(label, value) {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(label)
      toast.success("คัดลอกข้อความแล้ว")
      window.setTimeout(() => setCopied(""), 1800)
    } catch (err) {
      toast.error("คัดลอกไม่สำเร็จ")
      setCopied("")
    }
  }

  const initialChar = String(name || "ส").trim().charAt(0).toUpperCase() || "ส"

  return (
    <div className="member-page">
      <SEOHead title="พื้นที่สมาชิก | Talib Club" description="แดชบอร์ดสมาชิก Talib Club สำหรับติดตามการอ่านและบันทึกส่วนตัว" noIndex />
      {user && !user.emailVerified && (
        <div className="card" style={{
          background: "rgba(217, 119, 6, 0.07)",
          borderColor: "rgba(217, 119, 6, 0.25)",
          borderStyle: "solid",
          borderWidth: ".5px",
          color: "var(--text)",
          padding: "16px 20px",
          marginBottom: 20,
          borderRadius: 12,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}>
          <div style={{ display: "flex", alignItems: "start", gap: 10, flex: 1, minWidth: 260 }}>
            <i className="ti ti-mail-exclamation" style={{ fontSize: 22, color: "#d97706", marginTop: 2 }}></i>
            <div>
              <strong style={{ fontSize: 14, display: "block", marginBottom: 2 }}>กรุณายืนยันอีเมลของคุณ ✉️</strong>
              <span style={{ fontSize: 13, color: "var(--t2)", lineHeight: 1.5 }}>
                บัญชีของคุณยังไม่ได้ยืนยันความถูกต้องของอีเมล ({user.email}) โปรดตรวจสอบกล่องจดหมายและกดยืนยันตัวตน เพื่อความปลอดภัยในการสะสมประวัติ Streak การอ่าน
              </span>
            </div>
          </div>
          <button 
            className="btn"
            style={{ 
              background: "#d97706", 
              borderColor: "#d97706", 
              color: "#fff",
              fontSize: 12,
              padding: "6px 14px",
              borderRadius: 20,
              cursor: "pointer",
            }}
            onClick={async () => {
              try {
                if (authState?.sendCurrentEmailVerification) {
                  await authState.sendCurrentEmailVerification();
                  toast.success("ส่งลิงก์ยืนยันตัวตนไปยังอีเมลของคุณอีกครั้งเรียบร้อยแล้ว!");
                }
              } catch (err) {
                if (import.meta.env.DEV) {
                  console.error("Failed to send email verification:", err);
                }
                toast.error("ไม่สามารถส่งอีเมลยืนยันตัวตนได้ในขณะนี้");
              }
            }}
          >
            ส่งลิงก์อีกครั้ง
          </button>
        </div>
      )}
      {view === "overview" && (
        <header className="workspace-hero-bar member-hero-refined">
          <div className="member-hero-identity">
            <span className="member-hero-avatar" aria-hidden="true">
              {user?.photoURL ? (
                <img src={user.photoURL} alt="" />
              ) : (
                initialChar
              )}
            </span>
            <div className="admin-header-info">
              <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <span className="badge badge-teal" style={{ padding: "2px 9px", fontSize: 11 }}>
                  {authState?.isStaff ? (role.charAt(0).toUpperCase() + role.slice(1)) : "Member"}
                </span>
                {user?.email && (
                  <span style={{ fontSize: 11.5, color: "var(--t3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {user.email}
                  </span>
                )}
              </div>
              <h1 className="member-hero-name">ยินดีต้อนรับ, {name}</h1>
              <p className="member-hero-sub">ติดตามการอ่าน บันทึกอายะฮ์ สมุดโน้ต และจัดการข้อมูลบัญชี Talib Club</p>
            </div>
          </div>

          {authState?.isStaff && (
            <div className="workspace-action-pair">
              <button
                type="button"
                className="btn btn-outline workspace-action-btn"
                onClick={() => go("admin")}
              >
                <i className="ti ti-shield-check"></i>
                <span>Admin Panel</span>
              </button>
              <button
                type="button"
                className="btn btn-teal workspace-action-btn"
                onClick={() => go("staff")}
              >
                <i className="ti ti-briefcase"></i>
                <span>พื้นที่สตาฟ</span>
              </button>
            </div>
          )}
        </header>
      )}

      {view === "overview" && (
        <Overview
          authState={authState}
          go={go}
          setView={setView}
          onOpenQuran={(sura, ayah) => {
            setQuranSura(sura || 1)
            setQuranAyah(ayah || null)
            setView("quran")
          }}
          onOpenSavedVerses={() => setView("saved-verses")}
        />
      )}
      {view === "saved-articles" && <SavedArticlesPanel authState={authState} go={go} setView={setView} />}
      {view === "profile" && <ProfilePanel authState={authState} copied={copied} copyText={copyText} go={go} setView={setView} ctx={ctx} />}
      {view === "quran" && (
        <div style={{ width: "100%", maxWidth: "1400px", margin: "0 auto" }}>
          <button
            onClick={() => setView("overview")}
            className="sec-link"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 16, background: "none", border: "none", fontFamily: "'Prompt', sans-serif", cursor: "pointer", color: "var(--t2)" }}
          >
            <i className="ti ti-arrow-left"></i> กลับหน้าแดชบอร์ด
          </button>
          <Quran
            initialSura={quranSura}
            initialAyah={quranAyah}
            authState={authState}
          />
        </div>
      )}
      {view === "saved-verses" && (
        <SavedVersesPanel
          authState={authState}
          go={go}
          setView={setView}
          setQuranSura={setQuranSura}
          setQuranAyah={setQuranAyah}
        />
      )}
      {view === "leaderboard" && (
        <LeaderboardPanel
          authState={authState}
          setView={setView}
        />
      )}
      {view === "reflections" && (
        <ReflectionsPanel
          authState={authState}
          setView={setView}
          theme={theme}
        />
      )}
      {view === "notebooks" && (
        <NotebookGalleryPanel
          authState={authState}
          setView={setView}
        />
      )}
    </div>
  )
}
