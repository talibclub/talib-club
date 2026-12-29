/**
 * Builds a single lightweight Firestore index document (`system/translations_staff_index`)
 * containing metadata ONLY (no `paragraphs[]`) for all AI-translated articles in `translation_abuiyaad`.
 *
 * Reduces `/translations` load for Staff from ~5,000 Firestore reads (~35 MB)
 * down to 1 Firestore read (~200 KB) and sub-200ms load time.
 *
 * Usage: node scripts/build-translations-index.mjs
 */
import fs from "node:fs"
import path from "node:path"
import admin from "firebase-admin"
import { TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../src/data/translationSources.js"

for (const f of [".env.local", ".env"]) {
  const fp = path.join(process.cwd(), f)
  if (!fs.existsSync(fp)) continue
  for (const l of fs.readFileSync(fp, "utf8").split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i)
    if (!m || process.env[m[1]]) continue
    let v = m[2].trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    process.env[m[1]] = v.startsWith("{") ? v : v.replace(/\\n/g, "\n")
  }
}

const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, "\n")
if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(sa) })
const db = admin.firestore()

function makeExcerpt(raw) {
  if (raw.excerpt) return String(raw.excerpt).replace(/\s+/g, " ").trim().slice(0, 140)
  const paragraphs = Array.isArray(raw.paragraphs) ? raw.paragraphs : []
  const firstBody = paragraphs.find(
    (p) =>
      !String(p.tag || "").toLowerCase().startsWith("h") &&
      String(p.tag || "").toLowerCase() !== "footnote" &&
      (p.thai || p.english)
  )
  return String(firstBody?.thai || firstBody?.english || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140)
}

async function run() {
  const snap = await db.collection("translation_abuiyaad").get()
  const items = []
  snap.forEach((docSnap) => {
    const raw = docSnap.data()
    if (raw.deleted || !Array.isArray(raw.paragraphs) || raw.paragraphs.length === 0) return
    const src = TRANSLATION_SOURCE_MAP[raw.sourceId] || detectSourceFromUrl(raw.sourceUrl || raw.url)
    const ts = raw.publishedAt?.seconds || raw.updatedAt?.seconds || raw.createdAt?.seconds || 0
    items.push({
      id: docSnap.id,
      thaiTitle: String(raw.thaiTitle || "").slice(0, 220),
      englishTitle: String(raw.englishTitle || raw.title || "").slice(0, 220),
      sourceId: raw.sourceId || src.id,
      sourceDomain: raw.sourceDomain || src.domain,
      sourceUrl: raw.sourceUrl || raw.url || "",
      category: raw.category || src.category || "aqeedah",
      excerpt: makeExcerpt(raw),
      hasPdf: Array.isArray(raw.pdfLinks) && raw.pdfLinks.length > 0,
      hasAudio: Array.isArray(raw.audioUrls) && raw.audioUrls.length > 0,
      published: Boolean(raw.published),
      ts,
    })
  })

  items.sort((a, b) => (b.ts || 0) - (a.ts || 0))

  // Chunk into <= 700 KB docs if it ever grows huge (Firestore 1 MB doc limit)
  const MAX_BYTES = 700_000
  const chunks = []
  let current = []
  let currentBytes = 0
  for (const item of items) {
    const b = Buffer.byteLength(JSON.stringify(item), "utf8") + 2
    if (current.length > 0 && currentBytes + b > MAX_BYTES) {
      chunks.push(current)
      current = []
      currentBytes = 0
    }
    current.push(item)
    currentBytes += b
  }
  if (current.length > 0) chunks.push(current)

  const batch = db.batch()
  batch.set(db.collection("system").doc("translations_staff_index"), {
    version: 1,
    totalCount: items.length,
    chunkCount: chunks.length,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    // If single chunk, embed directly so clients need only 1 read total!
    items: chunks.length === 1 ? chunks[0] : [],
  })

  if (chunks.length > 1) {
    chunks.forEach((chunkItems, idx) => {
      batch.set(db.collection("system").doc(`translations_staff_index_${idx}`), {
        index: idx,
        items: chunkItems,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      })
    })
  }

  await batch.commit()
  const totalKB = Math.round(Buffer.byteLength(JSON.stringify(items), "utf8") / 1024)
  console.log(`Built system/translations_staff_index: ${items.length} translated articles, ${chunks.length} doc(s), ~${totalKB} KB (total Firestore docs scanned: ${snap.size})`)
  process.exit(0)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
