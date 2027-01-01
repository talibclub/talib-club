import React, { useState, useEffect, useMemo } from "react";
import { collection, query, where, getDocs, doc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../lib/firebase.js";
import toast from "react-hot-toast";
import { confirmAction } from "../../utils/feedback.jsx";
import ProNotebook from "../../pages/reading/components/ProNotebook.jsx";
import AppSelect from "../AppSelect.jsx";

const COVER_GRADIENTS = {
  red: "linear-gradient(135deg, #ef4444, #b91c1c)",
  crimson: "linear-gradient(135deg, #dc2626, #991b1b)",
  blue: "linear-gradient(135deg, #3b82f6, #1d4ed8)",
  indigo: "linear-gradient(135deg, #6366f1, #4338ca)",
  amber: "linear-gradient(135deg, #f59e0b, #b45309)",
  purple: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
  slate: "linear-gradient(135deg, #475569, #1e293b)",
  teal: "linear-gradient(135deg, #0f6e56, #094a3a)",
};

const COVER_CHOICES = ["teal", "blue", "amber", "purple", "red", "slate"];

export default function NotebookGalleryPanel({ authState, setView }) {
  const [notebooks, setNotebooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedNotebook, setSelectedNotebook] = useState(null);
  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState("");
  const [filterTab, setFilterTab] = useState("all"); // all | pinned | book | standalone
  const [sortBy, setSortBy] = useState("recent");
  const [viewMode, setViewMode] = useState("grid"); // grid | list
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newColor, setNewColor] = useState("teal");
  const [savingNew, setSavingNew] = useState(false);
  const [editingMeta, setEditingMeta] = useState(null); // { id, title, coverColor }

  const uid = authState?.user?.uid;

  useEffect(() => {
    async function fetchNotebooks() {
      if (!uid) return;
      try {
        const q = query(
          collection(db, "content_notebooks"),
          where("uid", "==", uid)
        );
        const snapshot = await getDocs(q);
        const fetched = snapshot.docs.map(d => ({ id: d.id, ...d.data() })).filter(d => !d.deleted);
        fetched.sort((a, b) => {
          const timeA = a.updatedAt?.toMillis ? a.updatedAt.toMillis() : (a.updatedAt || 0);
          const timeB = b.updatedAt?.toMillis ? b.updatedAt.toMillis() : (b.updatedAt || 0);
          return timeB - timeA;
        });
        setNotebooks(fetched);
      } catch (err) {
        console.error("Failed to fetch notebooks", err);
        toast.error("ดึงข้อมูลสมุดโน้ตไม่สำเร็จ");
      } finally {
        setLoading(false);
      }
    }
    fetchNotebooks();
  }, [uid]);

  useEffect(() => {
    if (!selectedNotebook) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setSelectedNotebook(null);
        setEditing(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedNotebook]);

  const counts = useMemo(() => {
    const active = notebooks.filter(n => !n.deleted);
    return {
      all: active.length,
      pinned: active.filter(n => n.pinned).length,
      standalone: active.filter(n => String(n.bookId || "").startsWith("standalone_")).length,
      book: active.filter(n => !String(n.bookId || "").startsWith("standalone_")).length,
    };
  }, [notebooks]);

  const filteredNotebooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = notebooks.filter(nb => {
      if (nb.deleted) return false;
      const isStandalone = String(nb.bookId || "").startsWith("standalone_");
      if (filterTab === "pinned" && !nb.pinned) return false;
      if (filterTab === "standalone" && !isStandalone) return false;
      if (filterTab === "book" && isStandalone) return false;
      if (!q) return true;
      return String(nb.title || "สมุดโน้ตทั่วไป").toLowerCase().includes(q);
    });

    return [...list].sort((a, b) => {
      if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
      if (sortBy === "title") {
        return String(a.title || "").localeCompare(String(b.title || ""), "th");
      }
      const timeA = a.updatedAt?.toMillis ? a.updatedAt.toMillis() : (a.updatedAt || 0);
      const timeB = b.updatedAt?.toMillis ? b.updatedAt.toMillis() : (b.updatedAt || 0);
      return timeB - timeA;
    });
  }, [notebooks, search, filterTab, sortBy]);

  const handleCreateNotebook = async (e) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title || !uid) return;
    setSavingNew(true);
    try {
      const bookId = `standalone_${Date.now()}`;
      const docId = `${uid}_${bookId}`;
      const record = {
        uid,
        bookId,
        title,
        coverColor: newColor,
        pinned: false,
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      };
      await setDoc(doc(db, "content_notebooks", docId), record, { merge: true });
      const created = { id: docId, ...record, updatedAt: Date.now() };
      setNotebooks(prev => [created, ...prev]);
      setNewTitle("");
      setCreating(false);
      setSelectedNotebook(created);
      setEditing(true);
      toast.success("สร้างสมุดโน้ตใหม่แล้ว");
    } catch (err) {
      console.error("Failed to create notebook", err);
      toast.error("สร้างสมุดโน้ตไม่สำเร็จ");
    } finally {
      setSavingNew(false);
    }
  };

  const handleTogglePin = async (nb, e) => {
    e.stopPropagation();
    const nextPinned = !nb.pinned;
    setNotebooks(prev => prev.map(item => item.id === nb.id ? { ...item, pinned: nextPinned } : item));
    try {
      await setDoc(doc(db, "content_notebooks", nb.id), { pinned: nextPinned }, { merge: true });
      toast.success(nextPinned ? "ปักหมุดสมุดแล้ว" : "เลิกปักหมุดแล้ว", { duration: 1600 });
    } catch {
      setNotebooks(prev => prev.map(item => item.id === nb.id ? { ...item, pinned: !nextPinned } : item));
      toast.error("อัปเดตไม่สำเร็จ");
    }
  };

  const handleSaveMeta = async (e) => {
    e.preventDefault();
    if (!editingMeta || !editingMeta.title.trim()) return;
    try {
      await setDoc(doc(db, "content_notebooks", editingMeta.id), {
        title: editingMeta.title.trim(),
        coverColor: editingMeta.coverColor,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setNotebooks(prev => prev.map(item => item.id === editingMeta.id ? { ...item, title: editingMeta.title.trim(), coverColor: editingMeta.coverColor } : item));
      toast.success("อัปเดตข้อมูลสมุดแล้ว");
      setEditingMeta(null);
    } catch {
      toast.error("บันทึกข้อมูลสมุดไม่สำเร็จ");
    }
  };

  const handleDeleteNotebook = async (nb, e) => {
    e.stopPropagation();
    const ok = await confirmAction({
      title: "ลบสมุดโน้ต?",
      message: `คุณต้องการซ่อน/ลบสมุด "${nb.title || "สมุดโน้ต"}" ออกจากคลังสมุดของคุณใช่หรือไม่?`,
      confirmText: "ลบสมุด",
      danger: true,
    });
    if (!ok) return;
    try {
      await setDoc(doc(db, "content_notebooks", nb.id), { deleted: true, updatedAt: serverTimestamp() }, { merge: true });
      setNotebooks(prev => prev.filter(item => item.id !== nb.id));
      toast.success("ลบสมุดออกจากคลังแล้ว");
    } catch {
      toast.error("ลบสมุดไม่สำเร็จ");
    }
  };

  if (selectedNotebook) {
    const nbTitle = selectedNotebook.title || "สมุดโน้ต";
    return (
      <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", zIndex: 9999, background: "var(--bg)", display: "flex", flexDirection: "column" }}>
        <div style={{ height: 56, background: "var(--card)", color: "var(--text)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 14px", borderBottom: "1px solid var(--br)", flexShrink: 0, gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <button onClick={() => { setSelectedNotebook(null); setEditing(false); }} className="btn btn-outline" style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", fontSize: 13, flexShrink: 0 }}>
              <i className="ti ti-arrow-left"></i> กลับ
            </button>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {nbTitle}
              </h3>
              <span style={{ fontSize: 11, color: "var(--t3)" }}>
                {editing ? "โหมดจดโน้ต (แก้ไขได้)" : "โหมดอ่านทบทวน"}
              </span>
            </div>
          </div>
          <button
            onClick={() => setEditing(v => !v)}
            className={`btn ${editing ? "btn-outline" : "btn-teal"}`}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", fontSize: 13, fontWeight: 600, flexShrink: 0 }}
          >
            <i className={`ti ${editing ? "ti-eye" : "ti-pencil"}`}></i> {editing ? "อ่านอย่างเดียว" : "จดโน้ต"}
          </button>
        </div>
        <div style={{ flex: 1, position: "relative" }}>
          <ProNotebook
            key={editing ? "edit" : "view"}
            bookId={selectedNotebook.bookId}
            uid={uid}
            activeBook={{ book: { title: nbTitle } }}
            readonly={!editing}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="panel-fade-in" style={{ textAlign: "left", maxWidth: 1040, margin: "0 auto" }}>
      <button
        onClick={() => setView("overview")}
        className="sec-link"
        style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 20, background: "none", border: "none", fontFamily: "'Prompt', sans-serif", cursor: "pointer", color: "var(--t2)" }}
      >
        <i className="ti ti-arrow-left"></i> กลับหน้าแดชบอร์ด
      </button>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 14 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: "var(--text)", display: "flex", alignItems: "center", gap: 10, margin: 0 }}>
            <i className="ti ti-books" style={{ color: "var(--teal)", fontSize: 26 }}></i> คลังสมุดโน้ต ({counts.all})
          </h2>
          <p style={{ fontSize: 13, color: "var(--t2)", marginTop: 4, marginBottom: 0 }}>สมุดจดบันทึกจากหนังสือและสมุดโน้ตอิสระทั้งหมดของคุณ</p>
        </div>
        <button
          type="button"
          className="btn btn-teal"
          onClick={() => setCreating(v => !v)}
          style={{ padding: "8px 16px", fontSize: 13 }}
        >
          <i className={`ti ${creating ? "ti-x" : "ti-plus"}`}></i> {creating ? "ยกเลิก" : "สร้างสมุดใหม่"}
        </button>
      </div>

      {creating && (
        <form onSubmit={handleCreateNotebook} className="card" style={{ padding: 18, marginBottom: 20, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text)" }}>สร้างสมุดโน้ตใหม่</div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="ตั้งชื่อสมุด เช่น บันทึกวิชาอะกีดะฮ์, สรุปตัฟซีร..."
              style={{ flex: "1 1 220px", padding: "10px 14px", borderRadius: 10, border: "0.5px solid var(--br)", background: "var(--inp)", color: "var(--text)", fontSize: 13.5 }}
              required
            />
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {COVER_CHOICES.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColor(c)}
                  aria-label={`สีปก ${c}`}
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: "50%",
                    background: COVER_GRADIENTS[c],
                    border: newColor === c ? "2.5px solid var(--text)" : "1px solid transparent",
                    cursor: "pointer",
                  }}
                />
              ))}
            </div>
            <button type="submit" disabled={savingNew || !newTitle.trim()} className="btn btn-teal" style={{ padding: "9px 18px", fontSize: 13 }}>
              {savingNew ? "กำลังสร้าง..." : "สร้างและเปิดจด"}
            </button>
          </div>
        </form>
      )}

      {editingMeta && (
        <form onSubmit={handleSaveMeta} className="card" style={{ padding: 18, marginBottom: 20, border: "1px solid var(--teal)", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: "var(--teal)" }}>แก้ไขชื่อ &amp; สีปกสมุด</span>
            <button type="button" onClick={() => setEditingMeta(null)} style={{ background: "none", border: "none", color: "var(--t3)", cursor: "pointer" }} aria-label="ปิด">
              <i className="ti ti-x" />
            </button>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <input
              type="text"
              value={editingMeta.title}
              onChange={(e) => setEditingMeta(prev => ({ ...prev, title: e.target.value }))}
              style={{ flex: "1 1 220px", padding: "9px 14px", borderRadius: 10, border: "0.5px solid var(--br)", background: "var(--inp)", color: "var(--text)", fontSize: 13.5 }}
              required
            />
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {COVER_CHOICES.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setEditingMeta(prev => ({ ...prev, coverColor: c }))}
                  aria-label={`สีปก ${c}`}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    background: COVER_GRADIENTS[c],
                    border: editingMeta.coverColor === c ? "2.5px solid var(--text)" : "1px solid transparent",
                    cursor: "pointer",
                  }}
                />
              ))}
            </div>
            <button type="submit" className="btn btn-teal" style={{ padding: "8px 16px", fontSize: 13 }}>บันทึก</button>
          </div>
        </form>
      )}

      {!loading && notebooks.length > 0 && (
        <>
          <div className="pro-filter-strip">
            {[
              { id: "all", label: `ทั้งหมด (${counts.all})` },
              { id: "pinned", label: `⭐ ปักหมุด (${counts.pinned})` },
              { id: "book", label: `จากหนังสือ (${counts.book})` },
              { id: "standalone", label: `สมุดอิสระ (${counts.standalone})` },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`pro-filter-pill ${filterTab === tab.id ? "active" : ""}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="notebook-toolbar">
            <div className="notebook-search-box">
              <i className="ti ti-search" style={{ color: "var(--t3)", fontSize: 15 }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อสมุดโน้ต..."
                aria-label="ค้นหาชื่อสมุดโน้ต"
              />
              {search && (
                <button type="button" onClick={() => setSearch("")} style={{ background: "none", border: "none", color: "var(--t3)", cursor: "pointer" }} aria-label="ล้างคำค้นหา">
                  <i className="ti ti-x" style={{ fontSize: 14 }} />
                </button>
              )}
            </div>
            <AppSelect
              value={sortBy}
              onChange={setSortBy}
              ariaLabel="เรียงลำดับสมุดโน้ต"
              icon="ti-arrows-sort"
              radius={10}
              align="right"
              minMenuWidth={165}
              options={[
                { value: "recent", label: "อัปเดตล่าสุด" },
                { value: "title", label: "เรียงตามชื่อ (ก-ฮ)" },
              ]}
            />
            <div style={{ display: "inline-flex", borderRadius: 10, border: "0.5px solid var(--br)", overflow: "hidden", background: "var(--card)" }}>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="มุมมองตาราง"
                style={{ padding: "8px 10px", border: "none", cursor: "pointer", background: viewMode === "grid" ? "var(--teal-bg)" : "transparent", color: viewMode === "grid" ? "var(--teal)" : "var(--t3)" }}
              >
                <i className="ti ti-layout-grid" style={{ fontSize: 16 }} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-label="มุมมองรายการ"
                style={{ padding: "8px 10px", border: "none", cursor: "pointer", background: viewMode === "list" ? "var(--teal-bg)" : "transparent", color: viewMode === "list" ? "var(--teal)" : "var(--t3)" }}
              >
                <i className="ti ti-list" style={{ fontSize: 16 }} />
              </button>
            </div>
          </div>
        </>
      )}

      {loading ? (
        <div style={{ textAlign: "center", padding: "60px 20px" }}>
          <i className="ti ti-loader-2 spin" style={{ fontSize: 24, color: "var(--teal)", marginBottom: 8 }}></i>
          <p style={{ fontSize: 13, color: "var(--t3)" }}>กำลังโหลดคลังสมุด...</p>
        </div>
      ) : filteredNotebooks.length === 0 ? (
        <div style={{ textAlign: "center", padding: "64px 20px", background: "var(--bg2)", borderRadius: 16, border: "1px dashed var(--br)" }}>
          <i className="ti ti-notebook" style={{ fontSize: 44, color: "var(--t3)", opacity: 0.5, marginBottom: 12, display: "block" }}></i>
          <h3 style={{ fontSize: 17, color: "var(--text)", marginBottom: 6 }}>
            {search || filterTab !== "all" ? "ไม่พบสมุดโน้ตในหมวดนี้" : "ยังไม่มีสมุดโน้ต"}
          </h3>
          <p style={{ fontSize: 13, color: "var(--t2)", marginBottom: 16 }}>
            {search || filterTab !== "all" ? "ลองเปลี่ยนตัวกรองหรือคำค้นหาใหม่" : "กดปุ่ม \"สร้างสมุดใหม่\" ด้านบน หรือเริ่มอ่านหนังสือเพื่อจดบันทึกได้เลย"}
          </p>
          {!search && filterTab === "all" && (
            <button type="button" className="btn btn-teal" onClick={() => setCreating(true)}>
              <i className="ti ti-plus"></i> สร้างสมุดเล่มแรก
            </button>
          )}
        </div>
      ) : viewMode === "list" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {filteredNotebooks.map(nb => (
            <div
              key={nb.id}
              className="card"
              onClick={() => setSelectedNotebook(nb)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedNotebook(nb); } }}
              style={{ padding: "12px 14px", display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}
            >
              <div style={{ width: 42, height: 42, borderRadius: 10, background: COVER_GRADIENTS[nb.coverColor] || COVER_GRADIENTS.teal, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", flexShrink: 0 }}>
                <i className="ti ti-notebook" style={{ fontSize: 20 }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {nb.title || "สมุดโน้ตทั่วไป"}
                </div>
                <div style={{ fontSize: 11.5, color: "var(--t3)", marginTop: 2 }}>
                  {nb.updatedAt?.toDate ? nb.updatedAt.toDate().toLocaleDateString("th-TH", { year: "numeric", month: "short", day: "numeric" }) : "เพิ่งอัปเดต"}
                  {Number(nb.pageCount) > 0 ? ` · ${nb.pageCount} หน้า` : ""}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                <button type="button" className="nb-icon-btn" onClick={(e) => handleTogglePin(nb, e)} title={nb.pinned ? "เลิกปักหมุด" : "ปักหมุด"} style={{ color: nb.pinned ? "#f59e0b" : "var(--t3)" }}>
                  <i className={`ti ${nb.pinned ? "ti-star-filled" : "ti-star"}`} />
                </button>
                <button type="button" className="nb-icon-btn" onClick={(e) => { e.stopPropagation(); setEditingMeta({ id: nb.id, title: nb.title || "", coverColor: nb.coverColor || "teal" }); }} title="แก้ไขชื่อ/สีปก">
                  <i className="ti ti-pencil" />
                </button>
                <button type="button" className="nb-icon-btn" onClick={(e) => handleDeleteNotebook(nb, e)} title="ลบสมุด" style={{ color: "#e05555" }}>
                  <i className="ti ti-trash" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="notebook-gallery-grid">
          {filteredNotebooks.map(nb => (
            <div
              key={nb.id}
              className="card notebook-gallery-card"
              onClick={() => setSelectedNotebook(nb)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedNotebook(nb); } }}
            >
              <div
                className="notebook-cover"
                style={{ background: COVER_GRADIENTS[nb.coverColor] || COVER_GRADIENTS.teal }}
              >
                <div style={{ position: "absolute", left: 10, top: 0, bottom: 0, width: 12, display: "flex", flexDirection: "column", justifyContent: "space-evenly", opacity: 0.45 }}>
                  {[1, 2, 3, 4, 5, 6].map(i => (
                    <div key={i} style={{ width: "100%", height: 3.5, background: "rgba(255,255,255,0.85)", borderRadius: 2 }} />
                  ))}
                </div>
                <button
                  type="button"
                  className="nb-cover-pin"
                  onClick={(e) => handleTogglePin(nb, e)}
                  title={nb.pinned ? "เลิกปักหมุด" : "ปักหมุดสมุดนี้"}
                  aria-label={nb.pinned ? "เลิกปักหมุด" : "ปักหมุด"}
                  style={{ color: nb.pinned ? "#fbbf24" : "rgba(255,255,255,0.85)" }}
                >
                  <i className={`ti ${nb.pinned ? "ti-star-filled" : "ti-star"}`} />
                </button>
                <i className="ti ti-notebook" style={{ fontSize: 36, color: "rgba(255,255,255,0.92)" }} />
                {Number(nb.pageCount) > 0 && (
                  <span className="notebook-page-pill">{nb.pageCount} หน้า</span>
                )}
              </div>

              <div className="notebook-card-body">
                <h3 className="notebook-card-title">{nb.title || "สมุดโน้ตทั่วไป"}</h3>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                  <div className="notebook-card-meta">
                    <i className="ti ti-clock" style={{ fontSize: 12 }} />
                    <span>
                      {nb.updatedAt?.toDate
                        ? nb.updatedAt.toDate().toLocaleDateString("th-TH", { year: "numeric", month: "short", day: "numeric" })
                        : "เพิ่งอัปเดต"}
                    </span>
                  </div>
                  <div style={{ display: "inline-flex", gap: 2 }}>
                    <button
                      type="button"
                      className="nb-icon-btn"
                      onClick={(e) => { e.stopPropagation(); setEditingMeta({ id: nb.id, title: nb.title || "", coverColor: nb.coverColor || "teal" }); }}
                      title="แก้ไขชื่อ/สีปก"
                      aria-label="แก้ไขชื่อและสีปก"
                    >
                      <i className="ti ti-pencil" style={{ fontSize: 13 }} />
                    </button>
                    <button
                      type="button"
                      className="nb-icon-btn"
                      onClick={(e) => handleDeleteNotebook(nb, e)}
                      title="ลบสมุด"
                      aria-label="ลบสมุด"
                      style={{ color: "#e05555" }}
                    >
                      <i className="ti ti-trash" style={{ fontSize: 13 }} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
