import type { TeamSummary } from '../api/types.ts'
import { teamColour } from '../match/team-style.ts'

/** A generic shield with the team's short name: decorative, the name is always written next to it. */
export function TeamCrest({ team, opponent, size = 52 }: { team: TeamSummary; opponent?: TeamSummary; size?: number }) {
  const colour = teamColour(team.id, opponent?.id)
  const gradient = `crest-${team.id.replace(/[^a-z0-9]/gi, '')}`
  const label = team.shortName.slice(0, 3).toUpperCase()
  return (
    <svg className="crest" viewBox="0 0 48 56" width={size} height={(size * 56) / 48} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={colour.light} />
          <stop offset="1" stopColor={colour.base} />
        </linearGradient>
      </defs>
      <path d="M24 2 44 9v17c0 13-8.6 22.6-20 28C12.6 48.6 4 39 4 26V9l20-7Z" fill={`url(#${gradient})`} />
      <path d="M24 6.5 40 12v14c0 10.6-6.8 18.7-16 23.4C14.8 44.7 8 36.6 8 26V12l16-5.5Z" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
      <text x="24" y="33" textAnchor="middle" fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif" fontWeight="800" fontSize={label.length > 2 ? 15 : 18} fill="#fff" letterSpacing="0.5">
        {label}
      </text>
    </svg>
  )
}
