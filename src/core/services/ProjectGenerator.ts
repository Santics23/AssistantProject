import type { ArchitectureRegistry } from '../architectures/ArchitectureRegistry';
import type { ComponentId } from '../domain/ArchitectureDefinition';
import { DirectoryNode } from '../domain/DirectoryNode';
import type { GeneratedFile } from '../domain/ProjectNode';
import type { LanguageId } from '../languages/LanguageTemplate';
import type { LanguageRegistry } from '../languages/LanguageRegistry';
import { NameValidator } from '../validation/NameValidator';
import { ValidationResult } from '../validation/ValidationResult';
import type { ComponentGenerator, GeneratedComponent } from './ComponentGenerator';
import { MANIFEST_FILE_NAME, ManifestService } from './ManifestService';
import { ProjectLayout } from './ProjectLayout';
import { TreeFormatter } from './TreeFormatter';

export interface InitialModule {
  name: string;
  attributes: string;
}

export interface ProjectConfig {
  projectName: string;
  languageId: LanguageId;
  architectureId: string;
  rootFolder: string;
  initialModule?: InitialModule;
}

export interface ProjectGenerationResult {
  config: ProjectConfig;
  layout: ProjectLayout;
  tree: DirectoryNode;
  files: GeneratedFile[];
  components: GeneratedComponent[];
  directoryCount: number;
}

export class ProjectGenerator {
  private readonly languages: LanguageRegistry;
  private readonly architectures: ArchitectureRegistry;
  private readonly componentGenerator: ComponentGenerator;
  private readonly nameValidator = new NameValidator();
  private readonly manifestService = new ManifestService();
  private readonly treeFormatter = new TreeFormatter();

  constructor(languages: LanguageRegistry, architectures: ArchitectureRegistry, componentGenerator: ComponentGenerator) {
    this.languages = languages;
    this.architectures = architectures;
    this.componentGenerator = componentGenerator;
  }

  createLayout(config: Pick<ProjectConfig, 'projectName' | 'languageId' | 'architectureId'>): ProjectLayout {
    return new ProjectLayout(
      config.projectName,
      this.languages.get(config.languageId),
      this.architectures.get(config.architectureId),
    );
  }

  validate(config: ProjectConfig): ValidationResult {
    const result = new ValidationResult();
    result.merge(this.nameValidator.validateProjectName(config.projectName));
    if (config.rootFolder.trim().length > 0) {
      result.merge(this.nameValidator.validateFolderPath(config.rootFolder, 'rootFolder'));
    }
    if (!this.architectures.find(config.architectureId)) {
      result.addError('architectureId', 'Selecciona una arquitectura válida.');
    }
    if (config.initialModule && result.isValid()) {
      result.merge(
        this.componentGenerator.validate(
          {
            baseName: config.initialModule.name,
            attributes: config.initialModule.attributes,
            componentIds: this.moduleComponentsFor(config),
          },
          this.createLayout(config),
        ),
      );
    }
    return result;
  }

  moduleComponentsFor(config: Pick<ProjectConfig, 'architectureId'>): ComponentId[] {
    const architecture = this.architectures.get(config.architectureId);
    return architecture.getModuleComponents();
  }

  generate(config: ProjectConfig): ProjectGenerationResult {
    this.validate(config).throwIfInvalid();
    const layout = this.createLayout(config);
    const language = layout.getLanguage();
    const tree = new DirectoryNode('');
    const rootSegments = config.rootFolder.split('/').map((segment) => segment.trim()).filter((segment) => segment.length > 0);
    const base = tree.ensureDirectory(rootSegments);

    layout
      .getArchitecture()
      .getLayers()
      .forEach((layer) => base.ensureDirectory(layout.getLayerDirectory(layer)));
    base.ensureDirectory(layout.getTestRoot());

    const components = config.initialModule
      ? this.componentGenerator.generate(
          {
            baseName: config.initialModule.name,
            attributes: config.initialModule.attributes,
            componentIds: this.moduleComponentsFor(config),
          },
          layout,
        )
      : [];
    components.forEach((component) => base.addFile(component.directory, component.fileName, component.content));

    const packageMarker = language.getPackageMarker();
    if (packageMarker) {
      const packageRoots = [layout.getSourceRoot()[0], layout.getTestRoot()[0]];
      base.walkDirectories((directory, segments) => {
        if (packageRoots.includes(segments[0]) && !directory.findChild(packageMarker.fileName)) {
          base.addFile(segments, packageMarker.fileName, packageMarker.content, true);
        }
      });
    }

    const emptyMarker = language.getEmptyDirectoryMarker();
    const emptyDirectories: string[][] = [];
    base.walkDirectories((directory, segments) => {
      if (directory.isEmpty()) {
        emptyDirectories.push(segments);
      }
    });
    emptyDirectories.forEach((segments) => base.addFile(segments, emptyMarker.fileName, emptyMarker.content, true));

    language.getBootstrapFiles(layout).forEach((file) => {
      const segments = file.path.split('/');
      const fileName = segments.pop() ?? file.path;
      base.addFile(segments, fileName, file.content);
    });
    base.addFile([], MANIFEST_FILE_NAME, this.manifestService.serialize(this.manifestService.create(layout)));
    base.addFile([], 'README.md', this.buildReadme(layout, base, components));

    return {
      config,
      layout,
      tree,
      files: tree.collectChildFiles(),
      components,
      directoryCount: tree.countDirectories(),
    };
  }

  private buildReadme(layout: ProjectLayout, base: DirectoryNode, components: GeneratedComponent[]): string {
    const language = layout.getLanguage();
    const architecture = layout.getArchitecture();
    const commands: Record<LanguageId, string[]> = {
      php: ['composer install', 'vendor/bin/phpunit tests'],
      python: ['python -m venv .venv', 'pip install -r requirements.txt', 'pytest'],
      java: ['mvn compile', 'mvn test'],
      typescript: ['npm install', 'npm test'],
    };
    const lines = [
      `# ${layout.getProjectName()}`,
      '',
      'Proyecto generado con **Assistant Project**.',
      '',
      `- **Lenguaje:** ${language.getName()}`,
      `- **Arquitectura:** ${architecture.getName()}`,
      '',
      '## Estructura',
      '',
      '```',
      this.treeFormatter.format(base, layout.getProjectName()),
      '```',
      '',
    ];
    if (components.length > 0) {
      lines.push('## Componentes generados', '');
      components.forEach((component) => lines.push(`- ${component.label}: \`${component.path}\``));
      lines.push('');
    }
    lines.push('## Primeros pasos', '', '```bash', ...commands[language.getId()], '```', '');
    return lines.join('\n');
  }
}
