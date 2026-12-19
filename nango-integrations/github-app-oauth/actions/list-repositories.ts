import { z } from 'zod';
import { createAction } from 'nango';

const InputSchema = z.object({
  cursor: z
    .string()
    .optional()
    .describe('Pagination cursor (page number) from a previous response. Omit for the first page.')
});

const RepositorySchema = z.object({
  id: z.string().describe('GitHub repository id. Example: "1296269"'),
  owner: z.string().describe('Repository owner login. Example: "octocat"'),
  name: z.string().describe('Repository name. Example: "Hello-World"'),
  full_name: z.string().describe('Repository full name. Example: "octocat/Hello-World"'),
  private: z.boolean(),
  html_url: z.string().describe('Repository URL. Example: "https://github.com/octocat/Hello-World"'),
  open_issues_count: z.number().optional()
});

const OutputSchema = z.object({
  repositories: z.array(RepositorySchema),
  next_cursor: z.string().optional().describe('Cursor for the next page. Absent when there are no more pages.')
});

type GithubInstallationRepo = {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  html_url: string;
  open_issues_count?: number;
  owner: { login: string };
};

const PER_PAGE = 100;

const action = createAction({
  description: 'List the repositories the connected GitHub App installation can access.',
  version: '1.0.0',
  endpoint: {
    method: 'GET',
    path: '/github/repositories',
    group: 'Repositories'
  },
  input: InputSchema,
  output: OutputSchema,
  scopes: ['metadata:read'],

  exec: async (nango, input): Promise<z.infer<typeof OutputSchema>> => {
    const page = input.cursor ? Number(input.cursor) : 1;
    if (!Number.isInteger(page) || page < 1) {
      throw new nango.ActionError({ type: 'invalid_input', message: 'cursor must be a positive page number.' });
    }

    // https://docs.github.com/en/rest/apps/installations#list-repositories-accessible-to-the-app-installation
    const response = await nango.get({
      endpoint: '/installation/repositories',
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      params: { per_page: PER_PAGE, page },
      retries: 3
    });

    const repositories = ((response.data?.repositories ?? []) as GithubInstallationRepo[]).map((repo) => ({
      id: String(repo.id),
      owner: repo.owner.login,
      name: repo.name,
      full_name: repo.full_name,
      private: repo.private,
      html_url: repo.html_url,
      ...(repo.open_issues_count !== undefined && { open_issues_count: repo.open_issues_count })
    }));

    return {
      repositories,
      ...(repositories.length === PER_PAGE && { next_cursor: String(page + 1) })
    };
  }
});

export type NangoActionLocal = Parameters<(typeof action)['exec']>[0];
export default action;
