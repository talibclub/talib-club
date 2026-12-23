export const config = {
  runtime: "edge",
}

const UPSTREAM_APK_URL =
  "https://github.com/talibclub/talib-club/releases/latest/download/talib-club.apk"

/**
 * Streams the latest talib-club.apk directly from talibclub.org/api/download-apk
 * using Vercel Edge Runtime (no 4.5 MB serverless buffer limit, zero redirect to GitHub).
 */
export default async function handler(req) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 })
  }

  try {
    const upstream = await fetch(UPSTREAM_APK_URL, {
      method: req.method,
      redirect: "follow",
      headers: {
        "User-Agent": "TalibClub-APK-Proxy/1.0",
      },
    })

    if (!upstream.ok) {
      return new Response("APK temporarily unavailable", { status: 502 })
    }

    const headers = new Headers()
    headers.set("Content-Type", "application/vnd.android.package-archive")
    headers.set("Content-Disposition", 'attachment; filename="talib-club.apk"')
    headers.set("Cache-Control", "public, max-age=300, s-maxage=600")
    const len = upstream.headers.get("content-length")
    if (len) headers.set("Content-Length", len)

    return new Response(req.method === "HEAD" ? null : upstream.body, {
      status: 200,
      headers,
    })
  } catch {
    return new Response("Failed to stream APK", { status: 502 })
  }
}
