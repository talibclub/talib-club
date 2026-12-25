import React, { useMemo, useState } from "react"
import { parseDownloadVisit } from "../../../utils/visitAnalytics.js"

export default function DownloadAnalyticsPanel({ allVisitors = [] }) {
  const [downloadViewMode, setDownloadViewMode] = useState("members") // "members" | "files"
  const [downloadSearch, setDownloadSearch] = useState("")

  const downloadAnalytics = useMemo(() => {
    const byMemberMap = new Map()
    const byFileMap = new Map()
    let totalDownloads = 0

    allVisitors.forEach(v => {
      const parsed = parseDownloadVisit(v.path)
      if (!parsed) return
      totalDownloads += 1

      const isMember = Boolean(v.uid && v.uid !== "unknown")
      const memberKey = isMember ? v.uid : `guest:${v.email || "anonymous"}`
      const memberLabel = isMember ? (v.displayName || v.email || "สมาชิก") : "ผู้เยี่ยมชมทั่วไป (ยังไม่ล็อกอิน)"

      let memberEntry = byMemberMap.get(memberKey)
      if (!memberEntry) {
        memberEntry = {
          key: memberKey,
          uid: v.uid,
          isMember,
          displayName: memberLabel,
          email: isMember ? (v.email || "-") : "-",
          totalCount: 0,
          lastAt: v.rawDate || null,
          files: new Map(),
        }
        byMemberMap.set(memberKey, memberEntry)
      }
      memberEntry.totalCount += 1
      if (v.rawDate && (!memberEntry.lastAt || v.rawDate > memberEntry.lastAt)) {
        memberEntry.lastAt = v.rawDate
      }
      const prevFile = memberEntry.files.get(parsed.itemId)
      if (prevFile) {
        prevFile.count += 1
      } else {
        memberEntry.files.set(parsed.itemId, { id: parsed.itemId, title: parsed.title, count: 1 })
      }

      let fileEntry = byFileMap.get(parsed.itemId)
      if (!fileEntry) {
        fileEntry = {
          id: parsed.itemId,
          title: parsed.title,
          count: 0,
          downloaders: new Set(),
        }
        byFileMap.set(parsed.itemId, fileEntry)
      }
      fileEntry.count += 1
      fileEntry.downloaders.add(memberKey)
    })

    const q = downloadSearch.trim().toLowerCase()

    const byMember = Array.from(byMemberMap.values())
      .map(m => ({
        ...m,
        fileList: Array.from(m.files.values()).sort((a, b) => b.count - a.count),
      }))
      .filter(m => {
        if (!q) return true
        return (
          m.displayName.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          m.fileList.some(f => f.title.toLowerCase().includes(q))
        )
      })
      .sort((a, b) => b.totalCount - a.totalCount)

    const byFile = Array.from(byFileMap.values())
      .map(f => ({
        id: f.id,
        title: f.title,
        count: f.count,
        uniqueUsers: f.downloaders.size,
      }))
      .filter(f => !q || f.title.toLowerCase().includes(q))
      .sort((a, b) => b.count - a.count)

    return { totalDownloads, byMember, byFile }
  }, [allVisitors, downloadSearch])

  return (
    <div className="card" style={{ padding: 20, marginTop: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
        <div>
          <h3 style={{ fontSize: 16, margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <i className="ti ti-file-download" style={{ color: "var(--teal)" }} />
            สถิติการดาวน์โหลดไฟล์ ({downloadAnalytics.totalDownloads} ครั้ง)
          </h3>
          <p style={{ fontSize: 12, color: "var(--t3)", margin: "4px 0 0" }}>
            แสดงว่าสมาชิกคนไหนดาวน์โหลดไฟล์อะไรไปแล้วบ้าง ในช่วงเวลาที่เลือกด้านบน
          </p>
        </div>
        <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <input
            type="text"
            value={downloadSearch}
            onChange={(e) => setDownloadSearch(e.target.value)}
            placeholder="ค้นหาชื่อสมาชิกหรือชื่อไฟล์..."
            style={{ padding: "6px 12px", borderRadius: 10, border: "1px solid var(--br)", background: "var(--bg2)", fontSize: 12.5, width: 200 }}
          />
          <button
            type="button"
            onClick={() => setDownloadViewMode("members")}
            className={`btn btn-sm ${downloadViewMode === "members" ? "btn-teal" : "btn-outline"}`}
            style={{ padding: "6px 12px", fontSize: 12, borderRadius: 10 }}
          >
            แยกตามสมาชิก ({downloadAnalytics.byMember.length})
          </button>
          <button
            type="button"
            onClick={() => setDownloadViewMode("files")}
            className={`btn btn-sm ${downloadViewMode === "files" ? "btn-teal" : "btn-outline"}`}
            style={{ padding: "6px 12px", fontSize: 12, borderRadius: 10 }}
          >
            แยกตามไฟล์ ({downloadAnalytics.byFile.length})
          </button>
        </div>
      </div>

      {downloadAnalytics.totalDownloads === 0 ? (
        <div style={{ padding: "24px 12px", textAlign: "center", color: "var(--t3)", fontSize: 13 }}>
          ยังไม่มีประวัติการดาวน์โหลดไฟล์ในช่วงเวลานี้ (ระบบจะเริ่มบันทึกทุกครั้งที่มีการกดดาวน์โหลด PDF)
        </div>
      ) : downloadViewMode === "members" ? (
        <div style={{ display: "grid", gap: 10, maxHeight: 340, overflowY: "auto" }}>
          {downloadAnalytics.byMember.map(m => (
            <div
              key={m.key}
              style={{
                padding: "12px 14px",
                borderRadius: 12,
                background: "var(--bg2)",
                border: "0.5px solid var(--br)",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <div>
                  <strong style={{ fontSize: 13.5, color: "var(--text)" }}>{m.displayName}</strong>
                  {m.isMember && m.email !== "-" && (
                    <span style={{ fontSize: 11.5, color: "var(--t3)", marginLeft: 8 }}>{m.email}</span>
                  )}
                </div>
                <span className="tag tag-teal" style={{ fontSize: 11.5, fontWeight: 600 }}>
                  รวม {m.totalCount} ครั้ง ({m.fileList.length} ไฟล์)
                </span>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {m.fileList.map(f => (
                  <span
                    key={f.id}
                    style={{
                      fontSize: 12,
                      padding: "4px 10px",
                      borderRadius: 8,
                      background: "var(--card)",
                      border: "0.5px solid var(--br)",
                      color: "var(--text)",
                    }}
                  >
                    📄 {f.title} <strong style={{ color: "var(--teal)" }}>×{f.count}</strong>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: "grid", gap: 8, maxHeight: 340, overflowY: "auto" }}>
          {downloadAnalytics.byFile.map(f => (
            <div
              key={f.id}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                background: "var(--bg2)",
                border: "0.5px solid var(--br)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text)" }}>📄 {f.title}</span>
              <span style={{ fontSize: 12, color: "var(--t2)" }}>
                <strong style={{ color: "var(--teal)" }}>{f.count} ครั้ง</strong> · {f.uniqueUsers} คน
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
