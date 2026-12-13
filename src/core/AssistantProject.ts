import { ArchitectureRegistry } from './architectures/ArchitectureRegistry';
import type { ArchitectureStrategy } from './architectures/ArchitectureStrategy';
import { ComponentRegistry } from './components/ComponentRegistry';
import type { LanguageId } from './languages/LanguageTemplate';
import { LanguageRegistry } from './languages/LanguageRegistry';
import { ComponentGenerator } from './services/ComponentGenerator';
import { ManifestService } from './services/ManifestService';
import { ProjectGenerator } from './services/ProjectGenerator';
import { ProjectLayout } from './services/ProjectLayout';

export class AssistantProject {
  readonly languages: LanguageRegistry;
  readonly architectures: ArchitectureRegistry;
  readonly components: ComponentRegistry;
  readonly componentGenerator: ComponentGenerator;
  readonly projectGenerator: ProjectGenerator;
  readonly manifests: ManifestService;

  constructor(architectures: ArchitectureRegistry = ArchitectureRegistry.createDefault()) {
    this.languages = LanguageRegistry.createDefault();
    this.architectures = architectures;
    this.components = ComponentRegistry.createDefault();
    this.componentGenerator = new ComponentGenerator(this.components);
    this.projectGenerator = new ProjectGenerator(this.languages, this.architectures, this.componentGenerator);
    this.manifests = new ManifestService();
  }

  createLayout(projectName: string, languageId: LanguageId, architecture: ArchitectureStrategy): ProjectLayout {
    return new ProjectLayout(projectName, this.languages.get(languageId), architecture);
  }
}
