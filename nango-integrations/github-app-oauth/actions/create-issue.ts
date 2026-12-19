import { z } from 'zod';
import { createAction } from 'nango';

const InputSchema = z.object({
  owner: z.string().describe('Repository owner login. Example: "octocat"'),
  repo: z.string().describe('Repository name. Example: "Hello-World"'),
  title: z.string().describe('Issue title. Example: "Checkout button unresponsive on mobile Safari"'),
  body: z.string().optional().describe('Issue body in GitHub-flavored Markdown.'),
  labels: z.array(z.string()).optional().describe('Label names to apply. Example: ["bug", "priority: high"]')
});

const OutputSchema = z.object({
  id: z.string().describe('GitHub issue id. Example: "1"'),
  number: z.number().describe('Issue number. Example: 1347'),
  title: z.string(),
  state: z.enum(['open', 'closed']),
  html_url: z.string().describe('Issue URL. Example: "https://github.com/octocat/Hello-World/issues/1347"'),
  created_at: z.string().describe('ISO 8601 timestamp. Example: "2011-04-22T13:33:48Z"'),
  labels: z.array(z.string()).optional().describe('Label names on the created issue.')
});

type GithubIssueResponse = {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'closed';
  html_url: string;
  created_at: string;
  labels?: Array<string | { name: string }>;
};

const action = createAction({
  description: 'Create an issue in a GitHub repository with a title, body, and labels.',
  version: '1.0.0',
  endpoint: {
    method: 'POST',
    path: '/github/issues',
    group: 'Issues'
  },
  input: InputSchema,
  output: OutputSchema,
  scopes: ['issues:write'],

  exec: async (nango, input): Promise<z.infer<typeof OutputSchema>> => {
    if (!input.title.trim()) {
      throw new nango.ActionError({
        type: 'invalid_input',
        message: 'title must not be empty.'
      });
    }

    // https://docs.github.com/en/rest/issues/issues#create-an-issue
    const response = await nango.post({
      endpoint: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/issues`,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      data: {
        title: input.title,
        ...(input.body !== undefined && { body: input.body }),
        ...(input.labels !== undefined && { labels: input.labels })
      },
      // Creating an issue is not idempotent; do not retry.
      retries: 0
    });

    const issue = response.data as GithubIssueResponse;

    return {
      id: String(issue.id),
      number: issue.number,
      title: issue.title,
      state: issue.state,
      html_url: issue.html_url,
      created_at: issue.created_at,
      ...(Array.isArray(issue.labels) &&
        issue.labels.length > 0 && {
          labels: issue.labels.map((label) => (typeof label === 'string' ? label : label.name))
        })
    };
  }
});

export type NangoActionLocal = Parameters<(typeof action)['exec']>[0];
export default action;
