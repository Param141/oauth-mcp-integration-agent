// Domain types for IssueTriage.
// These intentionally mirror the shape of GitHub's REST payloads so the
// Nango-powered api.ts can return the same objects with minimal massaging and
// the rest of the UI stays untouched.

export type ItemType = 'issue' | 'pull_request'
export type IssueState = 'open' | 'closed'
export type Priority = 'urgent' | 'high' | 'medium' | 'low'

export interface User {
  login: string
  /** initials-based avatar; replaced by avatar_url from GitHub when live */
  color: string
  avatarUrl?: string
}

export interface Label {
  name: string
  /** hex without leading # (matches GitHub label.color) */
  color: string
}

export interface Comment {
  id: string
  author: User
  body: string
  createdAt: string // ISO 8601
}

export interface AISuggestion {
  /** one-line triage summary of what the issue is */
  summary: string
  suggestedLabels: string[]
  priority: Priority
  /** confidence 0..1 */
  confidence: number
  draftComment: string
  /** true when the bug is localizable enough to auto-open a fix PR */
  canOpenFixPR: boolean
  fixPrTitle?: string
  fixPrSummary?: string
}

export interface Issue {
  id: number
  number: number
  type: ItemType
  state: IssueState
  title: string
  body: string
  author: User
  labels: Label[]
  createdAt: string // ISO 8601
  commentCount: number
  comments: Comment[]
  /** has not yet been labelled/prioritised by a human */
  needsTriage: boolean
  ai: AISuggestion
}

export interface Repo {
  id: string
  fullName: string
  private: boolean
  openIssues: number
}
