/**
 * Zero-AI-token backfill script:
 * Fetches footnotes (<span class="refitem">), PDF cards, and audio URLs from
 * source pages for all already-translated articles in Firestore and syncs both
 * `translation_abuiyaad` (drafts) and `content_translations` (published).
 */
import fs from "node:fs"
import path from "node:path"
import admin from "firebase-admin"
import { fetchArticleBlocks } from "../api/_translation-sources.js"

for (const fn of [".env.local", ".env"]) {
  const fp = path.join(process.cwd(), fn)
  if (!fs.existsSync(fp)) continue
  for (const l of fs.readFileSync(fp, "utf8").split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i)
    if (!m || process.env[m[1]]) continue
    let v = m[2].trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    process.env[m[1]] = v.startsWith("{") ? v : v.replace(/\\n/g, "\n")
  }
}

const svc = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
svc.private_key = svc.private_key.replace(/\\n/g, "\n")
admin.initializeApp({ credential: admin.credential.cert(svc) })
const db = admin.firestore()

const draftSnap = await db.collection("translation_abuiyaad").get()
const pubSnap = await db.collection("content_translations").get()
const pubIds = new Set(pubSnap.docs.map((d) => d.id))

const targets = draftSnap.docs
  .map((d) => ({ id: d.id, ...d.data() }))
  .filter((x) => x.url && Array.isArray(x.paragraphs) && x.paragraphs.length > 0)

console.log(`Backfilling footnotes, PDFs, and audio for ${targets.length} translated articles (${pubIds.size} published)...`)

let updated = 0
let withFn = 0
let withPdf = 0
let withAudio = 0
let cursor = 0

async function worker() {
  while (cursor < targets.length) {
    const item = targets[cursor++]
    try {
      const ext = await fetchArticleBlocks(item.url)
      const extEls = ext.elements || []
      const fnBlocks = extEls.filter((e) => e.tag === "footnote")
      const imgEntries = extEls
        .map((e, idx) => (e.tag === "img" ? { idx, el: e, prevEn: extEls[idx - 1]?.english || "" } : null))
        .filter(Boolean)
      const pdfLinks = ext.pdfLinks || []
      const audioUrls = ext.audioUrls || []

      if (fnBlocks.length === 0 && imgEntries.length === 0 && pdfLinks.length === 0 && audioUrls.length === 0) continue

      const existingParagraphs = (item.paragraphs || []).filter(
        (p) => !String(p.english || "").includes("Your browser does not support the audio")
      )
      const alreadyHasFn = existingParagraphs.some((p) => p.tag === "footnote")
      const existingImgCount = existingParagraphs.filter((p) => p.tag === "img").length
      let nextParagraphs = [...existingParagraphs]

      // Insert or refresh ALL inline images (including floated images inside <p>) right after their matching paragraph!
      if (imgEntries.length > existingImgCount) {
        nextParagraphs = nextParagraphs.filter((p) => p.tag !== "img")
        let maxId = nextParagraphs.reduce((m, p) => Math.max(m, Number(p.id || 0)), 0)
        for (const img of imgEntries) {
          const needle = img.prevEn.slice(0, 45).trim()
          const matchIdx = needle
            ? nextParagraphs.findIndex((p) => String(p.english || "").includes(needle))
            : -1
          const imgBlock = { id: ++maxId, tag: "img", src: img.el.src, alt: img.el.alt || "", english: "", thai: "" }
          if (matchIdx >= 0) nextParagraphs.splice(matchIdx + 1, 0, imgBlock)
          else nextParagraphs.splice(Math.min(1, nextParagraphs.length), 0, imgBlock)
        }
      }

      if (!alreadyHasFn && fnBlocks.length > 0) {
        let maxId = nextParagraphs.reduce((m, p) => Math.max(m, Number(p.id || 0)), 0)
        const appended = fnBlocks.map((f) => ({
          id: ++maxId,
          tag: "footnote",
          english: f.english,
          thai: f.english,
        }))
        nextParagraphs = [...nextParagraphs, ...appended]
        withFn++
      }

      const patch = {
        paragraphs: nextParagraphs,
        paragraphCount: nextParagraphs.length,
        ...(pdfLinks.length > 0 ? { pdfLinks } : {}),
        ...(audioUrls.length > 0 ? { audioUrls } : {}),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      }
      if (pdfLinks.length > 0) withPdf++
      if (audioUrls.length > 0) withAudio++

      await db.collection("translation_abuiyaad").doc(item.id).set(patch, { merge: true })
      if (pubIds.has(item.id)) {
        await db.collection("content_translations").doc(item.id).set(patch, { merge: true })
      }
      updated++
    } catch {
      // ignore transient network errors
    }
  }
}

await Promise.all(Array.from({ length: 8 }, () => worker()))
console.log(JSON.stringify({ totalChecked: targets.length, updated, withFn, withPdf, withAudio }))
