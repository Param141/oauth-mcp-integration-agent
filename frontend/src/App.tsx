import { useEffect, useMemo, useRef, useState } from 'react'
import * as api from './api'
import type { Issue, Repo } from './types'
import { relativeTime } from './lib/format'
import { Header } from './components/Header'
import { ConnectScreen } from './components/ConnectScreen'
import { IssueList, type FilterKey } from './components/IssueList'
import { IssueDetail } from './components/IssueDetail'
import { AIHelper } from './components/AIHelper'
import { Toast } from './components/Toast'
import { IssueIcon } from './components/icons'

type AppStage = 'connect' | 'connecting' | 'connected'

const LIST_MIN = 230
const LIST_MAX = 520
const HELPER_MIN = 300
const HELPER_MAX = 620

export default function App() {
  const [stage, setStage] = useState<AppStage>('connect')
  const [repos, setRepos] = useState<Repo[]>([])
  const [activeRepo, setActiveRepo] = useState<Repo | null>(null)
  const [issues, setIssues] = useState<Issue[]>([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [selectedId, setSelectedId] = useState<number | null>(null)

  const [filter, setFilter] = useState<FilterKey>('open')
  const [newIds, setNewIds] = useState<Set<number>>(new Set())
  const [toast, setToast] = useState<Issue | null>(null)
  const [syncedAt, setSyncedAt] = useState<string>(new Date().toISOString())

  // ---- Layout: resizable list + resizable/collapsible helper (persisted) --
  const [listWidth, setListWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('it_listWidth'))
    return saved >= LIST_MIN && saved <= LIST_MAX ? saved : 296
  })
  const [helperWidth, setHelperWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('it_helperWidth'))
    return saved >= HELPER_MIN && saved <= HELPER_MAX ? saved : 360
  })
  // Open by default each load; the Header toggle still hides/shows it in-session.
  const [helperOpen, setHelperOpen] = useState(true)
  useEffect(() => localStorage.setItem('it_listWidth', String(listWidth)), [listWidth])
  useEffect(() => localStorage.setItem('it_helperWidth', String(helperWidth)), [helperWidth])

  // Measure the panes row so we can switch the helper between an inline column
  // (wide windows) and a right-side overlay drawer (narrow / split-screen).
  const rowRef = useRef<HTMLDivElement>(null)
  const [rowWidth, setRowWidth] = useState(1200)
  useEffect(() => {
    const el = rowRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => setRowWidth(entries[0].contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [stage])

  const widthRef = useRef(listWidth)
  widthRef.current = listWidth

  // Mirror activeRepo into a ref so the SSE sync handler always reads the latest.
  const activeRepoRef = useRef<Repo | null>(activeRepo)
  activeRepoRef.current = activeRepo
  function startResize(e: React.MouseEvent) {
    e.preventDefault()
    const startX = e.clientX
    const startW = widthRef.current
    const move = (ev: MouseEvent) => {
      const w = Math.min(LIST_MAX, Math.max(LIST_MIN, startW + ev.clientX - startX))
      setListWidth(w)
    }
    const up = () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  const helperWidthRef = useRef(helperWidth)
  helperWidthRef.current = helperWidth
  function startHelperResize(e: React.MouseEvent) {
    e.preventDefault()
    const startX = e.clientX
    const startW = helperWidthRef.current
    const move = (ev: MouseEvent) => {
      // The helper sits on the right, so dragging left widens it.
      const w = Math.min(HELPER_MAX, Math.max(HELPER_MIN, startW - (ev.clientX - startX)))
      setHelperWidth(w)
    }
    const up = () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  // ---- Connect flow (Nango Connect) -------------------------------------
  async function handleConnect() {
    setStage('connecting')
    await api.connectGitHub()
    const r = await api.listRepos()
    setRepos(r)
    const first = r[0] ?? null
    setActiveRepo(first)
    setStage('connected')
    if (first) {
      await loadIssues(first.id)
    } else {
      // Connection is live but the first sync hasn't landed yet. The
      // sync-completion event (SSE) will populate repos and issues.
      setLoading(true)
    }
  }

  async function loadIssues(repoId: string) {
    setLoading(true)
    setSelectedId(null)
    const data = await api.listIssues(repoId)
    setIssues(data)
    setSelectedId(data[0]?.id ?? null)
    setSyncedAt(new Date().toISOString())
    setLoading(false)
  }

  // Reload after a Nango sync finishes (driven by the backend SSE event).
  // Keeps the current repo/selection when possible; adopts the first repo
  // when this is the initial sync after connecting.
  async function reloadFromSync() {
    const r = await api.listRepos()
    setRepos(r)
    const current = activeRepoRef.current ?? r[0] ?? null
    if (!activeRepoRef.current && current) {
      setActiveRepo(current)
    }
    if (current) {
      const data = await api.listIssues(current.id)
      setIssues(data)
      setSelectedId((prev) => prev ?? data[0]?.id ?? null)
    }
    setSyncedAt(new Date().toISOString())
    setLoading(false)
  }

  async function handleSelectRepo(repo: Repo) {
    if (repo.id === activeRepo?.id) return
    setActiveRepo(repo)
    await loadIssues(repo.id)
  }

  async function handleRefresh() {
    if (!activeRepo) return
    setRefreshing(true)
    const data = await api.refresh(activeRepo.id)
    setIssues(data)
    setSyncedAt(new Date().toISOString())
    setRefreshing(false)
  }

  // ---- Realtime: reload when a Nango sync finishes (webhook → SSE) -------
  useEffect(() => {
    if (stage !== 'connected') return

    if (api.isLive()) {
      // Nango sends one webhook per model; coalesce them into a single reload.
      let timer: ReturnType<typeof setTimeout> | undefined
      const unsub = api.subscribeToSyncCompleted(() => {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
          void reloadFromSync()
        }, 500)
      })
      return () => {
        if (timer) clearTimeout(timer)
        unsub()
      }
    }

    // Mock mode: simulate incoming issues on a timer.
    const unsub = api.subscribeToNewIssues((incoming) => {
      setIssues((prev) => (prev.some((i) => i.id === incoming.id) ? prev : [incoming, ...prev]))
      setNewIds((prev) => new Set(prev).add(incoming.id))
      setToast(incoming)
      setSyncedAt(new Date().toISOString())
      setTimeout(() => {
        setNewIds((prev) => {
          const next = new Set(prev)
          next.delete(incoming.id)
          return next
        })
      }, 2600)
    })
    return unsub
  }, [stage])

  // ---- Derived: counts + filtered/searched list -------------------------
  const counts = useMemo(
    () => ({
      all: issues.length,
      open: issues.filter((i) => i.state === 'open').length,
      closed: issues.filter((i) => i.state === 'closed').length,
      prs: issues.filter((i) => i.type === 'pull_request').length,
    }),
    [issues],
  ) as Record<FilterKey, number>

  const filtered = useMemo(() => {
    return issues.filter((i) => {
      if (filter === 'open') return i.state === 'open'
      if (filter === 'closed') return i.state === 'closed'
      if (filter === 'prs') return i.type === 'pull_request'
      return true
    })
  }, [issues, filter])

  const selected = issues.find((i) => i.id === selectedId) ?? null

  // Inline helper column only when list + a readable detail (≥360) + helper fit.
  // Otherwise the helper becomes a right-side overlay so it's always fully visible.
  const helperInline = rowWidth >= listWidth + 360 + helperWidth

  if (stage === 'connect' || stage === 'connecting') {
    return (
      <div className="flex h-full flex-col">
        <Header
          repos={[]}
          activeRepo={null}
          onSelectRepo={() => {}}
          onRefresh={() => {}}
          refreshing={false}
          lastSyncedLabel="—"
          helperOpen={helperOpen}
          onToggleHelper={() => setHelperOpen((v) => !v)}
          showControls={false}
        />
        <ConnectScreen onConnect={handleConnect} connecting={stage === 'connecting'} />
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <Header
        repos={repos}
        activeRepo={activeRepo}
        onSelectRepo={handleSelectRepo}
        onRefresh={handleRefresh}
        refreshing={refreshing}
        lastSyncedLabel={relativeTime(syncedAt) === 'now' ? 'just now' : `${relativeTime(syncedAt)} ago`}
        helperOpen={helperOpen}
        onToggleHelper={() => setHelperOpen((v) => !v)}
        showControls
      />

      <div ref={rowRef} className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Resizable issue list */}
        <div
          style={{ width: listWidth }}
          className="relative flex shrink-0 flex-col border-r border-border"
        >
          <IssueList
            issues={filtered}
            loading={loading}
            selectedId={selectedId}
            onSelect={(i) => setSelectedId(i.id)}
            filter={filter}
            onFilter={setFilter}
            newIds={newIds}
            counts={counts}
          />
          {/* drag handle */}
          <div
            onMouseDown={startResize}
            className="absolute -right-1 top-0 z-10 h-full w-2 cursor-col-resize hover:bg-accent/20"
            title="Drag to resize"
          />
        </div>

        {selected ? (
          <>
            <IssueDetail key={selected.id} issue={selected} />
            {helperOpen &&
              (helperInline ? (
                <div style={{ width: helperWidth }} className="relative flex shrink-0 border-l border-border">
                  <div
                    onMouseDown={startHelperResize}
                    className="absolute -left-1 top-0 z-10 h-full w-2 cursor-col-resize hover:bg-accent/20"
                    title="Drag to resize"
                  />
                  <AIHelper issue={selected} repo={activeRepo} />
                </div>
              ) : (
                <div
                  style={{ width: `min(${helperWidth}px, calc(100% - 3rem))` }}
                  className="absolute inset-y-0 right-0 z-20 flex border-l border-border bg-surface shadow-2xl shadow-black/10"
                >
                  <AIHelper issue={selected} repo={activeRepo} />
                </div>
              ))}
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center text-center text-slate-500">
            <IssueIcon className="h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm">
              {loading ? 'Syncing issues…' : 'Select an issue to view it and ask the AI Helper.'}
            </p>
          </div>
        )}
      </div>

      {toast && (
        <Toast
          issue={toast}
          onClose={() => setToast(null)}
          onView={() => {
            setSelectedId(toast.id)
            setToast(null)
          }}
        />
      )}
    </div>
  )
}
