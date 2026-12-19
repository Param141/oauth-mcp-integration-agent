import type { Priority } from '../types'

/** GitHub-style relative age, e.g. "now", "2h", "3d", "Apr 4". */
export function relativeTime(iso: string): string {
  const then = new Date(iso).getTime()
  const secs = Math.max(0, (Date.now() - then) / 1000)
  if (secs < 45) return 'now'
  const mins = secs / 60
  if (mins < 60) return `${Math.round(mins)}m`
  const hrs = mins / 60
  if (hrs < 24) return `${Math.round(hrs)}h`
  const days = hrs / 24
  if (days < 7) return `${Math.round(days)}d`
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export const priorityMeta: Record<
  Priority,
  { label: string; dot: string; text: string; ring: string }
> = {
  urgent: { label: 'Urgent', dot: 'bg-red-500', text: 'text-red-700', ring: 'ring-red-500/30' },
  high: { label: 'High', dot: 'bg-orange-500', text: 'text-orange-700', ring: 'ring-orange-500/30' },
  medium: { label: 'Medium', dot: 'bg-yellow-500', text: 'text-yellow-700', ring: 'ring-yellow-500/30' },
  low: { label: 'Low', dot: 'bg-slate-500', text: 'text-slate-700', ring: 'ring-slate-500/30' },
}

/**
 * GitHub stores label colors as a hex string. Render the chip with a tinted
 * background + matching text so light and dark labels both stay legible.
 */
export function labelStyle(hex: string): React.CSSProperties {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16) || 110
  const g = parseInt(h.slice(2, 4), 16) || 86
  const b = parseInt(h.slice(4, 6), 16) || 207
  // On a light tinted chip, darken the label color so the text stays legible.
  const dark = (c: number) => Math.round(c * 0.55)
  return {
    backgroundColor: `rgba(${r}, ${g}, ${b}, 0.13)`,
    color: `rgb(${dark(r)}, ${dark(g)}, ${dark(b)})`,
    borderColor: `rgba(${r}, ${g}, ${b}, 0.3)`,
  }
}

/** Very small subset of markdown → React, enough for issue bodies/comments. */
export function renderMarkdownInline(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/`([^`]+)`/g, '<code class="rounded bg-slate-900/10 px-1 py-0.5 text-[0.85em] text-violet-700">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-slate-900">$1</strong>')
}
