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
