import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
import { QUESTION_MAX_LENGTH } from '../api/types.ts'
import { type RecognitionLike, speechErrorMessage, speechRecognition } from '../ask/speech.ts'
import type { AskExchange, AskState } from '../ask/useAsk.ts'
import type { Session } from '../auth/session.ts'

interface Props {
  session: Session | null
  exchanges: AskExchange[]
  state: AskState
  onAsk: (question: string) => Promise<boolean>
}

const SUGGESTIONS = ['Score?', 'Top scorer?', 'Best bowler?', 'Last wicket?', 'What do they need?']

/** Questions answered from the match database; the AI only works out what is being asked. */
export function AskPanel({ session, exchanges, state, onAsk }: Props) {
  const [draft, setDraft] = useState('')
  const inputId = useId()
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
    <section className="panel ask" aria-labelledby="ask-title">
      <h2 id="ask-title">Ask the match</h2>
      {!session ? (
        <p className="panel-state">Log in (in the predictions panel) to ask about the match.</p>
      ) : (
        <>
          <form
            className="ask-form"
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              void submit(draft)
            }}
          >
            <label htmlFor={inputId} className="sr-only">
              Your question
            </label>
            <input
              id={inputId}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={QUESTION_MAX_LENGTH}
              placeholder="e.g. How many runs came in over 5?"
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
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z"
                  />
                </svg>
              </button>
            )}
            <button type="submit" disabled={!draft.trim() || asking}>
              {asking ? 'Asking…' : 'Ask'}
            </button>
          </form>
          {listening && <p className="panel-state" role="status">Listening… ask your question.</p>}
          {voiceError && <p className="panel-state error">{voiceError}</p>}
          <div className="suggestions" role="group" aria-label="Suggested questions">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" className="suggestion" disabled={asking} onClick={() => void submit(s)}>
                {s}
              </button>
            ))}
          </div>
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
