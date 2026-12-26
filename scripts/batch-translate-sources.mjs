/**
 * Talib Club Batch Translation Pipeline (CLI)
 *
 * Crawls all 12 Salafi source websites (Abu Iyaad network, Abu Khadeejah, SPUBS)
 * into Firestore `translation_abuiyaad` and optionally batch-translates pending
 * articles into AI drafts ready for 1-click staff review & publish.
 *
 * Usage:
 *   node scripts/batch-translate-sources.mjs --crawl --sources=abuiyaad,abukhadeejah,spubs --max-pages=100
 *   node scripts/batch-translate-sources.mjs --crawl --sources=all --max-pages=80
 *   node scripts/batch-translate-sources.mjs --translate --sources=abukhadeejah --limit=20
 *   node scripts/batch-translate-sources.mjs --crawl --translate --sources=abuiyaad --limit=10
 *
 * Required env (reads from .env.local automatically if present):
 *   FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
 *   OPENAI_API_KEY or ANTHROPIC_API_KEY or GEMINI_API_KEY (for --translate)
 */
import fs from "node:fs"
import path from "node:path"
import admin from "firebase-admin"
import { TRANSLATION_SOURCES, TRANSLATION_SOURCE_MAP } from "../src/data/translationSources.js"
import { scrapeSource, fetchArticleBlocks, translateBlocksInChunks } from "../api/_translation-sources.js"

const COLLECTION = "translation_abuiyaad"

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/)
  for (const line of lines) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i)
    if (!m) continue
    const key = m[1]
    if (process.env[key]) continue
    let val = m[2].trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    process.env[key] = val.startsWith("{") ? val : val.replace(/\\n/g, "\n")
  }
}

loadEnvFile(path.join(process.cwd(), ".env.local"))
loadEnvFile(path.join(process.cwd(), ".env"))

function parseArgs(argv) {
  const args = { crawl: false, translate: false, sources: ["abuiyaad", "abukhadeejah", "spubs"], maxPages: 300, limit: 15, delayMs: 1200, concurrency: 4, auditPath: "" }
  for (const a of argv) {
    if (a === "--crawl") args.crawl = true
    else if (a === "--translate") args.translate = true
    else if (a === "--unlimited") args.maxPages = 2000
    else if (a.startsWith("--sources=")) {
      const val = a.split("=")[1].trim()
      args.sources = val === "all" ? TRANSLATION_SOURCES.map((s) => s.id) : val.split(",").map((s) => s.trim()).filter(Boolean)
    } else if (a.startsWith("--max-pages=")) args.maxPages = Math.max(1, Number(a.split("=")[1]) || 300)
    else if (a.startsWith("--limit=")) args.limit = Math.max(1, Number(a.split("=")[1]) || 15)
    else if (a.startsWith("--delay-ms=")) args.delayMs = Math.max(0, Number(a.split("=")[1]) || 1200)
    else if (a.startsWith("--concurrency=")) args.concurrency = Math.max(1, Math.min(8, Number(a.split("=")[1]) || 4))
    else if (a.startsWith("--audit=")) args.auditPath = a.split("=")[1].trim()
  }
  return args
}

// Match StaffTranslation.jsx docId() so existing scraped docs never duplicate
function docId(url) {
  return Buffer.from(unescape(encodeURIComponent(url)), "binary")
    .toString("base64")
    .replace(/[+/=]/g, "_")
    .slice(0, 120)
}

function initAdmin() {
  if (!admin.apps.length) {
    const projectId = process.env.FIREBASE_PROJECT_ID || "talib-club-web"
    const svcJson = process.env.FIREBASE_SERVICE_ACCOUNT
    if (svcJson) {
      try {
        const parsed = JSON.parse(svcJson)
        if (parsed.private_key) parsed.private_key = parsed.private_key.replace(/\\n/g, "\n")
        admin.initializeApp({ credential: admin.credential.cert(parsed) })
        return admin.firestore()
      } catch (err) {
        console.warn("Could not parse FIREBASE_SERVICE_ACCOUNT JSON, falling back:", err.message)
      }
    }
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n")
    if (clientEmail && privateKey) {
      admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) })
    } else {
      admin.initializeApp({ projectId })
    }
  }
  return admin.firestore()
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function runCrawl(db, sourceIds, maxPages, concurrency = 4, auditPath = "") {
  console.log(`\n[CRAWL] Starting Zero-Miss crawl for ${sourceIds.length} source(s) (maxPages=${maxPages}, concurrency=${concurrency})...`)
  let totalSaved = 0
  const audit = []
  let cursor = 0

  async function worker() {
    while (cursor < sourceIds.length) {
      const sid = sourceIds[cursor++]
      const src = TRANSLATION_SOURCE_MAP[sid]
      if (!src) {
        console.warn(`  ! Unknown source: ${sid}`)
        continue
      }
      console.log(`-> Crawling ${src.label} (${src.entryUrl})...`)
      try {
        const res = await scrapeSource(sid, maxPages)
        console.log(`   [${src.id}] Found ${res.count} articles (scanned ${res.scannedPages} pages${res.sitemapUrls ? `, sitemap=${res.sitemapUrls}` : ""})`)

        const BATCH_LIMIT = 400
        for (let i = 0; i < res.articles.length; i += BATCH_LIMIT) {
          const chunk = res.articles.slice(i, i + BATCH_LIMIT)
          const batch = db.batch()
          for (const post of chunk) {
            const id = docId(post.url)
            const ref = db.collection(COLLECTION).doc(id)
            batch.set(
              ref,
              {
                title: post.title,
                url: post.url,
                source: post.source,
                sourceId: post.sourceId,
                category: post.category || src.defaultCategory,
                scrapedAt: admin.firestore.FieldValue.serverTimestamp(),
              },
              { merge: true }
            )
          }
          await batch.commit()
        }
        totalSaved += res.articles.length
        audit.push({ id: src.id, label: src.label, domain: src.domain, count: res.count, scannedPages: res.scannedPages, sitemapUrls: res.sitemapUrls || 0, status: "ok" })
        console.log(`   ✓ [${src.id}] Synced ${res.articles.length} items to Firestore`)
      } catch (err) {
        audit.push({ id: src.id, label: src.label, domain: src.domain, count: 0, status: "error", error: err.message })
        console.error(`   ✗ [${src.id}] Failed:`, err.message)
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, sourceIds.length) }, () => worker()))

  audit.sort((a, b) => b.count - a.count)
  if (auditPath) {
    fs.mkdirSync(path.dirname(auditPath), { recursive: true })
    fs.writeFileSync(auditPath, JSON.stringify({ generatedAt: new Date().toISOString(), totalSaved, sources: audit }, null, 2), "utf8")
    console.log(`\n[AUDIT] Saved report to ${auditPath}`)
  }
  console.log(`\n[CRAWL] Done! Total articles synced across ${sourceIds.length} sites: ${totalSaved}`)
  console.table(audit.map((a) => ({ source: a.id, domain: a.domain, articles: a.count, pages: a.scannedPages, status: a.status })))
}

async function runBatchTranslate(db, sourceIds, limit, delayMs, concurrency = 1) {
  console.log(`\n[TRANSLATE] Loading pending items for sources: ${sourceIds.join(", ")} (limit=${limit}, concurrency=${concurrency})...`)
  const snap = await db.collection(COLLECTION).get()
  const sourceSet = new Set(sourceIds)

  const candidates = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((item) => {
      if (!item.url) return false
      const sid = item.sourceId || "abuiyaad"
      if (!sourceSet.has(sid)) return false
      const hasParagraphs = Array.isArray(item.paragraphs) && item.paragraphs.length > 0
      const isDone = item.status === "Completed" || item.published === true
      return !hasParagraphs && !isDone
    })
    .slice(0, limit)

  console.log(`   Found ${candidates.length} untranslated article(s) to process.`)
  let ok = 0
  let fail = 0
  let cursor = 0

  async function worker() {
    while (cursor < candidates.length) {
      const idx = cursor++
      const item = candidates[idx]
      console.log(`\n[${idx + 1}/${candidates.length}] ${item.title}`)
      console.log(`   URL: ${item.url}`)
      try {
        const extracted = await fetchArticleBlocks(item.url)
        console.log(`   Extracted ${extracted.elements.length} blocks — translating...`)
        const result = await translateBlocksInChunks(extracted.elements, item.title || extracted.title)

        await db.collection(COLLECTION).doc(item.id).set(
          {
            thaiTitle: item.thaiTitle || result.thaiTitle || "",
            paragraphs: result.translations,
            status: "In progress",
            aiDraft: true,
            aiProvider: result.provider,
            sourceId: extracted.source?.id || item.sourceId || "abuiyaad",
            source: extracted.source?.domain || item.source || "abuiyaad.com",
            revision: Number(item.revision || 0) + 1,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        )
        ok++
        console.log(`   ✓ Saved AI draft (${result.translations.length} blocks via ${result.provider})`)
      } catch (err) {
        fail++
        console.error(`   ✗ Failed:`, err.message)
      }
      if (delayMs > 0) await sleep(delayMs)
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, candidates.length)) }, () => worker()))
  console.log(`\n[TRANSLATE] Complete! Success: ${ok}, Failed: ${fail}`)
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.crawl && !args.translate) {
    console.log("Specify --crawl and/or --translate. Example:")
    console.log("  node scripts/batch-translate-sources.mjs --crawl --sources=all --max-pages=80")
    console.log("  node scripts/batch-translate-sources.mjs --translate --sources=abukhadeejah --limit=50 --concurrency=4")
    process.exit(0)
  }
  const db = initAdmin()
  if (args.crawl) await runCrawl(db, args.sources, args.maxPages, args.concurrency, args.auditPath)
  if (args.translate) await runBatchTranslate(db, args.sources, args.limit, args.delayMs, args.concurrency)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
