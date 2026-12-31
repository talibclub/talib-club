import { useState, useEffect } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"

export default function Auth({ authState, go }) {
  const location = useLocation()
  const navigate = useNavigate()
  const redirectTarget = location.state?.from || "/member"

  useEffect(() => {
    if (authState?.user) {
      navigate(redirectTarget, { replace: true })
    }
  }, [authState?.user, redirectTarget, navigate])

  const [mode, setMode] = useState("login")
  const [displayName, setDisplayName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [status, setStatus] = useState("")

  const switchMode = (nextMode) => {
    setMode(nextMode)
    setError("")
    setStatus("")
  }

  function validateForm() {
    if (mode === "register" && !displayName.trim()) return "กรุณากรอกชื่อที่แสดงในบัญชี"
    if (!email.trim()) return "กรุณากรอกอีเมลก่อนครับ"
    if (!password) return "กรุณากรอกรหัสผ่านก่อนครับ"
    if (password.length < 6) return "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษรครับ"
    return ""
  }

  async function submit(e) {
    e.preventDefault()
    const validationError = validateForm()
    if (validationError) {
      setError(validationError)
      setStatus("")
      return
    }

    setBusy(true)
    setError("")
    setStatus("")
    try {
      const cleanEmail = email.trim()
      if (mode === "register") {
        await authState.register({ email: cleanEmail, password, displayName })
      } else {
        await authState.login(cleanEmail, password)
      }
      setStatus("")
      navigate(redirectTarget, { replace: true })
    } catch (err) {
      console.error(err)
      setStatus("")
      setError(mode === "register" ? "สมัครสมาชิกไม่สำเร็จ อีเมลนี้อาจถูกใช้แล้วหรือรหัสผ่านไม่ตรงเงื่อนไข" : "เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบอีเมลหรือรหัสผ่าน")
    }
    setBusy(false)
  }

  async function signInGoogle() {
    setBusy(true)
    setError("")
    setStatus("")
    try {
      const res = await authState.loginWithGoogle()
      if (!res?.redirecting) {
        setStatus("")
        navigate(redirectTarget, { replace: true })
      }
    } catch (err) {
      console.error(err)
      setStatus("")
      const msg = String(err?.message || "")
      if (msg.includes("cancelled")) {
        setError("")
      } else if (msg === "MISSING_GOOGLE_WEB_CLIENT_ID") {
        setError("ยังไม่ได้ตั้งค่า VITE_GOOGLE_WEB_CLIENT_ID สำหรับล็อกอิน Google ในแอป Android (สามารถใช้อีเมลและรหัสผ่านได้ทันที)")
      } else if (msg === "WEBVIEW_GOOGLE_UNSUPPORTED") {
        setError("กรุณาอัปเดตแอป Talib Club เป็นเวอร์ชันล่าสุด หรือเข้าสู่ระบบด้วยอีเมลและรหัสผ่าน")
      } else {
        setError("เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง")
      }
    }
    setBusy(false)
  }

  async function forgotPassword() {
    if (!email.trim()) {
      setError("กรุณากรอกอีเมลบัญชีก่อนครับ")
      setStatus("")
      return
    }
    setBusy(true)
    setError("")
    setStatus("")
    try {
      await authState.sendPasswordResetForEmail(email.trim())
      setStatus("ส่งคำขอแล้ว หากอีเมลนี้มีบัญชีอยู่ คุณจะได้รับลิงก์ในไม่ช้า")
    } catch (err) {
      console.error(err)
      setStatus("")
      setError("ดำเนินการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง")
    }
    setBusy(false)
  }

  if (authState?.user) return null

  return (
    <div className="auth-page">
      <SEOHead
        title={mode === "login" ? "เข้าสู่ระบบสมาชิก | Talib Club" : "สมัครสมาชิก | Talib Club"}
        description="เข้าสู่ระบบหรือสมัครสมาชิก Talib Club เพื่อบันทึกบทความ อายะฮ์ ดาวน์โหลดตำราวิชาการ และใช้งานห้องอ่านหนังสือ"
        canonical={`${BASE_URL}/auth`}
      />

      <form onSubmit={submit} className="card auth-card" noValidate>
        {/* Minimal Editorial Header — Balanced Copy, Zero Redundant Wordmark */}
        <div style={{ textAlign: "center", marginBottom: 2 }}>
          <div
            style={{
              width: 42,
              height: 42,
              margin: "0 auto 12px",
              borderRadius: 13,
              background: "var(--teal-bg)",
              color: "var(--teal)",
              display: "grid",
              placeItems: "center",
              fontSize: 20,
            }}
          >
            <i className="ti ti-book-2" />
          </div>
          <h1 style={{ fontSize: 19, fontWeight: 600, margin: "0 0 6px", color: "var(--text)", letterSpacing: "-0.01em" }}>
            {mode === "login" ? "ยินดีต้อนรับกลับมา" : "สร้างบัญชีสมาชิกใหม่"}
          </h1>
          <p
            style={{
              margin: "0 auto",
              maxWidth: 270,
              fontSize: 12.5,
              color: "var(--t2)",
              lineHeight: 1.6,
              textWrap: "balance",
            }}
          >
            {mode === "login"
              ? "ดาวน์โหลดตำรา บันทึกอายะฮ์ และติดตามการอ่านของคุณต่อจากเดิม"
              : "สมัครฟรีเพื่อบันทึกบทความ ข้อคิดอัลกุรอาน และใช้งานห้องอ่านหนังสือ"}
          </p>
        </div>

        {/* Unified 2-Column Segmented Control */}
        <div
          role="tablist"
          aria-label="เลือกโหมดบัญชี"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 3,
            padding: 3,
            borderRadius: 12,
            background: "var(--bg2)",
            border: "0.5px solid var(--br2)",
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            onClick={() => switchMode("login")}
            style={{
              height: 36,
              borderRadius: 9,
              border: "none",
              background: mode === "login" ? "var(--card)" : "transparent",
              color: mode === "login" ? "var(--teal)" : "var(--t2)",
              boxShadow: mode === "login" ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
              fontSize: 13,
              fontWeight: mode === "login" ? 600 : 400,
              cursor: "pointer",
              fontFamily: "inherit",
              transition: "all 0.16s ease",
            }}
          >
            เข้าสู่ระบบ
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            onClick={() => switchMode("register")}
            style={{
              height: 36,
              borderRadius: 9,
              border: "none",
              background: mode === "register" ? "var(--card)" : "transparent",
              color: mode === "register" ? "var(--teal)" : "var(--t2)",
              boxShadow: mode === "register" ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
              fontSize: 13,
              fontWeight: mode === "register" ? 600 : 400,
              cursor: "pointer",
              fontFamily: "inherit",
              transition: "all 0.16s ease",
            }}
          >
            สมัครสมาชิก
          </button>
        </div>

        {/* Crisp Tactile Google Sign-In Button */}
        <button
          type="button"
          className="auth-google"
          disabled={busy}
          onClick={signInGoogle}
          style={{
            height: 44,
            borderRadius: 12,
            border: "1px solid var(--br)",
            background: "var(--card)",
            color: "var(--text)",
            fontSize: 13.5,
            fontWeight: 500,
            fontFamily: "inherit",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
          }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
          </svg>
          <span>ดำเนินการต่อด้วย Google</span>
        </button>

        <div className="auth-divider">
          <span />
          หรือใช้อีเมลบัญชี
          <span />
        </div>

        {mode === "register" && (
          <label>
            <span style={labelStyle}>ชื่อที่แสดง</span>
            <input
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="เช่น Ahmad Talib"
              style={inputStyle}
            />
          </label>
        )}

        <label>
          <span style={labelStyle}>อีเมลบัญชี</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            style={inputStyle}
          />
        </label>

        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
            <label htmlFor="auth-password-input" style={{ ...labelStyle, marginBottom: 0 }}>
              รหัสผ่าน
            </label>
            {mode === "login" && (
              <button
                type="button"
                onClick={forgotPassword}
                disabled={busy}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "var(--teal)",
                  cursor: "pointer",
                  fontFamily: "'Prompt', sans-serif",
                  fontSize: 12,
                  fontWeight: 500,
                  padding: 0,
                }}
              >
                ลืมรหัสผ่าน?
              </button>
            )}
          </div>
          <div style={{ position: "relative" }}>
            <input
              id="auth-password-input"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="อย่างน้อย 6 ตัวอักษร"
              style={{ ...inputStyle, paddingRight: 42 }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
              title={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
              style={{
                position: "absolute",
                right: 10,
                top: "50%",
                transform: "translateY(-50%)",
                background: "transparent",
                border: "none",
                color: "var(--t3)",
                cursor: "pointer",
                padding: 4,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <i className={`ti ${showPassword ? "ti-eye-off" : "ti-eye"}`} style={{ fontSize: 17 }} />
            </button>
          </div>
        </div>

        {status && (
          <div
            className="auth-info"
            style={{
              padding: "9px 12px",
              borderRadius: 10,
              background: "var(--teal-bg)",
              border: "0.5px solid rgba(15, 110, 86, 0.25)",
            }}
          >
            {status}
          </div>
        )}
        {error && (
          <div
            className="auth-error"
            style={{
              padding: "9px 12px",
              borderRadius: 10,
              background: "var(--red-bg, rgba(220,38,38,0.08))",
              border: "0.5px solid var(--red2, rgba(220,38,38,0.22))",
            }}
          >
            {error}
          </div>
        )}

        <button
          className="btn btn-teal auth-submit"
          disabled={busy}
          type="submit"
          style={{
            height: 44,
            borderRadius: 12,
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          {busy ? "กำลังดำเนินการ..." : mode === "login" ? "เข้าสู่ระบบ" : "สร้างบัญชีสมาชิก"}
        </button>
      </form>

      <div style={{ textAlign: "center", marginTop: 14 }}>
        <button
          type="button"
          onClick={() => go("home")}
          style={{
            border: "none",
            background: "transparent",
            color: "var(--t3)",
            fontSize: 12.5,
            cursor: "pointer",
            fontFamily: "inherit",
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "6px 12px",
          }}
        >
          <i className="ti ti-arrow-left" style={{ fontSize: 14 }} />
          กลับหน้าหลัก
        </button>
      </div>
    </div>
  )
}

const labelStyle = {
  display: "block",
  fontSize: 12.5,
  fontWeight: 500,
  color: "var(--text)",
  marginBottom: 6,
}

const inputStyle = {
  width: "100%",
  height: 44,
  borderRadius: 12,
  padding: "0 14px",
  fontSize: 14,
  background: "var(--card)",
  border: "1px solid var(--br)",
}
