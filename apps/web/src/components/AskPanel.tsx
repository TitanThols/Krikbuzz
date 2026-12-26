import { type FormEvent, useId, useState } from 'react'
import { QUESTION_MAX_LENGTH } from '../api/types.ts'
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
            <button type="submit" disabled={!draft.trim() || asking}>
              {asking ? 'Asking…' : 'Ask'}
            </button>
          </form>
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
