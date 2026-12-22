import { useEffect, useMemo, useState } from "react"

let cachedMindmaps = null
let pendingFetch = null

function loadMindmaps() {
  if (cachedMindmaps) return Promise.resolve(cachedMindmaps)
  if (!pendingFetch) {
    pendingFetch = fetch("/quranMindmaps.json")
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then(data => {
        cachedMindmaps = data
        return data
      })
      .catch(err => {
        pendingFetch = null
        throw err
      })
  }
  return pendingFetch
}

function parseAyahRange(rangeStr) {
  const nums = (String(rangeStr || "").match(/\d+/g) || []).map(Number)
  const lo = nums[0] || 1
  const hi = nums[1] || lo
  return [Math.max(1, lo), Math.max(lo, hi)]
}

function parseAsbabAyah(refStr) {
  // e.g. "96:1–5" -> ayah start is 2nd number
  const nums = (String(refStr || "").match(/\d+/g) || []).map(Number)
  return nums[1] || nums[0] || 1
}

function wrapThaiText(text, maxChars) {
  const s = String(text || "").trim()
  if (!s) return []
  const words = s.split(/\s+/)
  const lines = []
  let cur = ""
  for (const w of words) {
    if (!cur) {
      cur = w
    } else if ((cur + " " + w).length <= maxChars) {
      cur += " " + w
    } else {
      lines.push(cur)
      cur = w
    }
  }
  if (cur) lines.push(cur)
  const finalLines = []
  for (const line of lines) {
    if (line.length <= maxChars) {
      finalLines.push(line)
    } else {
      let rest = line
      while (rest.length > maxChars) {
        finalLines.push(rest.slice(0, maxChars))
        rest = rest.slice(maxChars)
      }
      if (rest) finalLines.push(rest)
    }
  }
  return finalLines.slice(0, 2)
}

export default function SurahMindmap({ suraNumber, verses = [], onJumpToAyah }) {
  const [data, setData] = useState(cachedMindmaps)
  const [loading, setLoading] = useState(!cachedMindmaps)
  const [error, setError] = useState(null)
  const [expandedBranches, setExpandedBranches] = useState({})
  const [view, setView] = useState(() =>
    typeof window !== "undefined" && window.innerWidth < 680 ? "detail" : "svg"
  )

  useEffect(() => {
    let active = true
    if (!cachedMindmaps) {
      setLoading(true)
      loadMindmaps()
        .then(d => {
          if (active) {
            setData(d)
            setLoading(false)
          }
        })
        .catch(() => {
          if (active) {
            setError("ไม่สามารถโหลดข้อมูลแผนภาพซูเราะฮ์ได้ในขณะนี้")
            setLoading(false)
          }
        })
    }
    return () => { active = false }
  }, [])

  const surah = useMemo(() => {
    if (!data) return null
    return data[String(suraNumber)] || null
  }, [data, suraNumber])

  const verseByNum = useMemo(() => {
    const map = new Map()
    for (const v of verses || []) {
      map.set(Number(v.aya), v)
    }
    return map
  }, [verses])

  if (loading) {
    return (
      <div style={{ padding: "40px 20px", textAlign: "center", color: "var(--t2)" }}>
        <i className="ti ti-loader-2 spin" style={{ fontSize: 22, color: "var(--teal)", marginBottom: 8, display: "block" }} />
        <span style={{ fontSize: 13 }}>กำลังโหลดแผนภาพโครงสร้างซูเราะฮ์...</span>
      </div>
    )
  }

  if (error || !surah) {
    return (
      <div style={{ padding: "32px 20px", textAlign: "center", color: "var(--t2)", fontSize: 13 }}>
        {error || "ไม่พบแผนภาพสำหรับซูเราะฮ์นี้"}
      </div>
    )
  }

  const branches = surah.b || []
  const surahAsbab = surah.a || []
  const W = 860
  const rowH = 92
  const padY = 20
  const totalH = Math.max(220, branches.length * rowH + padY * 2)
  const rootX = 14
  const rootW = 208
  const rootH = 132
  const rootY = Math.round((totalH - rootH) / 2)
  const nodeX = 292
  const nodeW = 552
  const nodeH = 76
  const rx = rootX + rootW
  const ry = rootY + rootH / 2

  return (
    <div className="qmm-wrap">
      {/* Header & 2-Tab Switcher (SVG Overview | 3-Level Detailed Mindmap) */}
      <div className="qmm-head">
        <div>
          <h3 className="qmm-title">แผนภาพโครงสร้างซูเราะฮ์ {surah.n}</h3>
          <div className="qmm-sub">
            ยุค{surah.era} · ลำดับประทานที่ {surah.rank} · {surah.ayahs} อายะฮ์ · {branches.length} กิ่งหลัก
          </div>
        </div>

        <div className="qmm-seg" role="tablist" aria-label="รูปแบบแผนภาพ">
          <button
            type="button"
            role="tab"
            aria-selected={view === "svg"}
            className={view === "svg" ? "active" : ""}
            onClick={() => setView("svg")}
          >
            <i className="ti ti-sitemap" /> ภาพรวม (SVG)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "detail"}
            className={view === "detail" ? "active" : ""}
            onClick={() => setView("detail")}
          >
            <i className="ti ti-list-tree" /> แบบละเอียด (3 ระดับ)
          </button>
        </div>
      </div>

      {/* Level 1: Central Theme Hub */}
      {surah.hub && (
        <div className="qmm-hub">
          <span className="qmm-hub-label">ระดับ 1 · แกนกลางซูเราะฮ์</span>
          <p>{surah.hub}</p>
        </div>
      )}

      {/* VIEW 1: ARCHITECTURAL SVG MINDMAP */}
      {view === "svg" && (
        <div className="qmm-svg-scroll">
          <svg
            viewBox={`0 0 ${W} ${totalH}`}
            xmlns="http://www.w3.org/2000/svg"
            role="img"
            aria-label={`แผนภาพโครงสร้างซูเราะฮ์ ${surah.n}`}
            className="qmm-svg"
          >
            <rect width={W} height={totalH} rx="14" className="qmm-svg-bg" />

            {branches.map((_, idx) => {
              const ny = padY + idx * rowH + (rowH - nodeH) / 2
              const midY = ny + nodeH / 2
              const cx1 = rx + 40
              const cx2 = nodeX - 36
              return (
                <g key={`path-${idx}`}>
                  <path
                    d={`M ${rx} ${ry} C ${cx1} ${ry}, ${cx2} ${midY}, ${nodeX} ${midY}`}
                    fill="none"
                    className="qmm-svg-line"
                    strokeWidth="1.5"
                  />
                  <circle cx={nodeX} cy={midY} r="3.5" className="qmm-svg-dot" />
                </g>
              )
            })}

            <g transform={`translate(${rootX}, ${rootY})`}>
              <rect width={rootW} height={rootH} rx="12" className="qmm-svg-root" />
              <text x={rootW / 2} y="46" textAnchor="middle" fontSize="28" className="qmm-svg-root-ar">
                {surah.ar}
              </text>
              <text x={rootW / 2} y="74" textAnchor="middle" fontSize="14" fontWeight="600" className="qmm-svg-root-title">
                {suraNumber}. {surah.n}
              </text>
              <text x={rootW / 2} y="96" textAnchor="middle" fontSize="11" className="qmm-svg-root-meta">
                ยุค{surah.era} · ลำดับ {surah.rank}
              </text>
              <text x={rootW / 2} y="114" textAnchor="middle" fontSize="10.5" className="qmm-svg-root-meta">
                {surah.ayahs} อายะฮ์ · {branches.length} กิ่งหลัก
              </text>
            </g>

            {branches.map(([range, title, summary], idx) => {
              const ny = padY + idx * rowH + (rowH - nodeH) / 2
              const titleLines = wrapThaiText(title, 54)
              const sumLines = wrapThaiText(summary, 74)
              const [firstAyah] = parseAyahRange(range)
              return (
                <g
                  key={`node-${idx}`}
                  transform={`translate(${nodeX}, ${ny})`}
                  className="qmm-svg-node-group"
                  onClick={() => onJumpToAyah && onJumpToAyah(firstAyah)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      if (onJumpToAyah) onJumpToAyah(firstAyah)
                    }
                  }}
                >
                  <title>คลิกเพื่ออ่านตั้งแต่ {range}</title>
                  <rect width={nodeW} height={nodeH} rx="10" className="qmm-svg-node" />
                  <text x="16" y="23" fontSize="11" fontWeight="600" className="qmm-svg-range">
                    {range}
                  </text>
                  <text x="106" y="23" fontSize="12.5" fontWeight="600" className="qmm-svg-ntitle">
                    {titleLines[0] || ""}
                  </text>
                  <text x="16" y="45" fontSize="11.2" className="qmm-svg-nsum">
                    {sumLines[0] || ""}
                  </text>
                  {sumLines[1] && (
                    <text x="16" y="61" fontSize="11.2" className="qmm-svg-nsum">
                      {sumLines[1]}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
        </div>
      )}

      {/* VIEW 2: 3-LEVEL DETAILED MINDMAP (Hub → Branch → Clickable Ayah Landmarks & Asbab) */}
      {view === "detail" && (
        <div className="qmm-tree">
          {branches.map(([range, title, summary, refLabel, refUrl], idx) => {
            const [lo, hi] = parseAyahRange(range)
            const spanLen = Math.max(1, hi - lo + 1)
            const isExpanded = !!expandedBranches[`${suraNumber}-${idx}`]
            const step = isExpanded || spanLen <= 8 ? 1 : Math.ceil(spanLen / 6)

            // Build Level-3 Ayah Landmarks from our official loaded verses
            const subAyahs = []
            for (let a = lo; a <= hi; a += step) {
              const vObj = verseByNum.get(a)
              if (vObj) {
                const text = String(vObj.translation || "").trim()
                subAyahs.push({
                  aya: a,
                  snippet: text.length > 135 ? `${text.slice(0, 135)}…` : text,
                })
              }
            }

            // Matching Asbab al-Nuzul tags in this branch range
            const matchingAsbab = surahAsbab.filter(a => {
              const aNum = parseAsbabAyah(a[0])
              return aNum >= lo && aNum <= hi
            })

            return (
              <div key={idx} className="qmm-branch">
                {/* Level 2: Branch Header */}
                <div className="qmm-branch-head">
                  <span className="qmm-branch-range">{range}</span>
                  <h4>{title}</h4>
                </div>
                {summary && <p className="qmm-branch-sum">{summary}</p>}

                {/* Authentic Asbab al-Nuzul Tags */}
                {matchingAsbab.length > 0 && (
                  <div className="qmm-asbab-list">
                    {matchingAsbab.map(([ref, aTitle, aSource, aUrl], aIdx) => (
                      <div key={aIdx} className="qmm-asbab-tag">
                        <i className="ti ti-history" style={{ fontSize: 13, color: "var(--quran-teal)" }} />
                        <span>
                          <strong>อัซบาบ {ref}:</strong> {aTitle}
                        </span>
                        {aUrl && /^https?:\/\//.test(aUrl) && (
                          <a href={aUrl} target="_blank" rel="noreferrer" title={aSource || "ตรวจสอบบน Shamela"}>
                            ({aSource || "Shamela"} <i className="ti ti-external-link" style={{ fontSize: 11 }} />)
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Level 3: Clickable Ayah Landmarks (Official Translation) */}
                {subAyahs.length > 0 && (
                  <div className="qmm-sub-box">
                    {subAyahs.map(row => (
                      <button
                        key={row.aya}
                        type="button"
                        className="qmm-ayah-row"
                        onClick={() => onJumpToAyah && onJumpToAyah(row.aya)}
                        title={`คลิกเพื่ออ่านอายะฮ์ที่ ${suraNumber}:${row.aya}`}
                      >
                        <span className="qmm-ayah-num">{suraNumber}:{row.aya}</span>
                        <span className="qmm-ayah-text">{row.snippet}</span>
                        <i className="ti ti-chevron-right qmm-ayah-go" />
                      </button>
                    ))}
                    {spanLen > 8 && (
                      <button
                        type="button"
                        className="qmm-expand-btn"
                        onClick={() =>
                          setExpandedBranches(prev => ({
                            ...prev,
                            [`${suraNumber}-${idx}`]: !prev[`${suraNumber}-${idx}`],
                          }))
                        }
                      >
                        {isExpanded
                          ? "ย่อรายการอายะฮ์"
                          : `แสดงครบทุกอายะฮ์ในช่วงนี้ (${spanLen} อายะฮ์)`}
                      </button>
                    )}
                  </div>
                )}

                <div className="qmm-branch-foot">
                  {onJumpToAyah && (
                    <button
                      type="button"
                      className="qmm-jump-btn"
                      onClick={() => onJumpToAyah(lo)}
                    >
                      <i className="ti ti-book-2" /> อ่านอายะฮ์ช่วงนี้
                    </button>
                  )}
                  {refUrl && /^https?:\/\//.test(refUrl) && (
                    <a href={refUrl} target="_blank" rel="noreferrer" className="qmm-ref-link">
                      <span>{refLabel || "อ้างอิง Shamela"}</span>
                      <i className="ti ti-external-link" style={{ fontSize: 12 }} />
                    </a>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <p className="qmm-disclaimer">
        <i className="ti ti-info-circle" /> แผนภาพโครงสร้างช่วยมองภาพรวมซูเราะฮ์ (ข้อความระดับ 3 ดึงจากคำแปลอัลกุรอานมาตรฐานในเว็บโดยตรง แตะแต่ละอายะฮ์เพื่ออ่านเต็มบทได้ทันที)
      </p>
    </div>
  )
}
