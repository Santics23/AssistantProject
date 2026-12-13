import type { ClassSpec, MethodSpec, TypeRef, TypeSpec } from '../domain/ClassSpec';
import type { GeneratedFile } from '../domain/ProjectNode';
import type { ProjectLayout } from '../services/ProjectLayout';

export type LanguageId = 'php' | 'python' | 'java' | 'typescript';

export interface DirectoryMarker {
  fileName: string;
  content: string;
}

export abstract class LanguageTemplate {
  abstract getId(): LanguageId;

  abstract getName(): string;

  abstract getFileExtension(): string;

  abstract getSourceRoot(projectName: string): string[];

  abstract getTestRoot(projectName: string): string[];

  abstract formatDirectoryName(name: string): string;

  abstract getReservedWords(): string[];

  abstract getBootstrapFiles(layout: ProjectLayout): GeneratedFile[];

  protected abstract renderHeader(spec: ClassSpec, directory: string[], layout: ProjectLayout): string;

  protected abstract renderImports(spec: ClassSpec, directory: string[], layout: ProjectLayout): string[];

  protected abstract renderBody(spec: ClassSpec, layout: ProjectLayout): string;

  protected abstract mapType(type: TypeSpec): string;

  render(spec: ClassSpec, directory: string[], layout: ProjectLayout): string {
    const sections = [
      this.renderHeader(spec, directory, layout),
      this.renderImports(spec, directory, layout).join('\n'),
      this.renderBody(spec, layout),
    ];
    return `${sections
      .filter((section) => section.trim().length > 0)
      .join('\n\n')
      .replace(/^\n+/, '')}\n`;
  }

  formatFileName(className: string, _kind: ClassSpec['kind']): string {
    return `${className}.${this.getFileExtension()}`;
  }

  formatMemberName(name: string): string {
    return name;
  }

  getPackageMarker(): DirectoryMarker | null {
    return null;
  }

  getEmptyDirectoryMarker(): DirectoryMarker {
    return { fileName: '.gitkeep', content: '' };
  }

  protected collectReferences(spec: ClassSpec): TypeRef[] {
    const references: TypeRef[] = [];
    const add = (reference?: TypeRef) => {
      if (reference && reference.name !== spec.name && !references.some((item) => item.name === reference.name)) {
        references.push(reference);
      }
    };
    add(spec.implementsRef);
    add(spec.testTarget);
    spec.dependencies.forEach((dependency) => add(dependency.type));
    spec.fields.forEach((field) => add(field.type.ref));
    spec.methods.forEach((method) => {
      add(method.returnType.ref);
      method.params.forEach((param) => add(param.type.ref));
    });
    return references;
  }

  protected usesPrimitive(spec: ClassSpec, primitive: TypeSpec['primitive']): boolean {
    const types: TypeSpec[] = [
      ...spec.fields.map((field) => field.type),
      ...spec.methods.flatMap((method) => [method.returnType, ...method.params.map((param) => param.type)]),
    ];
    return types.some((type) => type.primitive === primitive);
  }

  protected usesList(spec: ClassSpec): boolean {
    return spec.methods.some((method) => method.returnType.list || method.params.some((param) => param.type.list));
  }

  protected usesNullableReference(spec: ClassSpec): boolean {
    return spec.methods.some((method) => method.returnType.nullable && method.returnType.ref !== undefined);
  }

  protected returnsValue(method: MethodSpec): boolean {
    return method.returnType.primitive !== 'void';
  }

  protected indent(text: string, unit: string, level = 1): string {
    const prefix = unit.repeat(level);
    return text
      .split('\n')
      .map((line) => (line.length > 0 ? `${prefix}${line}` : line))
      .join('\n');
  }

  protected capitalize(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
}
