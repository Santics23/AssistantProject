import type { ArchitectureDefinition } from '../domain/ArchitectureDefinition';
import { AssistantError, ValidationError } from '../errors/AssistantError';
import { ArchitectureDefinitionValidator } from './ArchitectureDefinitionValidator';
import { ArchitectureStrategy } from './ArchitectureStrategy';
import { CustomArchitecture } from './CustomArchitecture';
import { HexagonalArchitecture } from './HexagonalArchitecture';
import { LayeredArchitecture } from './LayeredArchitecture';
import { MvcArchitecture } from './MvcArchitecture';

export class ArchitectureRegistry {
  private readonly strategies = new Map<string, ArchitectureStrategy>();
  private readonly validator = new ArchitectureDefinitionValidator();

  static createDefault(): ArchitectureRegistry {
    const registry = new ArchitectureRegistry();
    registry.register(new MvcArchitecture());
    registry.register(new LayeredArchitecture());
    registry.register(new HexagonalArchitecture());
    return registry;
  }

  register(strategy: ArchitectureStrategy): void {
    if (this.strategies.has(strategy.getId())) {
      throw new ValidationError([`Ya existe una arquitectura con el id "${strategy.getId()}".`]);
    }
    this.strategies.set(strategy.getId(), strategy);
  }

  registerDefinition(definition: ArchitectureDefinition, replaceExisting = false): ArchitectureStrategy {
    this.validator.validate(definition).throwIfInvalid();
    const existing = this.strategies.get(definition.id);
    if (existing?.isBuiltIn()) {
      throw new ValidationError([`El id "${definition.id}" pertenece a una arquitectura incluida y no se puede reemplazar.`]);
    }
    if (existing && !replaceExisting) {
      throw new ValidationError([`Ya existe una arquitectura con el id "${definition.id}".`]);
    }
    const strategy = new CustomArchitecture(definition);
    this.strategies.set(definition.id, strategy);
    return strategy;
  }

  registerJson(json: string, replaceExisting = false): ArchitectureStrategy {
    return this.registerDefinition(this.validator.parseJson(json), replaceExisting);
  }

  unregister(id: string): void {
    const strategy = this.strategies.get(id);
    if (strategy?.isBuiltIn()) {
      throw new ValidationError(['Las arquitecturas incluidas no se pueden eliminar.']);
    }
    this.strategies.delete(id);
  }

  find(id: string): ArchitectureStrategy | undefined {
    return this.strategies.get(id);
  }

  get(id: string): ArchitectureStrategy {
    const strategy = this.strategies.get(id);
    if (!strategy) {
      throw new AssistantError(`La arquitectura "${id}" no está registrada.`);
    }
    return strategy;
  }

  list(): ArchitectureStrategy[] {
    return [...this.strategies.values()];
  }

  listCustom(): ArchitectureStrategy[] {
    return this.list().filter((strategy) => !strategy.isBuiltIn());
  }
}
