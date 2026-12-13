import type { ComponentId, LayerDefinition } from '../domain/ArchitectureDefinition';
import { ArchitectureStrategy } from './ArchitectureStrategy';

export class HexagonalArchitecture extends ArchitectureStrategy {
  getId(): string {
    return 'hexagonal';
  }

  getName(): string {
    return 'Arquitectura hexagonal';
  }

  getDescription(): string {
    return 'Dominio aislado mediante puertos y adaptadores (dominio, aplicación e infraestructura).';
  }

  getLayers(): LayerDefinition[] {
    return [
      { path: 'Domain/Entities', roles: ['models'] },
      { path: 'Domain/Repositories', roles: ['repositoryInterfaces'] },
      { path: 'Application/Services', roles: ['services'] },
      { path: 'Application/UseCases', roles: ['useCases'] },
      { path: 'Application/DTOs', roles: ['dtos'] },
      { path: 'Infrastructure/Persistence', roles: ['repositories'] },
      { path: 'Infrastructure/Http', roles: ['controllers'] },
      { path: 'Infrastructure/ExternalServices', roles: [] },
    ];
  }

  getModuleComponents(): ComponentId[] {
    return ['model', 'dto', 'repositoryInterface', 'repository', 'useCase', 'service', 'controller'];
  }
}
