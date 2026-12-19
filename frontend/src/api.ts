// ---------------------------------------------------------------------------
// Thin data-access layer.
//
// The app can now use real Nango data when the local backend is configured.
// If the backend is absent or missing credentials, it quietly falls back to the
// original mock data so the demo still opens cleanly.
// ---------------------------------------------------------------------------

import type { AISuggestion, Issue, IssueState, ItemType, Label, Priority, Repo } from './types'
import { incomingIssues, mockIssues, mockRepos } from './data/mockData'

const API_BASE =
  (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL ??
  '/api'
const LATENCY = 1
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms * LATENCY))

let liveMode = false

interface ConnectionResponse {
  connectionId: string
  providerConfigKey: string
}

interface ConnectSessionResponse {
  sessionToken?: string
  connectLink?: string
  expiresAt?: string
}

interface RepositoryRecord {
  id: string
  full_name: string
  private: boolean
  open_issues_count?: number
}

interface RepositoriesResponse {
  repositories: RepositoryRecord[]
}

interface GithubLabelRecord {
  name: string
  color: string
}

interface GithubIssueRecord {
  id: string
  repository_id: string
  repository_full_name: string
  issue_number: number
  title: string
  state: IssueState
  author: string
  author_avatar_url?: string
  body: string
  labels: GithubLabelRecord[]
  comments: number
  html_url: string
  created_at: string
  updated_at: string
}

type GithubPullRequestRecord = GithubIssueRecord & {
  pull_request_html_url?: string
}

interface IssuesResponse {
  issues: GithubIssueRecord[]
  pullRequests: GithubPullRequestRecord[]
}

export async function connectGitHub(): Promise<{ ok: true }> {
  const existing = await fetchConnection()
  if (existing) {
    liveMode = true
    return { ok: true }
  }

  const popup = window.open('', 'nango-connect', 'width=720,height=760')

  try {
    const session = await apiFetch<ConnectSessionResponse>('/connect/session', { method: 'POST' })

    if (session.connectLink && popup) {
      popup.location.href = session.connectLink
    } else if (session.connectLink) {
      window.open(session.connectLink, '_blank', 'noopener,noreferrer')
    }

    await waitForConnection()
    liveMode = true
    popup?.close()
    await triggerSync().catch(() => undefined)
    return { ok: true }
  } catch (error) {
    popup?.close()
    console.info('Using mock GitHub data because the live Nango backend is not ready.', error)
    liveMode = false
    await delay(1600)
    return { ok: true }
  }
}

export async function listRepos(): Promise<Repo[]> {
  const live = await tryApi<RepositoriesResponse>('/repos')
  if (live) {
    liveMode = true
    return live.repositories.map(mapRepository)
  }

  await delay(300)
  return structuredClone(mockRepos)
}

export async function listIssues(repoId: string): Promise<Issue[]> {
  const live = await tryApi<IssuesResponse>(`/issues?repoId=${encodeURIComponent(repoId)}`)
  if (live) {
    liveMode = true
    return [...live.issues.map(mapIssue), ...live.pullRequests.map(mapPullRequest)].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
  }

  await delay(650)
  return structuredClone(mockIssues)
}

export async function refresh(repoId: string): Promise<Issue[]> {
  if (liveMode) {
    await triggerSync().catch(() => undefined)
    return listIssues(repoId)
  }

  await delay(900)
  return listIssues(repoId)
}

export async function postComment(
  _repoId: string,
  issueNumber: number,
  body: string,
): Promise<{ id: string; issueNumber: number; body: string; createdAt: string }> {
  await delay(900)
  return {
    id: `posted-${issueNumber}-${Date.now()}`,
    issueNumber,
    body,
    createdAt: new Date().toISOString(),
  }
}

export async function openFixPR(
  _repoId: string,
  issueNumber: number,
  title: string,
): Promise<{ number: number; url: string; title: string }> {
  await delay(1300)
  const prNumber = 900 + (issueNumber % 100)
  return {
    number: prNumber,
    title,
    url: `https://github.com/acme/checkout-web/pull/${prNumber}`,
  }
}

export async function closeItem(
  _repoId: string,
  issueNumber: number,
): Promise<{ number: number; state: 'closed' }> {
  await delay(900)
  return { number: issueNumber, state: 'closed' }
}

export async function addLabels(
  _repoId: string,
  issueNumber: number,
  labels: string[],
): Promise<{ number: number; labels: string[] }> {
  await delay(700)
  return { number: issueNumber, labels }
}

export async function runTriage(issue: Issue): Promise<AISuggestion> {
  await delay(1100)
  return structuredClone(issue.ai)
}

export function subscribeToNewIssues(onIssue: (issue: Issue) => void): () => void {
  if (liveMode) {
    return () => undefined
  }

  const queue = structuredClone(incomingIssues)
  let i = 0
  const timer = setInterval(() => {
    if (i >= queue.length) {
      clearInterval(timer)
      return
    }
    const next = queue[i++]
    next.createdAt = new Date().toISOString()
    onIssue(next)
  }, 18_000)
  return () => clearInterval(timer)
}

export function isLive(): boolean {
  return liveMode
}

export interface SyncEvent {
  syncName?: string
  model?: string
  connectionId?: string
  providerConfigKey?: string
  success?: boolean
  results?: { added: number; updated: number; deleted: number } | null
}

// Subscribe to backend Server-Sent Events. The backend forwards Nango
// sync-completion webhooks here, so the UI can reload the moment a sync
// finishes (instead of guessing when the async run is done).
export function subscribeToSyncCompleted(onSync: (event: SyncEvent) => void): () => void {
  if (typeof EventSource === 'undefined') {
    return () => undefined
  }

  const source = new EventSource(`${API_BASE}/events`)
  const handler = (event: MessageEvent) => {
    let payload: SyncEvent = {}
    try {
      payload = JSON.parse(event.data) as SyncEvent
    } catch {
      payload = {}
    }
    onSync(payload)
  }

  source.addEventListener('sync', handler as EventListener)
  // EventSource auto-reconnects on error, so no explicit onerror handling needed.

  return () => {
    source.removeEventListener('sync', handler as EventListener)
    source.close()
  }
}

// ---------------------------------------------------------------------------
// AI agent (AI Helper): NLP commands → backend `/api/agent` → Claude tool-use
// loop over Nango's MCP tools. The backend streams SSE events; we dispatch them.
// ---------------------------------------------------------------------------

export interface AgentTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface AgentContext {
  repo?: { owner: string; name: string; full_name: string }
  issue?: { number: number; title: string; state: IssueState; type: ItemType }
}

export interface AgentHandlers {
  onText?: (delta: string) => void
  onToolUse?: (id: string, name: string, input: unknown) => void
  onToolResult?: (id: string, name: string, isError: boolean) => void
  onError?: (message: string) => void
  onDone?: (stopReason?: string) => void
}

export async function askAgent(
  messages: AgentTurn[],
  context: AgentContext,
  handlers: AgentHandlers,
): Promise<void> {
  const response = await fetch(`${API_BASE}/agent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, context }),
  })

  const contentType = response.headers.get('content-type') ?? ''
  if (!response.ok || !contentType.includes('text/event-stream') || !response.body) {
    let message = `The agent request failed (${response.status}).`
    try {
      const payload = await response.json()
      if (payload?.message) message = payload.message as string
    } catch {
      // keep the default message
    }
    throw new Error(message)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    const frames = buffer.split('\n\n')
    buffer = frames.pop() ?? ''

    for (const frame of frames) {
      const dataLine = frame.split('\n').find((line) => line.startsWith('data:'))
      if (!dataLine) continue
      let event: { type?: string; [key: string]: unknown }
      try {
        event = JSON.parse(dataLine.slice(5).trim())
      } catch {
        continue
      }
      switch (event.type) {
        case 'text':
          handlers.onText?.(String(event.delta ?? ''))
          break
        case 'tool_use':
          handlers.onToolUse?.(String(event.id ?? ''), String(event.name ?? ''), event.input)
          break
        case 'tool_result':
          handlers.onToolResult?.(String(event.id ?? ''), String(event.name ?? ''), Boolean(event.isError))
          break
        case 'error':
          handlers.onError?.(String(event.message ?? 'Agent error.'))
          break
        case 'done':
          handlers.onDone?.(event.stop_reason as string | undefined)
          break
      }
    }
  }
}

async function fetchConnection(): Promise<ConnectionResponse | null> {
  return tryApi<ConnectionResponse>('/connection')
}

async function waitForConnection(): Promise<ConnectionResponse> {
  const startedAt = Date.now()

  while (Date.now() - startedAt < 120_000) {
    const connection = await fetchConnection()
    if (connection) {
      return connection
    }

    await delay(2_000)
  }

  throw new Error('Timed out waiting for the GitHub connection.')
}

async function triggerSync(): Promise<void> {
  await apiFetch('/refresh', { method: 'POST' })
}

async function tryApi<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    return await apiFetch<T>(path, init)
  } catch {
    liveMode = false
    return null
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })

  const text = await response.text()
  const payload = text ? JSON.parse(text) : {}

  if (!response.ok) {
    throw new Error(payload.message ?? `Request failed with ${response.status}`)
  }

  return payload as T
}

function mapRepository(record: RepositoryRecord): Repo {
  return {
    id: record.full_name,
    fullName: record.full_name,
    private: record.private,
    openIssues: record.open_issues_count ?? 0,
  }
}

function mapIssue(record: GithubIssueRecord): Issue {
  return mapSharedItem(record, 'issue')
}

function mapPullRequest(record: GithubPullRequestRecord): Issue {
  return mapSharedItem(record, 'pull_request')
}

function mapSharedItem(record: GithubIssueRecord, type: Issue['type']): Issue {
  const priority = inferPriority(record)
  const labels = mapLabels(record.labels)

  return {
    id: stableNumericId(record.id),
    number: record.issue_number,
    type,
    state: record.state,
    title: record.title,
    body: record.body,
    author: {
      login: record.author,
      color: colorFromString(record.author),
      ...(record.author_avatar_url && { avatarUrl: record.author_avatar_url }),
    },
    labels,
    createdAt: record.created_at,
    commentCount: record.comments,
    comments: [],
    needsTriage: record.state === 'open' && labels.length === 0,
    ai: buildSuggestion(record, type, priority),
  }
}

function mapLabels(labels: GithubLabelRecord[]): Label[] {
  return labels.map((label) => ({
    name: label.name,
    color: label.color,
  }))
}

function buildSuggestion(
  record: GithubIssueRecord,
  type: Issue['type'],
  priority: Priority,
): AISuggestion {
  const itemName = type === 'pull_request' ? 'pull request' : 'issue'

  return {
    summary: `${record.title} from ${record.repository_full_name}.`,
    suggestedLabels: record.labels.length > 0 ? record.labels.map((label) => label.name) : [itemName, `priority: ${priority}`],
    priority,
    confidence: 0.55,
    draftComment: `Thanks @${record.author}. I synced this ${itemName} from GitHub and will keep it updated as the hourly Nango sync runs.`,
    canOpenFixPR: type === 'issue' && priority !== 'low',
    fixPrTitle: `fix: follow up on #${record.issue_number}`,
    fixPrSummary: record.title,
  }
}

function inferPriority(record: GithubIssueRecord): Priority {
  const haystack = `${record.title} ${record.body} ${record.labels.map((label) => label.name).join(' ')}`.toLowerCase()

  if (haystack.includes('urgent') || haystack.includes('critical') || haystack.includes('blocker')) return 'urgent'
  if (haystack.includes('high') || haystack.includes('priority: high')) return 'high'
  if (haystack.includes('medium') || haystack.includes('priority: medium')) return 'medium'
  return 'low'
}

function stableNumericId(id: string): number {
  const numeric = Number(id)
  if (Number.isSafeInteger(numeric)) {
    return numeric
  }

  let hash = 0
  for (const char of id) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  }
  return hash
}

function colorFromString(value: string): string {
  const palette = ['#0ea5e9', '#10b981', '#8b5cf6', '#f97316', '#e11d48', '#14b8a6', '#6366f1']
  return palette[stableNumericId(value) % palette.length] ?? '#0ea5e9'
}
