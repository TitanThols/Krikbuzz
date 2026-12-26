import type { CommentaryMessage } from '../api/types.ts'

export type CommentaryBySeq = Record<number, Pick<CommentaryMessage, 'text' | 'source'>>

/** Lines kept: comfortably more than the balls the feed shows. */
export const MAX_COMMENTARY = 150

/** Reducer: adds one pushed line or a loaded batch, keyed by the ball's seq; keeps the newest. */
export function addCommentary(
  state: CommentaryBySeq,
  incoming: CommentaryMessage | CommentaryMessage[],
): CommentaryBySeq {
  const list = Array.isArray(incoming) ? incoming : [incoming]
  if (list.length === 0) return state
  const next: CommentaryBySeq = { ...state }
  for (const m of list) next[m.seq] = { text: m.text, source: m.source }
  const seqs = Object.keys(next).map(Number)
  if (seqs.length > MAX_COMMENTARY) {
    for (const seq of seqs.sort((a, b) => a - b).slice(0, seqs.length - MAX_COMMENTARY)) delete next[seq]
  }
  return next
}

export function isCommentary(event: { type: string; [key: string]: unknown }): event is CommentaryMessage & {
  [key: string]: unknown
} {
  return (
    event.type === 'commentary' &&
    typeof event.seq === 'number' &&
    typeof event.text === 'string' &&
    (event.source === 'llm' || event.source === 'template')
  )
}
