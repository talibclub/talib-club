import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import YouTubeTranscriptSearch from "./media/YouTubeTranscriptSearch.jsx"

export default function VideoSearch({ go, ctx, authState }) {
  return (
    <div>
      <SEOHead
        title="ค้นคำพูดในคลิปอัซซาบิกูน (3 โหมด) | Talib Club"
        description="เคยฟังบรรยายจากช่องสำนักพิมพ์อัซซาบิกูน แต่จำไม่ได้ว่าอยู่คลิปไหน? ค้นหาคำพูดและเนื้อหาลึกถึงระดับวินาที ด้วยโหมดตรงคำ โหมดอัจฉริยะ และโหมด AI จำเลือนราง"
        canonical={`${BASE_URL}/video-search`}
      />

      <div
        style={{
          marginBottom: 24,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h1 style={{ marginBottom: 6 }}>ค้นคำพูดในคลิปอัซซาบิกูน</h1>
          <p style={{ margin: 0, lineHeight: 1.6 }}>
            เคยฟังบรรยายจากช่อง{" "}
            <a
              href="https://www.youtube.com/@AssabiqoonPublisher"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--teal)", fontWeight: 500, textDecoration: "none" }}
            >
              สำนักพิมพ์อัซซาบิกูน (@AssabiqoonPublisher) <i className="ti ti-external-link" style={{ fontSize: 13 }} />
            </a>{" "}
            แต่จำไม่ได้ว่าอยู่คลิปไหน? พิมพ์คำหรือเรื่องที่จำได้เพื่อค้นหาลึกถึงระดับวินาที
          </p>
        </div>

        <button
          type="button"
          className="btn btn-outline"
          onClick={() => go?.("media")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 13,
            padding: "8px 14px",
            borderRadius: 10,
          }}
        >
          <i className="ti ti-playlist" /> มีเดียของ Talib Club
        </button>
      </div>

      <YouTubeTranscriptSearch
        authState={authState}
        initialQuery={ctx?.q || ""}
        initialMode={ctx?.mode || "exact"}
        onSyncUrl={({ q, mode }) =>
          go?.("video-search", { q, mode }, { replace: true, noScroll: true })
        }
      />
    </div>
  )
}
