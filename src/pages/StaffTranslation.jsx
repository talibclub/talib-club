import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { collection, deleteDoc, doc, getDocs, runTransaction, serverTimestamp, setDoc, writeBatch } from "firebase/firestore"
import { db } from "../lib/firebase.js"
import { confirmAction, notifyError, notifySuccess } from "../utils/feedback.jsx"
import { buildPageRange } from "../utils/pagination.js"
import { TRANSLATION_SOURCES, TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../data/translationSources.js"

const COLLECTION = "translation_abuiyaad"
const PUBLIC_COLLECTION = "content_translations"
const STATUS = { pending: "Pending", progress: "In progress", completed: "Completed" }
const STATUS_LABEL = {
  [STATUS.pending]: "ยังไม่แปล",
  [STATUS.progress]: "กำลังแปล",
  [STATUS.completed]: "แปลเสร็จแล้ว",
}

// NOT CHANGED ON PURPOSE: slicing base64 to 120 chars keeps only the first ~90
// bytes of the URL, so two articles under a long shared path can collapse onto
// the same document. Lengthening or hashing the id would give every already
// scraped article a new id on the next run — the old documents, with the
// translations attached to them, would be orphaned and re-created empty. Fixing
// this needs a migration script, not an edit here.
function docId(url) {
  return btoa(unescape(encodeURIComponent(url))).replace(/[+/=]/g, "_").slice(0, 120)
}

function matchesStatus(item, filter) {
  if (filter === "all") return true
  const status = item.status || STATUS.pending
  return status === filter
}

function getMyName(profile) {
  return profile?.displayName || profile?.email || ""
}

// ── Modal ──────────────────────────────────────────────────────────
function EditModal({ item, onClose, onSave }) {
  const [thaiTitle, setThaiTitle] = useState(item.thaiTitle || "")
  const [note, setNote] = useState(item.note || "")
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    setSaving(true)
    await onSave({ thaiTitle: thaiTitle.trim(), note: note.trim() })
    setSaving(false)
    onClose()
  }

  return createPortal(
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)",
      display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10000
    }}>
      <div className="card" style={{ width: "min(520px,92vw)", padding: "28px" }}>
        <div style={{ marginBottom: "18px" }}>
          <div style={{ fontSize: "11px", color: "var(--t3)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "6px" }}>บทความต้นฉบับ</div>
          <a href={item.url} target="_blank" rel="noreferrer"
            style={{ fontSize: "13px", color: "var(--teal)", fontWeight: 500, wordBreak: "break-word" }}>
            {item.title}
          </a>
        </div>

        <div style={{ display: "grid", gap: "14px", marginBottom: "22px" }}>
          <label style={{ display: "grid", gap: "6px", fontSize: "12px", color: "var(--t2)" }}>
            หัวข้อภาษาไทย
            <input
              type="text"
              value={thaiTitle}
              onChange={e => setThaiTitle(e.target.value)}
              placeholder="กรอกหัวข้อภาษาไทย..."
            />
          </label>
          <label style={{ display: "grid", gap: "6px", fontSize: "12px", color: "var(--t2)" }}>
            หมายเหตุ <span style={{ color: "var(--t3)", display: "inline" }}>(ไม่บังคับ)</span>
            <textarea
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="เช่น กำลังรอตรวจสอบ, ต้องการความช่วยเหลือ..."
              rows={3}
              style={{ resize: "vertical" }}
            />
          </label>
        </div>

        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <button className="btn btn-outline" onClick={onClose}>ยกเลิก</button>
          <button className="btn btn-teal" onClick={handleSave} disabled={saving}>
            {saving ? "กำลังบันทึก..." : "บันทึก"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// ── Main ───────────────────────────────────────────────────────────
export default function StaffTranslation({ authState, go }) {
  // Was `useAuth()`. Each call builds a whole extra auth instance — its own
  // onAuthStateChanged subscription and its own users/{uid} read — while App
  // already holds one and passes it down. App was passing authState here and
  // the prop was simply ignored.
  const user = authState?.user
  const profile = authState?.profile
  const myName = getMyName(profile)

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [scraping, setScraping] = useState(false)
  const [scrapeProgress, setScrapeProgress] = useState(0)
  const [scrapeSourceId, setScrapeSourceId] = useState("abuiyaad")
  const [batchTranslating, setBatchTranslating] = useState(false)
  const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0, title: "" })
  const [publishing, setPublishing] = useState(false)
  const [query, setQuery] = useState("")
  const [sourceFilter, setSourceFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [myTasksOnly, setMyTasksOnly] = useState(false)
  const [editItem, setEditItem] = useState(null)

  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const [activeWorkspaceItem, setActiveWorkspaceItem] = useState(null)
  // Revision of the document as it was when this workspace was opened; the save
  // refuses to run if the stored one has moved on. See saveWorkspace().
  const workspaceRevisionRef = useRef(0)
  const [workspaceParagraphs, setWorkspaceParagraphs] = useState([])
  const [workspaceThaiTitle, setWorkspaceThaiTitle] = useState("")
  const [translating, setTranslating] = useState(false)
  const [workspaceDirty, setWorkspaceDirty] = useState(false)

  useEffect(() => { loadItems() }, [])

  useEffect(() => {
    setCurrentPage(1)
  }, [query, sourceFilter, statusFilter, myTasksOnly, pageSize])

  async function loadItems() {
    setLoading(true)
    try {
      const snap = await getDocs(collection(db, COLLECTION))
      setItems(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    } catch (err) {
      console.error("Failed to load translation items:", err)
      notifyError("โหลดฐานข้อมูลงานแปลไม่สำเร็จ: " + (err.message || err))
    } finally {
      setLoading(false)
    }
  }

  async function openWorkspace(item) {
    if (item.assignee && item.assignee !== myName && item.status !== STATUS.completed) {
      notifyError(`งานนี้รับโดย ${item.assignee} อยู่แล้ว`)
      return
    }
    setActiveWorkspaceItem(item)
    setWorkspaceParagraphs(item.paragraphs || [])
    setWorkspaceThaiTitle(item.thaiTitle || "")
    setWorkspaceDirty(false)
    workspaceRevisionRef.current = Number(item.revision || 0)
  }

  async function closeWorkspace() {
    if (workspaceDirty && !await confirmAction({ title: "Confirm exit", message: "มีการแก้ไขที่ยังไม่ได้บันทึก ต้องการออกจากพื้นที่แปลหรือไม่?" })) {
      return
    }
    setActiveWorkspaceItem(null)
    setWorkspaceParagraphs([])
    setWorkspaceThaiTitle("")
    setWorkspaceDirty(false)
    loadItems()
  }

  async function runTranslation() {
    if (!activeWorkspaceItem?.url) return
    setTranslating(true)
    try {
      const idToken = user ? await user.getIdToken() : ""
      const res = await fetch("/api/abuiyaad", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "authorization": `Bearer ${idToken}`
        },
        body: JSON.stringify({ url: activeWorkspaceItem.url, title: activeWorkspaceItem.title }),
      })
      if (!res.ok) {
        let errMessage = `HTTP Error Status ${res.status}`;
        try {
          const errData = await res.json();
          if (errData.error) errMessage += ` - ${errData.error}`;
        } catch { /* ignore parse error */ }
        throw new Error(errMessage);
      }
      const data = await res.json()
      if (data.error) throw new Error(data.error)
      
      const newParagraphs = data.translations || []
      setWorkspaceParagraphs(newParagraphs)
      if (!workspaceThaiTitle.trim() && data.thaiTitle) {
        setWorkspaceThaiTitle(data.thaiTitle)
      }
      setWorkspaceDirty(true)
      notifySuccess("แปลบทความด้วย AI เรียบร้อยแล้ว ตรวจทานและกดบันทึกร่างหรือเผยแพร่ได้เลย")
    } catch (err) {
      notifyError("แปลไม่สำเร็จ: " + err.message)
    } finally {
      setTranslating(false)
    }
  }

  async function saveWorkspace(markCompleted = false) {
    const name = profile?.displayName || profile?.email || "ไม่ระบุ"
    const nextStatus = markCompleted ? STATUS.completed : STATUS.progress
    const thaiTitle = workspaceThaiTitle.trim()

    // `paragraphs` is written as one whole array, so whoever saved last used to
    // erase everything the other person had typed since they opened the page —
    // silently, with a success toast. The document now carries a revision
    // counter: the save only lands if nobody else has written since this
    // workspace was opened.
    const expected = workspaceRevisionRef.current
    let outcome
    try {
      outcome = await runTransaction(db, async (tx) => {
        const itemRef = doc(db, COLLECTION, activeWorkspaceItem.id)
        const snap = await tx.get(itemRef)
        const current = snap.exists() ? snap.data() : {}
        const stored = Number(current.revision || 0)
        if (stored !== expected) return { ok: false, by: current.assignee || "" }
        tx.set(itemRef, {
          paragraphs: workspaceParagraphs,
          thaiTitle,
          status: nextStatus,
          assignee: activeWorkspaceItem.assignee || name,
          claimedAt: activeWorkspaceItem.claimedAt || serverTimestamp(),
          revision: stored + 1,
          updatedAt: serverTimestamp(),
        }, { merge: true })
        return { ok: true, revision: stored + 1 }
      })
    } catch (err) {
      console.error("Failed to save translation workspace:", err)
      notifyError("บันทึกไม่สำเร็จ: " + (err.message || err))
      return
    }

    if (!outcome.ok) {
      notifyError(
        outcome.by
          ? `มีคนอื่น (${outcome.by}) บันทึกงานนี้ไปแล้วหลังจากคุณเปิดหน้านี้ — กรุณาปิดแล้วเปิดใหม่เพื่อดึงฉบับล่าสุด (งานที่พิมพ์ค้างไว้ยังอยู่ในหน้าจอ)`
          : "มีคนอื่นบันทึกงานนี้ไปแล้วหลังจากคุณเปิดหน้านี้ — กรุณาปิดแล้วเปิดใหม่เพื่อดึงฉบับล่าสุด"
      )
      return
    }

    workspaceRevisionRef.current = outcome.revision
    const saved = {
      ...activeWorkspaceItem,
      paragraphs: workspaceParagraphs,
      thaiTitle,
      status: nextStatus,
      assignee: activeWorkspaceItem.assignee || myName,
      revision: outcome.revision,
    }
    setItems(prev => prev.map(r => r.id === saved.id ? { ...r, ...saved, claimedAt: r.claimedAt } : r))
    setActiveWorkspaceItem(saved)
    setWorkspaceDirty(false)
    notifySuccess(markCompleted ? "บันทึกและทำเครื่องหมายว่าแปลเสร็จแล้ว" : "บันทึกร่างแล้ว")
  }

  async function publishToArchive(reviewStatus = "reviewed") {
    if (!activeWorkspaceItem) return
    if (!workspaceParagraphs.length) {
      notifyError("ยังไม่มีเนื้อหาคำแปล กรุณากดสั่ง AI แปลก่อนเผยแพร่")
      return
    }
    const thaiTitle = workspaceThaiTitle.trim()
    if (!thaiTitle) {
      notifyError("กรุณากรอกหัวข้อบทความภาษาไทยก่อนเผยแพร่")
      return
    }
    setPublishing(true)
    try {
      const src = TRANSLATION_SOURCE_MAP[activeWorkspaceItem.sourceId] || detectSourceFromUrl(activeWorkspaceItem.url)
      const firstBody = workspaceParagraphs.find(p => (p.tag || "p") === "p" && (p.thai || "").trim().length > 20) || workspaceParagraphs[0]
      const excerpt = String(firstBody?.thai || "").trim().slice(0, 220)
      const now = new Date()
      const publishedDateStr = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear() + 543}`
      const translatorName = profile?.displayName || profile?.email || activeWorkspaceItem.assignee || "ทีมวิชาการ Talib Club"

      await setDoc(doc(db, PUBLIC_COLLECTION, activeWorkspaceItem.id), {
        id: activeWorkspaceItem.id,
        thaiTitle,
        englishTitle: activeWorkspaceItem.title || "",
        excerpt,
        sourceId: src.id,
        sourceDomain: src.domain,
        sourceUrl: activeWorkspaceItem.url,
        category: activeWorkspaceItem.category || src.defaultCategory || "manhaj",
        paragraphs: workspaceParagraphs,
        paragraphCount: workspaceParagraphs.length,
        audioUrls: Array.isArray(activeWorkspaceItem.audioUrls) ? activeWorkspaceItem.audioUrls : [],
        pdfLinks: Array.isArray(activeWorkspaceItem.pdfLinks) ? activeWorkspaceItem.pdfLinks : [],
        reviewStatus,
        translator: translatorName,
        publishedDateStr,
        publishedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        deleted: false,
      }, { merge: true })

      await setDoc(doc(db, COLLECTION, activeWorkspaceItem.id), {
        thaiTitle,
        paragraphs: workspaceParagraphs,
        status: STATUS.completed,
        published: true,
        reviewStatus,
        assignee: activeWorkspaceItem.assignee || translatorName,
        publishedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true })

      const updated = {
        ...activeWorkspaceItem,
        thaiTitle,
        paragraphs: workspaceParagraphs,
        status: STATUS.completed,
        published: true,
        reviewStatus,
      }
      setActiveWorkspaceItem(updated)
      setItems(prev => prev.map(r => r.id === updated.id ? { ...r, ...updated } : r))
      setWorkspaceDirty(false)
      notifySuccess("เผยแพร่ขึ้นคลังบทความแปล (/translations) เรียบร้อยแล้ว!")
    } catch (err) {
      console.error("Publish translation failed:", err)
      notifyError("เผยแพร่ไม่สำเร็จ: " + (err.message || err))
    } finally {
      setPublishing(false)
    }
  }

  async function unpublishFromArchive() {
    if (!activeWorkspaceItem) return
    if (!await confirmAction({ title: "ถอนการเผยแพร่", message: "ต้องการนำบทความนี้ออกจากหน้า /translations ชั่วคราวหรือไม่? (ต้นฉบับร่างในระบบแปลจะยังอยู่ครบ)" })) {
      return
    }
    setPublishing(true)
    try {
      await deleteDoc(doc(db, PUBLIC_COLLECTION, activeWorkspaceItem.id))
      await setDoc(doc(db, COLLECTION, activeWorkspaceItem.id), {
        published: false,
        updatedAt: serverTimestamp(),
      }, { merge: true })
      const updated = { ...activeWorkspaceItem, published: false }
      setActiveWorkspaceItem(updated)
      setItems(prev => prev.map(r => r.id === updated.id ? { ...r, published: false } : r))
      notifySuccess("นำออกจากคลังบทความแปลแล้ว")
    } catch (err) {
      notifyError("ถอนการเผยแพร่ไม่สำเร็จ: " + (err.message || err))
    } finally {
      setPublishing(false)
    }
  }

  async function runScrape() {
    setScraping(true)
    setScrapeProgress(30)
    const targetSrc = TRANSLATION_SOURCE_MAP[scrapeSourceId] || TRANSLATION_SOURCES[0]
    try {
      const idToken = user ? await user.getIdToken() : ""
      const res = await fetch(`/api/abuiyaad?source=${encodeURIComponent(targetSrc.id)}&maxPages=45`, {
        headers: { "authorization": `Bearer ${idToken}` }
      })
      const data = await res.json()
      if (!data.articles) throw new Error(data.error || "ไม่พบบทความจากเว็บไซต์นี้")
      setScrapeProgress(70)
      const BATCH_LIMIT = 499
      for (let i = 0; i < data.articles.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db)
        for (const post of data.articles.slice(i, i + BATCH_LIMIT)) {
          const id = docId(post.url)
          batch.set(doc(db, COLLECTION, id),
            {
              title: post.title,
              url: post.url,
              source: post.source || targetSrc.domain,
              sourceId: post.sourceId || targetSrc.id,
              category: post.category || targetSrc.defaultCategory,
            },
            { merge: true }
          )
        }
        await batch.commit()
      }
      setScrapeProgress(100)
      notifySuccess(`สำเร็จ! กวาดจาก ${targetSrc.label} ได้ ${data.count} บทความ`)
      loadItems()
    } catch (err) {
      notifyError("กวาดข้อมูลไม่ได้: " + err.message)
    } finally {
      setScraping(false)
      setScrapeProgress(0)
    }
  }

  async function runBatchTranslate(batchSize = 5) {
    const candidates = filtered.filter(i => {
      const hasParagraphs = Array.isArray(i.paragraphs) && i.paragraphs.length > 0
      return !hasParagraphs && i.status !== STATUS.completed
    }).slice(0, batchSize)

    if (candidates.length === 0) {
      notifyError("ไม่มีบทความที่รอแปลในรายการที่กรองอยู่")
      return
    }
    if (!await confirmAction({
      title: `แปลอัตโนมัติเป็นชุด (${candidates.length} บทความ)`,
      message: `ระบบจะสั่ง AI แปลบทความที่ยังไม่แปลจำนวน ${candidates.length} บทความเก็บเป็น "ฉบับร่าง (กำลังแปล)" เพื่อให้ทีมตรวจทานและกดเผยแพร่ภายหลัง ดำเนินการต่อหรือไม่?`
    })) {
      return
    }

    setBatchTranslating(true)
    let ok = 0
    let fail = 0
    try {
      const idToken = user ? await user.getIdToken() : ""
      for (let idx = 0; idx < candidates.length; idx++) {
        const item = candidates[idx]
        setBatchProgress({ current: idx + 1, total: candidates.length, title: item.title })
        try {
          const res = await fetch("/api/abuiyaad", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "authorization": `Bearer ${idToken}`
            },
            body: JSON.stringify({ url: item.url, title: item.title }),
          })
          const data = await res.json()
          if (!res.ok || data.error) throw new Error(data.error || `HTTP ${res.status}`)

          const src = detectSourceFromUrl(item.url)
          await setDoc(doc(db, COLLECTION, item.id), {
            thaiTitle: item.thaiTitle || data.thaiTitle || "",
            paragraphs: data.translations || [],
            status: STATUS.progress,
            aiDraft: true,
            sourceId: item.sourceId || src.id,
            source: item.source || src.domain,
            revision: Number(item.revision || 0) + 1,
            updatedAt: serverTimestamp(),
          }, { merge: true })
          ok++
        } catch (err) {
          console.error(`Batch translate failed for ${item.url}:`, err)
          fail++
        }
      }
      notifySuccess(`แปลเป็นชุดเสร็จสิ้น: สำเร็จ ${ok} บทความ${fail > 0 ? ` · ล้มเหลว ${fail}` : ""}`)
      loadItems()
    } finally {
      setBatchTranslating(false)
      setBatchProgress({ current: 0, total: 0, title: "" })
    }
  }

  async function updateItem(item, patch) {
    try {
      const batch = writeBatch(db)
      batch.set(doc(db, COLLECTION, item.id), { ...patch, updatedAt: serverTimestamp() }, { merge: true })
      await batch.commit()
      const localPatch = { ...patch }
      delete localPatch.claimedAt
      setItems(prev => prev.map(r => r.id === item.id ? { ...r, ...localPatch } : r))
      return true
    } catch (err) {
      console.error("Failed to update translation item:", err)
      notifyError("อัปเดตไม่สำเร็จ: " + (err.message || err))
      return false
    }
  }

  async function claimItem(item) {
    const name = profile?.displayName || profile?.email || "ไม่ระบุ"
    await updateItem(item, { status: STATUS.progress, assignee: name, claimedAt: serverTimestamp() })
    notifySuccess("รับงานแล้ว")
  }

  async function unclaimItem(item) {
    await updateItem(item, { status: STATUS.pending, assignee: "", claimedAt: null })
    notifySuccess("ยกเลิกงานแล้ว")
  }

  async function saveEdit(item, patch) {
    await updateItem(item, patch)
    notifySuccess("บันทึกแล้ว")
  }

  // สถิติ
  const total = items.length
  const completed = items.filter(i => i.status === STATUS.completed).length
  const inProgress = items.filter(i => i.status === STATUS.progress).length
  const pending = items.filter(i => !i.status || i.status === STATUS.pending).length
  const completedPct = total ? Math.round((completed / total) * 100) : 0
  const inProgressPct = total ? Math.round((inProgress / total) * 100) : 0
  const pendingPct = total ? Math.round((pending / total) * 100) : 0

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = items.filter(i => {
      if (myTasksOnly && i.assignee !== myName) return false
      if (sourceFilter !== "all") {
        const sid = i.sourceId || detectSourceFromUrl(i.url).id
        if (sid !== sourceFilter) return false
      }
      if (!matchesStatus(i, statusFilter)) return false
      if (!q) return true
      return (
        String(i.title || "").toLowerCase().includes(q) ||
        (i.thaiTitle || "").toLowerCase().includes(q) ||
        (i.assignee || "").toLowerCase().includes(q) ||
        (i.source || "").toLowerCase().includes(q)
      )
    })
    // Surface translated / published articles first so staff can read & review immediately
    return [...list].sort((a, b) => {
      const aHas = (Array.isArray(a.paragraphs) && a.paragraphs.length > 0) ? 1 : 0
      const bHas = (Array.isArray(b.paragraphs) && b.paragraphs.length > 0) ? 1 : 0
      if (aHas !== bHas) return bHas - aHas
      const aTime = a.updatedAt?.seconds || 0
      const bTime = b.updatedAt?.seconds || 0
      if (aTime !== bTime) return bTime - aTime
      return String(a.title || "").localeCompare(String(b.title || ""))
    })
  }, [items, query, sourceFilter, statusFilter, myTasksOnly, myName])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize) || 1)

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages)
  }, [currentPage, totalPages])

  const pageRange = useMemo(() => buildPageRange(currentPage, totalPages), [currentPage, totalPages])
  const paginatedItems = useMemo(() => {
    return filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  }, [filtered, currentPage, pageSize])

  if (activeWorkspaceItem) {
    return (
      <div className="translation-page">
        {/* Print Stylesheet */}
        <style>{`
          @media print {
            html, body, #root, .app, main, .translation-page {
              height: auto !important;
              min-height: auto !important;
              max-height: none !important;
              overflow: visible !important;
              display: block !important;
              position: static !important;
            }
            body {
              background: #fff !important;
              margin: 0 !important;
              padding: 0 !important;
              color: #000 !important;
            }
            nav, .countdown-banner, .no-print {
              display: none !important;
            }
            #print-area {
              display: block !important;
              position: relative !important;
              width: 100% !important;
              margin: 0 !important;
              padding: 0 !important;
              page-break-after: auto;
            }
            #print-area * {
              visibility: visible !important;
            }
          }
        `}</style>

        {/* Print Area (Hidden on screen) */}
        <div id="print-area" style={{ display: "none", padding: "20px", fontFamily: "'Prompt', sans-serif" }}>
          <div style={{ padding: "12px", marginBottom: "20px", border: "1.5px solid #dcdcdc", borderRadius: "6px", fontSize: "12px", textAlign: "center", fontStyle: "italic", color: "#555", backgroundColor: "#f9f9f9" }}>
            ไฟล์นี้จัดทำขึ้นโดยการแปลเบื้องต้นจาก AI หากต้องการความถูกต้องสมบูรณ์ กรุณาตรวจสอบหรือเปรียบเทียบกับเว็บไซต์ต้นฉบับโดยตรง<br/>
            (This file is a preliminary AI translation. For absolute accuracy, please compare directly with the original website.)
          </div>
          
          <div style={{ borderBottom: "2px solid #0f6e56", paddingBottom: "12px", marginBottom: "20px" }}>
            <h1 style={{ fontSize: "20px", margin: "0 0 6px 0", color: "#111" }}>{workspaceThaiTitle || activeWorkspaceItem.title}</h1>
            <h2 style={{ fontSize: "15px", fontWeight: "normal", color: "#666", margin: "0 0 10px 0" }}>{activeWorkspaceItem.title}</h2>
            <div style={{ fontSize: "11px", color: "#888" }}>
              ต้นฉบับ: <a href={activeWorkspaceItem.url} target="_blank" rel="noreferrer">{activeWorkspaceItem.url}</a>
            </div>
          </div>

          <div style={{ display: "grid", gap: "16px" }}>
            {workspaceParagraphs.map((p) => (
              <div key={p.id} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px", borderBottom: ".5px solid #eee", paddingBottom: "12px", pageBreakInside: "avoid" }}>
                <div style={{ fontSize: "13px", lineHeight: "1.5", color: "#333", textAlign: "justify" }}>
                  {p.english}
                </div>
                <div style={{ fontSize: "13px", lineHeight: "1.5", color: "#000", textAlign: "justify", fontWeight: (p.tag || "").startsWith("h") ? "bold" : "normal" }}>
                  {p.thai}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Screen Area (Hidden when printing) */}
        <div className="no-print">
          {/* Header */}
          <div className="staff-section-head" style={{ marginBottom: "20px" }}>
            <div>
              <button className="btn btn-outline" onClick={closeWorkspace} aria-label="กลับหน้าหลัก">
                <i className="ti ti-arrow-left" /> <span className="btn-label">กลับหน้าหลัก</span>
              </button>
              <h1 style={{ marginTop: "10px" }}>พื้นที่แปลภาษา</h1>
              <p style={{ marginTop: "4px" }}>บทความ: <a href={activeWorkspaceItem.url} target="_blank" rel="noreferrer" style={{ color: "var(--teal)" }}>{activeWorkspaceItem.title} <i className="ti ti-external-link" /></a></p>
              <div style={{ display: "flex", gap: "8px", marginTop: "8px", alignItems: "center" }}>
                {activeWorkspaceItem.assignee ? (
                  <span className="badge badge-teal" style={{ fontSize: "11px", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <i className="ti ti-user" /> ผู้รับงาน: {activeWorkspaceItem.assignee}
                  </span>
                ) : (
                  <span className="badge" style={{ background: "rgba(245,158,11,0.08)", color: "#bd7a13", border: "0.5px solid rgba(245,158,11,0.2)", fontSize: "11px", display: "inline-flex", alignItems: "center", gap: "4px", padding: "3px 10px", borderRadius: "12px" }}>
                    <i className="ti ti-info-circle" /> ยังไม่มีผู้รับงาน (จะรับงานให้อัตโนมัติเมื่อกดบันทึกร่าง)
                  </span>
                )}
              </div>
            </div>
            
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button className="btn btn-outline" onClick={() => saveWorkspace(false)} aria-label="บันทึกร่าง">
                <i className="ti ti-device-floppy" style={{ marginRight: "4px" }} /> <span className="btn-label">บันทึกร่าง</span>
              </button>
              <button className="btn btn-outline" onClick={() => saveWorkspace(true)} style={{ display: "inline-flex", alignItems: "center", gap: "4px", borderColor: "var(--teal)", color: "var(--teal)" }} aria-label="บันทึกเสร็จสมบูรณ์">
                <i className="ti ti-checkbox" /> <span className="btn-label">บันทึกเสร็จสมบูรณ์</span>
              </button>
              {workspaceParagraphs.length > 0 && (
                <button
                  className="btn btn-teal"
                  disabled={publishing}
                  onClick={() => publishToArchive("reviewed")}
                  style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}
                  aria-label="เผยแพร่ขึ้นคลังบทความแปล"
                >
                  <i className={`ti ${publishing ? "ti-loader-2 spin" : "ti-world-upload"}`} />
                  <span className="btn-label">{activeWorkspaceItem.published ? "อัปเดตหน้าเผยแพร่" : "เผยแพร่ขึ้น /translations"}</span>
                </button>
              )}
              {activeWorkspaceItem.published && (
                <>
                  <button
                    className="btn btn-outline"
                    onClick={() => go("translation", { id: activeWorkspaceItem.id })}
                    style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
                  >
                    <i className="ti ti-external-link" /> <span className="btn-label">เปิดดูหน้าสาธารณะ</span>
                  </button>
                  <button
                    className="btn btn-outline"
                    disabled={publishing}
                    onClick={unpublishFromArchive}
                    style={{ display: "inline-flex", alignItems: "center", gap: "4px", color: "#ef4444", borderColor: "rgba(239,68,68,0.3)" }}
                  >
                    <i className="ti ti-eye-off" /> <span className="btn-label">ถอนเผยแพร่</span>
                  </button>
                </>
              )}
              {workspaceParagraphs.length > 0 && (
                <button className="btn" style={{ background: "var(--acc)", color: "var(--bg)", display: "inline-flex", alignItems: "center", gap: "4px" }} onClick={() => window.print()} aria-label="พิมพ์ PDF (เทียบไทย-อังกฤษ)">
                  <i className="ti ti-printer" /> <span className="btn-label">พิมพ์ PDF</span>
                </button>
              )}
            </div>
          </div>

          <div className="card" style={{ padding: "clamp(12px, 3vw, 20px)", marginBottom: "20px" }}>
            <label style={{ display: "grid", gap: "6px", fontSize: "14px", fontWeight: "500", color: "var(--text)" }}>
              หัวข้อบทความภาษาไทย
              <input 
                type="text" 
                value={workspaceThaiTitle} 
                onChange={e => { setWorkspaceThaiTitle(e.target.value); setWorkspaceDirty(true) }} 
                placeholder="กรอกชื่อหัวข้อภาษาไทย..."
                style={{ fontSize: "15px", padding: "10px" }}
              />
            </label>
            {Array.isArray(activeWorkspaceItem.audioUrls) && activeWorkspaceItem.audioUrls.length > 0 && (
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: ".5px solid var(--br2)", display: "grid", gap: 8 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--teal)" }}>
                  <i className="ti ti-headphones" style={{ marginRight: 5 }} />เสียงบรรยาย/บันทึกเสียงจากต้นฉบับ ({activeWorkspaceItem.audioUrls.length} ไฟล์)
                </div>
                {activeWorkspaceItem.audioUrls.map((au, idx) => (
                  <audio key={idx} controls preload="none" src={au} style={{ width: "100%", maxWidth: 480, height: 38 }} />
                ))}
              </div>
            )}
          </div>

          {translating && (
            <div className="ai-translating-container">
              <div className="ai-translating-icon-wrapper">
                <div className="ai-translating-scanner"></div>
                <i className="ti ti-cpu"></i>
              </div>
              <div className="ai-translating-text">AI กำลังวิเคราะห์และแปลภาษา...</div>
              <div className="ai-translating-subtext">ขั้นตอนนี้อาจใช้เวลา 5-15 วินาที ขึ้นอยู่กับความยาวของเนื้อหา โปรดรอสักครู่</div>
              
              <div className="ai-skeleton-row">
                <div className="ai-skeleton-box" style={{ opacity: 0.8 }}></div>
                <div className="ai-skeleton-box" style={{ opacity: 0.4 }}></div>
              </div>
              <div className="ai-skeleton-row" style={{ marginTop: 12 }}>
                <div className="ai-skeleton-box" style={{ opacity: 0.6 }}></div>
                <div className="ai-skeleton-box" style={{ opacity: 0.2 }}></div>
              </div>
            </div>
          )}

          {!translating && workspaceParagraphs.length === 0 && (
            <div className="empty" style={{ padding: "50px", border: "1.5px dashed var(--br)" }}>
              <i className="ti ti-language" style={{ fontSize: "44px", color: "var(--t3)", opacity: 0.6 }} />
              <h3 style={{ marginTop: "16px", fontSize: "16px" }}>ยังไม่มีเนื้อหาคำแปล</h3>
              <p style={{ color: "var(--t3)", fontSize: "13px", maxWidth: "450px", margin: "8px auto 20px" }}>
                กดปุ่มด้านล่างเพื่อสั่งให้ AI คัดลอกย่อหน้าภาษาอังกฤษทั้งหมดจาก abuiyaad.com แล้วแปลเป็นภาษาไทยให้อัตโนมัติในรูปแบบประโยคต่อประโยค
              </p>
              <button className="btn btn-teal" onClick={runTranslation} style={{ padding: "10px 24px" }}>
                <i className="ti ti-cpu" style={{ marginRight: "6px" }} /> สั่ง AI แปลบทความนี้
              </button>
            </div>
          )}

          {!translating && workspaceParagraphs.length > 0 && (
            <div style={{ display: "grid", gap: "10px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px", padding: "10px 20px", fontWeight: "600", color: "var(--t2)", borderBottom: "1px solid var(--br2)" }}>
                <div>อังกฤษ (Original)</div>
                <div>ไทย (คำแปล AI - แก้ไขได้)</div>
              </div>
              
              <div style={{ display: "grid", gap: "14px", maxHeight: "68vh", overflowY: "auto", paddingRight: "10px" }}>
                {workspaceParagraphs.map((p) => (
                  <div key={p.id} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px", background: "var(--card)", padding: "14px", borderRadius: "8px", border: ".5px solid var(--br)" }}>
                    <div style={{ fontSize: "13px", lineHeight: "1.5", color: "var(--t2)", textAlign: "justify" }}>
                      <span style={{ fontSize: "10px", color: "var(--teal)", background: "var(--teal-bg)", padding: "2px 6px", borderRadius: "4px", marginRight: "6px", verticalAlign: "middle" }}>{(p.tag || "p").toUpperCase()}</span>
                      {p.english}
                    </div>
                    <div>
                      <textarea
                        value={p.thai || ""}
                        onChange={e => {
                          const updated = workspaceParagraphs.map(item =>
                            item.id === p.id ? { ...item, thai: e.target.value } : item
                          )
                          setWorkspaceParagraphs(updated)
                          setWorkspaceDirty(true)
                        }}
                        placeholder="กรอกบทแปลภาษาไทย..."
                        rows={Math.max(3, Math.ceil(p.english.length / 70))}
                        style={{ width: "100%", fontSize: "13px", lineHeight: "1.5", fontFamily: "'Prompt', sans-serif", padding: "8px", resize: "vertical", background: "var(--bg)", border: ".5px solid var(--br)", color: "var(--text)" }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="translation-page">

      {/* Header */}
      <div className="staff-section-head">
        <div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn btn-outline" onClick={() => go("staff")}>
              <i className="ti ti-arrow-left" /> กลับ
            </button>
            <button className="btn btn-outline" onClick={() => go("translations")}>
              <i className="ti ti-world" /> ดูหน้าคลังบทความแปล (/translations)
            </button>
          </div>
          <h1 style={{ marginTop: "10px" }}>ศูนย์แปลบทความสะลัฟ (Multi-Source)</h1>
          <p style={{ marginTop: "4px" }}>กวาดบทความจาก Abu Iyaad, Abu Khadeejah, SPUBS และเครือข่าย แปลเป็นชุดด้วย AI แล้วตรวจทานเผยแพร่ขึ้น /translations</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <select
            className="filter-select"
            value={scrapeSourceId}
            onChange={e => setScrapeSourceId(e.target.value)}
            disabled={scraping || batchTranslating}
            aria-label="เลือกเว็บไซต์ต้นฉบับสำหรับกวาดข้อมูล"
            style={{ minWidth: 180 }}
          >
            {TRANSLATION_SOURCES.map(s => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
          <button className="btn btn-teal" onClick={runScrape} disabled={scraping || batchTranslating} aria-label={scraping ? `กำลังกวาด... ${scrapeProgress}%` : "กวาดข้อมูลจากเว็บ"}>
            <i className={`ti ${scraping ? "ti-loader-2 spin" : "ti-refresh"}`} style={{ marginRight: "6px" }} />
            <span className="btn-label">{scraping ? `กำลังกวาด... ${scrapeProgress}%` : "กวาดบทความ"}</span>
          </button>
          <button
            className="btn btn-outline"
            onClick={() => runBatchTranslate(5)}
            disabled={scraping || batchTranslating}
            style={{ borderColor: "var(--teal)", color: "var(--teal)" }}
          >
            <i className={`ti ${batchTranslating ? "ti-loader-2 spin" : "ti-cpu"}`} style={{ marginRight: "6px" }} />
            <span className="btn-label">
              {batchTranslating
                ? `กำลังแปล ${batchProgress.current}/${batchProgress.total}...`
                : "แปลเป็นชุด (5 เรื่อง)"}
            </span>
          </button>
        </div>
      </div>

      {/* Scrape or Batch progress */}
      {(scraping || batchTranslating) && (
        <div style={{ marginBottom: "16px" }}>
          {batchTranslating && batchProgress.title && (
            <div style={{ fontSize: 12, color: "var(--teal)", marginBottom: 6 }}>
              กำลังแปล ({batchProgress.current}/{batchProgress.total}): {batchProgress.title}
            </div>
          )}
          <div style={{ width: "100%", background: "var(--br)", height: "5px", borderRadius: "3px", overflow: "hidden" }}>
            <div style={{
              width: `${scraping ? scrapeProgress : Math.round((batchProgress.current / Math.max(1, batchProgress.total)) * 100)}%`,
              background: "var(--teal)",
              height: "100%",
              transition: "width 0.3s ease"
            }} />
          </div>
        </div>
      )}

      {/* Summary */}
      {!loading && (
        <>
          <div className="staff-stat-grid" style={{ marginBottom: "16px" }}>
            <div
              className="card staff-stat"
              onClick={() => setStatusFilter("all")}
              style={{ cursor: "pointer", outline: statusFilter === "all" ? "2px solid var(--teal)" : "none" }}
            >
              <span>บทความทั้งหมด</span>
              <strong>{total}</strong>
            </div>
            <div
              className="card staff-stat warn"
              onClick={() => setStatusFilter(STATUS.pending)}
              style={{ cursor: "pointer", outline: statusFilter === STATUS.pending ? "2px solid #bd7a13" : "none" }}
            >
              <span>ยังไม่แปล</span>
              <strong>{pending}</strong>
            </div>
            <div
              className="card staff-stat info"
              onClick={() => setStatusFilter(STATUS.progress)}
              style={{ cursor: "pointer", outline: statusFilter === STATUS.progress ? "2px solid #3b73c4" : "none" }}
            >
              <span>แปลแล้ว / รอตรวจทาน</span>
              <strong>{inProgress}</strong>
            </div>
            <div
              className="card staff-stat ok"
              onClick={() => setStatusFilter(STATUS.completed)}
              style={{ cursor: "pointer", outline: statusFilter === STATUS.completed ? "2px solid var(--teal)" : "none" }}
            >
              <span>เสร็จสมบูรณ์</span>
              <strong>{completed}</strong>
            </div>
          </div>

          {total > 0 && (
            <div style={{ marginBottom: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "var(--t2)", marginBottom: "6px" }}>
                <span>ความคืบหน้าการแปล</span>
                <span>{completedPct}% เสร็จแล้ว · {inProgressPct}% กำลังแปล</span>
              </div>
              <div style={{ width: "100%", background: "var(--bg2)", height: "8px", borderRadius: "4px", overflow: "hidden", display: "flex" }}>
                <div style={{ width: `${completedPct}%`, background: "var(--teal)", height: "100%", transition: "width 0.5s ease" }} />
                <div style={{ width: `${inProgressPct}%`, background: "#3b73c4", height: "100%", transition: "width 0.5s ease" }} />
                <div style={{ width: `${pendingPct}%`, background: "rgba(189,122,19,0.35)", height: "100%", transition: "width 0.5s ease" }} />
              </div>
              <div style={{ display: "flex", gap: "16px", marginTop: "6px", fontSize: "11px", color: "var(--t3)", flexWrap: "wrap" }}>
                <span><span style={{ color: "var(--teal)" }}>■</span> เสร็จแล้ว {completedPct}%</span>
                <span><span style={{ color: "#3b73c4" }}>■</span> กำลังแปล {inProgressPct}%</span>
                <span><span style={{ color: "#bd7a13" }}>■</span> ยังไม่แปล {pendingPct}%</span>
              </div>
            </div>
          )}
        </>
      )}

      {/* Search & Filter */}
      <div className="filter-bar translation-filter-bar">
        <div className="filter-search">
          <i className="ti ti-search"></i>
          <input
            type="text"
            placeholder="ค้นหาชื่อบทความ หัวข้อไทย หรือผู้รับงาน..."
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </div>
        <select
          className="filter-select"
          value={sourceFilter}
          onChange={e => setSourceFilter(e.target.value)}
        >
          <option value="all">ทุกเว็บไซต์ ({total})</option>
          {TRANSLATION_SOURCES.map(s => {
            const cnt = items.filter(i => (i.sourceId || detectSourceFromUrl(i.url).id) === s.id).length
            return <option key={s.id} value={s.id}>{s.shortLabel} ({cnt})</option>
          })}
        </select>
        <select
          className="filter-select"
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
        >
          <option value="all">ทั้งหมด ({total})</option>
          <option value={STATUS.pending}>ยังไม่แปล ({pending})</option>
          <option value={STATUS.progress}>กำลังแปล ({inProgress})</option>
          <option value={STATUS.completed}>แปลเสร็จแล้ว ({completed})</option>
        </select>
        <button
          type="button"
          className={`pill ${myTasksOnly ? "on-acc" : ""}`}
          onClick={() => setMyTasksOnly(v => !v)}
        >
          {myTasksOnly ? "แสดงทั้งหมด" : "เฉพาะงานของฉัน"}
        </button>
        <select
          className="filter-select translation-page-size"
          value={pageSize}
          onChange={e => setPageSize(Number(e.target.value))}
          aria-label="จำนวนรายการต่อหน้า"
        >
          <option value={10}>10 รายการ/หน้า</option>
          <option value={20}>20 รายการ/หน้า</option>
          <option value={50}>50 รายการ/หน้า</option>
        </select>
      </div>

      <div className="translation-list-meta">
        แสดง {filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} จาก {filtered.length} รายการ
        {myTasksOnly && myName ? ` · งานของ ${myName}` : ""}
      </div>

      {/* Table */}
      <div className="card translation-table">
        {loading ? (
          <div className="empty">
            <i className="ti ti-loader-2 spin" style={{ fontSize: "24px", color: "var(--teal)" }} />
            <p style={{ marginTop: "10px" }}>กำลังโหลดข้อมูล...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty" style={{ padding: "32px 20px" }}>
            <i className="ti ti-search-off" style={{ fontSize: 28, color: "var(--t3)" }} />
            <p style={{ marginTop: 10 }}>{items.length === 0 ? "ยังไม่มีข้อมูล กดกวาดข้อมูลจากเว็บเพื่อเริ่มต้น" : "ไม่พบบทความตามเงื่อนไขที่เลือก"}</p>
          </div>
        ) : paginatedItems.map(item => (
          <div key={item.id} style={{
            display: "grid",
            gridTemplateColumns: "minmax(0,1fr) auto",
            gap: "12px",
            alignItems: "start",
            padding: "14px",
            borderTop: ".5px solid var(--br2)"
          }}>
            {/* ข้อมูล */}
            <div>
              <a href={item.url} target="_blank" rel="noreferrer"
                style={{ fontSize: "13px", fontWeight: 500, color: "var(--text)", display: "block", marginBottom: "3px" }}>
                {item.title}
              </a>

              {item.thaiTitle ? (
                <div style={{ fontSize: "13px", color: "var(--teal)", marginBottom: "5px" }}>
                  {item.thaiTitle}
                </div>
              ) : (
                <div style={{ fontSize: "11px", color: "var(--t3)", marginBottom: "5px", fontStyle: "italic" }}>
                  ยังไม่มีหัวข้อภาษาไทย
                </div>
              )}

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                {(() => {
                  const src = TRANSLATION_SOURCE_MAP[item.sourceId] || detectSourceFromUrl(item.url)
                  return (
                    <span className="tag" style={{ fontSize: "10px", background: `${src.accent}18`, color: src.accent, border: `1px solid ${src.accent}35` }}>
                      {src.domain}
                    </span>
                  )
                })()}
                {Array.isArray(item.paragraphs) && item.paragraphs.length > 0 && (
                  <span className="badge" style={{ fontSize: "10px", background: "rgba(59,115,196,0.1)", color: "#3b73c4", padding: "2px 8px", borderRadius: 99 }}>
                    <i className="ti ti-file-text" style={{ fontSize: "10px", marginRight: 3 }} />แปลครบ {item.paragraphs.length} ย่อหน้า
                  </span>
                )}
                {item.published && (
                  <span className="badge" style={{ fontSize: "10px", background: "rgba(15,110,86,0.12)", color: "var(--teal)", padding: "2px 8px", borderRadius: 99 }}>
                    <i className="ti ti-world" style={{ fontSize: "10px", marginRight: 3 }} />เผยแพร่แล้ว
                  </span>
                )}
                {item.assignee && (
                  <span className="badge badge-teal" style={{ fontSize: "11px" }}>
                    <i className="ti ti-user" style={{ fontSize: "11px" }} /> {item.assignee}
                  </span>
                )}
                {item.note && (
                  <span style={{ fontSize: "11px", color: "var(--t3)", fontStyle: "italic" }}>
                    {item.note}
                  </span>
                )}
              </div>
            </div>

            {/* Controls */}
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", alignItems: "flex-end" }}>
              {/* Status Badge */}
              {item.status === STATUS.completed ? (
                <span className="badge" style={{ background: "rgba(16,185,129,0.08)", color: "var(--teal)", border: "0.5px solid rgba(16,185,129,0.2)", fontSize: "11px", padding: "3px 10px", borderRadius: "12px" }}>
                  <i className="ti ti-circle-check" style={{ marginRight: 4 }} />แปลเสร็จแล้ว
                </span>
              ) : item.status === STATUS.progress ? (
                <span className="badge" style={{ background: "rgba(59,115,196,0.08)", color: "#3b73c4", border: "0.5px solid rgba(59,115,196,0.2)", fontSize: "11px", padding: "3px 10px", borderRadius: "12px" }}>
                  <i className="ti ti-hourglass-low" style={{ marginRight: 4 }} />กำลังแปล
                </span>
              ) : (
                <span className="badge" style={{ background: "rgba(245,158,11,0.08)", color: "#bd7a13", border: "0.5px solid rgba(245,158,11,0.2)", fontSize: "11px", padding: "3px 10px", borderRadius: "12px" }}>
                  <i className="ti ti-dots" style={{ marginRight: 4 }} />ยังไม่แปล
                </span>
              )}

              {/* Action Buttons Row */}
              <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                {/* 1. Claim/Unclaim */}
                {!item.assignee && item.status !== STATUS.completed && (
                  <button className="btn btn-teal" style={{ padding: "5px 12px", fontSize: "12px", height: "30px", display: "inline-flex", alignItems: "center" }}
                    onClick={() => claimItem(item)}>
                    รับงาน
                  </button>
                )}
                {item.assignee && item.assignee === myName && item.status !== STATUS.completed && (
                  <button className="btn btn-outline" style={{ padding: "5px 12px", fontSize: "12px", height: "30px", color: "#ef4444", borderColor: "rgba(239,68,68,0.2)", background: "rgba(239,68,68,0.02)", display: "inline-flex", alignItems: "center" }}
                    onClick={() => unclaimItem(item)}>
                    ยกเลิกรับงาน
                  </button>
                )}

                {/* 2. Edit metadata */}
                <button className="btn btn-outline" style={{ padding: "5px 8px", fontSize: "12px", height: "30px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                  onClick={() => setEditItem(item)}
                  title="แก้ไขรายละเอียดบทความ"
                >
                  <i className="ti ti-settings" />
                </button>

                {/* 3. Workspace / AI translate */}
                {item.status === STATUS.completed ? (
                  <button 
                    className="btn btn-outline" 
                    style={{ 
                      padding: "5px 12px", 
                      fontSize: "12px", 
                      height: "30px",
                      color: "var(--teal)", 
                      borderColor: "rgba(15,110,86,0.3)",
                      background: "rgba(15,110,86,0.05)",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px"
                    }}
                    onClick={() => openWorkspace(item)}
                  >
                    <i className="ti ti-eye" /> ดู/แก้ไขคำแปล
                  </button>
                ) : item.status === STATUS.progress ? (
                  (!item.assignee || item.assignee === myName) ? (
                    <button 
                      className="btn btn-teal"
                      style={{ padding: "5px 12px", fontSize: "12px", height: "30px", display: "inline-flex", alignItems: "center", gap: "4px" }}
                      onClick={() => openWorkspace(item)}
                    >
                      <i className="ti ti-eye" /> เปิดอ่าน / ตรวจทาน
                    </button>
                  ) : (
                    <button 
                      className="btn" 
                      disabled 
                      style={{ 
                        padding: "5px 12px", 
                        fontSize: "12px", 
                        height: "30px", 
                        background: "var(--br2)", 
                        color: "var(--t3)", 
                        border: "none", 
                        cursor: "not-allowed",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px"
                      }}
                      title={`งานนี้กำลังแปลโดย ${item.assignee}`}
                    >
                      <i className="ti ti-lock" /> อยู่ระหว่างแปล ({item.assignee})
                    </button>
                  )
                ) : (
                  <button 
                    className="btn translation-btn-pending" 
                    onClick={() => openWorkspace(item)}
                  >
                    <i className="ti ti-cpu" /> เปิดพื้นที่แปล
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Pagination Controls */}
      {filtered.length > pageSize && (
        <div className="pagination-container" style={{ marginTop: "24px" }}>
          <button 
            className={`pagination-btn ${currentPage === 1 ? "disabled" : ""}`}
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
          >
            ก่อนหน้า
          </button>
          
          {pageRange.map((p, idx) => {
            const prev = pageRange[idx - 1]
            const showGap = prev && p - prev > 1
            return (
              <span key={p} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                {showGap && <span className="pagination-ellipsis" aria-hidden>…</span>}
                <button
                  className={`pagination-btn ${currentPage === p ? "active" : ""}`}
                  onClick={() => setCurrentPage(p)}
                >
                  {p}
                </button>
              </span>
            )
          })}

          <button 
            className={`pagination-btn ${currentPage === totalPages ? "disabled" : ""}`}
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
          >
            ถัดไป
          </button>
        </div>
      )}

      {editItem && (
        <EditModal
          item={editItem}
          onClose={() => setEditItem(null)}
          onSave={patch => saveEdit(editItem, patch)}
        />
      )}
    </div>
  )
}