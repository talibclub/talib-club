import { SITE } from "../data/index.js"
import { useSiteSettings } from "../lib/contentStore.js"
import { getPagePath } from "../utils/url.js"
import { isPlainLeftClick } from "../utils/linkNavigation.js"

const FOOTER_COLUMNS = [
  {
    title: "คลังความรู้",
    links: [
      { id: "articles", label: "บทความวิชาการ" },
      { id: "library", label: "ห้องสมุด PDF & วารสาร" },
      { id: "media", label: "คลังมีเดียและบรรยาย" },
      { id: "scholars", label: "ทำเนียบนักวิชาการ" },
    ],
  },
  {
    title: "เครื่องมือผู้เรียน",
    links: [
      { id: "quran", label: "อัลกุรอาน & แผนภาพ" },
      { id: "duas", label: "อัซการ์ & ดุอาอ์ศอเฮียะฮ์" },
      { id: "reader", label: "ห้องอ่าน & สมุดโน้ต" },
      { id: "openhouse", label: "แหล่งเรียนรู้ (Open House)" },
    ],
  },
  {
    title: "เกี่ยวกับเรา",
    links: [
      { id: "books", label: "แคมเปญแจกหนังสือ" },
      { id: "donate", label: "ร่วมสมทบทุน" },
      { id: "tracking", label: "ตรวจสอบพัสดุหนังสือ" },
      { id: "member", label: "แดชบอร์ดสมาชิก" },
    ],
  },
]

export default function SiteFooter({ go }) {
  const { site } = useSiteSettings(SITE)

  const socialLinks = [
    { key: "facebook", label: "Facebook", icon: "ti-brand-facebook" },
    { key: "youtube", label: "YouTube", icon: "ti-brand-youtube" },
    { key: "spotify", label: "Spotify", icon: "ti-brand-spotify" },
    { key: "instagram", label: "Instagram", icon: "ti-brand-instagram" },
    { key: "tiktok", label: "TikTok", icon: "ti-brand-tiktok" },
  ]
    .map(item => ({ ...item, url: site?.social?.[item.key] }))
    .filter(item => item.url && /^https?:\/\//i.test(item.url))

  const handleLinkClick = (id) => (e) => {
    if (!isPlainLeftClick(e)) return
    e.preventDefault()
    go(id)
  }

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-top">
          <div className="site-footer-brand">
            <div className="site-footer-brand-text">
              <div
                className="site-footer-wordmark"
                onClick={() => go("home")}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") go("home") }}
              >
                Talib
              </div>
              <p className="site-footer-motto">
                Quran, Sunnah <span>and the understanding of Salaf</span>
              </p>
              <p className="site-footer-desc">
                {site?.desc || "คลังความรู้อิสลามวิชาการภาษาไทย เพื่อการเรียนรู้ที่สะดวก สบายตา และเข้าถึงได้ทุกที่"}
              </p>
            </div>
            <div className="site-footer-socials">
              {socialLinks.map(item => (
                <a
                  key={item.key}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={item.label}
                  title={item.label}
                  className="site-footer-social-btn"
                >
                  <i className={`ti ${item.icon}`} style={{ fontSize: 16 }} />
                </a>
              ))}
            </div>
          </div>

          <div className="site-footer-links-grid">
            {FOOTER_COLUMNS.map(col => (
              <div key={col.title} className="site-footer-col">
                <div className="site-footer-col-title">{col.title}</div>
                <ul>
                  {col.links.map(link => (
                    <li key={link.id}>
                      <a href={getPagePath(link.id)} onClick={handleLinkClick(link.id)}>
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="site-footer-bottom">
          <span>All Rights Reserved for Talib Club {new Date().getFullYear()} ©</span>
          <span>{site?.location || "ประเทศไทย"}</span>
        </div>
      </div>
    </footer>
  )
}
