/**
 * Canonical registry of Salafi English source websites for the Talib Club
 * Translation Pipeline (Abu Iyaad network, Abu Khadeejah, and Salafi Publications).
 */
export const TRANSLATION_SOURCES = [
  {
    id: "abuiyaad",
    label: "AbuIyaad.com",
    shortLabel: "Abu Iyaad",
    author: "Abu Iyaad Amjad Rafiq",
    domain: "abuiyaad.com",
    entryUrl: "https://abuiyaad.com/",
    engine: "abuiyaad",
    accent: "#0F6E56",
    defaultCategory: "manhaj",
  },
  {
    id: "abukhadeejah",
    label: "AbuKhadeejah.com",
    shortLabel: "Abu Khadeejah",
    author: "Abu Khadeejah Abdul-Wahid",
    domain: "abukhadeejah.com",
    entryUrl: "https://abukhadeejah.com/",
    engine: "wordpress",
    accent: "#1D4ED8",
    defaultCategory: "aqeedah",
  },
  {
    id: "spubs",
    label: "Salafi Publications (SPUBS)",
    shortLabel: "SPUBS",
    author: "Salafi Publications",
    domain: "spubs.com",
    entryUrl: "https://www.spubs.com/sps/sp.cfm",
    engine: "spubs",
    accent: "#B45309",
    defaultCategory: "manhaj",
  },
  {
    id: "aqidah",
    label: "Aqidah.com",
    shortLabel: "Aqidah",
    author: "Abu Iyaad Network",
    domain: "aqidah.com",
    entryUrl: "https://www.aqidah.com/creed/",
    engine: "cfm_network",
    accent: "#047857",
    defaultCategory: "aqeedah",
  },
  {
    id: "manhaj",
    label: "Manhaj.com",
    shortLabel: "Manhaj",
    author: "Abu Iyaad Network",
    domain: "manhaj.com",
    entryUrl: "https://www.manhaj.com/manhaj/",
    engine: "cfm_network",
    accent: "#0E7490",
    defaultCategory: "manhaj",
  },
  {
    id: "tawhidfirst",
    label: "TawhidFirst.com",
    shortLabel: "TawhidFirst",
    author: "Abu Iyaad Network",
    domain: "tawhidfirst.com",
    entryUrl: "https://www.tawhidfirst.com/monotheism/",
    engine: "cfm_network",
    accent: "#065F46",
    defaultCategory: "aqeedah",
  },
  {
    id: "asharis",
    label: "Asharis.com",
    shortLabel: "Asharis",
    author: "Abu Iyaad Network",
    domain: "asharis.com",
    entryUrl: "https://www.asharis.com/creed/",
    engine: "cfm_network",
    accent: "#6D28D9",
    defaultCategory: "aqeedah",
  },
  {
    id: "ikhwanis",
    label: "Ikhwanis.com",
    shortLabel: "Ikhwanis",
    author: "Abu Iyaad Network",
    domain: "ikhwanis.com",
    entryUrl: "https://www.ikhwanis.com/",
    engine: "cfm_network",
    accent: "#9A3412",
    defaultCategory: "manhaj",
  },
  {
    id: "salafis",
    label: "Salafis.com",
    shortLabel: "Salafis",
    author: "Abu Iyaad Network",
    domain: "salafis.com",
    entryUrl: "https://www.salafis.com/",
    engine: "cfm_network",
    accent: "#0F766E",
    defaultCategory: "manhaj",
  },
  {
    id: "wahhabis",
    label: "Wahhabis.com",
    shortLabel: "Wahhabis",
    author: "Abu Iyaad Network",
    domain: "wahhabis.com",
    entryUrl: "https://www.wahhabis.com/",
    engine: "cfm_network",
    accent: "#3F6212",
    defaultCategory: "aqeedah",
  },
  {
    id: "kharijites",
    label: "Kharijites.com",
    shortLabel: "Kharijites",
    author: "Abu Iyaad Network",
    domain: "kharijites.com",
    entryUrl: "https://www.kharijites.com/kj/",
    engine: "cfm_network",
    accent: "#991B1B",
    defaultCategory: "manhaj",
  },
  {
    id: "islamagainstextremism",
    label: "IslamAgainstExtremism.com",
    shortLabel: "IAE",
    author: "Abu Iyaad Network",
    domain: "islamagainstextremism.com",
    entryUrl: "https://www.islamagainstextremism.com/",
    engine: "cfm_network",
    accent: "#1E40AF",
    defaultCategory: "manhaj",
  },
]

export const TRANSLATION_SOURCE_MAP = Object.fromEntries(
  TRANSLATION_SOURCES.map((s) => [s.id, s])
)

export function detectSourceFromUrl(url = "") {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "").toLowerCase()
    const match = TRANSLATION_SOURCES.find(
      (s) => host === s.domain || host.endsWith("." + s.domain)
    )
    if (match) return match
  } catch {
    // ignore malformed URL
  }
  return TRANSLATION_SOURCE_MAP.abuiyaad
}
