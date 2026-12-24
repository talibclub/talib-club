import { getAdminFirestore } from "./_firebase-admin.js"

/**
 * Lightweight cached feed endpoint for the Talib Club Android Live Feed Home Screen Widget.
 * Returns the latest published Journal and latest published Article.
 */
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method Not Allowed" })
  }

  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600")
  res.setHeader("Content-Type", "application/json; charset=utf-8")

  try {
    const db = getAdminFirestore()
    const [journalsSnap, articlesSnap] = await Promise.all([
      db.collection("content_books").orderBy("issueNumber", "desc").limit(10).get().catch(() => null),
      db.collection("content_articles").limit(30).get().catch(() => null),
    ])

    const items = []

    if (journalsSnap && !journalsSnap.empty) {
      const latestJournal = journalsSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .find((b) => !b.deleted && b.isJournal)
      if (latestJournal) {
        items.push({
          type: "journal",
          title: latestJournal.title || "วารสาร Talib Club",
          subtitle: latestJournal.issueNumber
            ? `วารสารฉบับที่ ${latestJournal.issueNumber} · แตะเพื่ออ่าน`
            : "วารสารวิชาการล่าสุด",
          path: `/library-detail/${latestJournal.id}`,
          badge: "ใหม่",
        })
      }
    }

    if (articlesSnap && !articlesSnap.empty) {
      const toTs = (v) => {
        if (!v) return 0
        if (typeof v.toMillis === "function") return v.toMillis()
        if (typeof v === "string") {
          const m = v.match(/^(\d{4})-(\d{2})-(\d{2})/)
          if (m) {
            let y = Number(m[1])
            if (y > 2400) y -= 543
            return Date.UTC(y, Number(m[2]) - 1, Number(m[3]))
          }
          const t = Date.parse(v)
          return Number.isFinite(t) ? t : 0
        }
        return Number(v) || 0
      }

      const published = articlesSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((a) => !a.deleted && a.status !== "draft")
        .sort((a, b) => Math.max(toTs(b.date), toTs(b.createdAt)) - Math.max(toTs(a.date), toTs(a.createdAt)))

      const latestArticle = published[0]
      if (latestArticle) {
        items.push({
          type: "article",
          title: latestArticle.title || "บทความวิชาการล่าสุด",
          subtitle: `บทความ · ${latestArticle.category || "Talib Club"}`,
          path: `/article/${latestArticle.id}`,
          badge: "อ่าน",
        })
      }
    }

    if (items.length === 0) {
      items.push(
        {
          type: "article",
          title: "คลังบทความวิชาการอิสลาม",
          subtitle: "ศึกษาอิสลามอย่างจริงจัง · Talib Club",
          path: "/articles",
          badge: "อ่าน",
        },
        {
          type: "journal",
          title: "ห้องสมุด PDF และวารสาร",
          subtitle: "รวมตำราและวารสารวิชาการ",
          path: "/library",
          badge: "เปิด",
        }
      )
    }

    return res.status(200).json({ items, updatedAt: Date.now() })
  } catch (err) {
    console.error("widget-feed error:", err)
    return res.status(200).json({
      items: [
        {
          type: "article",
          title: "คลังบทความวิชาการอิสลาม",
          subtitle: "ศึกษาอิสลามอย่างจริงจัง · Talib Club",
          path: "/articles",
          badge: "อ่าน",
        },
        {
          type: "journal",
          title: "ห้องสมุด PDF และวารสาร",
          subtitle: "รวมตำราและวารสารวิชาการ",
          path: "/library",
          badge: "เปิด",
        },
      ],
      updatedAt: Date.now(),
    })
  }
}
