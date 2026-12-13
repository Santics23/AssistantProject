import type { ArchitectureRegistry } from '../../core/architectures/ArchitectureRegistry';
import type { ArchitectureDefinition } from '../../core/domain/ArchitectureDefinition';
import type { KeyValueStorage } from './TokenStore';

const ARCHITECTURES_KEY = 'assistant-project.custom-architectures';

export class CustomArchitectureStore {
  private readonly storage: KeyValueStorage;

  constructor(storage: KeyValueStorage) {
    this.storage = storage;
  }

  load(): ArchitectureDefinition[] {
    try {
      const raw = this.storage.getItem(ARCHITECTURES_KEY);
      return raw ? (JSON.parse(raw) as ArchitectureDefinition[]) : [];
    } catch {
      return [];
    }
  }

  restoreInto(registry: ArchitectureRegistry): void {
    this.load().forEach((definition) => {
      try {
        registry.registerDefinition(definition, true);
      } catch {
        return;
      }
    });
  }

  saveFrom(registry: ArchitectureRegistry): void {
    try {
      const definitions = registry.listCustom().map((strategy) => strategy.toDefinition());
      this.storage.setItem(ARCHITECTURES_KEY, JSON.stringify(definitions));
    } catch {
      return;
    }
  }
}
