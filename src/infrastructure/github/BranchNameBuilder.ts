import { NamingConvention } from '../../core/domain/NamingConvention';
import type { ComponentId } from '../../core/domain/ArchitectureDefinition';

const COMPONENT_SLUGS: Record<ComponentId, string> = {
  model: 'modelo',
  dto: 'dto',
  repositoryInterface: 'interfaz-repositorio',
  repository: 'repositorio',
  service: 'servicio',
  useCase: 'caso-de-uso',
  controller: 'controlador',
  test: 'prueba',
};

export class BranchNameBuilder {
  static readonly PREFIX = 'assistant';

  forProject(projectName: string, architectureId: string, languageId: string, moduleName?: string): string {
    const parts = ['estructura', NamingConvention.toKebabCase(projectName), architectureId, languageId];
    if (moduleName && moduleName.trim().length > 0) {
      parts.push('modulo', NamingConvention.toKebabCase(moduleName));
    }
    return this.compose(parts);
  }

  forComponents(baseName: string, componentIds: ComponentId[]): string {
    const base = NamingConvention.toKebabCase(baseName) || 'componente';
    if (componentIds.length >= 4) {
      return this.compose(['modulo', base]);
    }
    return this.compose(['agrega', base, ...componentIds.map((id) => COMPONENT_SLUGS[id])]);
  }

  async ensureUnique(name: string, exists: (candidate: string) => Promise<boolean>): Promise<string> {
    if (!(await exists(name))) {
      return name;
    }
    for (let suffix = 2; suffix <= 20; suffix += 1) {
      const candidate = `${name}-${suffix}`;
      if (!(await exists(candidate))) {
        return candidate;
      }
    }
    return `${name}-${Date.now()}`;
  }

  private compose(parts: string[]): string {
    const slug = parts
      .map((part) => part.toLowerCase().replace(/[^a-z0-9-]+/g, '-'))
      .join('-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80)
      .replace(/-$/, '');
    return `${BranchNameBuilder.PREFIX}/${slug}`;
  }
}
