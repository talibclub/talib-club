import { describe, it, expect } from "vitest"
import fs from "fs"
import path from "path"
import { __testables } from "../../api/seo-prerender.js"
import { detailUrl } from "../utils/slug.js"

const { shouldRedirectToCanonical, renderQuran, renderPrayer, renderOpenHouse } = __testables

describe("SEO prerender canonical & redirect integrity", () => {
  it("never redirects when incoming URL already matches canonical (including Thai slugs and query canonicals)", () => {
    const articleCanonical = detailUrl("https://talibclub.org", "article", "aqeedah-100", "ละหมาด ตะรอวีห์")
    expect(shouldRedirectToCanonical(new URL(articleCanonical), articleCanonical)).toBe(false)
    expect(shouldRedirectToCanonical(new URL("https://talibclub.org/"), "https://talibclub.org/")).toBe(false)
    expect(shouldRedirectToCanonical(new URL("https://talibclub.org/quran"), "https://talibclub.org/quran")).toBe(false)
    expect(shouldRedirectToCanonical(new URL("https://talibclub.org/quran?sura=18"), "https://talibclub.org/quran?sura=18")).toBe(false)
    expect(shouldRedirectToCanonical(new URL("https://talibclub.org/translation?id=tr-01"), "https://talibclub.org/translation?id=tr-01")).toBe(false)
  })

  it("redirects legacy ?id= URLs and non-canonical query variants to canonical", () => {
    const articleCanonical = detailUrl("https://talibclub.org", "article", "aqeedah-100", "ละหมาด ตะรอวีห์")
    expect(shouldRedirectToCanonical(new URL("https://talibclub.org/article?id=aqeedah-100"), articleCanonical)).toBe(true)
    expect(shouldRedirectToCanonical(new URL("https://talibclub.org/article/aqeedah-100"), articleCanonical)).toBe(true)
    expect(shouldRedirectToCanonical(new URL("https://talibclub.org/quran?sura=1"), "https://talibclub.org/quran")).toBe(true)
    expect(shouldRedirectToCanonical(new URL("https://talibclub.org/articles?utm_source=fb"), "https://talibclub.org/articles")).toBe(true)
  })

  it("renders indexable HTML for /quran, /quran?sura=18, /prayer, and /openhouse", () => {
    const qRoot = renderQuran(null)
    expect(qRoot.canonical).toBe("https://talibclub.org/quran")
    expect(qRoot.html).toContain("index, follow")
    expect(qRoot.html).not.toContain("noindex")

    const qKahf = renderQuran("18")
    expect(qKahf.canonical).toBe("https://talibclub.org/quran?sura=18")
    expect(qKahf.html).toContain("index, follow")
    expect(qKahf.html).toContain("18")

    const prayer = renderPrayer()
    expect(prayer.canonical).toBe("https://talibclub.org/prayer")
    expect(prayer.html).toContain("index, follow")

    const openhouse = renderOpenHouse()
    expect(openhouse.canonical).toBe("https://talibclub.org/openhouse")
    expect(openhouse.html).toContain("index, follow")
  })

  it("robots.txt allows public SEO pages and blocks private/admin paths", () => {
    const robots = fs.readFileSync(path.resolve(process.cwd(), "public/robots.txt"), "utf8")
    expect(robots).not.toMatch(/Disallow:\s*\/quran\b/i)
    expect(robots).not.toMatch(/Disallow:\s*\/openhouse\s*$/im)
    expect(robots).toMatch(/Disallow:\s*\/admin\b/i)
    expect(robots).toMatch(/Disallow:\s*\/member\b/i)
    expect(robots).toMatch(/Sitemap:\s*https:\/\/talibclub\.org\/sitemap\.xml/i)
  })
})
