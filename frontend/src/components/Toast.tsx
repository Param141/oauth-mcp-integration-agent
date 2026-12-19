import { useEffect } from 'react'
import type { Issue } from '../types'
import { IssueIcon, PullRequestIcon } from './icons'

export function Toast({ issue, onClose, onView }: { issue: Issue; onClose: () => void; onView: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 7000)
    return () => clearTimeout(t)
  }, [issue.id, onClose])

  const isPR = issue.type === 'pull_request'
  return (
    <div className="animate-toast pointer-events-auto fixed bottom-5 left-1/2 z-50 w-[380px] -translate-x-1/2">
      <div className="flex items-start gap-3 rounded-xl border border-border bg-surface-2/95 p-3.5 shadow-2xl shadow-black/50 backdrop-blur">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
          {isPR ? <PullRequestIcon className="h-4 w-4" /> : <IssueIcon className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            <p className="text-[12px] font-medium text-emerald-700">New issue synced via webhook</p>
          </div>
          <p className="mt-0.5 truncate text-[13px] text-slate-800">{issue.title}</p>
          <button
            onClick={onView}
            className="mt-1.5 text-[12px] font-medium text-accent-hi hover:text-accent"
          >
            View &amp; triage →
          </button>
        </div>
        <button onClick={onClose} className="text-slate-500 hover:text-slate-700" aria-label="Dismiss">
          ✕
        </button>
      </div>
    </div>
  )
}
