export const config = {
  runtime: "edge",
}

const RELEASES_API = "https://api.github.com/repos/talibclub/talib-club/releases/latest"

/**
 * Returns the latest published Android APK version from GitHub Releases
 * so older APKs can show an in-app update banner automatically.
 */
export default async function handler(req) {
  if (req.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405 })
  }

  try {
    const res = await fetch(RELEASES_API, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "TalibClub-Version-Check/1.0",
      },
    })
    if (!res.ok) {
      return new Response(JSON.stringify({ latestVersion: "", tagName: "" }), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=120",
        },
      })
    }

    const data = await res.json()
    const tagName = String(data?.tag_name || "").trim()
    const latestVersion = tagName.replace(/^v/i, "")

    return new Response(
      JSON.stringify({
        latestVersion,
        tagName,
        downloadUrl: "/api/download-apk",
        publishedAt: data?.published_at || "",
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=300, s-maxage=300",
        },
      }
    )
  } catch {
    return new Response(JSON.stringify({ latestVersion: "", tagName: "" }), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    })
  }
}
