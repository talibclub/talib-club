import React, { useCallback, useEffect, useMemo, useState } from "react"
import { collection, getDocs, query, where } from "firebase/firestore"
import { db } from "../../../lib/firebase.js"
import {
  DOWNLOAD_RANGE_OPTIONS,
  aggregateDownloadAnalytics,
  formatDownloadRangeSubtitle,
  toDateInputValue,
} from "../../../utils/downloadAnalytics.js"

function formatThaiDateTime(date) {
  if (!date) return "-"
  try {
    return date.toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" })
  } catch {
    return "-"
  }
}

export default function DownloadAnalyticsPanel({ allVisitors = [] }) {
  const [downloadViewMode, setDownloadViewMode] = useState("members") // "members" | "files" | "logs"
  const [downloadSearch, setDownloadSearch] = useState("")
  const [range, setRange] = useState("all") // "all" | "today" | "7d" | "30d" | "custom"
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 6)
    return toDateInputValue(d)
  })
  const [customEnd, setCustomEnd] = useState(() => toDateInputValue(new Date()))
  const [allDownloadDocs, setAllDownloadDocs] = useState([])
  const [loadingDownloads, setLoadingDownloads] = useState(true)
  const [fetchError, setFetchError] = useState(false)

  const fetchAllDownloads = useCallback(async () => {
    setLoadingDownloads(true)
    setFetchError(false)
    try {
      // Single-field range query on `path` uses Firestore's built-in index (no composite index required)
      const q = query(
        collection(db, "site_visits"),
        where("path", ">=", "/download/"),
        where("path", "<=", "/download/\uf8ff")
      )
      const snap = await getDocs(q)
      const rows = []
      snap.forEach(docSnap => {
        const data = docSnap.data()
        const date = data.createdAt?.toDate
          ? data.createdAt.toDate()
          : data.createdAt
            ? new Date(data.createdAt)
            : null
        rows.push({
          id: docSnap.id,
          date,
          path: data.path || "",
          displayName: data.displayName || "unknown",
          email: data.email || "unknown",
          uid: data.uid || "unknown",
        })
      })
      setAllDownloadDocs(rows)
    } catch (err) {
      console.error("DownloadAnalyticsPanel fetch error:", err)
      setFetchError(true)
    } finally {
      setLoadingDownloads(false)
    }
  }, [])

  useEffect(() => {
    fetchAllDownloads()
  }, [fetchAllDownloads])

  // Merge all-time fetched downloads with any download entries already in allVisitors (deduped by doc id)
  const mergedDownloadRecords = useMemo(() => {
    const byId = new Map()
    allDownloadDocs.forEach(item => {
      if (item?.id) byId.set(item.id, item)
    })
    allVisitors.forEach(item => {
      if (item?.path && String(item.path).startsWith("/download/")) {
        const key = item.id || `${item.uid}-${item.path}-${item.date?.getTime?.() || 0}`
        if (!byId.has(key)) byId.set(key, item)
      }
    })
    return Array.from(byId.values())
  }, [allDownloadDocs, allVisitors])

  const downloadAnalytics = useMemo(() => {
    return aggregateDownloadAnalytics(mergedDownloadRecords, {
      range,
      customStart,
      customEnd,
      search: downloadSearch,
    })
  }, [mergedDownloadRecords, range, customStart, customEnd, downloadSearch])

  const allTimeCount = mergedDownloadRecords.length
  const subtitle = formatDownloadRangeSubtitle(range, { customStart, customEnd })

  return (
    <div className="card dl-analytics-card">
      <div className="dl-analytics-header">
        <div className="dl-analytics-title-wrap">
          <h3 className="dl-analytics-title">
            <i className="ti ti-file-download" style={{ color: "var(--teal)" }} />
            <span>สถิติการดาวน์โหลดไฟล์</span>
            <span className="dl-analytics-count-badge">
              {loadingDownloads && allTimeCount === 0 ? "..." : `${downloadAnalytics.totalDownloads} ครั้ง`}
            </span>
          </h3>
          <p className="dl-analytics-subtitle">
            {subtitle}
            {range !== "all" && allTimeCount > 0 && (
              <span className="dl-analytics-alltime-hint"> · สะสมทั้งหมด {allTimeCount} ครั้ง</span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAllDownloads}
          disabled={loadingDownloads}
          className="btn btn-outline btn-sm dl-analytics-refresh"
          title="อัปเดตสถิติการดาวน์โหลด"
        >
          <i className={`ti ${loadingDownloads ? "ti-loader-2 spin" : "ti-refresh"}`} />
          <span>รีเฟรช</span>
        </button>
      </div>

      {/* Timeframe selector */}
      <div className="dl-range-bar" role="tablist" aria-label="เลือกช่วงเวลาสถิติการดาวน์โหลด">
        {DOWNLOAD_RANGE_OPTIONS.map(opt => {
          const active = range === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRange(opt.id)}
              className={`dl-range-pill ${active ? "active" : ""}`}
            >
              {opt.label}
            </button>
          )
        })}
      </div>

      {range === "custom" && (
        <div className="dl-custom-dates">
          <label className="dl-date-field">
            <span>ตั้งแต่วันที่</span>
            <input
              type="date"
              value={customStart}
              max={customEnd || undefined}
              onChange={(e) => setCustomStart(e.target.value)}
            />
          </label>
          <label className="dl-date-field">
            <span>ถึงวันที่</span>
            <input
              type="date"
              value={customEnd}
              min={customStart || undefined}
              onChange={(e) => setCustomEnd(e.target.value)}
            />
          </label>
        </div>
      )}

      {/* Balanced Search + Segmented View Controls */}
      <div className="dl-controls-row">
        <div className="dl-search-wrap">
          <i className="ti ti-search dl-search-icon" aria-hidden="true" />
          <input
            type="text"
            value={downloadSearch}
            onChange={(e) => setDownloadSearch(e.target.value)}
            placeholder="ค้นหาชื่อสมาชิก อีเมล หรือชื่อไฟล์..."
            aria-label="ค้นหาสถิติการดาวน์โหลด"
            className="dl-search-input"
          />
          {downloadSearch && (
            <button
              type="button"
              onClick={() => setDownloadSearch("")}
              className="dl-search-clear"
              aria-label="ล้างคำค้นหา"
            >
              <i className="ti ti-x" />
            </button>
          )}
        </div>

        <div className="dl-segmented" role="tablist" aria-label="มุมมองสถิติการดาวน์โหลด">
          <button
            type="button"
            role="tab"
            aria-selected={downloadViewMode === "members"}
            onClick={() => setDownloadViewMode("members")}
            className={`dl-seg-btn ${downloadViewMode === "members" ? "active" : ""}`}
          >
            สมาชิก ({downloadAnalytics.byMember.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={downloadViewMode === "files"}
            onClick={() => setDownloadViewMode("files")}
            className={`dl-seg-btn ${downloadViewMode === "files" ? "active" : ""}`}
          >
            ไฟล์ ({downloadAnalytics.byFile.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={downloadViewMode === "logs"}
            onClick={() => setDownloadViewMode("logs")}
            className={`dl-seg-btn ${downloadViewMode === "logs" ? "active" : ""}`}
          >
            รายครั้ง ({downloadAnalytics.events.length})
          </button>
        </div>
      </div>

      {fetchError && (
        <div className="dl-analytics-notice">
          <i className="ti ti-info-circle" />
          <span>ไม่สามารถโหลดประวัติย้อนหลังทั้งหมดได้ กำลังแสดงเฉพาะข้อมูลในช่วงเวลาของกราฟด้านบน</span>
        </div>
      )}

      {loadingDownloads && allTimeCount === 0 ? (
        <div className="dl-empty-state">
          <i className="ti ti-loader-2 spin" style={{ fontSize: 18, color: "var(--teal)" }} />
          <span>กำลังโหลดสถิติการดาวน์โหลดทั้งหมด...</span>
        </div>
      ) : downloadAnalytics.totalDownloads === 0 ? (
        <div className="dl-empty-state">
          <span>
            {range === "all"
              ? "ยังไม่มีประวัติการดาวน์โหลดไฟล์ในระบบ (ระบบจะบันทึกอัตโนมัติทุกครั้งที่มีการกดดาวน์โหลด PDF)"
              : "ไม่พบประวัติการดาวน์โหลดไฟล์ในช่วงเวลาที่เลือก ลองเปลี่ยนเป็น \"ทั้งหมด\" เพื่อดูข้อมูลทุกวัน"}
          </span>
        </div>
      ) : downloadAnalytics.filteredTotal === 0 ? (
        <div className="dl-empty-state">
          <span>ไม่พบรายการที่ตรงกับคำค้นหา &ldquo;{downloadSearch}&rdquo;</span>
        </div>
      ) : downloadViewMode === "members" ? (
        <div className="dl-list-scroll">
          {downloadAnalytics.byMember.map(m => (
            <div key={m.key} className="dl-member-card">
              <div className="dl-member-top">
                <div className="dl-member-identity">
                  <strong className="dl-member-name">{m.displayName}</strong>
                  {m.isMember && m.email !== "-" && (
                    <span className="dl-member-email">{m.email}</span>
                  )}
                  {m.lastAt && (
                    <span className="dl-member-time">
                      <i className="ti ti-clock" /> ล่าสุด {formatThaiDateTime(m.lastAt)}
                    </span>
                  )}
                </div>
                <span className="tag tag-teal dl-member-badge">
                  รวม {m.totalCount} ครั้ง ({m.fileList.length} ไฟล์)
                </span>
              </div>
              <div className="dl-file-chips">
                {m.fileList.map(f => (
                  <span key={f.id} className="dl-file-chip">
                    <i className="ti ti-file-text" style={{ color: "var(--teal)", fontSize: 13 }} />
                    <span>{f.title}</span>
                    <strong style={{ color: "var(--teal)" }}>×{f.count}</strong>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : downloadViewMode === "files" ? (
        <div className="dl-list-scroll">
          {downloadAnalytics.byFile.map(f => (
            <div key={f.id} className="dl-file-row">
              <div className="dl-file-row-main">
                <i className="ti ti-file-text" style={{ color: "var(--teal)", fontSize: 16, flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div className="dl-file-row-title">{f.title}</div>
                  {f.lastAt && (
                    <div className="dl-file-row-sub">ดาวน์โหลดล่าสุด {formatThaiDateTime(f.lastAt)}</div>
                  )}
                </div>
              </div>
              <span className="dl-file-row-meta">
                <strong style={{ color: "var(--teal)" }}>{f.count} ครั้ง</strong> · {f.uniqueUsers} คน
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="dl-list-scroll">
          {downloadAnalytics.events.slice(0, 200).map(ev => (
            <div key={ev.id} className="dl-log-row">
              <div className="dl-log-main">
                <div className="dl-log-user">
                  <i className={`ti ${ev.isMember ? "ti-user-check" : "ti-user"}`} style={{ color: ev.isMember ? "var(--teal)" : "var(--t3)" }} />
                  <strong>{ev.displayName}</strong>
                  {ev.isMember && ev.email !== "-" && (
                    <span className="dl-member-email">{ev.email}</span>
                  )}
                </div>
                <div className="dl-log-file">
                  <i className="ti ti-file-text" style={{ color: "var(--teal)", fontSize: 13 }} />
                  <span>{ev.title}</span>
                </div>
              </div>
              <span className="dl-log-time">{formatThaiDateTime(ev.date)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
