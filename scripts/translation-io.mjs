/**
 * Helper CLI for the Antigravity Scholarly Translation Workflow.
 * Commands:
 *   node scripts/translation-io.mjs stats
 *   node scripts/translation-io.mjs list --source=abuiyaad [--limit=200]
 *   node scripts/translation-io.mjs fetch --url=<url> --out=<jsonPath>
 *   node scripts/translation-io.mjs save --file=<jsonPath>
 */
import fs from "node:fs"
import path from "node:path"
import admin from "firebase-admin"
import { fetchArticleBlocks } from "../api/_translation-sources.js"
import { detectSourceFromUrl } from "../src/data/translationSources.js"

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

function initDb() {
  if (!admin.apps.length) {
    const svcJson = process.env.FIREBASE_SERVICE_ACCOUNT
    if (svcJson) {
      const parsed = JSON.parse(svcJson)
      if (parsed.private_key) parsed.private_key = parsed.private_key.replace(/\\n/g, "\n")
      admin.initializeApp({ credential: admin.credential.cert(parsed) })
    } else {
      admin.initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || "talib-club-web" })
    }
  }
  return admin.firestore()
}

function getArg(name, fallback = "") {
  const prefix = `--${name}=`
  const found = process.argv.find((a) => a.startsWith(prefix))
  return found ? found.slice(prefix.length) : fallback
}

async function cmdStats() {
  const db = initDb()
  const snap = await db.collection(COLLECTION).get()
  const stats = {}
  let totalAll = 0
  let translatedAll = 0
  for (const d of snap.docs) {
    const x = d.data()
    const sid = x.sourceId || detectSourceFromUrl(x.url || "").id
    if (!stats[sid]) stats[sid] = { total: 0, translated: 0, pending: 0 }
    stats[sid].total++
    totalAll++
    const done = (Array.isArray(x.paragraphs) && x.paragraphs.length > 0) || x.status === "Completed"
    if (done) {
      stats[sid].translated++
      translatedAll++
    } else {
      stats[sid].pending++
    }
  }
  console.log(JSON.stringify({ totalAll, translatedAll, pendingAll: totalAll - translatedAll, bySource: stats }, null, 2))
}

async function cmdList() {
  const source = getArg("source", "abuiyaad")
  const limit = Number(getArg("limit", "500")) || 500
  const db = initDb()
  const snap = await db.collection(COLLECTION).get()
  const rows = []
  for (const d of snap.docs) {
    const x = d.data()
    if (!x.url) continue
    const sid = x.sourceId || detectSourceFromUrl(x.url).id
    if (source !== "all" && sid !== source) continue
    const done = (Array.isArray(x.paragraphs) && x.paragraphs.length > 0) || x.status === "Completed" || x.published === true
    if (done) continue
    if (x.skipReason) continue
    rows.push({
      id: d.id,
      title: x.title || "",
      url: x.url,
      sourceId: sid,
      source: x.source || detectSourceFromUrl(x.url).domain,
      revision: Number(x.revision || 0),
    })
  }
  rows.sort((a, b) => a.title.localeCompare(b.title))
  console.log(JSON.stringify(rows.slice(0, limit)))
}

async function cmdFetch() {
  const url = getArg("url")
  const out = getArg("out")
  if (!url) throw new Error("Missing --url")
  const extracted = await fetchArticleBlocks(url)
  const payload = {
    url,
    title: extracted.title || "",
    sourceId: extracted.source?.id || "abuiyaad",
    sourceDomain: extracted.source?.domain || "abuiyaad.com",
    elements: extracted.elements || [],
    audioUrls: extracted.audioUrls || [],
    pdfLinks: extracted.pdfLinks || [],
    footnotes: extracted.footnotes || [],
  }
  const text = JSON.stringify(payload, null, 2)
  if (out) {
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(out, text, "utf8")
    console.log(JSON.stringify({ ok: true, count: payload.elements.length, out }))
  } else {
    console.log(text)
  }
}

async function cmdSave() {
  const file = getArg("file")
  if (!file || !fs.existsSync(file)) throw new Error("Missing --file")
  const data = JSON.parse(fs.readFileSync(file, "utf8"))
  if (!data.id) throw new Error("Missing id in save payload")

  const db = initDb()
  const ref = db.collection(COLLECTION).doc(data.id)

  if (data.skipReason) {
    await ref.set(
      {
        skipReason: String(data.skipReason),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    )
    console.log(JSON.stringify({ ok: true, id: data.id, skipped: true }))
    return
  }

  const translations = Array.isArray(data.translations) ? data.translations : []
  if (translations.length === 0) throw new Error("Empty translations array")

  const snap = await ref.get()
  const prev = snap.exists ? snap.data() : {}
  const src = detectSourceFromUrl(data.url || prev.url || "")

  const audioUrls = Array.isArray(data.audioUrls) ? data.audioUrls : (Array.isArray(prev.audioUrls) ? prev.audioUrls : [])
  const pdfLinks = Array.isArray(data.pdfLinks) ? data.pdfLinks : (Array.isArray(prev.pdfLinks) ? prev.pdfLinks : [])
  const footnotes = Array.isArray(data.footnotes) ? data.footnotes : (Array.isArray(prev.footnotes) ? prev.footnotes : [])

  await ref.set(
    {
      thaiTitle: String(data.thaiTitle || prev.thaiTitle || "").trim(),
      paragraphs: translations,
      ...(audioUrls.length > 0 ? { audioUrls } : {}),
      ...(pdfLinks.length > 0 ? { pdfLinks } : {}),
      ...(footnotes.length > 0 ? { footnotes } : {}),
      status: "In progress",
      aiDraft: true,
      aiProvider: String(data.aiProvider || "antigravity-scholar"),
      sourceId: data.sourceId || prev.sourceId || src.id,
      source: data.source || prev.source || src.domain,
      revision: Number(prev.revision || 0) + 1,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  )
  console.log(JSON.stringify({ ok: true, id: data.id, blocks: translations.length }))
}

async function cmdSamples() {
  const db = initDb()
  const snap = await db.collection(COLLECTION).get()
  const done = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((x) => Array.isArray(x.paragraphs) && x.paragraphs.length >= 6 && x.thaiTitle)
  const islamic = done
    .filter((x) => /salaf|ibn|shaykh|imam|aqeedah|tawhid|charity|bid|muslim|islam|sunnah|allah|hudhayfah/i.test(x.title || ""))
    .slice(0, 4)
  const picks = islamic.length >= 3 ? islamic : done.slice(0, 4)
  const out = {
    totalTranslated: done.length,
    samples: picks.map((p) => ({
      id: p.id,
      title: p.title,
      thaiTitle: p.thaiTitle,
      url: p.url,
      source: p.source || "abuiyaad.com",
      blockCount: p.paragraphs.length,
      paragraphs: p.paragraphs.slice(0, 7),
    })),
  }
  const outPath = getArg("out")
  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, JSON.stringify(out, null, 2), "utf8")
  }
  console.log(JSON.stringify({ totalTranslated: out.totalTranslated, titles: out.samples.map((s) => s.thaiTitle) }))
}

async function cmdAudit() {
  const db = initDb()
  const snap = await db.collection(COLLECTION).get()
  let complete = 0, partial = 0, noTitle = 0, totalBlocks = 0, emptyBlocks = 0
  const partials = []
  for (const d of snap.docs) {
    const x = d.data()
    if (!Array.isArray(x.paragraphs) || x.paragraphs.length === 0) continue
    const emp = x.paragraphs.filter((p) => !p.thai || !String(p.thai).trim()).length
    totalBlocks += x.paragraphs.length
    emptyBlocks += emp
    if (!x.thaiTitle || !String(x.thaiTitle).trim()) noTitle++
    if (emp === 0) complete++
    else {
      partial++
      partials.push({ id: d.id, title: (x.title || "").slice(0, 50), total: x.paragraphs.length, empty: emp })
    }
  }
  console.log(JSON.stringify({
    totalTranslated: complete + partial,
    complete100Pct: complete,
    partial,
    noTitle,
    totalBlocks,
    emptyBlocks,
    samplePartials: partials.slice(0, 10),
  }, null, 2))
}

async function cmdGet() {
  const id = getArg("id")
  if (!id) throw new Error("Missing --id")
  const db = initDb()
  const snap = await db.collection(COLLECTION).doc(id).get()
  if (!snap.exists) throw new Error("Not found")
  const outPath = getArg("out")
  const text = JSON.stringify({ id: snap.id, ...snap.data() }, null, 2)
  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, text, "utf8")
    console.log(JSON.stringify({ ok: true, id: snap.id, blocks: (snap.data()?.paragraphs || []).length }))
  } else {
    console.log(text)
  }
}

const cmd = process.argv[2]
if (cmd === "stats") await cmdStats()
else if (cmd === "list") await cmdList()
else if (cmd === "fetch") await cmdFetch()
else if (cmd === "save") await cmdSave()
else if (cmd === "samples") await cmdSamples()
else if (cmd === "audit") await cmdAudit()
else if (cmd === "get") await cmdGet()
else {
  console.error("Usage: node scripts/translation-io.mjs <stats|list|fetch|save>")
  process.exit(1)
}
