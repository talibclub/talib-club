// Safe cleanup script for imported "อัลมักตะบะฮ์ อัษรียะฮ์" books in `content_books`.
//
// Usage:
//   node scripts/cleanup-almaktabah.mjs --dry-run    (default: prints report, writes nothing)
//   node scripts/cleanup-almaktabah.mjs --execute    (deletes unreferenced Al-Maktabah docs)
//
// Safety guarantees:
// - Never deletes any book whose `source` is not "อัลมักตะบะฮ์ อัษรียะฮ์".
// - Scans `content_bookshelf` first and SKIPS any book ID currently referenced
//   by a member's bookshelf so active reading progress is never broken.
// - Requires FIREBASE_SERVICE_ACCOUNT in .env / .env.local.

import dotenv from "dotenv"
import admin from "firebase-admin"

dotenv.config({ path: ".env.local" })
dotenv.config()

const EXTERNAL_SOURCE = "อัลมักตะบะฮ์ อัษรียะฮ์"
const EXECUTE = process.argv.includes("--execute")
const BATCH_LIMIT = 400

function initAdmin() {
  if (admin.apps.length) return admin.firestore()
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) {
    throw new Error("Missing FIREBASE_SERVICE_ACCOUNT in .env or .env.local")
  }
  const serviceAccount = JSON.parse(raw)
  admin.initializeApp({ credential: admin.credential.credential ? serviceAccount : admin.credential.cert(serviceAccount) })
  return admin.firestore()
}

async function run() {
  const db = initAdmin()
  console.log(`[cleanup-almaktabah] Mode: ${EXECUTE ? "EXECUTE (WILL DELETE)" : "DRY-RUN (read-only)"}`)

  // 1. Collect all bookIds referenced by any non-deleted member bookshelf item
  const referencedBookIds = new Set()
  const shelfSnap = await db.collection("content_bookshelf").get()
  shelfSnap.forEach((docSnap) => {
    const data = docSnap.data()
    if (!data?.deleted && data?.bookId) {
      referencedBookIds.add(String(data.bookId))
    }
  })
  console.log(`[cleanup-almaktabah] Active member bookshelf references found: ${referencedBookIds.size}`)

  // 2. Query external Al-Maktabah books
  const booksSnap = await db.collection("content_books").where("source", "==", EXTERNAL_SOURCE).get()
  const toDelete = []
  const skippedReferenced = []

  booksSnap.forEach((docSnap) => {
    const id = docSnap.id
    const data = docSnap.data()
    if (referencedBookIds.has(id) || (data?.id && referencedBookIds.has(String(data.id)))) {
      skippedReferenced.push({ id, title: data?.title || "" })
    } else {
      toDelete.push(docSnap.ref)
    }
  })

  console.log(`[cleanup-almaktabah] Total "${EXTERNAL_SOURCE}" docs: ${booksSnap.size}`)
  console.log(`[cleanup-almaktabah] Safe to delete: ${toDelete.length}`)
  console.log(`[cleanup-almaktabah] Preserved (in member bookshelves): ${skippedReferenced.length}`)

  if (!EXECUTE) {
    console.log("[cleanup-almaktabah] Dry-run complete. Pass --execute to delete these documents.")
    return
  }

  let deleted = 0
  for (let i = 0; i < toDelete.length; i += BATCH_LIMIT) {
    const slice = toDelete.slice(i, i + BATCH_LIMIT)
    const batch = db.batch()
    slice.forEach((ref) => batch.delete(ref))
    await batch.commit()
    deleted += slice.length
    console.log(`[cleanup-almaktabah] Deleted ${deleted}/${toDelete.length}...`)
  }

  console.log(`[cleanup-almaktabah] Done! Removed ${deleted} unreferenced docs.`)
}

run().catch((err) => {
  console.error("[cleanup-almaktabah] Failed:", err.message || err)
  process.exit(1)
})
