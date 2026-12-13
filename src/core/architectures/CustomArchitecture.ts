import type { ArchitectureDefinition, ComponentId, LayerDefinition } from '../domain/ArchitectureDefinition';
import { ArchitectureStrategy } from './ArchitectureStrategy';

export class CustomArchitecture extends ArchitectureStrategy {
  private readonly definition: ArchitectureDefinition;

  constructor(definition: ArchitectureDefinition) {
    super();
    this.definition = {
      ...definition,
      layers: definition.layers.map((layer) => ({ path: layer.path, roles: [...layer.roles] })),
      moduleComponents: [...definition.moduleComponents],
    };
  }

  getId(): string {
    return this.definition.id;
  }

  getName(): string {
    return this.definition.name;
  }

  getDescription(): string {
    return this.definition.description;
  }

  getLayers(): LayerDefinition[] {
    return this.definition.layers;
  }

  getModuleComponents(): ComponentId[] {
    return this.definition.moduleComponents;
  }

  isBuiltIn(): boolean {
    return false;
  }
}
