import type { ArchitectureDefinition, ComponentId, LayerDefinition } from '../domain/ArchitectureDefinition';
import type { LayerRole } from '../domain/ClassSpec';

export abstract class ArchitectureStrategy {
  abstract getId(): string;

  abstract getName(): string;

  abstract getDescription(): string;

  abstract getLayers(): LayerDefinition[];

  abstract getModuleComponents(): ComponentId[];

  isBuiltIn(): boolean {
    return true;
  }

  getLayerSegments(layer: LayerDefinition): string[] {
    return layer.path.split('/').filter((segment) => segment.trim().length > 0);
  }

  findLayerForRole(role: LayerRole): LayerDefinition | undefined {
    return this.getLayers().find((layer) => layer.roles.includes(role));
  }

  supportsRole(role: LayerRole): boolean {
    if (role === 'tests') {
      return true;
    }
    return this.findLayerForRole(role) !== undefined;
  }

  getSupportedRoles(): LayerRole[] {
    const roles = new Set<LayerRole>();
    this.getLayers().forEach((layer) => layer.roles.forEach((role) => roles.add(role)));
    roles.add('tests');
    return [...roles];
  }

  toDefinition(): ArchitectureDefinition {
    return {
      id: this.getId(),
      name: this.getName(),
      description: this.getDescription(),
      layers: this.getLayers().map((layer) => ({ path: layer.path, roles: [...layer.roles] })),
      moduleComponents: [...this.getModuleComponents()],
    };
  }
}
