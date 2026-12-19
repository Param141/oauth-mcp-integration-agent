import type { User } from '../types'

const sizes = {
  sm: 'h-5 w-5 text-[9px]',
  md: 'h-7 w-7 text-[11px]',
  lg: 'h-9 w-9 text-xs',
}

/** Initials avatar — offline-friendly stand-in for GitHub avatar_url. */
export function Avatar({ user, size = 'md' }: { user: User; size?: keyof typeof sizes }) {
  if (user.avatarUrl) {
    return (
      <img
        src={user.avatarUrl}
        alt={user.login}
        className={`inline-flex shrink-0 rounded-full ring-1 ring-white/10 ${sizes[size]}`}
        title={user.login}
      />
    )
  }

  const initials = user.login
    .replace(/[^a-zA-Z]+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white/95 ring-1 ring-white/10 ${sizes[size]}`}
      style={{ backgroundColor: user.color }}
      title={user.login}
    >
      {initials || '?'}
    </span>
  )
}
