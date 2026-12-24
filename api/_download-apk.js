const UPSTREAM_APK_URL =
  "https://github.com/talibclub/talib-club/releases/latest/download/talib-club.apk"

/**
 * Resolves the direct binary download URL for the latest talib-club.apk
 * and redirects straight to the binary file (triggers native Android download
 * without showing any GitHub HTML page, and stays under Vercel Hobby 4.5MB limit).
 */
export default async function downloadApkHandler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return res.status(405).send("Method Not Allowed")
  }

  res.setHeader("Cache-Control", "public, max-age=180, s-maxage=300")
  try {
    const head = await fetch(UPSTREAM_APK_URL, {
      method: "HEAD",
      redirect: "follow",
      headers: { "User-Agent": "TalibClub-APK-Download/1.0" },
    })
    const directUrl = head.url || UPSTREAM_APK_URL
    return res.redirect(302, directUrl)
  } catch {
    return res.redirect(302, UPSTREAM_APK_URL)
  }
}
