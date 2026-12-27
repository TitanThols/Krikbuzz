import type { ReactNode } from 'react'

/** Small stroke icons, drawn inline so they inherit colour and work offline. Always decorative. */
function Icon({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

type P = { size?: number }

/**
 * The Krikbuzz logo: a cricket ball, the same drawing as public/icon.svg (keep them in step).
 * The ball takes the text colour; the seam takes the tile behind it (--lime).
 */
export const BallLogo = ({ size = 22 }: P) => (
  <svg viewBox="130 130 252 252" width={size} height={size} aria-hidden="true" focusable="false">
    <clipPath id="brand-ball">
      <circle cx="256" cy="256" r="124" />
    </clipPath>
    <circle cx="256" cy="256" r="124" fill="currentColor" />
    <g
      clipPath="url(#brand-ball)"
      fill="none"
      stroke="var(--lime)"
      strokeLinecap="round"
      transform="rotate(-38 256 256)"
    >
      <path d="M179 36A384 384 0 0 1 179 476M215 11A428 428 0 0 1 215 501" strokeWidth="16" />
      <path
        d="M157 51L168 43M172 73L183 66M184 96L196 90M195 120L207 115M204 144L216 140M211 169L224 166M217 195L230 193M220 221L233 220M222 247L235 247M222 273L235 274M219 300L232 301M215 326L228 328M209 351L222 355M201 376L214 380M192 400L203 406M180 424L192 430M167 447L178 454M225 3L236 -4M243 30L254 24M258 59L270 53M272 88L284 83M283 118L295 114M292 149L305 146M299 181L311 179M303 213L316 212M305 245L318 245M304 278L317 278M302 310L315 311M297 342L309 344M289 373L302 377M279 404L292 408M267 434L279 439M253 463L265 469M237 491L248 498"
        strokeWidth="10"
      />
    </g>
  </svg>
)

export const BoltIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
  </Icon>
)
export const SparkIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5" />
  </Icon>
)
export const ListIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
  </Icon>
)
export const PulseIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M22 12h-4l-3 8L9 4l-3 8H2" />
  </Icon>
)
export const TrophyIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3" />
  </Icon>
)
export const ChatIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12Z" />
  </Icon>
)
export const TableIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M3 5h18v14H3zM3 10h18M9 10v9" />
  </Icon>
)
export const TargetIcon = ({ size }: P) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1" />
  </Icon>
)
export const ClockIcon = ({ size }: P) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Icon>
)
export const BroadcastIcon = ({ size }: P) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="2" />
    <path d="M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 19.1a10 10 0 0 1 0-14.2M19.1 4.9a10 10 0 0 1 0 14.2" />
  </Icon>
)
export const ArrowIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Icon>
)
export const SendIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z" />
  </Icon>
)
export const MicIcon = ({ size }: P) => (
  <Icon size={size}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </Icon>
)
export const ChevronIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="m9 6 6 6-6 6" />
  </Icon>
)
export const StadiumIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M3 10c0-2 4-4 9-4s9 2 9 4v6c0 2-4 4-9 4s-9-2-9-4v-6Z" />
    <path d="M3 10c0 2 4 4 9 4s9-2 9-4" />
  </Icon>
)
