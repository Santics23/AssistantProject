export interface RecordedCall {
  method: string;
  path: string;
  body?: Record<string, unknown>;
}

export class FakeGitHubApi {
  readonly calls: RecordedCall[] = [];
  readonly branches = new Map<string, string>();
  readonly files = new Map<string, string>();
  readonly commits = new Map<string, { tree: string; message: string; files: string[] }>();
  readonly trees = new Map<string, string[]>();
  failPullRequest = false;
  private counter = 0;

  constructor(existingFiles: Record<string, string> = { 'README.md': '# demo' }) {
    Object.entries(existingFiles).forEach(([path, content]) => this.files.set(path, content));
    this.trees.set('tree-base', [...this.files.keys()]);
    this.commits.set('commit-base', { tree: 'tree-base', message: 'init', files: [...this.files.keys()] });
    this.branches.set('main', 'commit-base');
  }

  writeCalls(): RecordedCall[] {
    return this.calls.filter((call) => call.method !== 'GET');
  }

  readonly fetch = async (input: string, init?: RequestInit): Promise<Response> => {
    const url = new URL(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    const path = url.pathname.replace(/^\/repos\/demo\/app/, '');
    this.calls.push({ method, path: `${path}${url.search}`, body });
    return this.route(method, path, url, body);
  };

  private json(status: number, payload: unknown): Response {
    return new Response(status === 204 ? null : JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  private route(method: string, path: string, url: URL, body?: Record<string, unknown>): Response {
    if (method === 'GET' && path === '/user') {
      return this.json(200, { login: 'estudiante', name: 'Estudiante', avatar_url: 'https://x/y.png', html_url: 'https://github.com/estudiante' });
    }
    const refMatch = path.match(/^\/git\/ref\/heads\/(.+)$/);
    if (method === 'GET' && refMatch) {
      const sha = this.branches.get(decodeURIComponent(refMatch[1]));
      return sha ? this.json(200, { object: { sha } }) : this.json(404, { message: 'Not Found' });
    }
    const commitMatch = path.match(/^\/git\/commits\/(.+)$/);
    if (method === 'GET' && commitMatch) {
      const commit = this.commits.get(commitMatch[1]);
      return commit ? this.json(200, { tree: { sha: commit.tree } }) : this.json(404, {});
    }
    const treeMatch = path.match(/^\/git\/trees\/(.+)$/);
    if (method === 'GET' && treeMatch) {
      const paths = this.trees.get(treeMatch[1]) ?? [];
      return this.json(200, { tree: paths.map((item) => ({ path: item, type: 'blob' })), truncated: false });
    }
    const contentMatch = path.match(/^\/contents\/(.+)$/);
    if (method === 'GET' && contentMatch) {
      const content = this.files.get(decodeURIComponent(contentMatch[1]));
      return content === undefined
        ? this.json(404, { message: 'Not Found' })
        : this.json(200, { content: Buffer.from(content, 'utf-8').toString('base64'), encoding: 'base64' });
    }
    if (method === 'POST' && path === '/git/trees') {
      const sha = `tree-${++this.counter}`;
      const base = this.trees.get(String(body?.base_tree)) ?? [];
      const added = (body?.tree as { path: string }[]).map((item) => item.path);
      this.trees.set(sha, [...base, ...added]);
      return this.json(201, { sha });
    }
    if (method === 'POST' && path === '/git/commits') {
      const sha = `commit-${++this.counter}`;
      this.commits.set(sha, { tree: String(body?.tree), message: String(body?.message), files: this.trees.get(String(body?.tree)) ?? [] });
      return this.json(201, { sha, html_url: `https://github.com/demo/app/commit/${sha}` });
    }
    if (method === 'POST' && path === '/git/refs') {
      const ref = String(body?.ref).replace('refs/heads/', '');
      if (this.branches.has(ref)) {
        return this.json(422, { message: 'Reference already exists' });
      }
      this.branches.set(ref, String(body?.sha));
      return this.json(201, {});
    }
    const deleteMatch = path.match(/^\/git\/refs\/heads\/(.+)$/);
    if (method === 'DELETE' && deleteMatch) {
      this.branches.delete(decodeURIComponent(deleteMatch[1]));
      return this.json(204, null);
    }
    if (method === 'POST' && path === '/pulls') {
      if (this.failPullRequest) {
        return this.json(422, { message: 'Validation Failed' });
      }
      return this.json(201, { number: 7, html_url: 'https://github.com/demo/app/pull/7' });
    }
    if (method === 'GET' && path.startsWith('/user/repos')) {
      return this.json(200, [
        { name: 'app', full_name: 'demo/app', private: false, default_branch: 'main', html_url: 'https://github.com/demo/app', owner: { login: 'demo' }, permissions: { push: true } },
        { name: 'solo-lectura', full_name: 'otro/solo-lectura', private: false, default_branch: 'main', html_url: 'https://github.com/otro/solo-lectura', owner: { login: 'otro' }, permissions: { push: false } },
      ]);
    }
    void url;
    return this.json(404, { message: `Ruta no simulada: ${method} ${path}` });
  }
}
