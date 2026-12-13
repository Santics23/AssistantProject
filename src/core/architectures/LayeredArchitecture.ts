import type { ComponentId, LayerDefinition } from '../domain/ArchitectureDefinition';
import { ArchitectureStrategy } from './ArchitectureStrategy';

export class LayeredArchitecture extends ArchitectureStrategy {
  getId(): string {
    return 'layered';
  }

  getName(): string {
    return 'Arquitectura por capas';
  }

  getDescription(): string {
    return 'Controladores, servicios, repositorios y modelos separados por responsabilidad.';
  }

  getLayers(): LayerDefinition[] {
    return [
      { path: 'Controllers', roles: ['controllers'] },
      { path: 'Services', roles: ['services'] },
      { path: 'Repositories', roles: ['repositories', 'repositoryInterfaces'] },
      { path: 'Models', roles: ['models'] },
      { path: 'DTOs', roles: ['dtos'] },
    ];
  }

  getModuleComponents(): ComponentId[] {
    return ['model', 'dto', 'repositoryInterface', 'repository', 'service', 'controller'];
  }
}
