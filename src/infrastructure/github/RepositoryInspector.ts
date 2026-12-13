import { MANIFEST_FILE_NAME, ManifestService, type ProjectManifest } from '../../core/services/ManifestService';
import type { GitHubClient } from './GitHubClient';

export interface DetectedProject {
  manifest: ProjectManifest;
  rootFolder: string;
  manifestPath: string;
}

export class RepositoryInspector {
  private readonly client: GitHubClient;
  private readonly manifests = new ManifestService();

  constructor(client: GitHubClient) {
    this.client = client;
  }

  async detectProjects(owner: string, repo: string, branch: string): Promise<DetectedProject[]> {
    const headSha = await this.client.getBranchHead(owner, repo, branch);
    const treeSha = await this.client.getCommitTreeSha(owner, repo, headSha);
    const tree = await this.client.getTree(owner, repo, treeSha);
    const manifestPaths = [...tree.paths]
      .filter((path) => path === MANIFEST_FILE_NAME || path.endsWith(`/${MANIFEST_FILE_NAME}`))
      .filter((path) => path.split('/').length <= 3)
      .sort((left, right) => left.split('/').length - right.split('/').length);

    const detected: DetectedProject[] = [];
    for (const manifestPath of manifestPaths) {
      const content = await this.client.getFileContent(owner, repo, manifestPath, branch);
      if (!content) {
        continue;
      }
      try {
        const manifest = this.manifests.parse(content);
        detected.push({ manifest, manifestPath, rootFolder: manifestPath.split('/').slice(0, -1).join('/') });
      } catch {
        continue;
      }
    }
    return detected;
  }
}
