import { z } from 'zod';
import { createAction } from 'nango';

const InputSchema = z.object({
  owner: z.string().describe('Repository owner login. Example: "octocat"'),
  repo: z.string().describe('Repository name. Example: "Hello-World"'),
  issue_number: z.number().int().describe('Issue number. Example: 1347'),
  state: z.enum(['open', 'closed']).optional().describe('Set to "closed" to close, "open" to reopen.'),
  state_reason: z
    .enum(['completed', 'not_planned', 'reopened'])
    .optional()
    .describe('Reason for the state change. Example: "completed"'),
  title: z.string().optional().describe('New issue title.'),
  body: z.string().optional().describe('New issue body in GitHub-flavored Markdown.'),
  labels: z
    .array(z.string())
    .optional()
    .describe('Replace the labels with this exact set. Example: ["bug", "triaged"]')
});

const OutputSchema = z.object({
  id: z.string().describe('GitHub issue id. Example: "1"'),
  number: z.number().describe('Issue number. Example: 1347'),
  title: z.string(),
  state: z.enum(['open', 'closed']),
  html_url: z.string().describe('Issue URL.'),
  updated_at: z.string().describe('ISO 8601 timestamp. Example: "2011-04-22T13:33:48Z"'),
  labels: z.array(z.string()).describe('Label names after the update.')
});

type GithubIssueResponse = {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'closed';
  html_url: string;
  updated_at: string;
  labels?: Array<string | { name: string }>;
};

const action = createAction({
  description: 'Update a GitHub issue: close or reopen it, set its labels, or edit the title or body.',
  version: '1.0.0',
  endpoint: {
    method: 'POST',
    path: '/github/update-issue',
    group: 'Issues'
  },
  input: InputSchema,
  output: OutputSchema,
  scopes: ['issues:write'],

  exec: async (nango, input): Promise<z.infer<typeof OutputSchema>> => {
    const data = {
      ...(input.state !== undefined && { state: input.state }),
      ...(input.state_reason !== undefined && { state_reason: input.state_reason }),
      ...(input.title !== undefined && { title: input.title }),
      ...(input.body !== undefined && { body: input.body }),
      ...(input.labels !== undefined && { labels: input.labels })
    };

    if (Object.keys(data).length === 0) {
      throw new nango.ActionError({
        type: 'invalid_input',
        message: 'Provide at least one field to update (state, state_reason, title, body, or labels).'
      });
    }

    // https://docs.github.com/en/rest/issues/issues#update-an-issue
    const response = await nango.patch({
      endpoint: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/issues/${input.issue_number}`,
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      data,
      // Issue edits are not retried to avoid surprising repeated writes.
      retries: 0
    });

    const issue = response.data as GithubIssueResponse;

    return {
      id: String(issue.id),
      number: issue.number,
      title: issue.title,
      state: issue.state,
      html_url: issue.html_url,
      updated_at: issue.updated_at,
      labels: (issue.labels ?? []).map((label) => (typeof label === 'string' ? label : label.name))
    };
  }
});

export type NangoActionLocal = Parameters<(typeof action)['exec']>[0];
export default action;
