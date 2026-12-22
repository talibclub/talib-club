import { useMemo, useState } from "react"
import { SURA_LIST } from "../data/surahs.js"

const DAILY_AYAHS = [
  {
    sura: 2,
    aya: 286,
    ar: "لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا",
    th: "อัลลอฮ์จะไม่ทรงบังคับชีวิตหนึ่งชีวิตใด เว้นแต่เท่าที่ชีวิตนั้นสามารถแบกรับได้",
    ref: "อัล-บะเกาะเราะฮ์ 2:286",
  },
  {
    sura: 94,
    aya: 6,
    ar: "إِنَّ مَعَ الْعُسْرِ يُسْرًا",
    th: "แท้จริงพร้อมกับความยากลำบากนั้นมีความง่ายดาย",
    ref: "อัช-ชัรห์ 94:6",
  },
  {
    sura: 13,
    aya: 28,
    ar: "أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ",
    th: "พึงทราบเถิดว่า ด้วยการรำลึกถึงอัลลอฮ์เท่านั้นที่จิตใจทั้งหลายจะสงบมั่น",
    ref: "อัร-เราะอ์ดุ 13:28",
  },
  {
    sura: 65,
    aya: 3,
    ar: "وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ",
    th: "และผู้ใดมอบหมายต่ออัลลอฮ์ พระองค์ก็จะทรงพอเพียงแก่เขา",
    ref: "อัฏ-เฏาะลาก 65:3",
  },
  {
    sura: 20,
    aya: 114,
    ar: "وَقُل رَّبِّ زِدْنِي عِلْمًا",
    th: "และจงกล่าวเถิดว่า 'โอ้พระเจ้าของข้าพระองค์ โปรดเพิ่มพูนความรู้ให้แก่ข้าพระองค์ด้วยเถิด'",
    ref: "ฏอฮา 20:114",
  },
  {
    sura: 2,
    aya: 152,
    ar: "فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ",
    th: "ดังนั้นพวกเจ้าจงรำลึกถึงข้าเถิด ข้าก็จะรำลึกถึงพวกเจ้า และจงขอบคุณข้าเถิด และอย่าเนรคุณต่อข้าเลย",
    ref: "อัล-บะเกาะเราะฮ์ 2:152",
  },
  {
    sura: 39,
    aya: 53,
    ar: "لَا تَقْنَطُوا مِن رَّحْمَةِ اللَّهِ ۚ إِنَّ اللَّهَ يَغْفِرُ الذُّنُوبَ جَمِيعًا",
    th: "พวกเจ้าอย่าได้สิ้นหวังต่อความเมตตาของอัลลอฮ์ แท้จริงอัลลอฮ์ทรงอภัยโทษความผิดบาปทั้งมวล",
    ref: "อัซ-ซุมัร 39:53",
  },
]

function readLastQuranPosition() {
  try {
    const raw = localStorage.getItem("quran-last-read") || localStorage.getItem("quran_last_read")
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.sura) return null
    const suraInfo = SURA_LIST.find(s => Number(s.number) === Number(parsed.sura))
    return {
      sura: Number(parsed.sura),
      aya: Number(parsed.aya || 1),
      name: suraInfo?.englishName || parsed.suraName || `ซูเราะฮ์ที่ ${parsed.sura}`,
    }
  } catch {
    return null
  }
}

export default function QuranWidgetCard({ go, compact = false }) {
  const [showPinHint, setShowPinHint] = useState(false)
  const [lastRead] = useState(readLastQuranPosition)

  const dailyAyah = useMemo(() => {
    const now = new Date()
    const dayOfYear = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000)
    return DAILY_AYAHS[dayOfYear % DAILY_AYAHS.length]
  }, [])

  return (
    <section className={`quran-widget-card ${compact ? "is-compact" : ""}`} aria-label="วิตเจ็ตอัลกุรอาน">
      <div className="qw-top">
        <span className="qw-badge">
          <i className="ti ti-book-2" /> อัลกุรอานประจำวัน
        </span>
        <button
          type="button"
          className="qw-pin-btn"
          onClick={() => setShowPinHint(v => !v)}
          title="วิธีปักหมุดอัลกุรอานไว้หน้าจอมือถือ"
        >
          <i className="ti ti-device-mobile-plus" />
          <span>ปักหมุด</span>
        </button>
      </div>

      <div className="qw-ar" dir="rtl">{dailyAyah.ar}</div>
      <p className="qw-th">&ldquo;{dailyAyah.th}&rdquo;</p>
      <div className="qw-ref">{dailyAyah.ref}</div>

      {showPinHint && (
        <div className="qw-pin-hint">
          <strong>เพิ่มเป็นไอคอนลัดหน้าจอมือถือ:</strong> เปิดหน้า <code>/quran</code> บน Safari (iOS) กดปุ่มแชร์ → <em>เพิ่มไปยังหน้าจอโฮม</em> หรือบน Chrome (Android) กดจุด 3 จุด → <em>ติดตั้งแอป</em> แล้วกดค้างที่ไอคอนเพื่อเข้าอัลกุรอาน/แผนภาพได้ใน 1 แตะ
        </div>
      )}

      <div className="qw-actions">
        <button
          type="button"
          className="btn btn-teal btn-sm"
          onClick={() => {
            if (lastRead) {
              window.location.href = `/quran?sura=${lastRead.sura}&ayah=${lastRead.aya}`
            } else if (go) {
              go("quran")
            } else {
              window.location.href = `/quran?sura=${dailyAyah.sura}&ayah=${dailyAyah.aya}`
            }
          }}
        >
          <i className="ti ti-book-2" />
          {lastRead ? `อ่านต่อ ${lastRead.name} (${lastRead.sura}:${lastRead.aya})` : "เริ่มอ่านอัลกุรอาน"}
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => {
            const targetSura = lastRead ? lastRead.sura : dailyAyah.sura
            window.location.href = `/quran?sura=${targetSura}&mode=mindmap`
          }}
        >
          <i className="ti ti-sitemap" /> แผนภาพซูเราะฮ์
        </button>
      </div>
    </section>
  )
}
