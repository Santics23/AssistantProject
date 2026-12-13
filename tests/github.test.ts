import { describe, expect, it } from 'vitest';
import { AssistantProject } from '../src/core/AssistantProject';
import { ConflictError, ValidationError } from '../src/core/errors/AssistantError';
import { BranchNameBuilder } from '../src/infrastructure/github/BranchNameBuilder';
import { ChangeDescriber } from '../src/infrastructure/github/ChangeDescriber';
import { GitHubClient } from '../src/infrastructure/github/GitHubClient';
import { GitHubPublisher } from '../src/infrastructure/github/GitHubPublisher';
import { RepositoryInspector } from '../src/infrastructure/github/RepositoryInspector';
import { TokenStore } from '../src/infrastructure/storage/TokenStore';
import { FakeGitHubApi } from './helpers/FakeGitHubApi';

const TOKEN = 'github_pat_' + 'a'.repeat(40);

function setup(existing?: Record<string, string>) {
  const api = new FakeGitHubApi(existing);
  const client = new GitHubClient(TOKEN, api.fetch);
  return { api, client, publisher: new GitHubPublisher(client) };
}

function baseRequest(files = [{ path: 'app/Models/Usuario.php', content: '<?php' }]) {
  return {
    owner: 'demo',
    repo: 'app',
    baseBranch: 'main',
    branchName: 'assistant/modulo-usuario',
    files,
    commitMessage: 'feat: agrega Usuario',
    pullRequestTitle: 'Assistant Project: agrega Usuario',
    pullRequestBody: 'cuerpo',
  };
}

class MemoryStorage {
  readonly values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
}

describe('HU-09 · Conectar la cuenta de GitHub de cada usuario', () => {
  it('CA-09.1 reconoce el formato de los tokens personales', () => {
    expect(GitHubClient.isValidTokenFormat(TOKEN)).toBe(true);
    expect(GitHubClient.isValidTokenFormat('ghp_' + 'b'.repeat(36))).toBe(true);
    expect(GitHubClient.isValidTokenFormat('mi-clave')).toBe(false);
  });

  it('CA-09.2 el token se guarda solo en la sesión salvo que el usuario pida recordarlo', () => {
    const session = new MemoryStorage();
    const persistent = new MemoryStorage();
    const store = new TokenStore(session, persistent);
    store.save(TOKEN, false);
    expect(session.values.size).toBe(1);
    expect(persistent.values.size).toBe(0);
    store.save(TOKEN, true);
    expect(session.values.size).toBe(0);
    expect(store.isRemembered()).toBe(true);
    store.clear();
    expect(store.load()).toBeNull();
  });

  it('CA-09.3 lista solo repositorios donde el usuario puede escribir', async () => {
    const { client } = setup();
    const repositories = await client.listRepositories();
    expect(repositories.map((repository) => repository.fullName)).toEqual(['demo/app']);
  });
});

describe('HU-10 · Publicar en una rama nueva con Pull Request', () => {
  it('CA-10.1 crea un solo commit, la rama nueva y el Pull Request', async () => {
    const { api, publisher } = setup();
    const result = await publisher.publish(baseRequest([
      { path: 'app/Models/Usuario.php', content: '<?php' },
      { path: 'app/Services/UsuarioService.php', content: '<?php' },
    ]));
    expect(result.pullRequestNumber).toBe(7);
    expect(api.branches.get('assistant/modulo-usuario')).toBe(result.commitSha);
    expect(api.writeCalls().filter((call) => call.path === '/git/commits')).toHaveLength(1);
    expect(api.branches.get('main')).toBe('commit-base');
  });

  it('CA-10.2 si un archivo ya existe cancela todo sin escribir nada', async () => {
    const { api, publisher } = setup({ 'app/Models/Usuario.php': 'existente' });
    await expect(publisher.publish(baseRequest())).rejects.toBeInstanceOf(ConflictError);
    expect(api.writeCalls()).toHaveLength(0);
    expect(api.branches.has('assistant/modulo-usuario')).toBe(false);
  });

  it('CA-10.3 omite archivos auxiliares opcionales que ya existen', async () => {
    const { publisher } = setup({ 'app/__init__.py': '' });
    const result = await publisher.publish(
      baseRequest([
        { path: 'app/__init__.py', content: '', optional: true },
        { path: 'app/servicio.py', content: 'class Servicio: pass' },
      ] as never),
    );
    expect(result.skippedOptional).toEqual(['app/__init__.py']);
    expect(result.filesCreated).toEqual(['app/servicio.py']);
  });

  it('CA-10.4 no reutiliza una rama existente', async () => {
    const { api, publisher } = setup();
    api.branches.set('assistant/modulo-usuario', 'commit-base');
    await expect(publisher.publish(baseRequest())).rejects.toBeInstanceOf(ValidationError);
  });

  it('CA-10.5 si el Pull Request falla elimina la rama creada', async () => {
    const { api, publisher } = setup();
    api.failPullRequest = true;
    await expect(publisher.publish(baseRequest())).rejects.toThrow('Se eliminó la rama');
    expect(api.branches.has('assistant/modulo-usuario')).toBe(false);
  });

  it('CA-10.6 el nombre de la rama describe lo que se agrega y es único', async () => {
    const builder = new BranchNameBuilder();
    expect(builder.forProject('TiendaOnline', 'hexagonal', 'java', 'Usuario')).toBe(
      'assistant/estructura-tienda-online-hexagonal-java-modulo-usuario',
    );
    expect(builder.forComponents('Producto', ['repository', 'service'])).toBe('assistant/agrega-producto-repositorio-servicio');
    const taken = new Set(['assistant/modulo-x', 'assistant/modulo-x-2']);
    expect(await builder.ensureUnique('assistant/modulo-x', async (name) => taken.has(name))).toBe('assistant/modulo-x-3');
  });

  it('CA-10.7 el Pull Request lista carpetas y archivos agregados', () => {
    const assistant = new AssistantProject();
    const result = assistant.projectGenerator.generate({
      projectName: 'Tienda',
      languageId: 'php',
      architectureId: 'mvc',
      rootFolder: '',
      initialModule: { name: 'Usuario', attributes: 'nombre:string' },
    });
    const description = new ChangeDescriber().describeProject(result.layout, result.files, result.components);
    expect(description.pullRequestTitle).toContain('Tienda');
    expect(description.pullRequestBody).toContain('`app/Controllers/`');
    expect(description.pullRequestBody).toContain('`app/Models/Usuario.php`');
  });
});

describe('HU-06 · Detectar el proyecto en un repositorio existente', () => {
  it('CA-06.4 encuentra el assistant.json y recupera lenguaje y arquitectura', async () => {
    const assistant = new AssistantProject();
    const generated = assistant.projectGenerator.generate({
      projectName: 'Tienda',
      languageId: 'python',
      architectureId: 'layered',
      rootFolder: 'backend',
    });
    const manifest = generated.files.find((file) => file.path === 'backend/assistant.json')!;
    const { client } = setup({ 'README.md': '#', 'backend/assistant.json': manifest.content });
    const detected = await new RepositoryInspector(client).detectProjects('demo', 'app', 'main');
    expect(detected).toHaveLength(1);
    expect(detected[0].rootFolder).toBe('backend');
    expect(detected[0].manifest.language).toBe('python');
    expect(detected[0].manifest.architecture.id).toBe('layered');
  });
});
