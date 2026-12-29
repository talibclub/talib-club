import { TRANSLATION_SOURCES, TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../src/data/translationSources.js"

const OPENAI_URL = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1/chat/completions"
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"

export function decodeEntities(value = "") {
  return String(value || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;/g, "“")
    .replace(/&rdquo;/g, "”")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&hellip;/g, "...")
    .replace(/&nbsp;/g, " ")
}

export function cleanText(value = "") {
  return decodeEntities(
    String(value || "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  )
}

export function isPermittedSourceUrl(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "").toLowerCase()
    return TRANSLATION_SOURCES.some((s) => host === s.domain || host.endsWith("." + s.domain))
  } catch {
    return false
  }
}

async function fetchWithTimeout(url, timeoutMs = 10000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      headers: { "user-agent": USER_AGENT, accept: "text/html,application/json;q=0.9,*/*;q=0.8" },
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
  }
}

function extractLinks(html, baseUrl) {
  const links = []
  const regex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  let match
  while ((match = regex.exec(html))) {
    const title = cleanText(match[2])
    if (!title || title.length < 8) continue
    try {
      const url = new URL(decodeEntities(match[1]), baseUrl).href.split("#")[0]
      links.push({ title, url })
    } catch {
      // ignore malformed URL
    }
  }
  return links
}

function isHostMatch(url, domain) {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "").toLowerCase()
    return host === domain || host.endsWith("." + domain)
  } catch {
    return false
  }
}

function isSourceArticleUrl(source, url) {
  try {
    const parsed = new URL(url)
    if (!isHostMatch(url, source.domain)) return false
    if (source.engine === "abuiyaad") {
      return /^\/[a-z]\//.test(parsed.pathname)
    }
    if (source.engine === "cfm_network") {
      return /\/articles\/[a-z0-9_-]+\.cfm$/i.test(parsed.pathname)
    }
    if (source.engine === "spubs") {
      return /\/sps\/sp\.cfm/i.test(parsed.pathname) && parsed.searchParams.has("articleID")
    }
    if (source.engine === "generic_html") {
      return /\.(html?|php|cfm)$/i.test(parsed.pathname) && parsed.pathname.length > 6 && !/index\./i.test(parsed.pathname)
    }
    return false
  } catch {
    return false
  }
}

function canonicalSourceUrl(source, url) {
  const parsed = new URL(url)
  parsed.hash = ""
  if (source.engine === "spubs") {
    const articleID = parsed.searchParams.get("articleID")
    const subsecID = parsed.searchParams.get("subsecID")
    parsed.search = ""
    if (subsecID) parsed.searchParams.set("subsecID", subsecID)
    if (articleID) parsed.searchParams.set("articleID", articleID)
    parsed.searchParams.set("articlePages", "1")
    return parsed.href
  }
  parsed.search = ""
  if (source.engine === "abuiyaad") {
    parsed.hostname = "abuiyaad.com"
  }
  return parsed.href
}

// --- 1. Multi-source scraper ---

async function fetchSitemapUrls(domain, entryUrl) {
  const urls = new Set()
  const origin = new URL(entryUrl).origin
  const candidates = [
    `${origin}/sitemap_index.xml`,
    `${origin}/sitemap.xml`,
    `${origin}/wp-sitemap.xml`,
  ]
  const visitedSitemaps = new Set()
  const queue = [...candidates]

  while (queue.length && visitedSitemaps.size < 40) {
    const smUrl = queue.shift()
    if (visitedSitemaps.has(smUrl)) continue
    visitedSitemaps.add(smUrl)
    let res
    try {
      res = await fetchWithTimeout(smUrl, 9000)
    } catch {
      continue
    }
    if (!res.ok) continue
    const xml = await res.text()
    if (!xml.includes("<loc>")) continue

    const locRegex = /<loc>\s*([^<\s]+)\s*<\/loc>/gi
    let m
    while ((m = locRegex.exec(xml))) {
      const loc = decodeEntities(m[1]).trim()
      if (!loc) continue
      if (/\.xml(\?.*)?$/i.test(loc) && /sitemap/i.test(loc)) {
        if (/taxonom|users|author|tdb_templates|product|category|post_tag/i.test(loc)) continue
        if (!visitedSitemaps.has(loc) && !queue.includes(loc)) queue.push(loc)
      } else if (isHostMatch(loc, domain)) {
        urls.add(loc.split("#")[0])
      }
    }
  }
  return [...urls]
}

async function scrapeWordPress(source, maxPages = 500) {
  const articles = new Map()
  let scannedPages = 0
  const origin = new URL(source.entryUrl).origin

  for (const endpoint of ["posts", "pages"]) {
    let totalPages = 1
    for (let page = 1; page <= Math.min(maxPages, totalPages); page++) {
      const apiUrl = `${origin}/wp-json/wp/v2/${endpoint}?per_page=100&page=${page}&_fields=id,link,title,date`
      let res
      try {
        res = await fetchWithTimeout(apiUrl, 12000)
      } catch {
        break
      }
      if (!res.ok) break
      scannedPages++
      const headerTotal = Number(res.headers.get("x-wp-totalpages") || "1")
      if (headerTotal > 0) totalPages = headerTotal

      const posts = await res.json()
      if (!Array.isArray(posts) || posts.length === 0) break

      for (const post of posts) {
        const link = String(post.link || "").split("#")[0]
        const title = cleanText(post.title?.rendered || "")
        if (!link || !title) continue
        if (endpoint === "pages" && /^(home|about|contact|privacy|search|cart|checkout|my account|shop)$/i.test(title)) continue
        articles.set(link, {
          title,
          url: link,
          source: source.domain,
          sourceId: source.id,
          category: source.defaultCategory,
          publishedDate: String(post.date || "").slice(0, 10),
        })
      }
    }
  }

  // Sitemap cross-check & fallback (catches anything hidden from REST API or 403-protected WP sites)
  const smUrls = await fetchSitemapUrls(source.domain, source.entryUrl)
  for (const u of smUrls) {
    if (articles.has(u)) continue
    const pathPart = new URL(u).pathname
    if (pathPart === "/" || /^\/(category|tag|author|page|product|cart|checkout|shop|wp-content)\//i.test(pathPart)) continue
    const slugTitle = decodeURIComponent(pathPart.replace(/^\/|\/$/g, "").split("/").pop() || "")
      .replace(/[-_]+/g, " ")
      .trim()
    if (slugTitle.length < 4) continue
    articles.set(u, {
      title: slugTitle.charAt(0).toUpperCase() + slugTitle.slice(1),
      url: u,
      source: source.domain,
      sourceId: source.id,
      category: source.defaultCategory,
    })
  }

  return {
    source: source.entryUrl,
    sourceId: source.id,
    scannedPages,
    sitemapUrls: smUrls.length,
    count: articles.size,
    articles: [...articles.values()].sort((a, b) => a.title.localeCompare(b.title)),
  }
}

async function scrapeWordPressCom(source, maxPages = 500) {
  const articles = new Map()
  let scannedPages = 0

  for (const type of ["post", "page"]) {
    let pageHandle = null
    for (let page = 1; page <= maxPages; page++) {
      const apiUrl = `https://public-api.wordpress.com/rest/v1.1/sites/${encodeURIComponent(source.domain)}/posts/?type=${type}&number=100&fields=ID,URL,title,date${pageHandle ? `&page_handle=${encodeURIComponent(pageHandle)}` : ""}`
      let res
      try {
        res = await fetchWithTimeout(apiUrl, 12000)
      } catch {
        break
      }
      if (!res.ok) break
      scannedPages++
      const data = await res.json()
      const posts = Array.isArray(data.posts) ? data.posts : []
      if (posts.length === 0) break

      for (const post of posts) {
        const link = String(post.URL || "").split("#")[0]
        const title = cleanText(post.title || "")
        if (!link || !title) continue
        if (type === "page" && /^(home|about|contact|privacy|search)$/i.test(title)) continue
        articles.set(link, {
          title,
          url: link,
          source: source.domain,
          sourceId: source.id,
          category: source.defaultCategory,
          publishedDate: String(post.date || "").slice(0, 10),
        })
      }
      pageHandle = data.meta?.next_page || null
      if (!pageHandle) break
    }
  }

  return {
    source: source.entryUrl,
    sourceId: source.id,
    scannedPages,
    count: articles.size,
    articles: [...articles.values()].sort((a, b) => a.title.localeCompare(b.title)),
  }
}

async function scrapeHtmlSite(source, maxPages = 400) {
  const origin = new URL(source.entryUrl).origin
  const queue = [source.entryUrl]
  if (origin + "/" !== source.entryUrl) queue.push(origin + "/")
  const seenPages = new Set()
  const articles = new Map()

  // Seed with any sitemap URLs first
  const smUrls = await fetchSitemapUrls(source.domain, source.entryUrl)
  for (const u of smUrls) {
    if (isSourceArticleUrl(source, u)) {
      const cleanUrl = canonicalSourceUrl(source, u)
      const slugTitle = decodeURIComponent(new URL(cleanUrl).pathname.split("/").pop() || "")
        .replace(/\.cfm$/i, "").replace(/^[a-z0-9]{4,6}-/i, "").replace(/[-_]+/g, " ").trim()
      if (!articles.has(cleanUrl)) {
        articles.set(cleanUrl, {
          title: slugTitle || cleanUrl,
          url: cleanUrl,
          source: source.domain,
          sourceId: source.id,
          category: source.defaultCategory,
        })
      }
    } else if (!queue.includes(u)) {
      queue.push(u)
    }
  }

  while (queue.length && seenPages.size < maxPages) {
    const url = queue.shift()
    if (seenPages.has(url)) continue
    seenPages.add(url)

    let res
    try {
      res = await fetchWithTimeout(url, 9000)
    } catch {
      continue
    }
    if (!res.ok) continue
    const ctype = res.headers.get("content-type") || ""
    if (ctype && !ctype.includes("text/html") && !ctype.includes("application/xhtml")) continue

    const html = await res.text()

    // Content-based Zero-Miss detection: if this visited page itself contains .articleContent, register it!
    if ((source.engine === "abuiyaad" || source.engine === "cfm_network") && /class=["'][^"']*\barticleContent\b/i.test(html)) {
      const cleanUrl = canonicalSourceUrl(source, url)
      const isRootLike = new URL(cleanUrl).pathname === "/" || /index\.cfm$/i.test(cleanUrl)
      if (!isRootLike && !articles.has(cleanUrl)) {
        const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
        const detectedTitle = h1Match ? cleanText(h1Match[1]) : cleanUrl
        if (detectedTitle.length >= 4) {
          articles.set(cleanUrl, {
            title: detectedTitle,
            url: cleanUrl,
            source: source.domain,
            sourceId: source.id,
            category: source.defaultCategory,
          })
        }
      }
    }

    for (const link of extractLinks(html, url)) {
      if (!isHostMatch(link.url, source.domain)) continue
      if (/\.(pdf|jpg|jpeg|png|gif|mp3|mp4|zip|css|js)$/i.test(new URL(link.url).pathname)) continue

      if (isSourceArticleUrl(source, link.url)) {
        const cleanUrl = canonicalSourceUrl(source, link.url)
        const existing = articles.get(cleanUrl)
        if (!existing || existing.title === cleanUrl || existing.title.length < link.title.length) {
          articles.set(cleanUrl, {
            title: link.title,
            url: cleanUrl,
            source: source.domain,
            sourceId: source.id,
            category: source.defaultCategory,
          })
        }
        continue
      }

      const parsed = new URL(link.url)
      let isNavigable = false
      if (source.engine === "abuiyaad") {
        isNavigable = parsed.pathname === "/" ||
          /\/(archive|archives|articles|news|reports|categories|tags|category|page|series|[a-z])\//.test(parsed.pathname) ||
          /page=|start=/i.test(parsed.search)
      } else if (source.engine === "cfm_network") {
        isNavigable = /\/(categories|series|tags|index\.cfm|creed|manhaj|monotheism|kj|md|takfir|sp|articles|archives)/i.test(parsed.pathname) ||
          /startrow=|page=|cat|sec/i.test(parsed.search)
      } else if (source.engine === "spubs") {
        isNavigable = /\/sps\/sp\.cfm/i.test(parsed.pathname) &&
          (parsed.searchParams.has("secID") || parsed.searchParams.has("subsecID")) &&
          !parsed.searchParams.has("articleID")
      } else if (source.engine === "generic_html") {
        isNavigable = !/\.(pdf|doc|docx)$/i.test(parsed.pathname)
      }

      if (isNavigable && !seenPages.has(link.url) && !queue.includes(link.url)) {
        queue.push(link.url)
      }
    }
  }

  return {
    source: source.entryUrl,
    sourceId: source.id,
    scannedPages: seenPages.size,
    sitemapUrls: smUrls.length,
    count: articles.size,
    articles: [...articles.values()].sort((a, b) => a.title.localeCompare(b.title)),
  }
}

export async function scrapeSource(sourceId = "abuiyaad", maxPages = 60) {
  const source = TRANSLATION_SOURCE_MAP[sourceId] || TRANSLATION_SOURCE_MAP.abuiyaad
  if (source.engine === "wordpress") {
    return scrapeWordPress(source, maxPages)
  }
  if (source.engine === "wordpress_com") {
    return scrapeWordPressCom(source, maxPages)
  }
  return scrapeHtmlSite(source, maxPages)
}

// --- 2. Universal HTML content extractor ---

function extractDivByClass(html, className) {
  const openRegex = new RegExp(`<div\\b[^>]*class=["'][^"']*\\b${className}\\b[^"']*["'][^>]*>`, "i")
  const m = openRegex.exec(html)
  if (!m) return ""
  const start = m.index
  const sub = html.slice(start)
  let depth = 1
  const regex = /<\/?div\b/gi
  regex.lastIndex = m[0].length
  let match
  let closingIndex = -1
  while ((match = regex.exec(sub))) {
    if (match[0].toLowerCase() === "<div") depth++
    else depth--
    if (depth === 0) {
      closingIndex = match.index
      break
    }
  }
  return closingIndex === -1 ? sub : sub.slice(0, closingIndex + 6)
}

function repairParagraphs(html) {
  const tokens = html.split(/(<\/?[a-zA-Z0-9]+(?:\s+[^>]*)?>)/g)
  const result = []
  let pOpen = false

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (i % 2 === 1) {
      const isStartTag = token.startsWith("<") && !token.startsWith("</") && !token.endsWith("/>")
      const isEndTag = token.startsWith("</")
      const tagName = token.replace(/[<>/]/g, "").split(/\s+/)[0].toLowerCase()

      if (isStartTag) {
        if (tagName === "p") {
          if (pOpen) result.push("</p>")
          pOpen = true
          result.push("<p>")
        } else if (["div", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "hr", "br", "imgblock", "footnote"].includes(tagName)) {
          if (pOpen) {
            result.push("</p>")
            pOpen = false
          }
          result.push(token)
        } else {
          result.push(token)
        }
      } else if (isEndTag) {
        if (tagName === "p") {
          if (pOpen) {
            result.push("</p>")
            pOpen = false
          }
        } else if (["div", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li"].includes(tagName)) {
          if (pOpen) {
            result.push("</p>")
            pOpen = false
          }
          result.push(token)
        } else {
          result.push(token)
        }
      } else {
        result.push(token)
      }
    } else {
      result.push(token)
    }
  }
  if (pOpen) result.push("</p>")
  return result.join("")
}

function extractAudioUrls(rawHtml, baseUrl) {
  const urls = new Set()
  const audioBlockRegex = /<audio\b[^>]*>[\s\S]*?<\/audio>/gi
  let m
  while ((m = audioBlockRegex.exec(rawHtml))) {
    const block = m[0]
    const srcRegex = /\bsrc=["']([^"']+)["']/gi
    let sm
    while ((sm = srcRegex.exec(block))) {
      try {
        const abs = new URL(decodeEntities(sm[1]), baseUrl).href
        if (/^https?:\/\//i.test(abs)) urls.add(abs)
      } catch {
        // ignore invalid audio src
      }
    }
  }
  // Also catch direct links to .mp3 / .m4a audio files inside article content
  const mp3LinkRegex = /<a\b[^>]*href=["']([^"']+\.(?:mp3|m4a|ogg))(?:\?[^"']*)?["']/gi
  while ((m = mp3LinkRegex.exec(rawHtml))) {
    try {
      const abs = new URL(decodeEntities(m[1]), baseUrl).href
      if (/^https?:\/\//i.test(abs)) urls.add(abs)
    } catch {
      // ignore
    }
  }
  return [...urls]
}

function extractPdfLinks(rawHtml, baseUrl) {
  const map = new Map()
  const aRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  let m
  while ((m = aRegex.exec(rawHtml))) {
    const rawHref = decodeEntities(m[1]).trim()
    const linkText = cleanText(m[2])
    const isPdf = /\.pdf(\?|$)/i.test(rawHref) || (/\/d\/[a-z0-9_-]+$/i.test(rawHref) && /pdf|view file|download/i.test(linkText))
    if (!isPdf) continue
    try {
      const abs = new URL(rawHref, baseUrl).href
      if (!/^https?:\/\//i.test(abs)) continue
      const existing = map.get(abs)
      const label = (linkText && !/^view pdf file$/i.test(linkText)) ? linkText : (existing || "เปิดไฟล์ PDF ต้นฉบับ")
      map.set(abs, label)
    } catch {
      // ignore invalid URL
    }
  }
  return [...map.entries()].map(([url, title]) => ({ url, title }))
}

function isDecorativeImgUrl(url = "") {
  return /(divider|spacer|pixel|gravatar|avatar|pdf-?icon|print-?icon|icon-|button-|facebook|twitter|whatsapp|telegram|share|emoji|smilies)/i.test(url)
}

function extractElementsFromHtml(rawHtml, baseUrl = "") {
  const sanitized = rawHtml
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, "")
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, "")
    // Strip ColdFusion & HTML comments (including stray <!--- or --->)
    .replace(/<!---[\s\S]*?--->/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!---?|---?>/g, "")
    .replace(/<audio\b[^>]*>[\s\S]*?<\/audio>/gi, "")
    .replace(/<video\b[^>]*>[\s\S]*?<\/video>/gi, "")
    // Strip bloated Bootstrap popover attributes on footnote links (even when data-content contains nested <a> tags)
    .replace(/<a\b[^>]*class=["'][^"']*\bref\b[^"']*["'][\s\S]*?title=["']Footnote["'][^>]*>([\s\S]*?)<\/a>/gi, "$1")
    .replace(/<a\b[^>]*class=["'][^"']*\bref\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi, "$1")
    .replace(/["']?\s*title=["']Footnote["']\s*>/gi, "")
    // Convert content <img> tags (quoted or unquoted src) into semantic <imgblock> tags in exact position
    .replace(/<img\b([^>]*)>/gi, (_, attrs) => {
      const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i)
      const rawSrc = srcMatch ? decodeEntities(srcMatch[1] || srcMatch[2] || srcMatch[3] || "").trim() : ""
      if (!rawSrc || rawSrc.startsWith("data:") || isDecorativeImgUrl(rawSrc)) return ""
      let absSrc = rawSrc
      try {
        absSrc = baseUrl ? new URL(rawSrc, baseUrl).href : (rawSrc.startsWith("//") ? "https:" + rawSrc : rawSrc)
      } catch {
        return ""
      }
      if (!/^https?:\/\//i.test(absSrc)) return ""
      const altMatch = attrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
      const alt = altMatch ? cleanText(altMatch[1] || altMatch[2] || "") : ""
      return `\n<imgblock>${absSrc}|||${alt}</imgblock>\n`
    })
    // Convert footnote spans (<span class="refitem">) into semantic <footnote> blocks
    .replace(/<span\b[^>]*class=["'][^"']*\brefitem\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi, "<footnote>$1</footnote>")
    // Preserve Abu Iyaad quote boxes (<div class="quote">...</div>) as semantic <blockquote> blocks
    .replace(/<div\b[^>]*class=["'][^"']*\bquote\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi, (_, inner) => {
      const cleanedInner = inner.replace(/<\/?p\b[^>]*>/gi, "\n").trim()
      return cleanedInner
        .split(/\n+/)
        .map((seg) => seg.trim())
        .filter(Boolean)
        .map((seg) => `<blockquote>${seg}</blockquote>`)
        .join("\n")
    })

  const repaired = repairParagraphs(sanitized)
  const elements = []
  const regex = /<(p|h1|h2|h3|h4|h5|li|blockquote|footnote|imgblock)\b[^>]*>([\s\S]*?)<\/\1>/gi
  let match
  let index = 0
  while ((match = regex.exec(repaired))) {
    const tag = match[1].toLowerCase()
    if (tag === "imgblock") {
      const [src, alt = ""] = String(match[2] || "").split("|||")
      if (src && /^https?:\/\//i.test(src.trim())) {
        elements.push({ id: index++, tag: "img", src: src.trim(), alt: alt.trim(), english: "", thai: "" })
      }
      continue
    }
    const text = cleanText(match[2])
    if (!text || text.length < 4) continue
    if (
      text.includes("View PDF File") ||
      text.includes("View File") ||
      text.includes("Read the full article") ||
      text.includes("Your browser does not support the audio") ||
      text.startsWith("Filed under") ||
      text.startsWith("Posted by") ||
      text.startsWith("Share this:") ||
      text.startsWith("Like Loading") ||
      /^Print\s*\|/i.test(text)
    ) {
      continue
    }
    elements.push({ id: index++, tag, english: text })
  }
  return elements
}

export async function fetchArticleBlocks(url) {
  const source = detectSourceFromUrl(url)

  // Fast path for WordPress.com hosted sites (ahlulhadeeth.wordpress.com, shaykhalbani.wordpress.com)
  if (source.engine === "wordpress_com") {
    try {
      const slug = new URL(url).pathname.replace(/^\/|\/$/g, "").split("/").pop()
      if (slug) {
        const wpRes = await fetchWithTimeout(
          `https://public-api.wordpress.com/rest/v1.1/sites/${encodeURIComponent(source.domain)}/posts/slug:${encodeURIComponent(slug)}?fields=title,content`,
          12000
        )
        if (wpRes.ok) {
          const post = await wpRes.json()
          if (post?.content) {
            const elements = extractElementsFromHtml(post.content)
            if (elements.length > 0) {
              return { title: cleanText(post.title || ""), source, elements }
            }
          }
        }
      }
    } catch {
      // fall through to HTML fetch
    }
  }

  // Fast path for self-hosted WordPress sites (abukhadeejah.com, madeenah.com, thealbaani.site, troid.org)
  if (source.engine === "wordpress") {
    try {
      const origin = new URL(source.entryUrl).origin
      const slug = new URL(url).pathname.replace(/^\/|\/$/g, "").split("/").pop()
      if (slug) {
        const wpRes = await fetchWithTimeout(
          `${origin}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_fields=title,content`,
          12000
        )
        if (wpRes.ok) {
          const arr = await wpRes.json()
          if (Array.isArray(arr) && arr[0]?.content?.rendered) {
            const rawWpHtml = arr[0].content.rendered
            const elements = extractElementsFromHtml(rawWpHtml, url)
            const audioUrls = extractAudioUrls(rawWpHtml, url)
            const pdfLinks = extractPdfLinks(rawWpHtml, url)
            if (elements.length > 0) {
              return {
                title: cleanText(arr[0].title?.rendered || ""),
                source,
                elements,
                audioUrls,
                pdfLinks,
              }
            }
          }
        }
      }
    } catch {
      // fall through to HTML fetch
    }
  }

  const pageResponse = await fetchWithTimeout(url, 12000)
  if (!pageResponse.ok) {
    throw new Error(`Failed to fetch article (${pageResponse.status})`)
  }
  const html = await pageResponse.text()

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const pageTitle = titleMatch ? cleanText(titleMatch[1]) : ""

  let contentHtml =
    extractDivByClass(html, "articleContent") ||
    extractDivByClass(html, "entry-content") ||
    extractDivByClass(html, "post-content") ||
    extractDivByClass(html, "articleText")

  if (!contentHtml) {
    const articleTag = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)
    if (articleTag) contentHtml = articleTag[1]
  }

  // SPUBS ColdFusion fallback (shariah.ws, aqidah.com, tawhidfirst.com, manhaj.com, spubs.com, islamagainstextremism.com, etc.)
  if (!contentHtml) {
    // Pattern 1: Content starts right after the AddThis toolbar (either </table> or </div></div>)
    const addThisIdx = html.search(/<!--\s*AddThis Button END\s*-->/i)
    if (addThisIdx !== -1) {
      const afterAddThis = html.slice(addThisIdx)
      const toolbarEndMatch = afterAddThis.match(/<!--\s*AddThis Button END\s*-->[\s\S]{0,200}?(?:<\/table>|<\/div>\s*<\/div>)/i)
      if (toolbarEndMatch) {
        let slice = afterAddThis.slice(toolbarEndMatch.index + toolbarEndMatch[0].length)
        const stopIdx = slice.search(
          /(?:<span[^>]*class=["']smallHeadline["'][^>]*>\s*Link to this article|<!--\s*End\s+(?:Article|Content)|<div[^>]*class=["'][^"']*(?:related|footer|comments|pageleafbox)[^"']*["']|Related\s+Articles\s*:|<\/body>)/i
        )
        if (stopIdx !== -1) slice = slice.slice(0, stopIdx)
        if (cleanText(slice).length > 80) contentHtml = slice
      }
    }
    // Pattern 2: Fallback to richest <td> content cell (allowing inner layout tables only if no clean cell found)
    if (!contentHtml) {
      const tdRegex = /<td\b[^>]*>([\s\S]*?)<\/td>/gi
      let best = ""
      let bestLen = 0
      let m
      while ((m = tdRegex.exec(html))) {
        const candidate = m[1]
        if (/<table\b/i.test(candidate)) continue
        const len = cleanText(candidate).length
        if (len > bestLen) {
          bestLen = len
          best = candidate
        }
      }
      if (bestLen > 200) contentHtml = best
    }
  }

  if (!contentHtml) {
    throw new Error("Could not locate main article content on page")
  }

  const elements = extractElementsFromHtml(contentHtml, url)
  const audioUrls = extractAudioUrls(contentHtml, url)
  const pdfLinks = extractPdfLinks(contentHtml, url)
  if (elements.length === 0) {
    throw new Error("No translatable text blocks found inside article")
  }

  return { title: pageTitle, source, elements, audioUrls, pdfLinks }
}

// --- 3. Academic Salafi English -> Thai AI Translator (with chunking!) ---

function buildTranslationPrompt(elements, articleTitle = "") {
  return `You are an expert English-to-Thai academic translator specializing in Islamic studies according to the understanding of the Salaf (Ahlus-Sunnah wal-Jama'ah), translating works from Abu Iyaad, Abu Khadeejah, and Salafi Publications.

Translate the article title (if provided) and every English block into clear, natural, scholarly Thai.

Mandatory Islamic Terminology Glossary (use these exact Thai spellings consistently):
- Allah -> อัลลอฮ์
- Messenger / Prophet -> ท่านเราะซูล / ท่านนบี ﷺ
- Sahabah / Companions -> บรรดาเศาะหาบะฮ์
- Salaf / Salaf us-Salih -> สะลัฟ / สะละฟุศศอลิหฺ
- Aqeedah -> อะกีดะฮ์
- Tawhid / Tawheed -> เตาฮีด
- Manhaj -> มันฮัจญ์
- Sunnah -> ซุนนะฮ์
- Bid'ah / Innovation -> บิดอะฮ์
- Shirk -> ชิริก
- Kufr -> กุฟรฺ
- Nifaq -> นิฟาก
- Jahiliyyah -> ญาฮิลียะฮ์
- Tafsir -> ตัฟซีร
- Hadith -> หะดีษ
- Sahih -> ศอเฮียะฮ์
- Shaykh / Imam -> ชัยค์ / อิมาม
- Ash'ari / Ash'aris -> อัชอะรี / กลุ่มอัชอะรียะฮ์
- Khawarij / Kharijites -> คอวาริจญ์
- Ikhwan al-Muslimin -> อิควานุลมุสลิมีน
- Qadariyyah / Jahmiyyah / Mu'tazilah -> กอดะรียะฮ์ / ญะฮ์มียะฮ์ / มุอ์ตะซิละฮ์

Rules:
1. Translate EVERY block in order, keeping the exact same array length and "id" and "tag" values.
2. Preserve Arabic verses/phrases verbatim if present, followed by accurate Thai translation.
3. Do not omit, summarize, or add commentary outside the translation.
4. Return strictly valid JSON: { "thaiTitle": string, "translations": [{ "id": number, "tag": string, "english": string, "thai": string }] }.

${articleTitle ? `Article English Title: ${articleTitle}\n` : ""}Article blocks:
${JSON.stringify(elements, null, 2)}`
}

async function callOpenAI(prompt, apiKey) {
  const response = await fetch(OPENAI_URL, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "You translate Islamic academic articles from English into scholarly Thai. Return strictly valid JSON." },
        { role: "user", content: prompt },
      ],
      temperature: 0.1,
    }),
  })
  if (!response.ok) throw new Error(`OpenAI error: ${response.status} - ${await response.text()}`)
  const data = await response.json()
  return JSON.parse(data.choices?.[0]?.message?.content?.trim() || "{}")
}

async function callAnthropic(prompt, apiKey) {
  const response = await fetch(ANTHROPIC_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-3-5-haiku-20241022",
      max_tokens: 8000,
      temperature: 0.1,
      messages: [{ role: "user", content: `${prompt}\n\nReturn ONLY a valid JSON object with no markdown fences.` }],
    }),
  })
  if (!response.ok) throw new Error(`Anthropic error: ${response.status} - ${await response.text()}`)
  const data = await response.json()
  const text = (data.content || []).map((p) => p.text || "").join("\n").trim()
  const cleaned = text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim()
  return JSON.parse(cleaned || "{}")
}

async function callGemini(prompt, apiKey, modelName = "gemini-2.5-flash") {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
    }),
  })
  if (!response.ok) throw new Error(`Gemini (${modelName}) error: ${response.status} - ${await response.text()}`)
  const data = await response.json()
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "{}"
  const cleaned = text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim()
  return JSON.parse(cleaned || "{}")
}

async function translateChunk(elements, articleTitle = "") {
  const prompt = buildTranslationPrompt(elements, articleTitle)
  const openaiKey = process.env.OPENAI_API_KEY
  const anthropicKey = process.env.ANTHROPIC_API_KEY
  const geminiKey = process.env.GEMINI_API_KEY
  let lastError = null

  if (openaiKey) {
    try {
      return { provider: "openai", data: await callOpenAI(prompt, openaiKey) }
    } catch (err) {
      lastError = err.message
    }
  }
  if (anthropicKey) {
    try {
      return { provider: "anthropic", data: await callAnthropic(prompt, anthropicKey) }
    } catch (err) {
      lastError = err.message
    }
  }
  if (geminiKey) {
    const models = [process.env.GEMINI_MODEL || "gemini-2.5-flash-lite", "gemini-2.5-flash"]
    for (const model of models) {
      try {
        return { provider: `gemini:${model}`, data: await callGemini(prompt, geminiKey, model) }
      } catch (err) {
        lastError = err.message
      }
    }
  }
  throw new Error(lastError || "No AI API key configured (OPENAI_API_KEY, ANTHROPIC_API_KEY, or GEMINI_API_KEY)")
}

/**
 * Translates an array of article blocks in safe chunks (~18 blocks or ~7,500 chars per call)
 * so long Abu Iyaad / Abu Khadeejah treatises never truncate mid-JSON.
 */
export async function translateBlocksInChunks(elements, articleTitle = "") {
  const chunks = []
  let current = []
  let currentChars = 0

  for (const el of elements) {
    const len = (el.english || "").length
    if (current.length >= 18 || (currentChars + len > 7500 && current.length > 0)) {
      chunks.push(current)
      current = []
      currentChars = 0
    }
    current.push(el)
    currentChars += len
  }
  if (current.length > 0) chunks.push(current)

  const allTranslations = []
  let thaiTitle = ""
  let provider = ""

  for (let i = 0; i < chunks.length; i++) {
    const res = await translateChunk(chunks[i], i === 0 ? articleTitle : "")
    provider = res.provider
    if (i === 0 && res.data?.thaiTitle) {
      thaiTitle = String(res.data.thaiTitle).trim()
    }
    const items = Array.isArray(res.data?.translations) ? res.data.translations : []
    allTranslations.push(...items)
  }

  return { provider, thaiTitle, translations: allTranslations }
}
