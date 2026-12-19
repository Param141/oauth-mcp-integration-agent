import type { Comment, Issue } from '../types'
import { Avatar } from './Avatar'
import { ClosedIcon, IssueIcon, PullRequestIcon } from './icons'
import { labelStyle, relativeTime, renderMarkdownInline } from '../lib/format'

/** Render a multi-line body with very light markdown + code fences. */
function Body({ text }: { text: string }) {
  const blocks = text.split(/```/)
  return (
    <div className="space-y-3 text-[14px] leading-relaxed text-slate-700">
      {blocks.map((block, i) => {
        const isCode = i % 2 === 1
        if (isCode) {
          const code = block.replace(/^\w*\n/, '').trimEnd()
          return (
            <pre
              key={i}
              className="overflow-x-auto rounded-lg border border-border bg-canvas/80 p-3 text-[12.5px] leading-relaxed text-slate-700"
            >
              <code>{code}</code>
            </pre>
          )
        }
        return block
          .split('\n')
          .filter((line, idx, arr) => !(line === '' && (idx === 0 || idx === arr.length - 1)))
          .map((line, j) => {
            if (/^#{1,3}\s/.test(line)) {
              return (
                <h3 key={`${i}-${j}`} className="pt-1 text-[13px] font-semibold uppercase tracking-wide text-slate-600">
                  {line.replace(/^#{1,3}\s/, '')}
                </h3>
              )
            }
            if (/^\s*[-*]\s/.test(line) || /^\s*\d+\.\s/.test(line)) {
              return (
                <div key={`${i}-${j}`} className="flex gap-2 pl-1">
                  <span className="text-slate-400">•</span>
                  <span dangerouslySetInnerHTML={{ __html: renderMarkdownInline(line.replace(/^\s*([-*]|\d+\.)\s/, '')) }} />
                </div>
              )
            }
            if (line.trim() === '') return null
            return <p key={`${i}-${j}`} dangerouslySetInnerHTML={{ __html: renderMarkdownInline(line) }} />
          })
      })}
    </div>
  )
}

function CommentCard({ comment }: { comment: Comment }) {
  return (
    <div className="flex gap-3">
      <Avatar user={comment.author} size="md" />
      <div className="min-w-0 flex-1 rounded-xl border border-border bg-surface-2/60">
        <div className="flex items-center gap-2 border-b border-border-soft px-3.5 py-2 text-[12.5px]">
          <span className="font-medium text-slate-800">{comment.author.login}</span>
          <span className="text-slate-500">commented {relativeTime(comment.createdAt)} ago</span>
        </div>
        <div className="px-3.5 py-3 text-[13.5px] leading-relaxed text-slate-700">
          <Body text={comment.body} />
        </div>
      </div>
    </div>
  )
}

export function IssueDetail({ issue }: { issue: Issue }) {
  const isPR = issue.type === 'pull_request'
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl px-6 py-6">
        {/* Header */}
        <div className="flex items-center gap-2 text-[12.5px]">
          {issue.state === 'closed' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-500/15 px-2.5 py-1 font-medium text-slate-600">
              <ClosedIcon className="h-3.5 w-3.5" />
              Closed
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ${
                isPR ? 'bg-violet-500/15 text-violet-700' : 'bg-emerald-500/15 text-emerald-700'
              }`}
            >
              {isPR ? <PullRequestIcon className="h-3.5 w-3.5" /> : <IssueIcon className="h-3.5 w-3.5" />}
              {isPR ? 'Pull request' : 'Open'}
            </span>
          )}
          <span className="text-slate-500">#{issue.number}</span>
        </div>

        <h1 className="mt-3 text-[22px] font-semibold leading-tight tracking-tight text-slate-900">
          {issue.title}
        </h1>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-slate-600">
          <Avatar user={issue.author} size="sm" />
          <span className="font-medium text-slate-700">{issue.author.login}</span>
          <span>opened {relativeTime(issue.createdAt)} ago</span>
          {issue.labels.length > 0 && <span className="text-slate-400">·</span>}
          <div className="flex flex-wrap gap-1.5">
            {issue.labels.map((l) => (
              <span
                key={l.name}
                className="rounded-full border px-2 py-0.5 text-[11px] font-medium"
                style={labelStyle(l.color)}
              >
                {l.name}
              </span>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="mt-5 rounded-xl border border-border bg-surface-2/40 p-4">
          <Body text={issue.body} />
        </div>

        {/* Thread */}
        <div className="mt-6">
          <div className="mb-3 text-[12px] font-semibold uppercase tracking-wide text-slate-500">
            {issue.comments.length > 0
              ? `${issue.comments.length} comment${issue.comments.length > 1 ? 's' : ''}`
              : 'No comments yet'}
          </div>
          <div className="space-y-4">
            {issue.comments.map((c) => (
              <CommentCard key={c.id} comment={c} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
