import { z } from 'zod';
import { createAction } from 'nango';

const InputSchema = z.object({
  owner: z.string().describe('Repository owner login. Example: "octocat"'),
  repo: z.string().describe('Repository name. Example: "Hello-World"'),
  state: z.enum(['open', 'closed', 'all']).optional().describe('Filter by state. Defaults to "open".'),
  cursor: z
    .string()
    .optional()
    .describe('Pagination cursor (page number) from a previous response. Omit for the first page.')
});

const ItemSchema = z.object({
  id: z.string().describe('GitHub issue id. Example: "1"'),
  number: z.number().describe('Issue or pull request number. Example: 1347'),
  type: z.enum(['issue', 'pull_request']),
  title: z.string(),
  state: z.enum(['open', 'closed']),
  author: z.string().describe('Author login. Example: "octocat"'),
  labels: z.array(z.string()).describe('Label names.'),
  comments: z.number(),
  html_url: z.string(),
  created_at: z.string().describe('ISO 8601 timestamp. Example: "2011-04-22T13:33:48Z"'),
  updated_at: z.string().describe('ISO 8601 timestamp. Example: "2011-04-22T13:33:48Z"')
});

const OutputSchema = z.object({
  items: z.array(ItemSchema),
  next_cursor: z.string().optional().describe('Cursor for the next page. Absent when there are no more pages.')
});

type GithubIssueListItem = {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'closed';
  user?: { login?: string } | null;
  labels?: Array<string | { name: string }>;
  comments?: number;
  html_url: string;
  created_at: string;
  updated_at: string;
  pull_request?: unknown;
};

const PER_PAGE = 50;

const action = createAction({
  description: 'List issues and pull requests in a GitHub repository, most recently updated first.',
  version: '1.0.0',
  endpoint: {
    method: 'GET',
    path: '/github/issues-list',
    group: 'Issues'
  },
  input: InputSchema,
  output: OutputSchema,
  scopes: ['issues:read'],

  exec: async (nango, input): Promise<z.infer<typeof OutputSchema>> => {
    const page = input.cursor ? Number(input.cursor) : 1;
    if (!Number.isInteger(page) || page < 1) {
      throw new nango.ActionError({ type: 'invalid_input', message: 'cursor must be a positive page number.' });
    }

    // The issues endpoint also returns pull requests (a PR is an issue).
    // https://docs.github.com/en/rest/issues/issues#list-repository-issues
    const response = await nango.get({
      endpoint: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/issues`,
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      params: {
        state: input.state ?? 'open',
        sort: 'updated',
        direction: 'desc',
        per_page: PER_PAGE,
        page
      },
      retries: 3
    });

    const items = ((response.data ?? []) as GithubIssueListItem[]).map((item) => ({
      id: String(item.id),
      number: item.number,
      type: item.pull_request ? ('pull_request' as const) : ('issue' as const),
      title: item.title,
      state: item.state,
      author: item.user?.login ?? 'ghost',
      labels: (item.labels ?? []).map((label) => (typeof label === 'string' ? label : label.name)),
      comments: item.comments ?? 0,
      html_url: item.html_url,
      created_at: item.created_at,
      updated_at: item.updated_at
    }));

    return {
      items,
      ...(items.length === PER_PAGE && { next_cursor: String(page + 1) })
    };
  }
});

export type NangoActionLocal = Parameters<(typeof action)['exec']>[0];
export default action;
