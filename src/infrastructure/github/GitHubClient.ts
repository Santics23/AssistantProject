import { AssistantError, GitHubApiError } from '../../core/errors/AssistantError';
import type { GeneratedFile } from '../../core/domain/ProjectNode';

export interface GitHubUser {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
}

export interface GitHubRepository {
  owner: string;
  name: string;
  fullName: string;
  isPrivate: boolean;
  defaultBranch: string;
  htmlUrl: string;
  canPush: boolean;
}

export interface GitHubTree {
  paths: Set<string>;
  truncated: boolean;
}

export interface GitHubPullRequest {
  number: number;
  htmlUrl: string;
}

type FetchFunction = (input: string, init?: RequestInit) => Promise<Response>;

const API_URL = 'https://api.github.com';

export class GitHubClient {
  private readonly token: string;
  private readonly fetchFunction: FetchFunction;

  constructor(token: string, fetchFunction?: FetchFunction) {
    this.token = token.trim();
    this.fetchFunction = fetchFunction ?? ((input, init) => globalThis.fetch(input, init));
  }

  static isValidTokenFormat(token: string): boolean {
    return /^(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})$/.test(token.trim());
  }

  async getAuthenticatedUser(): Promise<GitHubUser> {
    const user = await this.request<{ login: string; name: string | null; avatar_url: string; html_url: string }>('GET', '/user');
    return { login: user.login, name: user.name ?? user.login, avatarUrl: user.avatar_url, htmlUrl: user.html_url };
  }

  async listRepositories(maxPages = 5): Promise<GitHubRepository[]> {
    const repositories: GitHubRepository[] = [];
    for (let page = 1; page <= maxPages; page += 1) {
      const batch = await this.request<RawRepository[]>(
        'GET',
        `/user/repos?per_page=100&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member`,
      );
      repositories.push(...batch.map((raw) => this.mapRepository(raw)));
      if (batch.length < 100) {
        break;
      }
    }
    return repositories.filter((repository) => repository.canPush);
  }

  async getRepository(owner: string, repo: string): Promise<GitHubRepository> {
    return this.mapRepository(await this.request<RawRepository>('GET', `/repos/${owner}/${repo}`));
  }

  async listBranches(owner: string, repo: string): Promise<string[]> {
    const branches = await this.request<{ name: string }[]>('GET', `/repos/${owner}/${repo}/branches?per_page=100`);
    return branches.map((branch) => branch.name);
  }

  async getBranchHead(owner: string, repo: string, branch: string): Promise<string> {
    const ref = await this.request<{ object: { sha: string } }>(
      'GET',
      `/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`,
    );
    return ref.object.sha;
  }

  async branchExists(owner: string, repo: string, branch: string): Promise<boolean> {
    try {
      await this.getBranchHead(owner, repo, branch);
      return true;
    } catch (error) {
      if (error instanceof GitHubApiError && error.status === 404) {
        return false;
      }
      throw error;
    }
  }

  async getCommitTreeSha(owner: string, repo: string, commitSha: string): Promise<string> {
    const commit = await this.request<{ tree: { sha: string } }>('GET', `/repos/${owner}/${repo}/git/commits/${commitSha}`);
    return commit.tree.sha;
  }

  async getTree(owner: string, repo: string, treeSha: string): Promise<GitHubTree> {
    const tree = await this.request<{ tree: { path: string; type: string }[]; truncated: boolean }>(
      'GET',
      `/repos/${owner}/${repo}/git/trees/${treeSha}?recursive=1`,
    );
    return { paths: new Set(tree.tree.filter((item) => item.type === 'blob').map((item) => item.path)), truncated: tree.truncated };
  }

  async getFileContent(owner: string, repo: string, path: string, ref: string): Promise<string | null> {
    try {
      const file = await this.request<{ content?: string; encoding?: string }>(
        'GET',
        `/repos/${owner}/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(ref)}`,
      );
      if (!file.content) {
        return null;
      }
      const binary = atob(file.content.replace(/\n/g, ''));
      return new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
    } catch (error) {
      if (error instanceof GitHubApiError && error.status === 404) {
        return null;
      }
      throw error;
    }
  }

  async createTree(owner: string, repo: string, baseTreeSha: string, files: GeneratedFile[]): Promise<string> {
    const tree = await this.request<{ sha: string }>('POST', `/repos/${owner}/${repo}/git/trees`, {
      base_tree: baseTreeSha,
      tree: files.map((file) => ({ path: file.path, mode: '100644', type: 'blob', content: file.content })),
    });
    return tree.sha;
  }

  async createCommit(owner: string, repo: string, message: string, treeSha: string, parentSha: string): Promise<{ sha: string; htmlUrl: string }> {
    const commit = await this.request<{ sha: string; html_url: string }>('POST', `/repos/${owner}/${repo}/git/commits`, {
      message,
      tree: treeSha,
      parents: [parentSha],
    });
    return { sha: commit.sha, htmlUrl: commit.html_url };
  }

  async createBranch(owner: string, repo: string, branch: string, sha: string): Promise<void> {
    await this.request('POST', `/repos/${owner}/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha });
  }

  async deleteBranch(owner: string, repo: string, branch: string): Promise<void> {
    await this.request('DELETE', `/repos/${owner}/${repo}/git/refs/heads/${encodeURIComponent(branch)}`);
  }

  async createPullRequest(
    owner: string,
    repo: string,
    data: { title: string; head: string; base: string; body: string },
  ): Promise<GitHubPullRequest> {
    const pullRequest = await this.request<{ number: number; html_url: string }>('POST', `/repos/${owner}/${repo}/pulls`, data);
    return { number: pullRequest.number, htmlUrl: pullRequest.html_url };
  }

  private mapRepository(raw: RawRepository): GitHubRepository {
    return {
      owner: raw.owner.login,
      name: raw.name,
      fullName: raw.full_name,
      isPrivate: raw.private,
      defaultBranch: raw.default_branch,
      htmlUrl: raw.html_url,
      canPush: raw.permissions?.push ?? false,
    };
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await this.fetchFunction(`${API_URL}${path}`, {
        method,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${this.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new AssistantError('No se pudo conectar con GitHub. Revisa tu conexión a internet.');
    }
    if (response.status === 204) {
      return undefined as T;
    }
    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      throw new GitHubApiError(response.status, this.describeError(response, payload));
    }
    return payload as T;
  }

  private describeError(response: Response, payload: Record<string, unknown>): string {
    const detail = typeof payload.message === 'string' ? payload.message : '';
    switch (response.status) {
      case 401:
        return 'El token de GitHub no es válido o ya expiró. Ingresa uno nuevo.';
      case 403:
        if (response.headers.get('x-ratelimit-remaining') === '0') {
          return 'Se alcanzó el límite de peticiones de GitHub. Espera unos minutos e intenta de nuevo.';
        }
        return 'El token no tiene permisos suficientes. Necesita acceso de escritura a "Contents" y "Pull requests".';
      case 404:
        return 'No se encontró el recurso en GitHub o el token no tiene acceso a ese repositorio.';
      case 409:
        return 'El repositorio está vacío. Crea un primer commit (por ejemplo, un README) desde GitHub y vuelve a intentarlo.';
      case 422:
        return `GitHub rechazó la solicitud: ${detail || 'datos no válidos'}.`;
      default:
        return `Error de GitHub (${response.status})${detail ? `: ${detail}` : ''}.`;
    }
  }
}

interface RawRepository {
  name: string;
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
  owner: { login: string };
  permissions?: { push?: boolean };
}
