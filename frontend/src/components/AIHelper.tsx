import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Issue, Repo } from '../types'
import * as api from '../api'
import { ArrowDownIcon, CheckIcon, SparklesIcon } from './icons'

interface AIHelperProps {
  issue: Issue
  repo: Repo | null
}

type ChatItem =
  | { kind: 'text'; role: 'user' | 'assistant'; text: string }
  | { kind: 'tool'; id: string; name: string; status: 'running' | 'done' | 'error' }

// Append a streamed text delta: extend the trailing assistant bubble, or start
// a new one (e.g. after a tool call interrupted the previous bubble).
function appendAssistantText(prev: ChatItem[], delta: string): ChatItem[] {
  const last = prev[prev.length - 1]
  if (last && last.kind === 'text' && last.role === 'assistant') {
    return [...prev.slice(0, -1), { ...last, text: last.text + delta }]
  }
  return [...prev, { kind: 'text', role: 'assistant', text: delta }]
}

// Minimal inline-markdown renderer for the agent's short replies:
// [text](url), bare URLs, **bold**, `code`, and line breaks.
const INLINE = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|(https?:\/\/[^\s)]+)/g

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  let i = 0
  INLINE.lastIndex = 0
  while ((match = INLINE.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index))
    const key = `${keyPrefix}-${i++}`
    if (match[1] && match[2]) {
      nodes.push(
        <a key={key} href={match[2]} target="_blank" rel="noopener noreferrer" className="text-accent-hi underline underline-offset-2 hover:text-accent">
          {match[1]}
        </a>,
      )
    } else if (match[3]) {
      nodes.push(<strong key={key} className="font-semibold text-slate-900">{match[3]}</strong>)
    } else if (match[4]) {
      nodes.push(<code key={key} className="rounded bg-slate-900/5 px-1 py-0.5 font-mono text-[12px]">{match[4]}</code>)
    } else if (match[5]) {
      nodes.push(
        <a key={key} href={match[5]} target="_blank" rel="noopener noreferrer" className="break-all text-accent-hi underline underline-offset-2 hover:text-accent">
          {match[5]}
        </a>,
      )
    }
    lastIndex = INLINE.lastIndex
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex))
  return nodes
}

function Markdown({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <>
      {lines.map((line, idx) => (
        <span key={idx}>
          {renderInline(line, String(idx))}
          {idx < lines.length - 1 && <br />}
        </span>
      ))}
    </>
  )
}

export function AIHelper({ issue, repo }: AIHelperProps) {
  const greeting = (): ChatItem => ({
    kind: 'text',
    role: 'assistant',
    text: "I'm your AI agent, wired to GitHub through Nango's MCP tools. What should I do?",
  })

  const [items, setItems] = useState<ChatItem[]>([greeting()])
  const [turns, setTurns] = useState<api.AgentTurn[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  // Reset the conversation when a different issue is selected.
  useEffect(() => {
    setItems([greeting()])
    setTurns([])
    setInput('')
    setBusy(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issue.id])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [items, busy])

  async function run(raw: string) {
    const text = raw.trim()
    if (!text || busy) return

    setItems((prev) => [...prev, { kind: 'text', role: 'user', text }])
    setInput('')
    setBusy(true)

    const context: api.AgentContext = {
      ...(repo && {
        repo: {
          full_name: repo.fullName,
          owner: repo.fullName.split('/')[0] ?? repo.fullName,
          name: repo.fullName.split('/')[1] ?? repo.fullName,
        },
      }),
      issue: { number: issue.number, title: issue.title, state: issue.state, type: issue.type },
    }

    const outgoing: api.AgentTurn[] = [...turns, { role: 'user', content: text }]
    let assistantText = ''

    try {
      await api.askAgent(outgoing, context, {
        onText: (delta) => {
          assistantText += delta
          setItems((prev) => appendAssistantText(prev, delta))
        },
        onToolUse: (id, name) => {
          setItems((prev) => [...prev, { kind: 'tool', id, name, status: 'running' }])
        },
        onToolResult: (id, _name, isError) => {
          setItems((prev) =>
            prev.map((it) => (it.kind === 'tool' && it.id === id ? { ...it, status: isError ? 'error' : 'done' } : it)),
          )
        },
        onError: (message) => {
          setItems((prev) => [...prev, { kind: 'text', role: 'assistant', text: `⚠️ ${message}` }])
        },
      })
      setTurns([...outgoing, { role: 'assistant', content: assistantText || '(no response)' }])
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The AI agent is unavailable.'
      setItems((prev) => [...prev, { kind: 'text', role: 'assistant', text: `⚠️ ${message}` }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex h-full w-full min-w-0 flex-col bg-surface/60">
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <div className="grid h-6 w-6 place-items-center rounded-md bg-gradient-to-br from-accent to-accent-hi text-white">
          <SparklesIcon className="h-3.5 w-3.5" />
        </div>
        <span className="text-sm font-semibold text-slate-900">AI Helper</span>
        <span className="ml-auto rounded-full bg-slate-900/5 px-2 py-0.5 text-[10.5px] font-medium text-slate-500 ring-1 ring-border">
          Nango MCP · Claude
        </span>
      </div>

      {/* Input (top) */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          run(input)
        }}
        className="flex items-end gap-2 border-b border-border-soft p-3"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              run(input)
            }
          }}
          rows={1}
          placeholder="Ask the agent… e.g. “comment: thanks, fix incoming”"
          className="max-h-28 min-h-[40px] w-full resize-none rounded-xl border border-border bg-white px-3 py-2.5 text-[13px] leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-accent/50 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-white transition hover:bg-accent-hi disabled:opacity-50"
          aria-label="Send"
        >
          <ArrowDownIcon className="h-4 w-4" />
        </button>
      </form>

      {/* Conversation */}
      <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {items.map((m, i) =>
          m.kind === 'tool' ? (
            <div key={`${m.id}-${i}`} className="flex items-center gap-2 pl-7 text-[11.5px]">
              {m.status === 'running' ? (
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-accent/30 border-t-accent-hi" />
              ) : m.status === 'done' ? (
                <CheckIcon className="h-3 w-3 text-emerald-600" />
              ) : (
                <span className="text-rose-500">✗</span>
              )}
              <span className="font-mono text-slate-500">
                {m.name}
                <span className="text-slate-400">
                  {m.status === 'running' ? ' · running…' : m.status === 'done' ? ' · done' : ' · failed'}
                </span>
              </span>
            </div>
          ) : m.role === 'user' ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-accent px-3 py-2 text-[13px] leading-relaxed text-white">
                {m.text}
              </div>
            </div>
          ) : (
            <div key={i} className="flex items-start gap-2">
              <div className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-accent/10 text-accent-hi">
                <SparklesIcon className="h-3 w-3" />
              </div>
              <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-border bg-surface-2/70 px-3 py-2 text-[13px] leading-relaxed text-slate-700">
                {m.text ? <Markdown text={m.text} /> : '…'}
              </div>
            </div>
          ),
        )}
        {busy && (
          <div className="flex items-center gap-2 pl-7 text-slate-500">
            <span className="dot-typing flex gap-0.5 text-lg leading-none text-accent-hi">
              <span>.</span>
              <span>.</span>
              <span>.</span>
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
