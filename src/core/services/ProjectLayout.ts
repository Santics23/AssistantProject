import type { ArchitectureStrategy } from '../architectures/ArchitectureStrategy';
import type { LayerDefinition } from '../domain/ArchitectureDefinition';
import type { ClassSpec, LayerRole } from '../domain/ClassSpec';
import { AssistantError } from '../errors/AssistantError';
import type { LanguageTemplate } from '../languages/LanguageTemplate';

export interface ResolvedFilePath {
  directory: string[];
  fileName: string;
}

export class ProjectLayout {
  private readonly projectName: string;
  private readonly language: LanguageTemplate;
  private readonly architecture: ArchitectureStrategy;

  constructor(projectName: string, language: LanguageTemplate, architecture: ArchitectureStrategy) {
    this.projectName = projectName.trim();
    this.language = language;
    this.architecture = architecture;
  }

  getProjectName(): string {
    return this.projectName;
  }

  getLanguage(): LanguageTemplate {
    return this.language;
  }

  getArchitecture(): ArchitectureStrategy {
    return this.architecture;
  }

  getSourceRoot(): string[] {
    return this.language.getSourceRoot(this.projectName);
  }

  getTestRoot(): string[] {
    return this.language.getTestRoot(this.projectName);
  }

  getLayerDirectory(layer: LayerDefinition): string[] {
    const segments = this.architecture
      .getLayerSegments(layer)
      .map((segment) => this.language.formatDirectoryName(segment));
    return [...this.getSourceRoot(), ...segments];
  }

  supportsRole(role: LayerRole): boolean {
    return this.architecture.supportsRole(role);
  }

  getDirectoryForRole(role: LayerRole): string[] {
    if (role === 'tests') {
      return this.getTestRoot();
    }
    const layer = this.architecture.findLayerForRole(role);
    if (!layer) {
      throw new AssistantError(`La arquitectura "${this.architecture.getName()}" no tiene una carpeta para el rol "${role}".`);
    }
    return this.getLayerDirectory(layer);
  }

  resolveFilePath(spec: ClassSpec): ResolvedFilePath {
    return {
      directory: this.getDirectoryForRole(spec.role),
      fileName: this.language.formatFileName(spec.name, spec.kind),
    };
  }

  resolveFullPath(spec: ClassSpec): string {
    const resolved = this.resolveFilePath(spec);
    return [...resolved.directory, resolved.fileName].join('/');
  }
}
