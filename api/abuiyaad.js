import admin, { verifyIdToken } from "./_firebase-admin.js"
import {
  isPermittedSourceUrl,
  scrapeSource,
  fetchArticleBlocks,
  translateBlocksInChunks,
} from "./_translation-sources.js"
import { TRANSLATION_SOURCES } from "../src/data/translationSources.js"

// Merged multi-source scrape (GET) + chunked AI translate (POST) in one Vercel
// Serverless Function to stay strictly within Vercel Hobby's 12-function limit.
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "https://talibclub.org"
const STAFF_ROLES = new Set(["staff", "admin", "owner"])

async function requireStaff(req) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    const err = new Error("Unauthorized: Missing authentication token")
    err.status = 401
    throw err
  }
  const decodedToken = await verifyIdToken(authHeader.substring(7))
  const userSnap = await admin.firestore().doc(`users/${decodedToken.uid}`).get()
  const role = userSnap.exists ? userSnap.data()?.role : null
  if (!STAFF_ROLES.has(role)) {
    const err = new Error("Forbidden: Staff access required")
    err.status = 403
    throw err
  }
  return decodedToken
}

function parseBody(req) {
  if (!req.body) return {}
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body)
    } catch {
      return {}
    }
  }
  return req.body
}

async function handleScrape(req, res) {
  try {
    const sourceId = String(req.query.source || "abuiyaad").toLowerCase().trim()
    const maxPages = Math.min(Number(req.query.maxPages || 40), 120)

    if (sourceId === "list") {
      res.setHeader("Cache-Control", "no-store")
      return res.status(200).json({ sources: TRANSLATION_SOURCES })
    }

    const result = await scrapeSource(sourceId, maxPages)
    res.setHeader("Cache-Control", "no-store")
    return res.status(200).json(result)
  } catch (error) {
    return res.status(500).json({ error: error.message || "Cannot scrape source website" })
  }
}

async function handleTranslate(req, res) {
  const params = parseBody(req)
  const { url, title } = params
  if (!url) return res.status(400).json({ error: "Missing article URL" })

  try {
    new URL(url)
  } catch {
    return res.status(400).json({ error: "Invalid URL format" })
  }

  if (!isPermittedSourceUrl(url)) {
    return res.status(400).json({ error: "Domain is not in the permitted Salafi source list" })
  }

  try {
    const extracted = await fetchArticleBlocks(url)
    const result = await translateBlocksInChunks(
      extracted.elements,
      title || extracted.title || ""
    )

    return res.status(200).json({
      source: result.provider,
      sourceId: extracted.source?.id || "abuiyaad",
      sourceDomain: extracted.source?.domain || "abuiyaad.com",
      url,
      thaiTitle: result.thaiTitle || "",
      translations: result.translations || [],
    })
  } catch (error) {
    console.error("Translation API handler error:", error)
    return res.status(500).json({ error: error.message || "Translation processing failed" })
  }
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN)
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization")

  if (req.method === "OPTIONS") return res.status(204).end()
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" })
  }

  try {
    await requireStaff(req)
  } catch (error) {
    return res.status(error.status || 401).json({ error: error.message || "Unauthorized: Invalid token" })
  }

  if (req.method === "GET") return handleScrape(req, res)
  return handleTranslate(req, res)
}
