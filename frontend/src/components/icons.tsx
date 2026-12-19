// Minimal inline SVG icon set (no icon dependency needed for the demo).
type P = { className?: string }

export const IssueIcon = ({ className }: P) => (
  <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
    <path d="M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
    <path
      fillRule="evenodd"
      d="M8 0a8 8 0 1 0 0 16A8 8 0 0 0 8 0ZM1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Z"
    />
  </svg>
)

export const PullRequestIcon = ({ className }: P) => (
  <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
    <path d="M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z" />
  </svg>
)

export const SearchIcon = ({ className }: P) => (
  <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
    <circle cx="9" cy="9" r="6" />
    <path d="m17 17-3.2-3.2" strokeLinecap="round" />
  </svg>
)

export const RefreshIcon = ({ className }: P) => (
  <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
    <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" strokeLinecap="round" />
    <path d="M13.7 2.5V5h-2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export const GithubIcon = ({ className }: P) => (
  <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
  </svg>
)

export const SparklesIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
    <path d="M12 2.5c.3 1.9.85 3.2 1.7 4.05.86.86 2.16 1.4 4.05 1.7-1.9.3-3.2.85-4.05 1.7-.85.86-1.4 2.16-1.7 4.05-.3-1.9-.85-3.19-1.7-4.05-.85-.85-2.15-1.4-4.05-1.7 1.9-.3 3.2-.84 4.05-1.7C11.15 5.7 11.7 4.4 12 2.5Z" />
    <path d="M18.5 13.5c.18 1.05.47 1.77.95 2.25.48.48 1.2.77 2.25.95-1.05.18-1.77.47-2.25.95-.48.48-.77 1.2-.95 2.25-.18-1.05-.47-1.77-.95-2.25-.48-.48-1.2-.77-2.25-.95 1.05-.18 1.77-.47 2.25-.95.48-.48.77-1.2.95-2.25Z" />
  </svg>
)

export const CommentIcon = ({ className }: P) => (
  <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
    <path d="M1 2.75A1.75 1.75 0 0 1 2.75 1h10.5A1.75 1.75 0 0 1 15 2.75v8.5A1.75 1.75 0 0 1 13.25 13H4.66l-2.1 2.03A.75.75 0 0 1 1 14.5V2.75Z" />
  </svg>
)

export const CheckIcon = ({ className }: P) => (
  <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <path d="m3 8.5 3 3 7-7.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export const ChevronDownIcon = ({ className }: P) => (
  <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
    <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export const SendIcon = ({ className }: P) => (
  <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
    <path d="M8.7 1.3a1 1 0 0 0-1.4 0l-4.5 4.5a1 1 0 1 0 1.4 1.4L7 4.42V14a1 1 0 1 0 2 0V4.42l2.8 2.8a1 1 0 0 0 1.4-1.42l-4.5-4.5Z" />
  </svg>
)

export const ArrowDownIcon = ({ className }: P) => (
  <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
    <path d="M8 2.5v11" strokeLinecap="round" />
    <path d="m3.5 9 4.5 4.5L12.5 9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export const ClosedIcon = ({ className }: P) => (
  <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
    <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0Zm3.36 5.64a.75.75 0 0 0-1.06 0L7 8.94 5.7 7.64a.75.75 0 1 0-1.06 1.06l1.83 1.83a.75.75 0 0 0 1.06 0l3.83-3.83a.75.75 0 0 0 0-1.06Z" />
  </svg>
)

export const PanelIcon = ({ className }: P) => (
  <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
    <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" />
    <path d="M10 2.8v10.4" />
  </svg>
)

export const LockIcon = ({ className }: P) => (
  <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
    <path d="M4 5V4a4 4 0 1 1 8 0v1h.25A1.75 1.75 0 0 1 14 6.75v6.5A1.75 1.75 0 0 1 12.25 15h-8.5A1.75 1.75 0 0 1 2 13.25v-6.5A1.75 1.75 0 0 1 3.75 5H4Zm1.5-1v1h5V4a2.5 2.5 0 0 0-5 0Z" />
  </svg>
)
