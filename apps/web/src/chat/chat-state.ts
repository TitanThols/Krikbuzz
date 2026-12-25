import type { ChatMessage } from '../api/types.ts'

/** The panel keeps the latest messages only. */
export const MAX_CHAT = 100

/**
 * One ordered list from the HTTP history, live WebSocket pushes and the
 * sender's own POST responses: the same message can arrive by two routes, so
 * de-duplicate by id. Oldest first, newest last (how a chat log reads).
 */
export function mergeChat(...lists: ChatMessage[][]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>()
  for (const list of lists) for (const m of list) byId.set(m.id, m)
  return [...byId.values()].sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id)).slice(-MAX_CHAT)
}

/** Reducer for pushed messages: append, de-duplicate, keep the last MAX_CHAT. */
export function addChat(list: ChatMessage[], message: ChatMessage): ChatMessage[] {
  if (list.some((m) => m.id === message.id)) return list
  return [...list, message].slice(-MAX_CHAT)
}

/** "14:05" in the fan's own time zone. */
export function chatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/** A pushed event that really is a chat message (the socket may carry other types). */
export function isChatMessage(event: { type: string; [key: string]: unknown }): event is ChatMessage & {
  [key: string]: unknown
} {
  const user = event.user as { id?: unknown; name?: unknown } | undefined
  return (
    event.type === 'chat' &&
    typeof event.id === 'string' &&
    typeof event.text === 'string' &&
    typeof event.ts === 'number' &&
    typeof user?.name === 'string'
  )
}
