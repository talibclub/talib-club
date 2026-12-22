export default function DuaIcon({ size = 16, style, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{ display: "inline-block", flexShrink: 0, ...style }}
      aria-hidden="true"
    >
      {/* Left cupped palm raised in Dua */}
      <path d="M11 19v-6.2a1.6 1.6 0 0 0-.47-1.13L7.2 8.34a1.35 1.35 0 0 0-1.91 1.91l2.46 2.46" />
      <path d="M5.4 10.6 4.1 9.3a1.35 1.35 0 0 0-1.91 1.91l3.6 4.35A4.2 4.2 0 0 0 9 17.1V19" />
      {/* Right cupped palm raised in Dua */}
      <path d="M13 19v-6.2a1.6 1.6 0 0 1 .47-1.13l3.33-3.33a1.35 1.35 0 0 1 1.91 1.91l-2.46 2.46" />
      <path d="M18.6 10.6l1.3-1.3a1.35 1.35 0 0 1 1.91 1.91l-3.6 4.35A4.2 4.2 0 0 1 15 17.1V19" />
      {/* Subtle ascending light mark above palms */}
      <path d="M12 4v2" />
      <path d="M9.5 5.2l.7 1.2" />
      <path d="M14.5 5.2l-.7 1.2" />
    </svg>
  )
}
