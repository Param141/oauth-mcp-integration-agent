import type { Issue } from '../types'
import { IssueIcon, PullRequestIcon } from './icons'
import { labelStyle } from '../lib/format'

export type FilterKey = 'all' | 'open' | 'closed' | 'prs'

interface IssueListProps {
  issues: Issue[]
  loading: boolean
  selectedId: number | null
  onSelect: (issue: Issue) => void
  filter: FilterKey
  onFilter: (f: FilterKey) => void
  newIds: Set<number>
  counts: Record<FilterKey, number>
}

const tabs: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'closed', label: 'Closed' },
  { key: 'prs', label: 'PRs' },
]

export function IssueList({ issues, loading, selectedId, onSelect, filter, onFilter, newIds, counts }: IssueListProps) {
  return (
    <div className="flex h-full flex-col bg-surface/40">
      {/* Filter tabs */}
      <div className="flex items-center gap-0.5 px-2 py-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => onFilter(t.key)}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium transition ${
              filter === t.key
                ? 'bg-slate-900/10 text-slate-900'
                : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-800'
            }`}
          >
            {t.label}
            <span
              className={`rounded px-1 text-[10.5px] tabular-nums ${
                filter === t.key ? 'bg-slate-900/10 text-slate-700' : 'text-slate-500'
              }`}
            >
              {counts[t.key]}
            </span>
          </button>
        ))}
      </div>

      {/* List */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <ListSkeleton />
        ) : issues.length === 0 ? (
          <div className="px-4 py-16 text-center text-sm text-slate-500">No issues match this filter.</div>
        ) : (
          <ul>
            {issues.map((issue) => (
              <IssueRow
                key={issue.id}
                issue={issue}
                selected={issue.id === selectedId}
                isNew={newIds.has(issue.id)}
                onSelect={() => onSelect(issue)}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function IssueRow({
  issue,
  selected,
  isNew,
  onSelect,
}: {
  issue: Issue
  selected: boolean
  isNew: boolean
  onSelect: () => void
}) {
  const isPR = issue.type === 'pull_request'
  const closed = issue.state === 'closed'
  return (
    <li
      onClick={onSelect}
      className={`relative flex cursor-pointer items-start gap-2 border-b border-border-soft px-3 py-2 transition ${
        isNew ? 'animate-slide-in flash-new' : ''
      } ${selected ? 'bg-slate-900/[0.06]' : 'hover:bg-slate-900/[0.03]'}`}
    >
      {selected && <span className="absolute inset-y-0 left-0 w-0.5 bg-accent-hi" />}
      <span className={`mt-0.5 shrink-0 ${isPR ? 'text-violet-500' : 'text-emerald-600'} ${closed ? 'opacity-40' : ''}`}>
        {isPR ? <PullRequestIcon className="h-3.5 w-3.5" /> : <IssueIcon className="h-3.5 w-3.5" />}
      </span>

      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1">
        <span className="shrink-0 text-[12px] tabular-nums text-slate-400">#{issue.number}</span>
        <span
          className={`text-[13px] font-medium leading-snug ${
            closed ? 'text-slate-400 line-through' : 'text-slate-900'
          }`}
        >
          {issue.title}
        </span>
        {issue.labels.map((l) => (
          <span
            key={l.name}
            className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
            style={labelStyle(l.color)}
          >
            {l.name}
          </span>
        ))}
      </div>
    </li>
  )
}

function ListSkeleton() {
  return (
    <ul className="animate-pulse">
      {Array.from({ length: 8 }).map((_, i) => (
        <li key={i} className="flex items-center gap-2 border-b border-border-soft px-3 py-2.5">
          <div className="h-3.5 w-3.5 rounded bg-slate-900/10" />
          <div className="h-3 w-2/3 rounded bg-slate-900/10" />
        </li>
      ))}
    </ul>
  )
}
