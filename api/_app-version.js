const RELEASES_API = "https://api.github.com/repos/talibclub/talib-club/releases/latest"

export default async function appVersionHandler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method Not Allowed" })
  }

  res.setHeader("Cache-Control", "public, max-age=180, s-maxage=300")
  try {
    const upstream = await fetch(RELEASES_API, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "TalibClub-Version-Check/1.0",
      },
    })
    if (!upstream.ok) {
      return res.status(200).json({ latestVersion: "", tagName: "" })
    }
    const data = await upstream.json()
    const tagName = String(data?.tag_name || "").trim()
    const latestVersion = tagName.replace(/^v/i, "")
    return res.status(200).json({
      latestVersion,
      tagName,
      downloadUrl: "/api/download-apk",
      publishedAt: data?.published_at || "",
    })
  } catch {
    return res.status(200).json({ latestVersion: "", tagName: "" })
  }
}
