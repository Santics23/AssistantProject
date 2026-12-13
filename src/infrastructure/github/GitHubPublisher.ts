import { AssistantError, ConflictError, ValidationError } from '../../core/errors/AssistantError';
import type { GeneratedFile } from '../../core/domain/ProjectNode';
import { NameValidator } from '../../core/validation/NameValidator';
import type { GitHubClient } from './GitHubClient';

export interface PublishRequest {
  owner: string;
  repo: string;
  baseBranch: string;
  branchName: string;
  files: GeneratedFile[];
  commitMessage: string;
  pullRequestTitle: string;
  pullRequestBody: string;
}

export interface PublishPlan {
  filesToCreate: GeneratedFile[];
  skippedOptional: string[];
  conflicts: string[];
}

export interface PublishResult {
  branchName: string;
  commitSha: string;
  commitUrl: string;
  pullRequestNumber: number;
  pullRequestUrl: string;
  filesCreated: string[];
  skippedOptional: string[];
}

export type PublishStep = 'validating' | 'checking' | 'committing' | 'branching' | 'pullRequest' | 'done';

export class GitHubPublisher {
  private readonly client: GitHubClient;
  private readonly nameValidator = new NameValidator();

  constructor(client: GitHubClient) {
    this.client = client;
  }

  async plan(owner: string, repo: string, baseBranch: string, files: GeneratedFile[]): Promise<PublishPlan & { baseSha: string; baseTreeSha: string }> {
    const baseSha = await this.client.getBranchHead(owner, repo, baseBranch);
    const baseTreeSha = await this.client.getCommitTreeSha(owner, repo, baseSha);
    const tree = await this.client.getTree(owner, repo, baseTreeSha);
    const exists = async (path: string): Promise<boolean> =>
      tree.paths.has(path) || (tree.truncated && (await this.client.getFileContent(owner, repo, path, baseBranch)) !== null);

    const filesToCreate: GeneratedFile[] = [];
    const skippedOptional: string[] = [];
    const conflicts: string[] = [];
    for (const file of files) {
      if (await exists(file.path)) {
        if (file.optional) {
          skippedOptional.push(file.path);
        } else {
          conflicts.push(file.path);
        }
      } else {
        filesToCreate.push(file);
      }
    }
    return { baseSha, baseTreeSha, filesToCreate, skippedOptional, conflicts };
  }

  async publish(request: PublishRequest, onProgress: (step: PublishStep) => void = () => undefined): Promise<PublishResult> {
    onProgress('validating');
    this.nameValidator.validateBranchName(request.branchName).throwIfInvalid();
    if (request.files.length === 0) {
      throw new ValidationError(['No hay archivos para publicar.']);
    }
    if (await this.client.branchExists(request.owner, request.repo, request.branchName)) {
      throw new ValidationError([`La rama "${request.branchName}" ya existe en el repositorio. Usa otro nombre.`]);
    }

    onProgress('checking');
    const plan = await this.plan(request.owner, request.repo, request.baseBranch, request.files);
    if (plan.conflicts.length > 0) {
      throw new ConflictError(plan.conflicts);
    }
    if (plan.filesToCreate.length === 0) {
      throw new ValidationError(['Todos los archivos ya existen en la rama base; no hay nada nuevo que agregar.']);
    }

    onProgress('committing');
    const treeSha = await this.client.createTree(request.owner, request.repo, plan.baseTreeSha, plan.filesToCreate);
    const commit = await this.client.createCommit(request.owner, request.repo, request.commitMessage, treeSha, plan.baseSha);

    onProgress('branching');
    await this.client.createBranch(request.owner, request.repo, request.branchName, commit.sha);

    onProgress('pullRequest');
    let pullRequest;
    try {
      pullRequest = await this.client.createPullRequest(request.owner, request.repo, {
        title: request.pullRequestTitle,
        head: request.branchName,
        base: request.baseBranch,
        body: request.pullRequestBody,
      });
    } catch (error) {
      await this.client.deleteBranch(request.owner, request.repo, request.branchName).catch(() => undefined);
      const reason = error instanceof Error ? error.message : 'error desconocido';
      throw new AssistantError(`No se pudo crear el Pull Request (${reason}). Se eliminó la rama para no dejar cambios a medias.`);
    }

    onProgress('done');
    return {
      branchName: request.branchName,
      commitSha: commit.sha,
      commitUrl: commit.htmlUrl,
      pullRequestNumber: pullRequest.number,
      pullRequestUrl: pullRequest.htmlUrl,
      filesCreated: plan.filesToCreate.map((file) => file.path),
      skippedOptional: plan.skippedOptional,
    };
  }
}
