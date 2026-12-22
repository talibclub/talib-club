import React from "react"
import { useUserDoc } from "../lib/contentStore.js"

export default function HomeReadingShortcuts({ uid, go, readingSessions = [] }) {
  const { item: lastRead, loading } = useUserDoc("quran_last_read", uid, `${uid}_last_read`)
  // App already loads sessions newest first; reuse them without another query.
  const lastBook = readingSessions.find(session => session.uid === uid && session.shelfItemId && !session.deleted)

  const actions = [
    ...(lastBook ? [{ key: "last-book", label: "อ่านหนังสือล่าสุดต่อ", primary: true, onClick: () => go("reader", { shelfItemId: lastBook.shelfItemId }) }] : []),
    ...(lastRead?.sura && lastRead?.aya ? [{ key: "last-quran", label: "อ่านอัลกุรอานต่อ", primary: true, onClick: () => go("quran", { sura: lastRead.sura, ayah: lastRead.aya }) }] : []),
    { key: "shelf", label: "ชั้นหนังสือของฉัน", primary: false, onClick: () => go("reader") },
    { key: "notebooks", label: "สมุดโน้ตของฉัน", primary: false, onClick: () => go("member", { view: "notebooks" }) },
    { key: "saved", label: "บทความที่บันทึกไว้", primary: false, onClick: () => go("member", { view: "saved-articles" }) },
  ]

  const isOdd = actions.length % 2 === 1

  return (
    <section className="card reading-shortcuts-card" aria-label="พื้นที่การอ่านของคุณ">
      <div className="reading-shortcuts-head">
        <h2 style={{ fontSize: 18, marginBottom: 6 }}>กลับมาเรียนรู้ต่อ</h2>
        <p style={{ marginBottom: lastBook ? 6 : 16 }}>
          {loading ? "กำลังโหลดตำแหน่งที่อ่านล่าสุด…" : lastRead?.sura && lastRead?.aya
            ? `อัลกุรอานล่าสุด: ซูเราะฮ์ ${lastRead.suraName || lastRead.sura} อายะฮ์ ${lastRead.aya}`
            : "เปิดชั้นหนังสือ สมุดโน้ต หรือบทความที่คุณบันทึกไว้"}
        </p>
        {lastBook && (
          <p style={{ marginBottom: 16 }}>
            หนังสือล่าสุด: {lastBook.bookTitle || "หนังสือบนชั้นของคุณ"}{lastBook.endPage ? ` · หน้า ${lastBook.endPage}` : ""}
          </p>
        )}
      </div>
      <div className={`reading-shortcuts-actions ${isOdd ? "has-odd-count" : ""}`}>
        {actions.map(act => (
          <button
            key={act.key}
            type="button"
            className={`btn ${act.primary ? "btn-teal" : "btn-outline"}`}
            onClick={act.onClick}
          >
            {act.label}
          </button>
        ))}
      </div>
    </section>
  )
}
