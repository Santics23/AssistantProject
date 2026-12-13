import type { ClassSpec, MethodSpec, TypeSpec } from '../domain/ClassSpec';
import { NamingConvention } from '../domain/NamingConvention';
import type { GeneratedFile } from '../domain/ProjectNode';
import type { ProjectLayout } from '../services/ProjectLayout';
import { LanguageTemplate, type DirectoryMarker, type LanguageId } from './LanguageTemplate';

const INDENT = '    ';

export class PythonTemplate extends LanguageTemplate {
  getId(): LanguageId {
    return 'python';
  }

  getName(): string {
    return 'Python';
  }

  getFileExtension(): string {
    return 'py';
  }

  getSourceRoot(): string[] {
    return ['app'];
  }

  getTestRoot(): string[] {
    return ['tests'];
  }

  formatDirectoryName(name: string): string {
    return NamingConvention.toSnakeCase(name);
  }

  formatFileName(className: string, kind: ClassSpec['kind']): string {
    if (kind === 'test') {
      return `test_${NamingConvention.toSnakeCase(className.replace(/Test$/, ''))}.py`;
    }
    return `${NamingConvention.toSnakeCase(className)}.py`;
  }

  formatMemberName(name: string): string {
    return NamingConvention.toSnakeCase(name);
  }

  getPackageMarker(): DirectoryMarker {
    return { fileName: '__init__.py', content: '' };
  }

  getReservedWords(): string[] {
    return [
      'false', 'none', 'true', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
      'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal',
      'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield', 'match', 'case', 'self', 'object',
      'list', 'dict', 'str', 'int', 'type',
    ];
  }

  getBootstrapFiles(): GeneratedFile[] {
    return [{ path: 'requirements.txt', content: 'pytest>=8.0\n' }];
  }

  protected mapType(type: TypeSpec): string {
    const base = type.ref
      ? type.ref.name
      : ({ string: 'str', int: 'int', float: 'float', bool: 'bool', date: 'date', void: 'None' } as const)[
          type.primitive ?? 'void'
        ];
    if (type.list) {
      return `list[${base}]`;
    }
    return type.nullable ? `${base} | None` : base;
  }

  private modulePath(directory: string[], className: string): string {
    return [...directory, NamingConvention.toSnakeCase(className)].join('.');
  }

  protected renderHeader(): string {
    return '';
  }

  protected renderImports(spec: ClassSpec, _directory: string[], layout: ProjectLayout): string[] {
    const standard: string[] = [];
    if (spec.kind === 'interface') {
      standard.push('from abc import ABC, abstractmethod');
    }
    if (spec.accessors) {
      standard.push('from dataclasses import dataclass');
    }
    if (this.usesPrimitive(spec, 'date')) {
      standard.push('from datetime import date');
    }
    const thirdParty = spec.kind === 'test' ? ['import pytest'] : [];
    const local = this.collectReferences(spec)
      .filter((reference) => spec.kind !== 'test' || reference !== spec.testTarget)
      .map((reference) => `from ${this.modulePath(layout.getDirectoryForRole(reference.role), reference.name)} import ${reference.name}`)
      .sort();
    return [standard.sort().join('\n'), thirdParty.join('\n'), local.join('\n')].filter((group) => group.length > 0).flatMap((group, index) =>
      index === 0 ? [group] : ['', group],
    );
  }

  protected renderBody(spec: ClassSpec): string {
    if (spec.kind === 'test') {
      const target = NamingConvention.toSnakeCase(spec.testTarget?.name ?? spec.name);
      return [
        '',
        `def test_${target}_can_be_created() -> None:`,
        `${INDENT}pytest.skip("Pendiente de implementar")`,
      ].join('\n');
    }

    if (spec.accessors) {
      const lines = spec.fields.map((field) => `${NamingConvention.toSnakeCase(field.name)}: ${this.mapType(field.type)}`);
      return ['', '@dataclass', `class ${spec.name}:`, this.indent(lines.length > 0 ? lines.join('\n') : 'pass', INDENT)].join('\n');
    }

    const parent = spec.kind === 'interface' ? 'ABC' : spec.implementsRef?.name;
    const declaration = parent ? `class ${spec.name}(${parent}):` : `class ${spec.name}:`;
    const blocks: string[] = [];

    if (spec.dependencies.length > 0) {
      const params = spec.dependencies
        .map((dependency) => `${NamingConvention.toSnakeCase(dependency.fieldName)}: ${dependency.type.name}`)
        .join(', ');
      const assignments = spec.dependencies.map((dependency) => {
        const name = NamingConvention.toSnakeCase(dependency.fieldName);
        return `${INDENT}self._${name} = ${name}`;
      });
      blocks.push([`def __init__(self, ${params}) -> None:`, ...assignments].join('\n'));
    }

    spec.methods.forEach((method) => {
      const decorator = spec.kind === 'interface' ? '@abstractmethod\n' : '';
      blocks.push(`${decorator}${this.signature(method)}\n${this.indent(this.statement(method), INDENT)}`);
    });

    return ['', declaration, this.indent(blocks.length > 0 ? blocks.join('\n\n') : 'pass', INDENT)].join('\n');
  }

  private signature(method: MethodSpec): string {
    const params = method.params.map((param) => `, ${NamingConvention.toSnakeCase(param.name)}: ${this.mapType(param.type)}`).join('');
    return `def ${NamingConvention.toSnakeCase(method.name)}(self${params}) -> ${this.mapType(method.returnType)}:`;
  }

  private statement(method: MethodSpec): string {
    if (method.body.kind === 'abstract') {
      return 'raise NotImplementedError';
    }
    if (method.body.kind === 'delegate') {
      const args = method.body.args.map((arg) => NamingConvention.toSnakeCase(arg)).join(', ');
      const call = `self._${NamingConvention.toSnakeCase(method.body.target)}.${NamingConvention.toSnakeCase(method.body.method)}(${args})`;
      return this.returnsValue(method) ? `return ${call}` : call;
    }
    return 'raise NotImplementedError("No implementado")';
  }
}
