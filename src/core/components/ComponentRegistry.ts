import type { ComponentId } from '../domain/ArchitectureDefinition';
import { AssistantError } from '../errors/AssistantError';
import type { ProjectLayout } from '../services/ProjectLayout';
import type { ComponentType } from './ComponentType';
import {
  ControllerComponent,
  DtoComponent,
  ModelComponent,
  RepositoryComponent,
  RepositoryInterfaceComponent,
  ServiceComponent,
  TestComponent,
  UseCaseComponent,
} from './ComponentTypes';

export class ComponentRegistry {
  private readonly types = new Map<ComponentId, ComponentType>();

  static createDefault(): ComponentRegistry {
    const registry = new ComponentRegistry();
    [
      new ModelComponent(),
      new DtoComponent(),
      new RepositoryInterfaceComponent(),
      new RepositoryComponent(),
      new ServiceComponent(),
      new UseCaseComponent(),
      new ControllerComponent(),
      new TestComponent(),
    ].forEach((type) => registry.register(type));
    return registry;
  }

  register(type: ComponentType): void {
    this.types.set(type.getId(), type);
  }

  get(id: ComponentId): ComponentType {
    const type = this.types.get(id);
    if (!type) {
      throw new AssistantError(`El tipo de componente "${id}" no existe.`);
    }
    return type;
  }

  list(): ComponentType[] {
    return [...this.types.values()];
  }

  listAvailable(layout: ProjectLayout): ComponentType[] {
    return this.list().filter((type) => type.isAvailable(layout));
  }
}
