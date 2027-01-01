import React, { useState, useEffect } from "react"
import { collection, query, where, getDocs, updateDoc, doc, serverTimestamp, setDoc, writeBatch, onSnapshot, deleteDoc } from "firebase/firestore"
import { db } from "../../lib/firebase.js"
import { trackingDb } from "../../lib/trackingFirebase.js"
import toast from "react-hot-toast"
import { confirmAction, promptAction } from "../../utils/feedback.jsx"
import AppSelect from "../../components/AppSelect.jsx"

export default function CampaignRegistrationsViewer({ campaign, onBack }) {
  const [registrations, setRegistrations] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState("all") // all, submitted, approved, shipped, rejected
  const [search, setSearch] = useState("")
  const [selected, setSelected] = useState([])
  const [holds, setHolds] = useState([])
  const [editing, setEditing] = useState(null)
  const [editForm, setEditForm] = useState({})
  const [adding, setAdding] = useState(false)
  const [addForm, setAddForm] = useState({ name: "", phone: "", address: "", zipcode: "", contact: "" })
  const [syncingAll, setSyncingAll] = useState(false)
  // The "minutes left" figure was computed with a bare Date.now() during render,
  // so it only moved when something else re-rendered the page. Tick it.
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])

  const fetchRegistrations = async () => {
    setLoading(true)
    try {
      const q = query(collection(db, "book_registrations"), where("campaignId", "==", campaign.id))
      const snap = await getDocs(q)
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      // Sort client-side by createdAt descending
      data.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0))
      setRegistrations(data)
    } catch (err) {
      console.error(err)
      toast.error("ดึงข้อมูลรายชื่อล้มเหลว")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (campaign) {
      fetchRegistrations()
      setSelected([])
      
      const holdsRef = collection(db, "book_campaigns", campaign.id, "holds")
      const q = query(holdsRef, where("status", "==", "reserved"))
      const unsub = onSnapshot(q, (snap) => {
        const now = Date.now()
        const activeHolds = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(h => h.expiresAt && h.expiresAt.toMillis() > now)
        setHolds(activeHolds)
      })
      return () => unsub()
    }
  }, [campaign])

  const handleUpdateStatus = async (reg, newStatus) => {
    const actionText = newStatus === "approved" ? "อนุมัติ" : newStatus === "rejected" ? "ปฏิเสธ" : newStatus
    const confirmed = await confirmAction(`ยืนยันการ${actionText}สลิปของ ${reg.name} ใช่หรือไม่?`)
    if (!confirmed) return

    const toastId = toast.loading("กำลังอัปเดตสถานะ...")
    try {
      await updateDoc(doc(db, "book_registrations", reg.id), {
        status: newStatus,
        updatedAt: serverTimestamp()
      })
      toast.success("อัปเดตสถานะสำเร็จ", { id: toastId })
      fetchRegistrations()
    } catch (err) {
      console.error(err)
      toast.error("เกิดข้อผิดพลาด", { id: toastId })
    }
  }

  const startEdit = (reg) => {
    setEditing(reg)
    setEditForm({ name: reg.name || "", phone: reg.phone || "", address: reg.address || "", zipcode: reg.zipcode || "", contact: reg.contact || "" })
  }

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    if (!editing) return
    const values = Object.fromEntries(Object.entries(editForm).map(([key, value]) => [key, value.trim()]))
    if (!values.name || !values.phone || !values.address || !values.zipcode) return toast.error("กรุณากรอกชื่อ เบอร์โทร ที่อยู่ และรหัสไปรษณีย์")
    const toastId = toast.loading("กำลังบันทึกข้อมูล...")
    try {
      await updateDoc(doc(db, "book_registrations", editing.id), { ...values, updatedAt: serverTimestamp() })
      if (editing.syncedToTracking) {
        await setDoc(doc(trackingDb, "recipients", `reg_${editing.id}`), { fullName: values.name, phone: values.phone, address: values.address, postalCode: values.zipcode, bonusNote: `แคมเปญ: ${campaign.title}`, sourceRegId: editing.id }, { merge: true })
      }
      if (editing.status === "shipped" || editing.trackingNumber) {
        await setDoc(doc(trackingDb, "records", `reg_${editing.id}`), { fullName: values.name, phone: values.phone, address: values.address, postalCode: values.zipcode, sourceRegId: editing.id }, { merge: true })
      }
      toast.success("แก้ไขข้อมูลสำเร็จ", { id: toastId })
      setEditing(null)
      fetchRegistrations()
    } catch (err) {
      console.error(err)
      toast.error("แก้ไขข้อมูลไม่สำเร็จ", { id: toastId })
    }
  }

  const handleDelete = async (reg) => {
    const confirmed = await confirmAction(`ลบรายชื่อ ${reg.name} (${reg.phone}) ออกจากแคมเปญนี้ใช่หรือไม่? การลบไม่สามารถย้อนกลับได้`)
    if (!confirmed) return
    const toastId = toast.loading("กำลังลบรายชื่อ...")
    try {
      const uid = reg.uid || reg.id.slice(`${campaign.id}_`.length)
      const batch = writeBatch(db)
      batch.delete(doc(db, "book_registrations", reg.id))
      if (uid && uid !== reg.id) batch.delete(doc(db, "book_campaigns", campaign.id, "holds", uid))
      await batch.commit()
      await Promise.all([
        deleteDoc(doc(trackingDb, "recipients", `reg_${reg.id}`)),
        deleteDoc(doc(trackingDb, "records", `reg_${reg.id}`))
      ])
      setSelected(prev => prev.filter(id => id !== reg.id))
      toast.success("ลบรายชื่อสำเร็จ", { id: toastId })
      fetchRegistrations()
    } catch (err) {
      console.error(err)
      toast.error("ลบรายชื่อไม่สำเร็จ กรุณาตรวจสอบสิทธิ์หรือระบบ Tracking", { id: toastId })
    }
  }

  const handleSyncToTracking = async (reg) => {
    const confirmed = await confirmAction(`ส่งรายชื่อ ${reg.name} เข้าระบบเตรียมจัดส่ง (Tracking) อัตโนมัติใช่หรือไม่?`)
    if (!confirmed) return

    const toastId = toast.loading("กำลังซิงค์ข้อมูล...")
    try {
      // Deterministic id derived from the registration, so pressing the button
      // twice (or after a failed-looking-but-successful run) overwrites the same
      // row instead of adding a second copy of the same recipient to the
      // shipping list. `reg.id` is `${campaignId}_${uid}`, which is already a
      // valid document id.
      const docRef = doc(trackingDb, "recipients", `reg_${reg.id}`)
      await setDoc(docRef, {
        fullName: reg.name,
        phone: reg.phone,
        address: reg.address,
        postalCode: reg.zipcode,
        bonusNote: `แคมเปญ: ${campaign.title}`,
        createdAt: serverTimestamp(),
        sourceRegId: reg.id
      })
      
      // Update local registration
      await updateDoc(doc(db, "book_registrations", reg.id), {
        syncedToTracking: true,
        updatedAt: serverTimestamp()
      })
      
      toast.success("ส่งรายชื่อเข้าระบบ Tracking สำเร็จ", { id: toastId })
      fetchRegistrations()
    } catch (err) {
      console.error(err)
      toast.error("เกิดข้อผิดพลาดในการซิงค์ข้อมูล", { id: toastId })
    }
  }

  const handleSyncAllToTracking = async () => {
    const unsynced = registrations.filter(reg => !reg.syncedToTracking)
    if (!unsynced.length) return toast.success("รายชื่อทั้งหมดถูกส่งเข้า Tracking แล้ว")
    const confirmed = await confirmAction(`ส่งรายชื่อที่ยังไม่เข้า Tracking จำนวน ${unsynced.length} รายชื่อใช่หรือไม่?`)
    if (!confirmed) return

    setSyncingAll(true)
    const toastId = toast.loading(`กำลังส่ง ${unsynced.length} รายชื่อเข้า Tracking...`)
    try {
      // Use deterministic document IDs so retrying after a partial failure won't create duplicates.
      for (let offset = 0; offset < unsynced.length; offset += 400) {
        const chunk = unsynced.slice(offset, offset + 400)
        const trackingBatch = writeBatch(trackingDb)
        chunk.forEach(reg => trackingBatch.set(doc(trackingDb, "recipients", `reg_${reg.id}`), {
          fullName: reg.name,
          phone: reg.phone,
          address: reg.address,
          postalCode: reg.zipcode,
          bonusNote: `แคมเปญ: ${campaign.title}`,
          createdAt: serverTimestamp(),
          sourceRegId: reg.id
        }, { merge: true }))
        await trackingBatch.commit()

        const registrationsBatch = writeBatch(db)
        chunk.forEach(reg => registrationsBatch.update(doc(db, "book_registrations", reg.id), {
          syncedToTracking: true,
          updatedAt: serverTimestamp()
        }))
        await registrationsBatch.commit()
      }
      setSelected([])
      toast.success(`ส่ง ${unsynced.length} รายชื่อเข้า Tracking แล้ว`, { id: toastId })
      fetchRegistrations()
    } catch (err) {
      console.error(err)
      toast.error("ส่งรายชื่อไม่ครบ ลองอีกครั้งได้ โดยรายชื่อที่ส่งแล้วจะไม่ซ้ำ", { id: toastId })
      fetchRegistrations()
    } finally {
      setSyncingAll(false)
    }
  }

  const handleAddRegistration = async (e) => {
    e.preventDefault()
    const values = Object.fromEntries(Object.entries(addForm).map(([key, value]) => [key, value.trim()]))
    if (!values.name || !values.phone || !values.address || !values.zipcode) return toast.error("กรุณากรอกชื่อ เบอร์โทร ที่อยู่ และรหัสไปรษณีย์")
    const toastId = toast.loading("กำลังบันทึกรายชื่อ...")
    try {
      const id = `${campaign.id}_manual_${globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2)}`}`
      await setDoc(doc(db, "book_registrations", id), {
        ...values,
        campaignId: campaign.id,
        uid: id,
        status: "approved",
        syncedToTracking: false,
        adminAdded: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      })
      setAddForm({ name: "", phone: "", address: "", zipcode: "", contact: "" })
      setAdding(false)
      toast.success("เพิ่มรายชื่อแล้ว", { id: toastId })
      fetchRegistrations()
    } catch (err) {
      console.error(err)
      toast.error("เพิ่มรายชื่อไม่สำเร็จ", { id: toastId })
    }
  }

  const handleAddTrackingNumber = async (reg) => {
    const trackNum = await promptAction({ title: "Add tracking number", message: "Enter the tracking number for this order", placeholder: "Tracking Number", confirmText: "Save" })
    if (!trackNum || trackNum.trim() === "") return

    const confirmed = await confirmAction(`ยืนยันการใส่เลขพัสดุ ${trackNum} และส่งต่อให้ระบบ Tracking ใช่หรือไม่?`)
    if (!confirmed) return

    const toastId = toast.loading("กำลังบันทึกเลขพัสดุ...")
    try {
      // Same deterministic id as the recipient row above — re-entering a
      // tracking number for a registration corrects the existing record instead
      // of leaving a stale duplicate behind it.
      const docRef = doc(trackingDb, "records", `reg_${reg.id}`)
      await setDoc(docRef, {
        fullName: reg.name,
        phone: reg.phone,
        address: reg.address,
        postalCode: reg.zipcode,
        trackingNumber: trackNum.replace(/\s/g, '').toUpperCase(),
        bonusNote: `แคมเปญ: ${campaign.title}`,
        createdAt: serverTimestamp(),
        sourceRegId: reg.id
      })

      // Update local registration
      await updateDoc(doc(db, "book_registrations", reg.id), {
        status: "shipped",
        trackingNumber: trackNum,
        updatedAt: serverTimestamp()
      })

      toast.success("บันทึกเลขพัสดุสำเร็จ", { id: toastId })
      fetchRegistrations()
    } catch (err) {
      console.error(err)
      toast.error("เกิดข้อผิดพลาด", { id: toastId })
    }
  }

  const filteredRegistrations = registrations.filter(r => {
    if (filter === "all") return true
    if (filter === "submitted") return !r.status || r.status === "submitted"
    return r.status === filter
  }).filter(r => {
    if (!search) return true
    return (r.name || "").toLowerCase().includes(search.toLowerCase()) || (r.phone || "").includes(search)
  })

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelected(filteredRegistrations.map(r => r.id))
    } else {
      setSelected([])
    }
  }

  const toggleSelect = (id) => {
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  const handleBulkApprove = async () => {
    if (selected.length === 0) return
    const confirmed = await confirmAction(`ยืนยันการอนุมัติ ${selected.length} รายการที่เลือกใช่หรือไม่?`)
    if (!confirmed) return

    const toastId = toast.loading("กำลังอนุมัติ...")
    try {
      const batch = writeBatch(db)
      selected.forEach(id => {
        const ref = doc(db, "book_registrations", id)
        batch.update(ref, { status: "approved", updatedAt: serverTimestamp() })
      })
      await batch.commit()
      toast.success("อนุมัติสำเร็จ", { id: toastId })
      setSelected([])
      fetchRegistrations()
    } catch (err) {
      console.error(err)
      toast.error("เกิดข้อผิดพลาดในการอนุมัติ", { id: toastId })
    }
  }

  const handleExportCSV = () => {
    if (filteredRegistrations.length === 0) {
      return toast.error("ไม่มีข้อมูลสำหรับส่งออก")
    }
    
    const headers = ["ลำดับ", "ชื่อ-นามสกุล", "เบอร์โทรศัพท์", "ที่อยู่จัดส่ง", "รหัสไปรษณีย์", "ช่องทางติดต่อ", "สถานะ", "เวลาลงทะเบียน"]
    const rows = filteredRegistrations.map((r, idx) => {
      return [
        idx + 1,
        `"${(r.name || '').replace(/"/g, '""')}"`,
        `"${(r.phone || '').replace(/"/g, '""')}"`,
        `"${(r.address || '').replace(/\n/g, ' ').replace(/"/g, '""')}"`,
        `"${(r.zipcode || '').replace(/"/g, '""')}"`,
        `"${(r.contact || '').replace(/"/g, '""')}"`,
        r.status || 'submitted',
        r.createdAt?.toMillis ? new Date(r.createdAt.toMillis()).toLocaleString('th-TH') : ''
      ].join(",")
    })
    
    const csvContent = "\uFEFF" + headers.join(",") + "\n" + rows.join("\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.setAttribute("download", `รายชื่อ_${campaign.title}_${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const getStatusBadge = (status) => {
    const s = status || "submitted"
    switch (s) {
      case "submitted": return <span className="badge" style={{ background: "var(--amber-bg)", color: "var(--amber)" }}>รอตรวจสอบสลิป</span>
      case "approved": return <span className="badge" style={{ background: "var(--teal-bg)", color: "var(--teal)" }}>อนุมัติแล้ว</span>
      case "shipped": return <span className="badge" style={{ background: "var(--bg3)", color: "var(--t2)" }}>จัดส่งแล้ว</span>
      case "rejected": return <span className="badge" style={{ background: "rgba(239, 68, 68, 0.1)", color: "var(--red)" }}>ปฏิเสธ</span>
      default: return <span className="badge">{s}</span>
    }
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24, flexWrap: "wrap", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button className="btn btn-outline" onClick={onBack} style={{ padding: "6px 12px" }}>
            <i className="ti ti-arrow-left"></i> กลับ
          </button>
          <h2 style={{ margin: 0, fontSize: 20 }}>รายชื่อผู้ลงทะเบียน: {campaign.title}</h2>
        </div>
        <div style={{ fontSize: 14, color: "var(--t2)" }}>
          กำลังล็อกคิว <strong>{holds.length}</strong> คิว | โอนสลิปแล้ว <strong>{registrations.length}</strong> คน
        </div>
      </div>

      {holds.length > 0 && (
        <div className="card" style={{ padding: 24, marginBottom: 24, border: "1px solid var(--amber)", background: "rgba(245, 166, 35, 0.05)" }}>
          <h3 style={{ margin: "0 0 16px 0", fontSize: 16, color: "var(--amber)", display: "flex", alignItems: "center", gap: 8 }}>
            <i className="ti ti-clock spin"></i> กำลังทำรายการจอง (ล็อกคิว)
          </h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            {holds.map(h => {
              // A hold written without expiresAt — or with a plain number from
              // the optimistic path rather than a Timestamp — used to take the
              // whole admin page down here.
              const expiresMs = h.expiresAt?.toMillis ? h.expiresAt.toMillis() : Number(h.expiresAt) || 0
              const minutesLeft = expiresMs ? Math.ceil((expiresMs - nowMs) / 60000) : 0
              return (
                <div key={h.id} style={{ padding: "8px 12px", background: "var(--bg)", border: "1px solid var(--br)", borderRadius: 8, fontSize: 13, display: "flex", alignItems: "center", gap: 8 }}>
                  <i className="ti ti-user" style={{ color: "var(--t3)" }}></i>
                  <span style={{ fontWeight: 600 }}>{h.name || "ไม่ระบุชื่อ"}</span>
                  <span className="badge" style={{ background: "var(--amber-bg)", color: "var(--amber)", fontSize: 11, padding: "2px 6px" }}>
                    เหลือ {minutesLeft} นาที
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="card" style={{ padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 16, marginBottom: 20 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <AppSelect
              value={filter}
              onChange={setFilter}
              ariaLabel="กรองสถานะผู้ลงทะเบียน"
              icon="ti-filter"
              radius={10}
              minMenuWidth={170}
              options={[
                { value: "all", label: "สถานะทั้งหมด" },
                { value: "submitted", label: "รอตรวจสอบสลิป" },
                { value: "approved", label: "อนุมัติแล้ว" },
                { value: "shipped", label: "จัดส่งแล้ว" },
                { value: "rejected", label: "ปฏิเสธ" },
              ]}
            />
            <input 
              type="text" 
              className="inp" 
              placeholder="ค้นหาชื่อ หรือ เบอร์โทร..." 
              value={search} 
              onChange={e => setSearch(e.target.value)} 
            />
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-outline" onClick={() => setAdding(true)} style={{ padding: "8px 16px" }}>
              <i className="ti ti-user-plus"></i> เพิ่มรายชื่อ
            </button>
            <button className="btn btn-teal" onClick={handleSyncAllToTracking} disabled={syncingAll || registrations.every(reg => reg.syncedToTracking)} style={{ padding: "8px 16px" }}>
              <i className="ti ti-database-export"></i> {syncingAll ? "กำลังส่ง..." : `ส่งทั้งหมดเข้า Tracking (${registrations.filter(reg => !reg.syncedToTracking).length})`}
            </button>
            {selected.length > 0 && (
              <button className="btn btn-teal" onClick={handleBulkApprove} style={{ padding: "8px 16px" }}>
                <i className="ti ti-check"></i> อนุมัติ ({selected.length})
              </button>
            )}
            <button className="btn btn-outline" onClick={handleExportCSV} style={{ padding: "8px 16px" }}>
              <i className="ti ti-download"></i> โหลด CSV
            </button>
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", fontSize: 13, textAlign: "left", borderCollapse: "collapse" }}>
            <thead style={{ background: "var(--bg2)", borderBottom: "1px solid var(--br)" }}>
              <tr>
                <th style={{ padding: 12, width: 40, textAlign: "center" }}>
                  <input 
                    type="checkbox" 
                    checked={filteredRegistrations.length > 0 && selected.length === filteredRegistrations.length}
                    onChange={handleSelectAll}
                  />
                </th>
                <th style={{ padding: 12 }}>ลำดับ</th>
                <th style={{ padding: 12 }}>ชื่อ-นามสกุล / เบอร์โทร</th>
                <th style={{ padding: 12 }}>ที่อยู่จัดส่ง</th>
                <th style={{ padding: 12, textAlign: "center" }}>สลิปโอนเงิน</th>
                <th style={{ padding: 12, textAlign: "center" }}>สถานะ</th>
                <th style={{ padding: 12, textAlign: "center" }}>การจัดการ</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7" style={{ textAlign: "center", padding: 32, color: "var(--t3)" }}><i className="ti ti-loader-2 spin"></i> กำลังโหลด...</td></tr>
              ) : filteredRegistrations.length === 0 ? (
                <tr><td colSpan="7" style={{ textAlign: "center", padding: 32, color: "var(--t3)" }}>ไม่พบรายชื่อ</td></tr>
              ) : (
                filteredRegistrations.map((reg, idx) => (
                  <tr key={reg.id} style={{ borderBottom: "1px solid var(--br2)", background: idx % 2 === 0 ? "var(--card)" : "var(--bg2)" }}>
                    <td style={{ padding: 12, textAlign: "center" }}>
                      <input 
                        type="checkbox" 
                        checked={selected.includes(reg.id)}
                        onChange={() => toggleSelect(reg.id)}
                      />
                    </td>
                    <td style={{ padding: 12, color: "var(--t2)" }}>{idx + 1}</td>
                    <td style={{ padding: 12 }}>
                      <div style={{ fontWeight: 600 }}>{reg.name}</div>
                      <div style={{ color: "var(--t2)", marginTop: 4 }}>{reg.phone}</div>
                      {reg.contact && <div style={{ color: "var(--t3)", fontSize: 11, marginTop: 2 }}>ติดต่อ: {reg.contact}</div>}
                    </td>
                    <td style={{ padding: 12 }}>
                      <div style={{ maxWidth: 200, wordBreak: "break-word" }}>{reg.address}</div>
                      <div style={{ fontWeight: 600, color: "var(--teal)", marginTop: 4 }}>{reg.zipcode}</div>
                    </td>
                    <td style={{ padding: 12, textAlign: "center" }}>
                      {reg.slipUrl ? (
                        <a href={reg.slipUrl} target="_blank" rel="noreferrer" style={{ display: "inline-block", padding: 4, border: "1px solid var(--br)", borderRadius: 4, background: "var(--bg)" }}>
                          <img src={reg.slipUrl} alt="Slip" style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 2 }} />
                        </a>
                      ) : (
                        <span style={{ color: "var(--t3)" }}>-</span>
                      )}
                    </td>
                    <td style={{ padding: 12, textAlign: "center" }}>
                      {getStatusBadge(reg.status)}
                      {reg.trackingNumber && <div style={{ marginTop: 6, fontSize: 11, fontFamily: "monospace", color: "var(--teal)", fontWeight: "bold" }}>{reg.trackingNumber}</div>}
                    </td>
                    <td style={{ padding: 12, minWidth: 220 }}>
                      <div style={{ display: "grid", justifyItems: "center", gap: 8, width: "max-content", minWidth: "100%" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, flexWrap: "wrap", maxWidth: 220 }}>
                        {(!reg.status || reg.status === "submitted") && (
                          <>
                            <button className="btn btn-outline" onClick={() => handleUpdateStatus(reg, "approved")} style={{ padding: "4px 8px", fontSize: 12, color: "var(--teal)", borderColor: "var(--teal-bg)", background: "var(--teal-bg)" }}>
                              <i className="ti ti-check"></i> อนุมัติ
                            </button>
                            <button className="btn btn-outline" onClick={() => handleUpdateStatus(reg, "rejected")} style={{ padding: "4px 8px", fontSize: 12, color: "var(--red)", borderColor: "rgba(239, 68, 68, 0.2)", background: "rgba(239, 68, 68, 0.05)" }}>
                              <i className="ti ti-x"></i> ปฏิเสธ
                            </button>
                          </>
                        )}
                        {reg.status === "approved" && (
                          <>
                            {!reg.syncedToTracking ? (
                              <button className="btn btn-outline" onClick={() => handleSyncToTracking(reg)} style={{ padding: "4px 8px", fontSize: 12, width: "100%", justifyContent: "center" }}>
                                <i className="ti ti-database-export"></i> ส่งชื่อเข้า Tracking
                              </button>
                            ) : (
                              <div style={{ fontSize: 11, color: "var(--teal)", padding: "4px 0", width: "100%", textAlign: "center", fontWeight: "bold" }}>
                                <i className="ti ti-check"></i> ส่งชื่อแล้ว
                              </div>
                            )}
                            <button className="btn btn-outline" onClick={() => handleAddTrackingNumber(reg)} style={{ padding: "4px 8px", fontSize: 12, width: "100%", justifyContent: "center" }}>
                              <i className="ti ti-box"></i> ใส่เลขพัสดุ
                            </button>
                          </>
                        )}
                        {reg.status === "shipped" && (
                          <button className="btn btn-outline" onClick={() => handleAddTrackingNumber(reg)} style={{ padding: "4px 8px", fontSize: 12, width: "100%", justifyContent: "center" }}>
                            <i className="ti ti-edit"></i> แก้ไขเลขพัสดุ
                          </button>
                        )}
                        </div>
                        <div style={{ display: "flex", justifyContent: "center", gap: 6, paddingTop: 2, borderTop: "1px solid var(--br2)", width: "100%" }}>
                        <button className="btn btn-outline" onClick={() => startEdit(reg)} style={{ padding: "5px 9px", fontSize: 12, whiteSpace: "nowrap" }}>
                          <i className="ti ti-edit"></i> แก้ไขข้อมูล
                        </button>
                        <button className="btn btn-outline" onClick={() => handleDelete(reg)} style={{ padding: "5px 9px", fontSize: 12, color: "var(--red)", borderColor: "rgba(239, 68, 68, 0.2)", whiteSpace: "nowrap" }}>
                          <i className="ti ti-trash"></i> ลบ
                        </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {editing && (
        <div role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setEditing(null) }} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", padding: 16 }}>
          <form onSubmit={handleSaveEdit} className="card" style={{ width: "min(520px, 100%)", padding: 24, display: "grid", gap: 12 }}>
            <h3 style={{ margin: 0 }}>แก้ไขข้อมูลผู้ลงทะเบียน</h3>
            {[["name", "ชื่อ-นามสกุล"], ["phone", "เบอร์โทร"], ["address", "ที่อยู่จัดส่ง"], ["zipcode", "รหัสไปรษณีย์"], ["contact", "ช่องทางติดต่อ"]].map(([key, label]) => (
              <label key={key} style={{ display: "grid", gap: 5 }}>{label}<input className="inp" value={editForm[key]} onChange={e => setEditForm(prev => ({ ...prev, [key]: e.target.value }))} required={key !== "contact"} /></label>
            ))}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>ยกเลิก</button>
              <button type="submit" className="btn btn-teal">บันทึก</button>
            </div>
          </form>
        </div>
      )}
      {adding && (
        <div role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setAdding(false) }} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", padding: 16 }}>
          <form onSubmit={handleAddRegistration} className="card" style={{ width: "min(520px, 100%)", padding: 24, display: "grid", gap: 12 }}>
            <h3 style={{ margin: 0 }}>เพิ่มรายชื่อด้วยตนเอง</h3>
            {[ ["name", "ชื่อ-นามสกุล"], ["phone", "เบอร์โทรศัพท์"], ["address", "ที่อยู่จัดส่ง"], ["zipcode", "รหัสไปรษณีย์"], ["contact", "ช่องทางติดต่อ (ไม่บังคับ)"] ].map(([key, label]) => (
              <label key={key} style={{ display: "grid", gap: 5 }}>{label}<input className="inp" value={addForm[key]} onChange={e => setAddForm(prev => ({ ...prev, [key]: e.target.value }))} required={key !== "contact"} /></label>
            ))}
            <p style={{ margin: 0, color: "var(--t2)", fontSize: 12 }}>รายชื่อที่เพิ่มเองจะถูกตั้งสถานะอนุมัติ และส่งเข้า Tracking ได้ด้วยปุ่มด้านบน</p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setAdding(false)}>ยกเลิก</button>
              <button type="submit" className="btn btn-teal">บันทึกรายชื่อ</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
