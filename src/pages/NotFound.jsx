import SEOHead from "../components/SEOHead.jsx"
import { isPlainLeftClick } from "../utils/linkNavigation.js"

// The route catch-all used to `<Navigate to="/" replace />`, which turned every
// unknown or retired URL into a client-side redirect to the homepage. Google
// files those under "Page with redirect" and, because the destination is a page
// that says nothing about what was asked for, treats the rest as soft 404s.
// A page that says "not found" and carries noindex is the honest answer, and it
// leaves the visitor somewhere they can navigate from.
export default function NotFound({ go }) {
  const open = (page) => (event) => {
    if (!go || !isPlainLeftClick(event)) return
    event.preventDefault()
    go(page)
  }

  return (
    <div style={{ maxWidth: 560, margin: "0 auto", padding: "64px 20px", textAlign: "center" }}>
      <SEOHead
        title="ไม่พบหน้าที่ต้องการ | Talib Club"
        description="ขออภัย ไม่พบหน้าที่คุณต้องการ อาจถูกย้ายหรือลบไปแล้ว"
        noIndex
      />
      <div style={{
        width: 72, height: 72, borderRadius: "50%", margin: "0 auto 20px",
        background: "var(--teal-bg)", color: "var(--teal)",
        display: "flex", alignItems: "center", justifyContent: "center"
      }}>
        <i className="ti ti-map-search" style={{ fontSize: 34 }} />
      </div>
      <h1 style={{ marginBottom: 10 }}>ไม่พบหน้าที่ต้องการ</h1>
      <p style={{ color: "var(--t2)", marginBottom: 28 }}>
        ขออภัย หน้าที่คุณเปิดอาจถูกย้าย เปลี่ยนชื่อ หรือลบไปแล้ว
      </p>
      <nav style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center", alignItems: "center" }}>
        <a className="btn btn-teal" href="/" onClick={open("home")} style={{ textDecoration: "none" }}>
          <i className="ti ti-home" style={{ fontSize: 15 }}></i>กลับหน้าแรก
        </a>
        <a className="btn btn-outline" href="/articles" onClick={open("articles")} style={{ textDecoration: "none" }}>บทความ</a>
        <a className="btn btn-outline" href="/library" onClick={open("library")} style={{ textDecoration: "none" }}>ห้องสมุด</a>
        <a className="btn btn-outline" href="/media" onClick={open("media")} style={{ textDecoration: "none" }}>มีเดีย</a>
      </nav>
    </div>
  )
}
