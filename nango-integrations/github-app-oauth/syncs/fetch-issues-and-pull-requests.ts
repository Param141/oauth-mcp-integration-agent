import { createSync, type ProxyConfiguration } from 'nango';
import { z } from 'zod';
const LIMIT = 100;
const GITHUB_API_VERSION = '2022-11-28';
const NO_REPOSITORY = '';
const labelSchema = z.object({
  id: z.string().describe('GitHub label id, for example 208045946'),
  name: z.string().describe('GitHub label name, for example bug'),
  color: z.string().describe('GitHub label color hex without #, for example d73a4a'),
  description: z.string().optional(),
  default: z.boolean().optional()
});
const repositorySchema = z.object({
  id: z.string().describe('GitHub repository id, for example 1296269'),
  owner: z.string().describe('Repository owner login, for example octocat'),
  owner_id: z.number().optional().describe('GitHub owner id, for example 1'),
  name: z.string().describe('Repository name, for example Hello-World'),
  full_name: z.string().describe('Repository full name, for example octocat/Hello-World'),
  private: z.boolean(),
  html_url: z.string().describe('GitHub repository URL, for example https://github.com/octocat/Hello-World'),
  default_branch: z.string().optional(),
  open_issues_count: z.number().optional(),
  archived: z.boolean().optional(),
  disabled: z.boolean().optional(),
  created_at: z.string().optional().describe('ISO 8601 timestamp, for example 2011-01-26T19:01:12Z'),
  updated_at: z.string().optional().describe('ISO 8601 timestamp, for example 2011-01-26T19:14:43Z'),
  pushed_at: z.string().optional().describe('ISO 8601 timestamp, for example 2011-01-26T19:06:43Z')
});
const issueSchema = z.object({
  id: z.string().describe('GitHub issue id, for example 1'),
  node_id: z.string().optional(),
  repository_id: z.string().describe('GitHub repository id, for example 1296269'),
  repository_full_name: z.string().describe('Repository full name, for example octocat/Hello-World'),
  owner: z.string().describe('Repository owner login, for example octocat'),
  repo: z.string().describe('Repository name, for example Hello-World'),
  issue_number: z.number().describe('Issue number, for example 1347'),
  title: z.string(),
  state: z.enum(['open', 'closed']),
  state_reason: z.string().optional(),
  author: z.string().describe('GitHub login, for example octocat'),
  author_id: z.number().optional().describe('GitHub user id, for example 1'),
  author_avatar_url: z.string().optional().describe('GitHub avatar URL'),
  body: z.string(),
  labels: z.array(labelSchema),
  comments: z.number(),
  html_url: z.string().describe('Issue URL, for example https://github.com/octocat/Hello-World/issues/1347'),
  created_at: z.string().describe('ISO 8601 timestamp, for example 2011-04-22T13:33:48Z'),
  updated_at: z.string().describe('ISO 8601 timestamp, for example 2011-04-22T13:33:48Z'),
  closed_at: z.string().optional().describe('ISO 8601 timestamp, for example 2011-04-22T13:33:48Z')
});
const pullRequestSchema = issueSchema.extend({
  pull_request_url: z.string().optional().describe('GitHub API pull request URL'),
  pull_request_html_url: z.string().optional().describe('GitHub pull request URL')
});
const checkpointSchema = z.object({
  updated_after: z.string().describe('Completed sync window timestamp, or an empty string before the first run'),
  repository_full_name: z.string().describe('Repository being resumed, or an empty string when no repository is active'),
  issues_page: z.number().int().positive().describe('Next GitHub issues page to request, for example 2'),
  repository_finished: z.boolean()
});
type GithubRepositoryRecord = z.infer<typeof repositorySchema>;
type GithubIssueRecord = z.infer<typeof issueSchema>;
type GithubPullRequestRecord = z.infer<typeof pullRequestSchema>;
type Checkpoint = z.infer<typeof checkpointSchema>;
type GithubUser = {
  login: string;
  id?: number;
  avatar_url?: string | null;
};
type GithubLabel = {
  id: number;
  name: string;
  color: string;
  description?: string | null;
  default?: boolean;
};
type GithubRepository = {
  id: number;
  name: string;
  full_name: string;
  owner: GithubUser;
  private: boolean;
  html_url: string;
  default_branch?: string;
  open_issues_count?: number;
  archived?: boolean;
  disabled?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
  pushed_at?: string | null;
};
type GithubIssueListItem = {
  id: number;
  node_id?: string;
  number: number;
  title: string;
  state: 'open' | 'closed';
  state_reason?: string | null;
  user?: GithubUser | null;
  body?: string | null;
  labels?: GithubLabel[];
  comments?: number;
  html_url: string;
  created_at: string;
  updated_at: string;
  closed_at?: string | null;
  pull_request?: {
    url?: string;
    html_url?: string;
  };
};
type GithubWebhookEvent = {
  action?: string;
  repository?: GithubRepository;
  issue?: GithubIssueListItem;
  pull_request?: GithubIssueListItem & { url?: string };
};
const sync = createSync({
  description: 'Imports GitHub App installation repositories, issues, and pull requests.',
  version: '1.0.0',
  frequency: 'every hour',
  autoStart: true,
  scopes: ['metadata:read', 'issues:read', 'pull_requests:read'],
  // GitHub forwards these events through Nango to onWebhook for real-time updates.
  webhookSubscriptions: ['issues', 'pull_request'],
  checkpoint: checkpointSchema,
  metadata: z.void(),
  models: {
    GithubRepository: repositorySchema,
    GithubIssue: issueSchema,
    GithubPullRequest: pullRequestSchema
  },
  exec: async (nango) => {
    // Webhook writes can be fresher than this poll batch — don't overwrite them.
    // Guarded because the generated test mock doesn't implement setMergingStrategy.
    if (typeof nango.setMergingStrategy === 'function') {
      await nango.setMergingStrategy({ strategy: 'ignore_if_modified_after' }, 'GithubIssue');
      await nango.setMergingStrategy({ strategy: 'ignore_if_modified_after' }, 'GithubPullRequest');
    }

    const checkpoint = await nango.getCheckpoint();
    const updatedAfter = getUpdatedAfter(checkpoint);
    const runStartedAt = new Date().toISOString();
    const repositories = await getConnectedRepositories(nango);
    const sortedRepositories = repositories.sort((a, b) => a.full_name.localeCompare(b.full_name));
    for (const repository of sortedRepositories) {
      if (shouldSkipRepository(repository, checkpoint)) {
        continue;
      }
      let pageToResume = getStartingPage(repository, checkpoint);

      // GitHub repository issues: https://docs.github.com/en/rest/issues/issues#list-repository-issues
      const proxyConfig: ProxyConfiguration = {
        endpoint: `/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}/issues`,
        headers: githubHeaders(),
        params: {
          state: 'all',
          sort: 'updated',
          direction: 'asc',
          ...(updatedAfter && {
            since: updatedAfter
          })
        },
        paginate: {
          type: 'offset',
          offset_name_in_request: 'page',
          offset_start_value: pageToResume,
          offset_calculation_method: 'per-page',
          limit_name_in_request: 'per_page',
          limit: LIMIT,
          on_page: async ({
            nextPageParam
          }) => {
            pageToResume = typeof nextPageParam === 'number' ? nextPageParam : pageToResume + 1;
          }
        },
        retries: 3
      };
      try {
        for await (const itemBatch of nango.paginate<GithubIssueListItem>(proxyConfig)) {
          const issues: GithubIssueRecord[] = [];
          const pullRequests: GithubPullRequestRecord[] = [];
          for (const item of itemBatch) {
            if (item.pull_request) {
              pullRequests.push(mapPullRequest(item, repository));
            } else {
              issues.push(mapIssue(item, repository));
            }
          }
          if (issues.length > 0) {
            await nango.batchSave(issues, 'GithubIssue');
          }
          if (pullRequests.length > 0) {
            await nango.batchSave(pullRequests, 'GithubPullRequest');
          }
          await nango.saveCheckpoint(buildCheckpoint(updatedAfter, repository.full_name, pageToResume, false));
        }
      } catch (error) {
        const status = getErrorStatus(error);
        if (status !== 404 && status !== 410) {
          throw error;
        }
        await nango.log(`Skipping ${repository.full_name}: GitHub returned ${status} for repository issues`);
      }
      await nango.saveCheckpoint(buildCheckpoint(updatedAfter, repository.full_name, 1, true));
    }
    await nango.saveCheckpoint(buildCheckpoint(runStartedAt, NO_REPOSITORY, 1, false));
  },

  // Real-time updates. GitHub `issues` / `pull_request` events arrive here via
  // Nango's webhook forwarding; we update the cache immediately instead of
  // waiting for the hourly poll. Nango then emits a sync-completion webhook to
  // the app, which the frontend reloads on. Webhook writes use the default
  // (override) merge strategy, so the freshest event wins.
  onWebhook: async (nango, payload) => {
    const event = unwrapWebhook(payload);
    if (!event.repository) {
      await nango.log('Ignoring GitHub webhook with no repository.');
      return;
    }

    const repository = mapRepository(event.repository);
    await nango.batchSave([repository], 'GithubRepository');

    if (event.pull_request) {
      const pr = event.pull_request;
      // A pull_request event carries the PR's own url/html_url at the top level,
      // unlike the issues feed where they sit under item.pull_request.
      const pullRequest: GithubPullRequestRecord = {
        ...mapIssueBase(pr, repository),
        ...(pr.url && { pull_request_url: pr.url }),
        ...(pr.html_url && { pull_request_html_url: pr.html_url })
      };
      await nango.batchSave([pullRequest], 'GithubPullRequest');
      await nango.log(`Webhook: pull request #${pr.number} ${event.action ?? 'updated'} in ${repository.full_name}`);
      return;
    }

    if (event.issue) {
      if (event.action === 'deleted') {
        await nango.batchDelete([{ id: String(event.issue.id) }], 'GithubIssue');
        await nango.log(`Webhook: issue #${event.issue.number} deleted in ${repository.full_name}`);
        return;
      }
      await nango.batchSave([mapIssue(event.issue, repository)], 'GithubIssue');
      await nango.log(`Webhook: issue #${event.issue.number} ${event.action ?? 'updated'} in ${repository.full_name}`);
    }
  }
});
export type NangoSyncLocal = Parameters<(typeof sync)['exec']>[0];
export default sync;
async function getConnectedRepositories(nango: NangoSyncLocal): Promise<GithubRepositoryRecord[]> {
  const repositories: GithubRepositoryRecord[] = [];
  await nango.trackDeletesStart('GithubRepository');
  const proxyConfig: ProxyConfiguration = {
    // GitHub App installation repositories: https://docs.github.com/en/rest/apps/installations#list-repositories-accessible-to-the-app-installation
    endpoint: '/installation/repositories',
    headers: githubHeaders(),
    paginate: {
      type: 'offset',
      offset_name_in_request: 'page',
      offset_calculation_method: 'per-page',
      limit_name_in_request: 'per_page',
      limit: LIMIT,
      response_path: 'repositories'
    },
    retries: 3
  };
  for await (const repositoryBatch of nango.paginate<GithubRepository>(proxyConfig)) {
    const mappedRepositories = repositoryBatch.map(mapRepository);
    if (mappedRepositories.length > 0) {
      repositories.push(...mappedRepositories);
      await nango.batchSave(mappedRepositories, 'GithubRepository');
    }
  }
  await nango.trackDeletesEnd('GithubRepository');
  return repositories;
}
function mapRepository(repository: GithubRepository): GithubRepositoryRecord {
  return {
    id: String(repository.id),
    owner: repository.owner.login,
    ...(repository.owner.id !== undefined && {
      owner_id: repository.owner.id
    }),
    name: repository.name,
    full_name: repository.full_name,
    private: repository.private,
    html_url: repository.html_url,
    ...(repository.default_branch && {
      default_branch: repository.default_branch
    }),
    ...(repository.open_issues_count !== undefined && {
      open_issues_count: repository.open_issues_count
    }),
    ...(repository.archived !== undefined && {
      archived: repository.archived
    }),
    ...(repository.disabled !== undefined && {
      disabled: repository.disabled
    }),
    ...(repository.created_at && {
      created_at: repository.created_at
    }),
    ...(repository.updated_at && {
      updated_at: repository.updated_at
    }),
    ...(repository.pushed_at && {
      pushed_at: repository.pushed_at
    })
  };
}
function mapIssue(item: GithubIssueListItem, repository: GithubRepositoryRecord): GithubIssueRecord {
  return {
    ...mapIssueBase(item, repository)
  };
}
function mapPullRequest(item: GithubIssueListItem, repository: GithubRepositoryRecord): GithubPullRequestRecord {
  return {
    ...mapIssueBase(item, repository),
    ...(item.pull_request?.url && {
      pull_request_url: item.pull_request.url
    }),
    ...(item.pull_request?.html_url && {
      pull_request_html_url: item.pull_request.html_url
    })
  };
}
function mapIssueBase(item: GithubIssueListItem, repository: GithubRepositoryRecord): GithubIssueRecord {
  return {
    id: String(item.id),
    ...(item.node_id && {
      node_id: item.node_id
    }),
    repository_id: repository.id,
    repository_full_name: repository.full_name,
    owner: repository.owner,
    repo: repository.name,
    issue_number: item.number,
    title: item.title,
    state: item.state,
    ...(item.state_reason && {
      state_reason: item.state_reason
    }),
    author: item.user?.login ?? 'ghost',
    ...(item.user?.id !== undefined && {
      author_id: item.user.id
    }),
    ...(item.user?.avatar_url && {
      author_avatar_url: item.user.avatar_url
    }),
    body: item.body ?? '',
    labels: (item.labels ?? []).map(mapLabel),
    comments: item.comments ?? 0,
    html_url: item.html_url,
    created_at: item.created_at,
    updated_at: item.updated_at,
    ...(item.closed_at && {
      closed_at: item.closed_at
    })
  };
}
function mapLabel(label: GithubLabel): z.infer<typeof labelSchema> {
  return {
    id: String(label.id),
    name: label.name,
    color: label.color,
    ...(label.description && {
      description: label.description
    }),
    ...(label.default !== undefined && {
      default: label.default
    })
  };
}
function shouldSkipRepository(repository: GithubRepositoryRecord, checkpoint: Checkpoint | null): boolean {
  if (!checkpoint?.repository_full_name) {
    return false;
  }
  if (repository.full_name < checkpoint.repository_full_name) {
    return true;
  }
  return repository.full_name === checkpoint.repository_full_name && checkpoint.repository_finished === true;
}
function getStartingPage(repository: GithubRepositoryRecord, checkpoint: Checkpoint | null): number {
  if (repository.full_name === checkpoint?.repository_full_name && checkpoint.repository_finished !== true) {
    return checkpoint.issues_page ?? 1;
  }
  return 1;
}
function buildCheckpoint(updatedAfter: string | undefined, repositoryFullName: string, issuesPage: number, repositoryFinished: boolean): Checkpoint {
  return {
    updated_after: updatedAfter ?? '',
    repository_full_name: repositoryFullName,
    issues_page: issuesPage,
    repository_finished: repositoryFinished
  };
}
function getUpdatedAfter(checkpoint: Checkpoint | null): string | undefined {
  return checkpoint?.updated_after || undefined;
}
function githubHeaders(): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': GITHUB_API_VERSION
  };
}
function getErrorStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return undefined;
  }
  const response = (error as {
    response?: unknown;
  }).response;
  if (typeof response !== 'object' || response === null || !('status' in response)) {
    return undefined;
  }
  const status = (response as {
    status?: unknown;
  }).status;
  return typeof status === 'number' ? status : undefined;
}
function unwrapWebhook(payload: unknown): GithubWebhookEvent {
  if (payload && typeof payload === 'object') {
    const body = (payload as { body?: unknown }).body;
    if (body && typeof body === 'object') {
      return body as GithubWebhookEvent;
    }
    return payload as GithubWebhookEvent;
  }
  return {};
}