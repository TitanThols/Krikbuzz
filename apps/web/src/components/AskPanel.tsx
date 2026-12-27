import { type FormEvent, useEffect, useRef, useState } from 'react'
import { QUESTION_MAX_LENGTH } from '../api/types.ts'
import { type RecognitionLike, speechErrorMessage, speechRecognition } from '../ask/speech.ts'
import type { AskExchange, AskState } from '../ask/useAsk.ts'
import type { Session } from '../auth/session.ts'
import { ArrowIcon, MicIcon, SendIcon, SparkIcon } from './icons.tsx'

interface Props {
  session: Session | null
  exchanges: AskExchange[]
  state: AskState
  onAsk: (question: string) => Promise<boolean>
}

const SUGGESTIONS = ['Who is the top scorer?', 'Who is the best bowler?', 'What do they need?', 'Who got out last?']

/** Fixed id: the header's "Ask the match" button focuses this input. */
export const ASK_INPUT_ID = 'ask-question'

/** Questions answered from the match database; the AI only works out what is being asked. */
export function AskPanel({ session, exchanges, state, onAsk }: Props) {
  const [draft, setDraft] = useState('')
  const asking = state.status === 'asking'
  // Voice input, only where the browser has speech recognition. The words fill the box; the fan
  // still presses Ask, so a misheard question is never sent by itself.
  const [Recognition] = useState(() => speechRecognition())
  const [listening, setListening] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const recognition = useRef<RecognitionLike | null>(null)
  useEffect(() => () => recognition.current?.abort(), [])

  function toggleVoice() {
    if (!Recognition) return
    if (listening) {
      recognition.current?.abort()
      return
    }
    const r = new Recognition()
    r.lang = navigator.language || 'en-IN'
    r.interimResults = false
    r.maxAlternatives = 1
    r.onresult = (e) => setDraft((e.results[0]?.[0]?.transcript ?? '').slice(0, QUESTION_MAX_LENGTH))
    r.onerror = (e) => {
      if (e.error !== 'aborted') setVoiceError(speechErrorMessage(e.error))
    }
    r.onend = () => setListening(false)
    recognition.current = r
    setVoiceError(null)
    setListening(true)
    r.start()
  }

  async function submit(question: string) {
    const q = question.trim()
    if (!q || asking) return
    if (await onAsk(q)) setDraft('')
  }

  return (
    <section className="card ask" id="ask" aria-labelledby="ask-title" tabIndex={-1}>
      <header className="card-head">
        <span className="icon-tile" aria-hidden="true">
          <SparkIcon />
        </span>
        <div>
          <h2 id="ask-title" className="card-title">
            Ask the match
          </h2>
          <p className="card-sub">Answers from the live scorecard, never guesswork.</p>
        </div>
      </header>
      {!session ? (
        <p className="panel-state">Log in from the Predict the next over card to ask about the match.</p>
      ) : (
        <>
          <div className="suggestions" role="group" aria-label="Suggested questions">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" className="suggestion" disabled={asking} onClick={() => void submit(s)}>
                <span>{s}</span>
                <ArrowIcon size={14} />
              </button>
            ))}
          </div>
          <form
            className="ask-form"
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              void submit(draft)
            }}
          >
            <label htmlFor={ASK_INPUT_ID} className="sr-only">
              Your question
            </label>
            <input
              id={ASK_INPUT_ID}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={QUESTION_MAX_LENGTH}
              placeholder="Ask a question…"
              autoComplete="off"
              disabled={asking}
            />
            {Recognition && (
              <button
                type="button"
                className={listening ? 'voice listening' : 'voice'}
                aria-pressed={listening}
                aria-label={listening ? 'Stop listening' : 'Ask by voice'}
                title={listening ? 'Stop listening' : 'Ask by voice'}
                onClick={toggleVoice}
                disabled={asking}
              >
                <MicIcon size={18} />
              </button>
            )}
            <button type="submit" className="send" disabled={!draft.trim() || asking} aria-label={asking ? 'Asking' : 'Ask'}>
              <SendIcon />
            </button>
          </form>
          {listening && <p className="panel-state" role="status">Listening… ask your question.</p>}
          {voiceError && <p className="panel-state error">{voiceError}</p>}
          {state.status === 'error' && (
            <p className="panel-state error" role="alert">
              {state.message}
            </p>
          )}
          {/* Polite live region: a screen reader hears each new answer once. */}
          <div aria-live="polite" aria-busy={asking}>
            {exchanges.length === 0 && state.status !== 'error' && (
              <p className="panel-state">Answers come from the live scorecard, never from guesswork.</p>
            )}
            <ol className="answers">
              {exchanges.map((x) => (
                <li key={x.id} className="answer">
                  <p className="answer-q">{x.question}</p>
                  <p className="answer-a">{x.answer.answer}</p>
                </li>
              ))}
            </ol>
          </div>
        </>
      )}
    </section>
  )
}
