import type { ComponentRegistry } from '../components/ComponentRegistry';
import type { ComponentId } from '../domain/ArchitectureDefinition';
import { LAYER_ROLE_LABELS } from '../domain/ClassSpec';
import { NamingConvention } from '../domain/NamingConvention';
import { AttributeParser } from '../validation/AttributeParser';
import { NameValidator } from '../validation/NameValidator';
import { ValidationResult } from '../validation/ValidationResult';
import type { GeneratedFile } from '../domain/ProjectNode';
import type { ProjectLayout } from './ProjectLayout';

export interface ComponentRequest {
  baseName: string;
  attributes: string;
  componentIds: ComponentId[];
}

export interface GeneratedComponent {
  componentId: ComponentId;
  label: string;
  className: string;
  path: string;
  directory: string[];
  fileName: string;
  content: string;
}

export class ComponentGenerator {
  private readonly components: ComponentRegistry;
  private readonly nameValidator = new NameValidator();
  private readonly attributeParser = new AttributeParser();

  constructor(components: ComponentRegistry) {
    this.components = components;
  }

  validate(request: ComponentRequest, layout: ProjectLayout): ValidationResult {
    const result = new ValidationResult();
    result.merge(this.nameValidator.validateClassName(request.baseName, layout.getLanguage().getReservedWords(), 'baseName'));
    result.merge(this.attributeParser.parse(request.attributes).validation);
    if (request.componentIds.length === 0) {
      result.addError('componentIds', 'Selecciona al menos un tipo de componente.');
    }
    request.componentIds.forEach((id) => {
      const type = this.components.get(id);
      const missing = type.getMissingRoles(layout);
      if (missing.length > 0) {
        result.addError(
          'componentIds',
          `"${type.getLabel()}" no se puede generar en ${layout.getArchitecture().getName()} porque falta la capa: ${missing
            .map((role) => LAYER_ROLE_LABELS[role])
            .join(', ')}.`,
        );
      }
    });
    return result;
  }

  toFiles(components: GeneratedComponent[], layout: ProjectLayout, rootFolder = ''): GeneratedFile[] {
    const prefix = rootFolder.trim().length > 0 ? `${rootFolder.trim().replace(/\/+$/, '')}/` : '';
    const files: GeneratedFile[] = components.map((component) => ({ path: `${prefix}${component.path}`, content: component.content }));
    const marker = layout.getLanguage().getPackageMarker();
    if (marker) {
      const packageRoots = [layout.getSourceRoot()[0], layout.getTestRoot()[0]];
      const directories = new Set<string>();
      components.forEach((component) => {
        if (packageRoots.includes(component.directory[0])) {
          for (let index = 1; index <= component.directory.length; index += 1) {
            directories.add(component.directory.slice(0, index).join('/'));
          }
        }
      });
      [...directories].sort().forEach((directory) =>
        files.push({ path: `${prefix}${directory}/${marker.fileName}`, content: marker.content, optional: true }),
      );
    }
    return files;
  }

  generate(request: ComponentRequest, layout: ProjectLayout): GeneratedComponent[] {
    this.validate(request, layout).throwIfInvalid();
    const fields = this.attributeParser.parse(request.attributes).fields;
    const baseName = NamingConvention.toPascalCase(request.baseName);
    const language = layout.getLanguage();
    const orderedIds = this.components
      .list()
      .map((type) => type.getId())
      .filter((id) => request.componentIds.includes(id));

    return orderedIds.map((id) => {
      const type = this.components.get(id);
      const spec = type.buildSpec({ baseName, fields, layout });
      const { directory, fileName } = layout.resolveFilePath(spec);
      return {
        componentId: id,
        label: type.getLabel(),
        className: spec.name,
        path: [...directory, fileName].join('/'),
        directory,
        fileName,
        content: language.render(spec, directory, layout),
      };
    });
  }
}
