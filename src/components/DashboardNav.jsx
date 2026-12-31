import React from "react"

export default function DashboardNav({
  setView,
  go,
  lastRead,
  onOpenQuran,
  activeBooksCount = 0,
  userSavedVersesCount = 0,
}) {
  // Grouped into 2 symmetrical editorial grids (6 tiles = 3x2 / 2x3 + 4 tiles = 2x2 / 4x1) — zero orphan dangling card!
  const learningItems = [
    {
      icon: "ti ti-device-desktop",
      label: "ห้องอ่านหนังสือ & สถิติ",
      desc: activeBooksCount > 0
        ? `กำลังอ่านค้างอยู่ ${activeBooksCount} เล่ม · สะสม Streak และทำภารกิจ`
        : "จับเวลาสะสม Streak, ภารกิจประจำวัน และชั้นหนังสือ",
      view: "reader",
      featured: true,
    },
    {
      icon: "ti ti-book-2",
      label: "อัลกุรอานของฉัน",
      desc: lastRead
        ? `อ่านค้างไว้: ซูเราะฮ์ ${lastRead.suraName || lastRead.sura} อายะฮ์ ${lastRead.aya}`
        : "อ่าน แปลไทย ตัฟซีรย่อ และโหมดมุศฮัฟ 15 บรรทัด",
      view: "quran",
    },
    {
      icon: "ti ti-notebook",
      label: "อายะฮ์ที่บันทึกไว้",
      desc: userSavedVersesCount > 0
        ? `บันทึกข้อคิดไว้แล้ว ${userSavedVersesCount} อายะฮ์`
        : "ข้อคิดและประโยชน์ที่จดบันทึกจากอัลกุรอาน",
      view: "saved-verses",
    },
    {
      icon: "ti ti-bookmark",
      label: "บทความที่บันทึกไว้",
      desc: "บทความและงานแปลที่กดบันทึกไว้อ่านภายหลัง",
      view: "saved-articles",
    },
    {
      icon: "ti ti-feather",
      label: "สมุดบันทึกข้อคิด",
      desc: "รวบรวมข้อคิดจากการอ่านหนังสือและอายะฮ์พร้อมแชร์",
      view: "reflections",
    },
    {
      icon: "ti ti-books",
      label: "คลังสมุดโน้ตส่วนตัว",
      desc: "สมุดจดบันทึกทั้งหมดของคุณและส่งออกเป็นรูปภาพ",
      view: "notebooks",
    },
  ]

  const accountItems = [
    {
      icon: "ti ti-crown",
      label: "ตารางอันดับ",
      desc: "อันดับการรักษาวินัยการอ่านของสมาชิก",
      view: "leaderboard",
    },
    {
      icon: "ti ti-gift",
      label: "แจกหนังสือ",
      desc: "ลงทะเบียนรับหนังสือจากแคมเปญ Talib Club",
      view: "books",
    },
    {
      icon: "ti ti-package",
      label: "ติดตามพัสดุ",
      desc: "ตรวจสอบสถานะการจัดส่งหนังสือและของรางวัล",
      view: "tracking",
    },
    {
      icon: "ti ti-user-circle",
      label: "โปรไฟล์ของฉัน",
      desc: "จัดการข้อมูลบัญชี รหัสสมาชิก และการแจ้งเตือน",
      view: "profile",
    },
  ]

  function handleClick(view) {
    if (view === "quran") {
      if (onOpenQuran) {
        onOpenQuran(lastRead?.sura || 1, lastRead?.aya || null)
      } else {
        go("quran", { sura: 1, ayah: null })
      }
    } else if (view === "reader") {
      go("reader")
    } else if (view === "books") {
      go("books")
    } else if (view === "tracking") {
      go("tracking")
    } else {
      setView(view)
    }
  }

  const renderTile = (item) => (
    <button
      key={item.view}
      type="button"
      className="card dashboard-card dashboard-nav-tile"
      onClick={() => handleClick(item.view)}
      style={{
        borderRadius: 16,
        border: item.featured ? "1px solid rgba(15, 110, 86, 0.32)" : "0.5px solid var(--br)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", marginBottom: 6 }}>
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 11,
            background: item.featured ? "var(--teal)" : "var(--teal-bg)",
            color: item.featured ? "#fff" : "var(--teal)",
            display: "grid",
            placeItems: "center",
            fontSize: 19,
            flexShrink: 0,
          }}
        >
          <i className={item.icon} style={{ color: item.featured ? "#fff" : "var(--teal)", fontSize: 19 }} />
        </div>
        <i className="ti ti-chevron-right" style={{ fontSize: 15, color: "var(--t3)", opacity: 0.65 }} />
      </div>
      <h2 style={{ fontSize: 14.5, fontWeight: 600, lineHeight: 1.35, margin: 0 }}>
        {item.label}
      </h2>
      <p style={{ fontSize: 12, fontWeight: 300, color: "var(--t2)", lineHeight: 1.45, margin: 0 }}>
        {item.desc}
      </p>
    </button>
  )

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <section>
        <h3 style={{ fontSize: 12.5, fontWeight: 600, color: "var(--t3)", letterSpacing: "0.02em", margin: "0 0 10px" }}>
          การเรียนรู้และบันทึกส่วนตัว
        </h3>
        <div className="dashboard-nav-grid">
          {learningItems.map(renderTile)}
        </div>
      </section>

      <section>
        <h3 style={{ fontSize: 12.5, fontWeight: 600, color: "var(--t3)", letterSpacing: "0.02em", margin: "0 0 10px" }}>
          บัญชีและบริการสมาชิก
        </h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 12,
          }}
        >
          {accountItems.map(renderTile)}
        </div>
      </section>
    </div>
  )
}
