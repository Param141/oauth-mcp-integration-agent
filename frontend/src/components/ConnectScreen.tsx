import { GithubIcon, SparklesIcon } from './icons'

interface ConnectScreenProps {
  onConnect: () => void
  connecting: boolean
}

const features = [
  {
    title: 'Synced inbox',
    body: 'Every open issue and PR from your repo, in one fast two-pane inbox.',
  },
  {
    title: 'AI triage',
    body: 'Suggested labels, priority and a drafted reply — generated as issues arrive.',
  },
  {
    title: 'One-click fixes',
    body: 'Post the reply or open a fix PR for localizable bugs without leaving the inbox.',
  },
]

export function ConnectScreen({ onConnect, connecting }: ConnectScreenProps) {
  return (
    <div className="relative flex flex-1 items-center justify-center overflow-hidden p-6">
      {/* ambient glow */}
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-[420px] w-[620px] -translate-x-1/2 rounded-full bg-accent/20 blur-[120px]" />

      <div className="relative w-full max-w-lg text-center">
        <div className="mx-auto mb-6 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-accent to-accent-hi text-white shadow-lg shadow-accent/30">
          <SparklesIcon className="h-7 w-7" />
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Connect a repository to start triaging
        </h1>
        <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-slate-600">
          IssueTriage installs a GitHub App on the repos you choose, syncs their issues and
          pull requests, and hands you an AI assistant to triage them.
        </p>

        <button
          onClick={onConnect}
          disabled={connecting}
          className="mx-auto mt-7 flex items-center gap-2.5 rounded-xl bg-slate-900 px-5 py-3 text-[15px] font-semibold text-white shadow-lg shadow-slate-900/15 transition hover:bg-slate-800 disabled:cursor-wait disabled:opacity-80"
        >
          {connecting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Opening GitHub…
            </>
          ) : (
            <>
              <GithubIcon className="h-5 w-5" />
              Connect GitHub
            </>
          )}
        </button>
        <p className="mt-3 text-xs text-slate-500">
          You choose exactly which repositories to grant access to. Revoke anytime.
        </p>

        <div className="mt-10 grid gap-3 text-left sm:grid-cols-3">
          {features.map((f) => (
            <div
              key={f.title}
              className="rounded-xl border border-border bg-surface/60 p-4 backdrop-blur"
            >
              <div className="text-sm font-medium text-slate-800">{f.title}</div>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-600">{f.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
