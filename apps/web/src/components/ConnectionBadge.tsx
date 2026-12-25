import type { ConnectionStatus } from '../feed/connection.ts'

const LABELS: Record<ConnectionStatus, string> = {
  connecting: 'Connecting',
  live: 'Live',
  reconnecting: 'Reconnecting',
  offline: 'Offline',
}

/** Visible connection indicator. role="status" lets screen readers hear changes politely. */
export function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  return (
    <p className={`badge badge-${status}`} role="status">
      <span className="badge-dot" aria-hidden="true" />
      {LABELS[status]}
    </p>
  )
}
