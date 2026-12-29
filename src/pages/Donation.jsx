import React from "react"
import { toast } from "react-hot-toast"
import { SITE } from "../data/index.js"
import { useSiteSettings } from "../lib/contentStore.js"
import SEOHead, { BASE_URL } from '../components/SEOHead.jsx'

export default function Donation() {
  // ดึงข้อมูลการตั้งค่าเว็บล่าสุดจากฐานข้อมูล
  const { site } = useSiteSettings(SITE)

  // ข้อมูลบัญชีธนาคารจากโปสเตอร์
  const bankAccounts = [
    {
      id: 1,
      bankName: "ธนาคารไทยพาณิชย์ (SCB)",
      accountName: "นายสอบรีย์ บิลังโหลด",
      accountNumber: "704-287501-5",
      tag: "สมทบทุน",
      logo: "/scb-logo.png",
      qrImage: "/scb-qr.png"
    }
  ]

  // ฟังก์ชันกดคัดลอกเลขบัญชี
  const handleCopy = async (number) => {
    try {
      await navigator.clipboard.writeText(number.replace(/-/g, ""))
    } catch {
      toast.error("คัดลอกไม่สำเร็จ กรุณาคัดลอกด้วยตนเอง")
      return
    }
    toast.success("คัดลอกเลขบัญชีเรียบร้อยแล้ว", {
      icon: '✅',
      style: {
        background: '#e0f2f1',
        color: '#047857',
        border: '1px solid #10b981'
      },
    })
  }

  const purposes = [
    "แปลและแจกหนังสือทั้งรูปแบบเล่มและไฟล์",
    "พัฒนาเว็บไซต์และระบบการเรียนรู้ออนไลน์",
    "ค่าใช้จ่ายอาคารและที่จัดเก็บหนังสือ/อุปกรณ์",
    "ผลิตสื่อและเนื้อหาวิชาการออนไลน์",
    "พัฒนากลุ่มและอุปกรณ์สำหรับงานดะวะฮฺ",
    "และกิจกรรมสาธารณประโยชน์อื่นๆ ของกลุ่ม",
  ]

  const socials = [
    { key: "facebook", url: site?.social?.facebook, label: "Facebook", icon: "ti-brand-facebook", color: "#1877F2" },
    { key: "instagram", url: site?.social?.instagram, label: "Instagram", icon: "ti-brand-instagram", color: "#E4405F" },
    { key: "tiktok", url: site?.social?.tiktok, label: "TikTok", icon: "ti-brand-tiktok", color: "var(--teal)" },
    { key: "youtube", url: site?.social?.youtube, label: "YouTube", icon: "ti-brand-youtube", color: "#FF0000" },
    { key: "spotify", url: site?.social?.spotify, label: "Spotify", icon: "ti-brand-spotify", color: "#1DB954" },
  ].filter((s) => Boolean(s.url))

  return (
    <div style={{ maxWidth: 860, margin: "0 auto", padding: "0 4px 56px" }}>
      <SEOHead
        title="ร่วมบริจาคสนับสนุน Talib Club | Talib Club"
        description="ร่วมสมทบทุนเพื่อเผยแพร่ความรู้อิสลามวิชาการในภาษาไทย สนับสนุนการแปล จัดพิมพ์ และเผยแพร่หนังสืออิสลาม"
        canonical={`${BASE_URL}/donate`}
      />

      <style>{`
        .donate-hero-card {
          display: grid;
          grid-template-columns: 200px minmax(0, 1fr);
          gap: 28px;
          align-items: center;
          padding: 26px;
          border-radius: 18px;
          border: 1px solid var(--br);
          border-top: 4px solid var(--teal);
          background: linear-gradient(135deg, var(--teal-bg) 0%, var(--card) 58%);
          margin-bottom: 20px;
        }
        .donate-qr-box {
          background: #fff;
          padding: 14px;
          border-radius: 14px;
          border: 1px solid var(--br);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          box-shadow: 0 4px 14px rgba(15, 110, 86, 0.07);
        }
        .donate-acct-strip {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 10px 12px 10px 16px;
          border-radius: 12px;
          background: var(--bg2);
          border: 1px solid var(--br);
          margin-top: 14px;
        }
        .donate-info-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 20px;
          align-items: stretch;
        }
        .donate-social-btn {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          border: 1px solid var(--br);
          background: var(--bg2);
          color: var(--text);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 19px;
          text-decoration: none;
          transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), border-color 0.2s, color 0.2s, background 0.2s;
        }
        .donate-social-btn:hover {
          transform: translateY(-3px);
          border-color: var(--teal);
          background: var(--card);
        }
        @media (max-width: 700px) {
          .donate-hero-card {
            grid-template-columns: 1fr;
            gap: 20px;
            padding: 20px 18px;
            text-align: center;
          }
          .donate-qr-box {
            width: 196px;
            margin: 0 auto;
          }
          .donate-bank-head {
            justify-content: center;
          }
          .donate-acct-strip {
            flex-direction: row;
            text-align: left;
          }
          .donate-info-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      {/* Clean Page Header */}
      <div style={{ marginBottom: 22 }}>
        <h1 style={{ fontSize: "clamp(24px, 3.6vw, 30px)", color: "var(--text)", marginBottom: 6 }}>ร่วมสมทบทุน</h1>
        <p style={{ color: "var(--t2)", fontSize: 15, margin: 0 }}>เป็นส่วนหนึ่งในการทำงานดะวะฮฺและเผยแพร่ความรู้อิสลามวิชาการของกลุ่มฏอลิบ</p>
      </div>

      {/* Symmetrical Hero Bank & QR Card */}
      {bankAccounts.map((acc) => (
        <section key={acc.id} className="card donate-hero-card">
          <div className="donate-qr-box">
            <img src={acc.qrImage} alt="QR Code สำหรับโอนเงิน" style={{ width: 148, height: 148, objectFit: "contain", display: "block" }} />
            <span style={{ fontSize: 12, color: "var(--teal)", marginTop: 8, fontWeight: 600 }}>สแกนเพื่อโอนเงิน</span>
          </div>

          <div style={{ minWidth: 0 }}>
            <div className="donate-bank-head" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
              <img src={acc.logo} alt={acc.bankName} style={{ width: 34, height: 34, borderRadius: 8, objectFit: "contain", flexShrink: 0 }} />
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "var(--text)" }}>{acc.bankName}</h2>
              <span style={{ fontSize: 11.5, fontWeight: 600, background: "var(--teal-bg)", color: "var(--teal)", padding: "3px 10px", borderRadius: 99, whiteSpace: "nowrap" }}>
                {acc.tag}
              </span>
            </div>

            <div style={{ fontSize: 14, color: "var(--t2)", marginBottom: 4 }}>
              ชื่อบัญชี: <strong style={{ color: "var(--text)", fontWeight: 600 }}>{acc.accountName}</strong>
            </div>

            <div className="donate-acct-strip">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, color: "var(--t3)", marginBottom: 2 }}>เลขที่บัญชี</div>
                <strong style={{ fontSize: "clamp(17px, 2.6vw, 20px)", color: "var(--text)", letterSpacing: "0.04em", fontVariantNumeric: "tabular-nums" }}>
                  {acc.accountNumber}
                </strong>
              </div>
              <button
                type="button"
                className="btn btn-teal"
                onClick={() => handleCopy(acc.accountNumber)}
                style={{ height: 38, padding: "0 16px", borderRadius: 10, fontSize: 13, flexShrink: 0 }}
              >
                <i className="ti ti-copy" /> คัดลอก
              </button>
            </div>
          </div>
        </section>
      ))}

      {/* Balanced Equal-Height 2-Column Info Grid */}
      <div className="donate-info-grid">
        {/* Left: Purpose of Donation */}
        <section className="card" style={{ padding: 24, borderRadius: 16, display: "flex", flexDirection: "column" }}>
          <h3 style={{ margin: "0 0 16px 0", fontSize: 16.5, fontWeight: 700, color: "var(--text)", display: "flex", alignItems: "center", gap: 8 }}>
            <i className="ti ti-heart-handshake" style={{ color: "var(--teal)", fontSize: 19 }} />
            เงินบริจาคจะถูกนำไปใช้ในการ
          </h3>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 11, color: "var(--t2)", fontSize: 14, lineHeight: 1.55 }}>
            {purposes.map((item, idx) => (
              <li key={idx} style={{ display: "flex", alignItems: "flex-start", gap: 9 }}>
                <i className="ti ti-circle-check-filled" style={{ color: "var(--teal)", fontSize: 16, marginTop: 3, flexShrink: 0 }} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Right: Steps + Social Channels (equal height with Left) */}
        <section className="card" style={{ padding: 24, borderRadius: 16, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 20 }}>
          <div>
            <h3 style={{ margin: "0 0 18px 0", fontSize: 16.5, fontWeight: 700, color: "var(--text)", display: "flex", alignItems: "center", gap: 8 }}>
              <i className="ti ti-check" style={{ color: "var(--teal)", fontSize: 19 }} />
              วิธีการบริจาค
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <StepItem number="1" title="สแกน QR Code หรือคัดลอกเลขบัญชี" desc="ใช้แอปพลิเคชันธนาคารของคุณสแกน QR Code หรือคัดลอกเลขบัญชี SCB ด้านบน" />
              <StepItem number="2" title="สนับสนุนการทำงานของกลุ่ม" desc="ญะซากุมุลลอฮุค็อยร็อน (ขออัลลอฮฺทรงตอบแทนความดีงามแก่ท่าน) สำหรับการมีส่วนร่วมในงานดะวะฮฺ" />
            </div>
          </div>

          {socials.length > 0 && (
            <div style={{ paddingTop: 16, borderTop: "1px solid var(--br2)" }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--t2)", marginBottom: 10 }}>
                ติดตามผลงานของ Talib Club
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {socials.map((s) => (
                  <a
                    key={s.key}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    title={s.label}
                    className="donate-social-btn"
                    onMouseEnter={(e) => { e.currentTarget.style.color = s.color }}
                    onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text)" }}
                  >
                    <i className={`ti ${s.icon}`} />
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

// Component ย่อยสำหรับแสดงตัวเลขขั้นตอน
function StepItem({ number, title, desc }) {
  return (
    <div style={{ display: "flex", gap: 16 }}>
      <div style={{ 
        width: 28, height: 28, borderRadius: "50%", background: "var(--teal)", color: "#fff", 
        display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: "bold", flexShrink: 0 
      }}>
        {number}
      </div>
      <div>
        <h4 style={{ margin: "0 0 4px 0", fontSize: 15, color: "var(--text)" }}>{title}</h4>
        <p style={{ margin: 0, fontSize: 13, color: "var(--t2)", lineHeight: 1.5 }}>{desc}</p>
      </div>
    </div>
  )
}