import { useEffect, useMemo, useState } from "react"
import { collection, deleteDoc, doc, getDocs, orderBy, query, updateDoc } from "firebase/firestore"
import toast from "react-hot-toast"
import { db } from "../../lib/firebase.js"
import { confirmAction } from "../../utils/feedback.jsx"
import AppSelect from "../../components/AppSelect.jsx"

const TYPE_META = {
  feature: { label: "เสนอฟีเจอร์", icon: "ti-bulb", color: "var(--teal)" },
  bug: { label: "แจ้งบั๊ก", icon: "ti-bug", color: "#e05555" },
  ux: { label: "หน้าตา / UX", icon: "ti-sparkles", color: "#f59e0b" },
  other: { label: "อื่นๆ", icon: "ti-message-circle", color: "#6366f1" },
}

const STATUS_META = {
  open: { label: "รอดำเนินการ", bg: "rgba(245,158,11,0.12)", color: "#d97706" },
  in_progress: { label: "กำลังปรับปรุง", bg: "rgba(59,130,246,0.12)", color: "#2563eb" },
  done: { label: "ดำเนินการแล้ว", bg: "var(--teal-bg)", color: "var(--teal)" },
}

export default function AdminFeedback() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState("all")
  const [typeFilter, setTypeFilter] = useState("all")

  const loadFeedback = async () => {
    setLoading(true)
    try {
      const snap = await getDocs(query(collection(db, "user_feedback"), orderBy("createdAt", "desc")))
      setItems(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    } catch (err) {
      console.error("Failed to load user_feedback:", err)
      toast.error("โหลดรายการข้อเสนอแนะไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadFeedback()
  }, [])

  const filtered = useMemo(() => {
    return items.filter(item => {
      if (statusFilter !== "all" && (item.status || "open") !== statusFilter) return false
      if (typeFilter !== "all" && (item.type || "other") !== typeFilter) return false
      return true
    })
  }, [items, statusFilter, typeFilter])

  const handleStatusChange = async (id, nextStatus) => {
    setItems(prev => prev.map(it => it.id === id ? { ...it, status: nextStatus } : it))
    try {
      await updateDoc(doc(db, "user_feedback", id), { status: nextStatus })
      toast.success("อัปเดตสถานะแล้ว")
    } catch {
      toast.error("อัปเดตสถานะไม่สำเร็จ")
      loadFeedback()
    }
  }

  const handleDelete = async (id) => {
    const ok = await confirmAction({
      title: "ลบข้อเสนอแนะนี้?",
      message: "คุณต้องการลบรายการนี้ออกจากระบบถาวรใช่หรือไม่?",
      confirmText: "ลบถาวร",
      danger: true,
    })
    if (!ok) return
    try {
      await deleteDoc(doc(db, "user_feedback", id))
      setItems(prev => prev.filter(it => it.id !== id))
      toast.success("ลบรายการแล้ว")
    } catch {
      toast.error("ลบไม่สำเร็จ")
    }
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <i className="ti ti-message-plus" style={{ color: "var(--teal)" }} />
            ข้อเสนอแนะและคำเรียกร้องจากผู้ใช้ ({items.length})
          </h2>
          <p style={{ marginTop: 6 }}>รวบรวมไอเดียฟีเจอร์ แจ้งบั๊ก และคำแนะนำจากผู้ใช้งานทั่วเว็บ</p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={loadFeedback} style={{ padding: "8px 14px", borderRadius: 10 }}>
          <i className="ti ti-refresh" /> รีเฟรช
        </button>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
        <AppSelect
          value={statusFilter}
          onChange={setStatusFilter}
          ariaLabel="กรองตามสถานะ"
          icon="ti-filter"
          radius={10}
          minMenuWidth={170}
          options={[
            { value: "all", label: "ทุกสถานะ" },
            { value: "open", label: "รอดำเนินการ" },
            { value: "in_progress", label: "กำลังปรับปรุง" },
            { value: "done", label: "ดำเนินการแล้ว" },
          ]}
        />
        <AppSelect
          value={typeFilter}
          onChange={setTypeFilter}
          ariaLabel="กรองตามหมวดหมู่"
          icon="ti-category"
          radius={10}
          minMenuWidth={180}
          options={[
            { value: "all", label: "ทุกหมวดหมู่" },
            { value: "feature", label: "เสนอฟีเจอร์ใหม่" },
            { value: "bug", label: "แจ้งบั๊ก / ปัญหา" },
            { value: "ux", label: "หน้าตา / UX" },
            { value: "other", label: "อื่นๆ" },
          ]}
        />
      </div>

      {loading ? (
        <div style={{ textAlign: "center", padding: 48 }}>
          <i className="ti ti-loader-2 spin" style={{ fontSize: 28, color: "var(--teal)" }} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: "center", color: "var(--t3)" }}>
          <i className="ti ti-inbox" style={{ fontSize: 36, display: "block", marginBottom: 8, opacity: 0.45 }} />
          ยังไม่มีรายการข้อเสนอแนะในหมวดนี้
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {filtered.map(item => {
            const tm = TYPE_META[item.type] || TYPE_META.other
            const sm = STATUS_META[item.status] || STATUS_META.open
            const dt = item.createdAt?.toDate ? item.createdAt.toDate() : null
            return (
              <div key={item.id} className="card" style={{ padding: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 600, color: tm.color, background: "var(--bg2)", padding: "3px 10px", borderRadius: 99 }}>
                      <i className={`ti ${tm.icon}`} /> {tm.label}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 600, background: sm.bg, color: sm.color, padding: "3px 10px", borderRadius: 99 }}>
                      {sm.label}
                    </span>
                    {dt && <span style={{ fontSize: 11.5, color: "var(--t3)" }}>{dt.toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" })}</span>}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <AppSelect
                      value={item.status || "open"}
                      onChange={(val) => handleStatusChange(item.id, val)}
                      ariaLabel="เปลี่ยนสถานะข้อเสนอแนะ"
                      size="sm"
                      radius={8}
                      align="right"
                      minMenuWidth={155}
                      options={[
                        { value: "open", label: "รอดำเนินการ" },
                        { value: "in_progress", label: "กำลังปรับปรุง" },
                        { value: "done", label: "ดำเนินการแล้ว" },
                      ]}
                    />
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="btn btn-outline btn-sm"
                      style={{ padding: "5px 8px", borderRadius: 8, color: "#e05555", borderColor: "rgba(224,85,85,0.3)" }}
                      title="ลบรายการ"
                    >
                      <i className="ti ti-trash" />
                    </button>
                  </div>
                </div>

                <h3 style={{ fontSize: 15, fontWeight: 600, color: "var(--text)", margin: "0 0 6px" }}>{item.title}</h3>
                <p style={{ fontSize: 13, color: "var(--t2)", margin: "0 0 10px", whiteSpace: "pre-wrap", lineHeight: 1.65 }}>{item.message}</p>

                <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 11.5, color: "var(--t3)", borderTop: "0.5px solid var(--br2)", paddingTop: 8 }}>
                  <span><i className="ti ti-user" /> {item.displayName || "ผู้ใช้งาน"}{item.email ? ` (${item.email})` : ""}</span>
                  {item.pagePath && <span><i className="ti ti-link" /> หน้า: {item.pagePath}</span>}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
