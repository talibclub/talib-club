import { useEffect, useState } from "react"
import { usePWA } from "../hooks/usePWA.js"
import {
  ANDROID_APK_URL,
  ANDROID_RELEASES_URL,
  INSTALL_PICKER_EVENT,
  detectDevicePlatform,
} from "../utils/appInstall.js"

/**
 * OS-aware App Install Sheet:
 * - Android: lets user choose between Native .APK (GitHub Releases) or Web App (PWA)
 * - iOS: Web App (PWA) only with 2-step Safari Add to Home Screen guide
 * - Desktop: Web App (PWA) install + optional Android APK download link
 */
export default function AppInstallSheet() {
  const [open, setOpen] = useState(false)
  const [showPwaGuide, setShowPwaGuide] = useState(false)
  const { isInstallable, isInstalled, installApp } = usePWA()
  const platform = detectDevicePlatform()

  useEffect(() => {
    const onOpen = () => {
      setShowPwaGuide(false)
      setOpen(true)
    }
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false)
    }
    window.addEventListener(INSTALL_PICKER_EVENT, onOpen)
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener(INSTALL_PICKER_EVENT, onOpen)
      window.removeEventListener("keydown", onKey)
    }
  }, [])

  if (!open) return null

  const handleInstallPwa = async () => {
    if (isInstallable) {
      await installApp()
      setOpen(false)
    } else {
      setShowPwaGuide(true)
    }
  }

  return (
    <div
      className="install-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-sheet-title"
      onClick={() => setOpen(false)}
    >
      <div className="install-sheet-card" onClick={(e) => e.stopPropagation()}>
        <div className="install-sheet-handle" aria-hidden="true" />

        <div className="install-sheet-head">
          <div className="install-sheet-brand">
            <img src="/icon-192.png" alt="Talib Club" className="install-sheet-icon" />
            <div>
              <h3 id="install-sheet-title" className="install-sheet-title">
                ติดตั้งแอป Talib Club
              </h3>
              <p className="install-sheet-sub">
                {platform === "android"
                  ? "เลือกรูปแบบการติดตั้งสำหรับ Android"
                  : platform === "ios"
                    ? "ติดตั้งเป็นเว็บแอปสำหรับ iPhone / iPad"
                    : "เข้าใช้งานได้เร็วขึ้นจากหน้าจอหลักของคุณ"}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="install-sheet-close"
            onClick={() => setOpen(false)}
            aria-label="ปิดหน้าต่างติดตั้งแอป"
          >
            <i className="ti ti-x" />
          </button>
        </div>

        {/* ANDROID: Choice between .APK and Web App (PWA) */}
        {platform === "android" && (
          <div className="install-sheet-options">
            <div className="install-option-card install-option-card--primary">
              <div className="install-option-top">
                <span className="install-option-icon install-option-icon--apk">
                  <i className="ti ti-brand-android" />
                </span>
                <div className="install-option-meta">
                  <div className="install-option-title">
                    ไฟล์ .APK (แอป Android แท้)
                    <span className="install-option-badge">แนะนำ</span>
                  </div>
                  <div className="install-option-desc">
                    ติดตั้งเป็นแอปเนทีฟเต็มรูปแบบ รองรับวิดเจ็ตหน้าจอโฮมและเสียงพื้นหลังเสถียร
                  </div>
                </div>
              </div>
              <div className="install-option-actions">
                <a
                  href={ANDROID_APK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="install-btn install-btn--primary"
                  onClick={() => setOpen(false)}
                >
                  <i className="ti ti-download" />
                  <span>ดาวน์โหลดไฟล์ .APK</span>
                </a>
                <a
                  href={ANDROID_RELEASES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="install-link-subtle"
                >
                  ดูเวอร์ชันล่าสุดบน GitHub
                </a>
              </div>
            </div>

            <div className="install-option-card">
              <div className="install-option-top">
                <span className="install-option-icon">
                  <i className="ti ti-world" />
                </span>
                <div className="install-option-meta">
                  <div className="install-option-title">เว็บแอป (PWA)</div>
                  <div className="install-option-desc">
                    เบา ไม่ต้องโหลดไฟล์ อัปเดตอัตโนมัติทันทีที่เปิดใช้งาน
                  </div>
                </div>
              </div>
              {isInstalled ? (
                <div className="install-status-note">
                  <i className="ti ti-circle-check" /> คุณติดตั้งเว็บแอปไว้เรียบร้อยแล้ว
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className="install-btn install-btn--secondary"
                    onClick={handleInstallPwa}
                  >
                    <i className="ti ti-device-mobile-plus" />
                    <span>{isInstallable ? "ติดตั้งเว็บแอปทันที" : "ดูวิธีเพิ่มเว็บแอปลงหน้าจอ"}</span>
                  </button>
                  {showPwaGuide && (
                    <div className="install-guide-box">
                      1. แตะปุ่มเมนู <strong>จุด 3 จุด (⋮)</strong> มุมขวาบนของ Chrome<br />
                      2. เลือก <strong>ติดตั้งแอป</strong> หรือ <strong>เพิ่มลงในหน้าจอหลัก</strong>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* iOS: Web App (PWA) ONLY */}
        {platform === "ios" && (
          <div className="install-sheet-options">
            <div className="install-option-card install-option-card--primary">
              <div className="install-option-top">
                <span className="install-option-icon">
                  <i className="ti ti-device-mobile-plus" />
                </span>
                <div className="install-option-meta">
                  <div className="install-option-title">ติดตั้งเป็นเว็บแอป (PWA)</div>
                  <div className="install-option-desc">
                    เปิดเต็มจอเหมือนแอปเนทีฟจากหน้าจอโฮมของ iPhone / iPad
                  </div>
                </div>
              </div>
              {isInstalled ? (
                <div className="install-status-note">
                  <i className="ti ti-circle-check" /> คุณติดตั้งเว็บแอปไว้เรียบร้อยแล้ว
                </div>
              ) : (
                <div className="install-guide-box">
                  <div>
                    <strong>1.</strong> เปิดเว็บนี้ด้วย <strong>Safari</strong> แล้วแตะปุ่มแชร์{" "}
                    <i className="ti ti-share-2" style={{ verticalAlign: "middle" }} /> ด้านล่างหน้าจอ
                  </div>
                  <div>
                    <strong>2.</strong> เลื่อนลงแล้วเลือก <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* DESKTOP */}
        {platform === "desktop" && (
          <div className="install-sheet-options">
            <div className="install-option-card install-option-card--primary">
              <div className="install-option-top">
                <span className="install-option-icon">
                  <i className="ti ti-device-desktop-plus" />
                </span>
                <div className="install-option-meta">
                  <div className="install-option-title">ติดตั้งเว็บแอปบนคอมพิวเตอร์</div>
                  <div className="install-option-desc">
                    เปิดใช้งานแบบหน้าต่างแอปแยกได้ทันทีจากเดสก์ท็อป
                  </div>
                </div>
              </div>
              {isInstalled ? (
                <div className="install-status-note">
                  <i className="ti ti-circle-check" /> ติดตั้งเว็บแอปบนอุปกรณ์นี้แล้ว
                </div>
              ) : isInstallable ? (
                <button
                  type="button"
                  className="install-btn install-btn--primary"
                  onClick={handleInstallPwa}
                >
                  <i className="ti ti-download" />
                  <span>ติดตั้งเว็บแอปทันที</span>
                </button>
              ) : (
                <div className="install-guide-box">
                  คลิกไอคอน <strong>ติดตั้งแอป</strong> ที่แถบที่อยู่เว็บด้านขวาบนของ Chrome / Edge
                </div>
              )}
            </div>

            <div className="install-desktop-apk-row">
              <span>ใช้มือถือ Android?</span>
              <a
                href={ANDROID_APK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="install-link-subtle"
              >
                ดาวน์โหลดไฟล์ .APK ล่าสุด →
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
