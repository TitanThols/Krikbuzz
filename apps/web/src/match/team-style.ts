/** Crest colours for teams (fictional demo teams carry no brand colours, so each gets one from its id). */
export const TEAM_COLOURS = [
  { base: '#1d4ed8', light: '#60a5fa' }, // blue
  { base: '#b45309', light: '#fbbf24' }, // gold
  { base: '#0f766e', light: '#2dd4bf' }, // teal
  { base: '#7e22ce', light: '#c084fc' }, // purple
  { base: '#be123c', light: '#fb7185' }, // crimson
  { base: '#15803d', light: '#4ade80' }, // green
] as const

/** Same team, same colour, on every page load and every device. */
export function teamColour(teamId: string, avoid?: string): (typeof TEAM_COLOURS)[number] {
  let hash = 0
  for (const ch of teamId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  let index = hash % TEAM_COLOURS.length
  // Two teams on one screen should never share a colour.
  if (avoid !== undefined && TEAM_COLOURS[index] === teamColour(avoid)) index = (index + 1) % TEAM_COLOURS.length
  return TEAM_COLOURS[index]
}
