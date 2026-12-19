import { useState } from 'react'
import type { Repo } from '../types'
import { ChevronDownIcon, GithubIcon, LockIcon, RefreshIcon, SparklesIcon } from './icons'

interface HeaderProps {
  repos: Repo[]
  activeRepo: Repo | null
  onSelectRepo: (repo: Repo) => void
  onRefresh: () => void
  refreshing: boolean
  lastSyncedLabel: string
  helperOpen: boolean
  onToggleHelper: () => void
  showControls: boolean
}

export function Header({
  repos,
  activeRepo,
  onSelectRepo,
  onRefresh,
  refreshing,
  lastSyncedLabel,
  helperOpen,
  onToggleHelper,
  showControls,
}: HeaderProps) {
  const [open, setOpen] = useState(false)

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-surface/80 px-4 backdrop-blur">
      {/* Brand */}
      <div className="flex items-center gap-2.5">
        <div className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-accent to-accent-hi text-white shadow-sm">
          <SparklesIcon className="h-4 w-4" />
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-[15px] font-semibold tracking-tight text-slate-900">IssueTriage</span>
          <span className="hidden text-[11px] text-slate-500 sm:inline">AI inbox</span>
        </div>
      </div>

      {/* Repo selector */}
      <div className={`relative ${showControls ? '' : 'invisible'}`}>
        <button
          onClick={() => setOpen((v) => !v)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-sm text-slate-800 transition hover:border-slate-600 hover:bg-slate-900/5"
        >
          <GithubIcon className="h-4 w-4 text-slate-600" />
          <span className="font-medium">{activeRepo?.fullName ?? 'Select repository'}</span>
          {activeRepo?.private && <LockIcon className="h-3 w-3 text-slate-500" />}
          <ChevronDownIcon className="h-3.5 w-3.5 text-slate-500" />
        </button>

        {open && (
          <div className="absolute left-0 top-full z-30 mt-1.5 w-72 overflow-hidden rounded-xl border border-border bg-surface-2 p-1 shadow-2xl shadow-black/40">
            <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Synced repositories
            </div>
            {repos.map((repo) => (
              <button
                key={repo.id}
                onMouseDown={(e) => {
                  e.preventDefault()
                  onSelectRepo(repo)
                  setOpen(false)
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition hover:bg-slate-900/5 ${
                  repo.id === activeRepo?.id ? 'text-slate-900' : 'text-slate-700'
                }`}
              >
                <span className="flex items-center gap-2">
                  <GithubIcon className="h-4 w-4 text-slate-500" />
                  {repo.fullName}
                  {repo.private && <LockIcon className="h-3 w-3 text-slate-500" />}
                </span>
                <span className="text-[11px] text-slate-500">{repo.openIssues} open</span>
              </button>
            ))}
            <div className="mt-1 border-t border-border px-2.5 py-2">
              <button className="flex w-full items-center gap-2 text-sm text-accent-hi transition hover:text-accent">
                <GithubIcon className="h-4 w-4" />
                Connect another repository…
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-2">
        {showControls && (
          <>
            <span className="hidden items-center gap-1.5 text-xs text-slate-500 lg:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px] shadow-emerald-400/60" />
              Synced {lastSyncedLabel}
            </span>
            <button
              onClick={onRefresh}
              disabled={refreshing}
              title="Refresh"
              aria-label="Refresh"
              className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-surface-2 text-slate-700 transition hover:border-slate-600 hover:bg-slate-900/5 disabled:opacity-60"
            >
              <RefreshIcon className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onToggleHelper}
              title={helperOpen ? 'Hide AI agent' : 'Show AI agent'}
              aria-label="Toggle AI agent"
              className={`grid h-8 w-8 place-items-center rounded-lg border transition ${
                helperOpen
                  ? 'border-accent/40 bg-accent/10 text-accent-hi'
                  : 'border-border bg-surface-2 text-slate-700 hover:border-slate-600 hover:bg-slate-900/5'
              }`}
            >
              <SparklesIcon className="h-4 w-4" />
            </button>
          </>
        )}
        <div className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-500 text-[11px] font-semibold text-white ring-1 ring-white/10">
          AC
        </div>
      </div>
    </header>
  )
}
