import { useId, useState } from "react"
import { buildPageRange, clampPage } from "../utils/pagination.js"

export default function PaginationBar({ currentPage, totalPages, onPageChange, scrollTop = true }) {
  const [jumpValue, setJumpValue] = useState("")
  const jumpInputId = useId()

  if (!totalPages || totalPages <= 1) return null

  const range = buildPageRange(currentPage, totalPages)
  const showJump = totalPages > 5

  const go = (page) => {
    const target = clampPage(page, totalPages)
    if (target === currentPage) return
    onPageChange(target)
    if (scrollTop) window.scrollTo(0, 0)
  }

  const handleJump = (e) => {
    e.preventDefault()
    const num = parseInt(String(jumpValue).trim(), 10)
    if (!Number.isFinite(num) || num < 1) return
    go(num)
    setJumpValue("")
  }

  return (
    <nav className="pagination-container" aria-label="เปลี่ยนหน้ารายการ">
      <div className="pagination-row">
        <button
          type="button"
          className={`pagination-btn ${currentPage === 1 ? "disabled" : ""}`}
          disabled={currentPage === 1}
          onClick={() => go(Math.max(1, currentPage - 1))}
        >
          ก่อนหน้า
        </button>
        {range.map((p, idx) => {
          const prev = range[idx - 1]
          const showGap = prev && p - prev > 1
          return (
            <span key={p} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              {showGap && <span className="pagination-ellipsis" aria-hidden>…</span>}
              <button
                type="button"
                aria-label={`หน้า ${p}`}
                aria-current={currentPage === p ? "page" : undefined}
                className={`pagination-btn pagination-num ${currentPage === p ? "active" : ""}`}
                onClick={() => go(p)}
              >
                {p}
              </button>
            </span>
          )
        })}
        <button
          type="button"
          className={`pagination-btn ${currentPage === totalPages ? "disabled" : ""}`}
          disabled={currentPage === totalPages}
          onClick={() => go(Math.min(totalPages, currentPage + 1))}
        >
          ถัดไป
        </button>
      </div>

      {showJump && (
        <form className="pagination-jump" onSubmit={handleJump} aria-label="กระโดดไปยังหน้าที่ต้องการ">
          <label className="pagination-jump-label" htmlFor={jumpInputId}>
            ไปหน้า
          </label>
          <input
            id={jumpInputId}
            type="number"
            inputMode="numeric"
            min={1}
            max={totalPages}
            value={jumpValue}
            onChange={(e) => setJumpValue(e.target.value)}
            placeholder={String(currentPage)}
            className="pagination-jump-input"
            aria-label={`พิมพ์เลขหน้า 1 ถึง ${totalPages}`}
          />
          <span className="pagination-jump-total">/ {totalPages}</span>
          <button
            type="submit"
            className="pagination-jump-btn"
            disabled={!jumpValue.trim()}
          >
            ไป
          </button>
        </form>
      )}
    </nav>
  )
}
