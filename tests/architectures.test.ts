import { describe, expect, it } from 'vitest';
import { AssistantProject } from '../src/core/AssistantProject';
import { ArchitectureRegistry } from '../src/core/architectures/ArchitectureRegistry';
import { ValidationError } from '../src/core/errors/AssistantError';
import { ManifestService } from '../src/core/services/ManifestService';
import { CustomArchitectureStore } from '../src/infrastructure/storage/CustomArchitectureStore';

const cleanJson = JSON.stringify({
  id: 'clean',
  name: 'Clean Architecture',
  description: 'Capas concéntricas',
  layers: [
    { path: 'Entities', roles: ['models'] },
    { path: 'UseCases', roles: ['useCases', 'services'] },
    { path: 'Adapters/Gateways', roles: ['repositories', 'repositoryInterfaces'] },
    { path: 'Adapters/Controllers', roles: ['controllers'] },
  ],
  moduleComponents: ['model', 'repositoryInterface', 'repository', 'useCase', 'controller'],
});

class MemoryStorage {
  private readonly values = new Map<string, string>();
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

describe('HU-08 · Agregar estructuras sin reconstruir la herramienta', () => {
  it('CA-08.1 importa una arquitectura desde JSON y genera con ella', () => {
    const assistant = new AssistantProject();
    assistant.architectures.registerJson(cleanJson);
    const result = assistant.projectGenerator.generate({
      projectName: 'Banco',
      languageId: 'java',
      architectureId: 'clean',
      rootFolder: '',
      initialModule: { name: 'Cuenta', attributes: 'saldo:float' },
    });
    expect(result.files.map((file) => file.path)).toContain('src/main/java/com/banco/adapters/gateways/CuentaRepository.java');
  });

  it('CA-08.2 rechaza JSON mal formado o con roles inválidos y explica por qué', () => {
    const registry = ArchitectureRegistry.createDefault();
    expect(() => registry.registerJson('{ no es json')).toThrow(ValidationError);
    try {
      registry.registerJson(JSON.stringify({ id: 'x1', name: 'X', layers: [{ path: 'A', roles: ['inventado'] }], moduleComponents: [] }));
    } catch (error) {
      expect((error as ValidationError).issues[0]).toContain('inventado');
    }
  });

  it('CA-08.3 no permite asignar el mismo rol a dos carpetas', () => {
    const registry = ArchitectureRegistry.createDefault();
    const json = JSON.stringify({
      id: 'duplicada',
      name: 'Duplicada',
      layers: [
        { path: 'A', roles: ['models'] },
        { path: 'B', roles: ['models'] },
      ],
      moduleComponents: [],
    });
    expect(() => registry.registerJson(json)).toThrow(ValidationError);
  });

  it('CA-08.4 protege las arquitecturas incluidas', () => {
    const registry = ArchitectureRegistry.createDefault();
    expect(() => registry.unregister('mvc')).toThrow(ValidationError);
    expect(() => registry.registerDefinition({ ...registry.get('mvc').toDefinition() }, true)).toThrow(ValidationError);
  });

  it('CA-08.5 guarda y restaura las arquitecturas propias', () => {
    const storage = new MemoryStorage();
    const first = ArchitectureRegistry.createDefault();
    first.registerJson(cleanJson);
    new CustomArchitectureStore(storage).saveFrom(first);
    const second = ArchitectureRegistry.createDefault();
    new CustomArchitectureStore(storage).restoreInto(second);
    expect(second.find('clean')?.getName()).toBe('Clean Architecture');
  });

  it('CA-08.6 el manifiesto guarda la arquitectura para detectarla después', () => {
    const assistant = new AssistantProject();
    const layout = assistant.createLayout('Demo', 'php', assistant.architectures.get('hexagonal'));
    const manifests = new ManifestService();
    const parsed = manifests.parse(manifests.serialize(manifests.create(layout)));
    expect(parsed.language).toBe('php');
    expect(parsed.architecture.layers).toHaveLength(8);
  });
});
