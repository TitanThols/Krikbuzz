import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
import { CHAT_MAX_LENGTH, type ChatMessage } from '../api/types.ts'
import type { Session } from '../auth/session.ts'
import { chatTime } from '../chat/chat-state.ts'
import type { ChatSendState } from '../chat/useChat.ts'
import { ChatIcon, SendIcon } from './icons.tsx'

interface Props {
  session: Session | null
  messages: ChatMessage[]
  historyError: string | null
  send: ChatSendState
  onSend: (text: string) => Promise<boolean>
}

/** How close to the bottom (px) still counts as "following" the chat. */
const STICKY_PX = 48

export function ChatPanel({ session, messages, historyError, send, onSend }: Props) {
  const [draft, setDraft] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const inputId = useId()
  const counterId = useId()
  const sending = send.status === 'sending'
  const trimmed = draft.trim()

  // Follow new messages only if the fan was already at the bottom: never yank
  // them away from something they scrolled up to read.
  useEffect(() => {
    const el = list.current
    if (el && following.current) el.scrollTop = el.scrollHeight
  }, [messages.length])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!trimmed || sending) return
    following.current = true
    if (await onSend(trimmed)) setDraft('')
  }

  return (
    <section className="card chat" aria-labelledby="chat-title">
      <header className="card-head">
        <span className="icon-tile" aria-hidden="true">
          <ChatIcon />
        </span>
        <div>
          <h2 id="chat-title" className="card-title">
            Fan chat
          </h2>
          <p className="card-sub">Keep it friendly: messages are moderated.</p>
        </div>
      </header>
      {/* A focusable, labelled scroll region so keyboard users can scroll it. Deliberately not a live
          region: a busy chat would drown out the wicket and over announcements. */}
      <div
        ref={list}
        className="chat-scroll"
        role="region"
        aria-label="Chat messages"
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget
          following.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICKY_PX
        }}
      >
        <ol className="chat-list">
        {messages.length === 0 && (
          <li className="panel-state">{historyError ?? 'No messages yet. Say hello!'}</li>
        )}
        {messages.map((m) => (
          <li key={m.id} className={m.user.id === session?.user.id ? 'chat-msg mine' : 'chat-msg'}>
            <span className="chat-meta">
              <span className="chat-name">{m.user.name}</span>
              <time dateTime={new Date(m.ts).toISOString()}>{chatTime(m.ts)}</time>
            </span>
            {/* Text content only: React escapes it, so markup shows as typed. */}
            <span className="chat-text">{m.text}</span>
          </li>
        ))}
        </ol>
      </div>
      {session ? (
        <form className="chat-form" onSubmit={handleSubmit}>
          <label htmlFor={inputId} className="sr-only">
            Message
          </label>
          <input
            id={inputId}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={CHAT_MAX_LENGTH}
            placeholder="Say something about the match"
            autoComplete="off"
            aria-describedby={counterId}
            disabled={sending}
          />
          <button type="submit" className="send" disabled={!trimmed || sending} aria-label={sending ? 'Sending' : 'Send'}>
            <SendIcon />
          </button>
          <span id={counterId} className="chat-counter" aria-live="off">
            {draft.length}/{CHAT_MAX_LENGTH}
          </span>
        </form>
      ) : (
        <p className="panel-state">Log in from the Predict the next over card to chat.</p>
      )}
      {session && send.status === 'error' && (
        <p className="panel-state error" role="alert">
          {send.message}
        </p>
      )}
    </section>
  )
}
