/**
 * Matches what a fan typed ("raghunath", "Dev") to a player in this match.
 * Exact full name first, then a unique first-name or surname match.
 * Returns null for anyone else, including real-world players.
 */
export function resolvePlayer(typed: string, roster: readonly string[]): string | null {
  const wanted = typed.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!wanted) return null;
  const exact = roster.find((p) => p.toLowerCase() === wanted);
  if (exact) return exact;
  const parts = wanted.split(' ');
  const candidates = roster.filter((p) => {
    const names = p.toLowerCase().split(' ');
    return parts.every((part) => names.includes(part));
  });
  return candidates.length === 1 ? candidates[0] : null;
}
