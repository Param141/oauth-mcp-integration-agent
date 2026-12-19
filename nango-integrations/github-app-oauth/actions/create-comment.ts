import { z } from 'zod';
import { createAction } from 'nango';

const InputSchema = z.object({
  owner: z.string().describe('Repository owner login. Example: "octocat"'),
  repo: z.string().describe('Repository name. Example: "Hello-World"'),
  issue_number: z
    .number()
    .int()
    .describe('Issue or pull request number. A PR shares the issue number space. Example: 1347'),
  body: z.string().describe('Comment body in GitHub-flavored Markdown.')
});

const OutputSchema = z.object({
  id: z.string().describe('GitHub comment id. Example: "1"'),
  html_url: z
    .string()
    .describe('Comment URL. Example: "https://github.com/octocat/Hello-World/issues/1347#issuecomment-1"'),
  body: z.string(),
  author: z.string().optional().describe('Comment author login. Example: "octocat"'),
  created_at: z.string().describe('ISO 8601 timestamp. Example: "2011-04-22T13:33:48Z"')
});

type GithubCommentResponse = {
  id: number;
  html_url: string;
  body: string;
  user?: { login?: string } | null;
  created_at: string;
};

const action = createAction({
  description: 'Add a comment to a GitHub issue or pull request.',
  version: '1.0.0',
  endpoint: {
    method: 'POST',
    path: '/github/issue-comments',
    group: 'Issues'
  },
  input: InputSchema,
  output: OutputSchema,
  scopes: ['issues:write'],

  exec: async (nango, input): Promise<z.infer<typeof OutputSchema>> => {
    if (!input.body.trim()) {
      throw new nango.ActionError({
        type: 'invalid_input',
        message: 'body must not be empty.'
      });
    }

    // The issue-comments endpoint also covers pull requests (a PR is an issue).
    // https://docs.github.com/en/rest/issues/comments#create-an-issue-comment
    const response = await nango.post({
      endpoint: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/issues/${input.issue_number}/comments`,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      data: {
        body: input.body
      },
      // Posting a comment is not idempotent; do not retry.
      retries: 0
    });

    const comment = response.data as GithubCommentResponse;

    return {
      id: String(comment.id),
      html_url: comment.html_url,
      body: comment.body,
      ...(comment.user?.login && { author: comment.user.login }),
      created_at: comment.created_at
    };
  }
});

export type NangoActionLocal = Parameters<(typeof action)['exec']>[0];
export default action;
