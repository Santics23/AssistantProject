import type { ComponentId, LayerDefinition } from '../domain/ArchitectureDefinition';
import { ArchitectureStrategy } from './ArchitectureStrategy';

export class MvcArchitecture extends ArchitectureStrategy {
  getId(): string {
    return 'mvc';
  }

  getName(): string {
    return 'MVC';
  }

  getDescription(): string {
    return 'Modelo, Vista y Controlador. Ideal para aplicaciones web sencillas.';
  }

  getLayers(): LayerDefinition[] {
    return [
      { path: 'Controllers', roles: ['controllers'] },
      { path: 'Models', roles: ['models'] },
      { path: 'Views', roles: ['views'] },
    ];
  }

  getModuleComponents(): ComponentId[] {
    return ['model', 'controller'];
  }
}
