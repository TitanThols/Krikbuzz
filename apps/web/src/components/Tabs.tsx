import { type KeyboardEvent, type ReactNode, useRef } from 'react'
import { panelId, tabId } from './tab-ids.ts'

export interface TabSpec<T extends string> {
  id: T
  label: string
  icon: ReactNode
}


/**
 * WAI-ARIA tabs: one tab in the Tab order, Left/Right/Home/End move between tabs and select them.
 * Panels are rendered by the caller with `role="tabpanel"` (see TabPanel), all kept mounted so a
 * half-typed chat message survives switching tabs.
 */
export function TabList<T extends string>({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: TabSpec<T>[]
  active: T
  onChange: (id: T) => void
  label: string
}) {
  const refs = useRef(new Map<T, HTMLButtonElement>())

  function onKeyDown(e: KeyboardEvent) {
    const i = tabs.findIndex((t) => t.id === active)
    const next =
      e.key === 'ArrowRight' ? (i + 1) % tabs.length
      : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? tabs.length - 1
      : -1
    if (next < 0) return
    e.preventDefault()
    onChange(tabs[next].id)
    refs.current.get(tabs[next].id)?.focus()
  }

  return (
    <div className="tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map((t) => (
        <button
          key={t.id}
          ref={(el) => {
            if (el) refs.current.set(t.id, el)
          }}
          type="button"
          role="tab"
          id={tabId(t.id)}
          aria-selected={t.id === active}
          aria-controls={panelId(t.id)}
          tabIndex={t.id === active ? 0 : -1}
          className="tab"
          onClick={() => onChange(t.id)}
        >
          {t.icon}
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function TabPanel({ id, active, children }: { id: string; active: boolean; children: ReactNode }) {
  return (
    <div role="tabpanel" id={panelId(id)} aria-labelledby={tabId(id)} hidden={!active} className="tab-panel" tabIndex={0}>
      {children}
    </div>
  )
}
