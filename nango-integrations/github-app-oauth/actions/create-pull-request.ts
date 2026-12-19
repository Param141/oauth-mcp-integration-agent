import { z } from 'zod';
import { createAction } from 'nango';

const InputSchema = z.object({
  owner: z.string().describe('Repository owner login. Example: "octocat"'),
  repo: z.string().describe('Repository name. Example: "Hello-World"'),
  title: z.string().describe('Pull request title. Example: "Fix mobile Safari checkout tap handler"'),
  head: z
    .string()
    .describe('Branch containing your changes. Example: "fix/checkout-tap" (use "owner:branch" for a cross-fork PR).'),
  base: z.string().describe('Branch to merge the changes into. Example: "main"'),
  body: z.string().optional().describe('Pull request body in GitHub-flavored Markdown.'),
  draft: z.boolean().optional().describe('Open the pull request as a draft. Defaults to false.')
});

const OutputSchema = z.object({
  id: z.string().describe('GitHub pull request id. Example: "1"'),
  number: z.number().describe('Pull request number. Example: 1347'),
  state: z.enum(['open', 'closed']),
  title: z.string(),
  html_url: z.string().describe('Pull request URL. Example: "https://github.com/octocat/Hello-World/pull/1347"'),
  head: z.string().describe('Head branch ref. Example: "fix/checkout-tap"'),
  base: z.string().describe('Base branch ref. Example: "main"'),
  draft: z.boolean().optional(),
  created_at: z.string().describe('ISO 8601 timestamp. Example: "2011-04-22T13:33:48Z"')
});

type GithubPullRequestResponse = {
  id: number;
  number: number;
  state: 'open' | 'closed';
  title: string;
  html_url: string;
  head: { ref: string };
  base: { ref: string };
  draft?: boolean;
  created_at: string;
};

const action = createAction({
  description: 'Open a pull request from a head branch into a base branch.',
  version: '1.0.0',
  endpoint: {
    method: 'POST',
    path: '/github/pull-requests',
    group: 'Pull Requests'
  },
  input: InputSchema,
  output: OutputSchema,
  scopes: ['pull_requests:write'],

  exec: async (nango, input): Promise<z.infer<typeof OutputSchema>> => {
    if (input.head === input.base) {
      throw new nango.ActionError({
        type: 'invalid_input',
        message: 'head and base must be different branches.'
      });
    }

    // https://docs.github.com/en/rest/pulls/pulls#create-a-pull-request
    const response = await nango.post({
      endpoint: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/pulls`,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      data: {
        title: input.title,
        head: input.head,
        base: input.base,
        ...(input.body !== undefined && { body: input.body }),
        ...(input.draft !== undefined && { draft: input.draft })
      },
      // Opening a pull request is not idempotent; do not retry.
      retries: 0
    });

    const pr = response.data as GithubPullRequestResponse;

    return {
      id: String(pr.id),
      number: pr.number,
      state: pr.state,
      title: pr.title,
      html_url: pr.html_url,
      head: pr.head.ref,
      base: pr.base.ref,
      ...(pr.draft !== undefined && { draft: pr.draft }),
      created_at: pr.created_at
    };
  }
});

export type NangoActionLocal = Parameters<(typeof action)['exec']>[0];
export default action;
