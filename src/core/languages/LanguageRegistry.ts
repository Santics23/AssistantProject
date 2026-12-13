import { AssistantError } from '../errors/AssistantError';
import { JavaTemplate } from './JavaTemplate';
import type { LanguageId, LanguageTemplate } from './LanguageTemplate';
import { PhpTemplate } from './PhpTemplate';
import { PythonTemplate } from './PythonTemplate';
import { TypeScriptTemplate } from './TypeScriptTemplate';

export class LanguageRegistry {
  private readonly templates = new Map<LanguageId, LanguageTemplate>();

  static createDefault(): LanguageRegistry {
    const registry = new LanguageRegistry();
    registry.register(new PhpTemplate());
    registry.register(new PythonTemplate());
    registry.register(new JavaTemplate());
    registry.register(new TypeScriptTemplate());
    return registry;
  }

  register(template: LanguageTemplate): void {
    this.templates.set(template.getId(), template);
  }

  get(id: string): LanguageTemplate {
    const template = this.templates.get(id as LanguageId);
    if (!template) {
      throw new AssistantError(`El lenguaje "${id}" no está soportado.`);
    }
    return template;
  }

  list(): LanguageTemplate[] {
    return [...this.templates.values()];
  }
}
