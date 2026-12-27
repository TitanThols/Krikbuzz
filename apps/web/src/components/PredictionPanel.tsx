import { PREDICTION_BUCKETS, type Prediction, type PredictionBucket } from '../api/types.ts'
import type { Session } from '../auth/session.ts'
import type { TargetOver } from '../predictions/target-over.ts'
import type { SubmitState } from '../predictions/usePredictions.ts'
import { AuthForm } from './AuthForm.tsx'
import { BoltIcon, ClockIcon } from './icons.tsx'

interface Props {
  session: Session | null
  onSession: (session: Session) => void
  target: TargetOver | null
  /** Run number of the match now; a nextRun target belongs to run + 1. */
  run: number
  mine: Prediction[]
  submit: SubmitState
  onPredict: (target: TargetOver, bucket: PredictionBucket) => void
}

const RECENT = 5

/** Over numbers are zero-based in the API; fans count overs from 1. */
const overLabel = (p: { innings: number; over: number }) => `Over ${p.over + 1}, innings ${p.innings}`

function result(p: Prediction): string {
  if (p.status === 'pending') return 'waiting'
  if (p.status === 'void') return 'not bowled'
  return `${p.overRuns} runs · +${p.points}`
}

export function PredictionPanel({ session, onSession, target, run, mine, submit, onPredict }: Props) {
  const targetRun = target?.nextRun ? run + 1 : run
  const picked =
    target && mine.find((p) => p.run === targetRun && p.innings === target.innings && p.over === target.over)
  const sending = submit.status === 'sending'

  return (
    <section className="card predictions" aria-labelledby="predict-title">
      <header className="card-head">
        <span className="icon-tile" aria-hidden="true">
          <BoltIcon />
        </span>
        <div>
          <h2 id="predict-title" className="card-title">
            Predict the next over
          </h2>
          <p className="card-sub">How many runs will it go for?</p>
        </div>
        <span className="pill pill-accent">+10 pts</span>
      </header>
      {!session ? (
        <AuthForm onSession={onSession} />
      ) : !target ? (
        <p className="panel-state">Last over of the innings: predictions reopen for the next innings.</p>
      ) : picked ? (
        <p className="pick-made">
          Your pick for <strong>{overLabel(target)}</strong>: <strong>{picked.bucket}</strong> runs. It locks when
          the over's first ball is bowled.
        </p>
      ) : (
        <fieldset className="buckets" disabled={sending} aria-busy={sending}>
          <legend>
            Runs in <strong>{overLabel(target)}</strong>
            {target.nextRun ? ' of the next match' : ''}?
          </legend>
          <div className="bucket-row">
            {PREDICTION_BUCKETS.map((bucket) => (
              <button key={bucket} type="button" className="bucket" onClick={() => onPredict(target, bucket)}>
                {bucket}
              </button>
            ))}
          </div>
          <p className="hint">
            <ClockIcon size={14} /> 10 points for the right range, 3 for the one next to it. Extras count.
          </p>
        </fieldset>
      )}
      {session && submit.status === 'error' && (
        <p className="panel-state error" role="alert">
          {submit.message}
        </p>
      )}
      {session && mine.length > 0 && (
        <>
          <h3 className="sub-title">Your recent picks</h3>
          <ul className="picks">
            {mine.slice(0, RECENT).map((p) => (
              <li key={p.id} className={`pick pick-${p.status}${p.points === 10 ? ' pick-hit' : ''}`}>
                <span>
                  {p.run !== run && `Run ${p.run} · `}
                  {overLabel(p)}
                </span>
                <span className="pick-bucket">{p.bucket}</span>
                <span className="pick-result">{result(p)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
