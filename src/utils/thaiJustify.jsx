import { Fragment } from "react"

const THAI_CHAR_RE = /[\u0E00-\u0E7F]/

let cachedSegmenter = null
function getThaiSegmenter() {
  if (cachedSegmenter !== null) return cachedSegmenter
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    try {
      cachedSegmenter = new Intl.Segmenter("th", { granularity: "word" })
      return cachedSegmenter
    } catch {
      cachedSegmenter = false
      return false
    }
  }
  cachedSegmenter = false
  return false
}

/**
 * Splits a Thai text string into word segments using Intl.Segmenter('th')
 * and inserts invisible elastic word-boundary spaces (<span class="th-ws"> </span>)
 * between consecutive Thai words — replicating Microsoft Word's "Thai Distributed" (กระจายแบบไทย)
 * while keeping the trailing words glued together so no single word orphans on the last line.
 */
export function segmentThaiWords(text = "") {
  const s = String(text || "")
  if (!s || !THAI_CHAR_RE.test(s)) return [s]
  const seg = getThaiSegmenter()
  if (!seg) return [s]

  const parts = []
  for (const item of seg.segment(s)) {
    parts.push({ text: item.segment, isWord: Boolean(item.isWordLike) })
  }
  return parts
}

/**
 * Returns React nodes with elastic Thai word-boundary markers for true Thai Distributed justification.
 */
export function renderThaiDistributed(text = "", keyPrefix = "th") {
  const s = String(text || "")
  if (!s || !THAI_CHAR_RE.test(s)) return s

  const parts = segmentThaiWords(s)
  if (!Array.isArray(parts) || typeof parts[0] === "string") return s

  // Find index of the last Thai word so we don't split the very end (prevents orphan trailing word)
  let lastWordIdx = parts.length - 1
  while (lastWordIdx >= 0 && !parts[lastWordIdx].isWord) lastWordIdx--
  const protectFrom = Math.max(0, lastWordIdx - 1)

  const out = []
  let buf = ""

  for (let i = 0; i < parts.length; i++) {
    const cur = parts[i]
    buf += cur.text

    const next = parts[i + 1]
    const shouldInsertBreak =
      next &&
      i < protectFrom &&
      cur.isWord &&
      next.isWord &&
      THAI_CHAR_RE.test(cur.text) &&
      THAI_CHAR_RE.test(next.text)

    if (shouldInsertBreak) {
      out.push(
        <Fragment key={`${keyPrefix}-${i}`}>
          {buf}
          <span className="th-ws" aria-hidden="true"> </span>
        </Fragment>
      )
      buf = ""
    }
  }

  if (buf) {
    out.push(<Fragment key={`${keyPrefix}-end`}>{buf}</Fragment>)
  }

  return out
}

/**
 * Applies Thai Distributed word-boundary spans to sanitized HTML (for ArticleDetail.jsx).
 * Only processes text inside <p>, <li>, <blockquote>; skips headings, code, and RTL Arabic blocks.
 */
export function applyThaiDistributedToHtml(html = "") {
  if (!html || typeof window === "undefined" || typeof window.DOMParser === "undefined") return html
  if (!THAI_CHAR_RE.test(html)) return html
  const seg = getThaiSegmenter()
  if (!seg) return html

  try {
    const doc = new window.DOMParser().parseFromString(`<div id="__th_root__">${html}</div>`, "text/html")
    const root = doc.getElementById("__th_root__")
    if (!root) return html

    const blocks = root.querySelectorAll("p, li, blockquote")
    const showText = window.NodeFilter ? window.NodeFilter.SHOW_TEXT : 4
    for (const block of blocks) {
      if (block.closest("h1, h2, h3, h4, h5, h6, pre, code, [dir='rtl'], .ql-align-center, .ql-align-right")) {
        continue
      }
      const walker = doc.createTreeWalker(block, showText)
      const textNodes = []
      let node
      while ((node = walker.nextNode())) {
        if (
          node.nodeValue &&
          THAI_CHAR_RE.test(node.nodeValue) &&
          !node.parentElement?.closest("code, pre, script, style, .th-ws, [dir='rtl']")
        ) {
          textNodes.push(node)
        }
      }

      for (let tIdx = 0; tIdx < textNodes.length; tIdx++) {
        const textNode = textNodes[tIdx]
        const raw = textNode.nodeValue || ""
        const parts = segmentThaiWords(raw)
        if (!Array.isArray(parts) || typeof parts[0] === "string" || parts.length <= 1) continue

        const isLastTextNode = tIdx === textNodes.length - 1
        let lastWordIdx = parts.length - 1
        while (lastWordIdx >= 0 && !parts[lastWordIdx].isWord) lastWordIdx--
        const protectFrom = isLastTextNode ? Math.max(0, lastWordIdx - 1) : parts.length

        const frag = doc.createDocumentFragment()
        let buf = ""
        let inserted = false

        for (let i = 0; i < parts.length; i++) {
          const cur = parts[i]
          buf += cur.text
          const next = parts[i + 1]
          const shouldInsert =
            next &&
            i < protectFrom &&
            cur.isWord &&
            next.isWord &&
            THAI_CHAR_RE.test(cur.text) &&
            THAI_CHAR_RE.test(next.text)

          if (shouldInsert) {
            frag.appendChild(doc.createTextNode(buf))
            const sp = doc.createElement("span")
            sp.className = "th-ws"
            sp.setAttribute("aria-hidden", "true")
            sp.textContent = " "
            frag.appendChild(sp)
            buf = ""
            inserted = true
          }
        }

        if (inserted) {
          if (buf) frag.appendChild(doc.createTextNode(buf))
          textNode.parentNode?.replaceChild(frag, textNode)
        }
      }
    }

    return root.innerHTML
  } catch {
    return html
  }
}
