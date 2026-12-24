import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import YouTubeTranscriptSearch from "./media/YouTubeTranscriptSearch.jsx"

export default function VideoSearch({ go, ctx, authState }) {
  return (
    <div className="yts-page-wrap">
      <SEOHead
        title="ค้นคำพูดในคลิปบรรยาย | Talib Club"
        description="เคยฟังบรรยายจากช่องสำนักพิมพ์อัซซาบิกูนหรือมูลนิธิเพื่อนมุสลิม แต่จำไม่ได้ว่าอยู่คลิปไหน? ค้นหาได้ทั้งแบบจำคำพูดได้ จำหัวข้อได้ และจำได้คร่าวๆ ด้วย AI ลึกถึงระดับวินาที"
        canonical={`${BASE_URL}/video-search`}
      />

      <YouTubeTranscriptSearch
        authState={authState}
        initialQuery={ctx?.q || ""}
        initialMode={ctx?.mode || "exact"}
        initialChannel={ctx?.channel || "all"}
        onSyncUrl={({ q, mode, channel }) => {
          const params = {}
          if (q) params.q = q
          if (mode) params.mode = mode
          if (channel && channel !== "all") params.channel = channel
          go?.("video-search", Object.keys(params).length ? params : null, { replace: true, noScroll: true })
        }}
      />
    </div>
  )
}
