import type { ClassSpec, MethodSpec, TypeSpec } from '../domain/ClassSpec';
import { NamingConvention } from '../domain/NamingConvention';
import type { GeneratedFile } from '../domain/ProjectNode';
import type { ProjectLayout } from '../services/ProjectLayout';
import { LanguageTemplate, type LanguageId } from './LanguageTemplate';

const INDENT = '  ';

export class TypeScriptTemplate extends LanguageTemplate {
  getId(): LanguageId {
    return 'typescript';
  }

  getName(): string {
    return 'TypeScript';
  }

  getFileExtension(): string {
    return 'ts';
  }

  getSourceRoot(): string[] {
    return ['src'];
  }

  getTestRoot(): string[] {
    return ['tests'];
  }

  formatDirectoryName(name: string): string {
    return NamingConvention.toCamelCase(name);
  }

  formatFileName(className: string, kind: ClassSpec['kind']): string {
    if (kind === 'test') {
      return `${className.replace(/Test$/, '')}.test.ts`;
    }
    return `${className}.ts`;
  }

  getReservedWords(): string[] {
    return [
      'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'enum',
      'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'new', 'null',
      'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'as',
      'implements', 'interface', 'let', 'package', 'private', 'protected', 'public', 'static', 'yield', 'any',
      'boolean', 'number', 'string', 'symbol', 'type', 'object', 'date', 'array', 'promise', 'error',
    ];
  }

  getBootstrapFiles(layout: ProjectLayout): GeneratedFile[] {
    const packageJson = {
      name: NamingConvention.toKebabCase(layout.getProjectName()),
      version: '1.0.0',
      private: true,
      type: 'module',
      scripts: { build: 'tsc', test: 'vitest run' },
      devDependencies: { typescript: '^5.6.0', vitest: '^2.1.0' },
    };
    const tsconfig = {
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        strict: true,
        outDir: 'dist',
        rootDir: '.',
      },
      include: ['src', 'tests'],
    };
    return [
      { path: 'package.json', content: `${JSON.stringify(packageJson, null, 2)}\n` },
      { path: 'tsconfig.json', content: `${JSON.stringify(tsconfig, null, 2)}\n` },
    ];
  }

  protected mapType(type: TypeSpec): string {
    const base = type.ref
      ? type.ref.name
      : ({ string: 'string', int: 'number', float: 'number', bool: 'boolean', date: 'Date', void: 'void' } as const)[
          type.primitive ?? 'void'
        ];
    if (type.list) {
      return `${base}[]`;
    }
    return type.nullable ? `${base} | null` : base;
  }

  private relativeImport(fromDirectory: string[], toDirectory: string[], fileName: string): string {
    let common = 0;
    while (common < fromDirectory.length && common < toDirectory.length && fromDirectory[common] === toDirectory[common]) {
      common += 1;
    }
    const ups = fromDirectory.length - common;
    const prefix = ups === 0 ? ['.'] : Array.from({ length: ups }, () => '..');
    return [...prefix, ...toDirectory.slice(common), fileName].join('/');
  }

  protected renderHeader(): string {
    return '';
  }

  protected renderImports(spec: ClassSpec, directory: string[], layout: ProjectLayout): string[] {
    const imports: string[] = [];
    if (spec.kind === 'test') {
      imports.push("import { describe, it } from 'vitest';");
      return imports;
    }
    this.collectReferences(spec).forEach((reference) => {
      const path = this.relativeImport(directory, layout.getDirectoryForRole(reference.role), reference.name);
      imports.push(`import type { ${reference.name} } from '${path}';`);
    });
    return imports.sort();
  }

  protected renderBody(spec: ClassSpec): string {
    if (spec.kind === 'test') {
      const target = spec.testTarget?.name ?? spec.name;
      return [`describe('${target}', () => {`, `${INDENT}it.todo('puede crearse correctamente');`, '});'].join('\n');
    }

    if (spec.kind === 'interface') {
      const methods = spec.methods.map((method) => `${this.signature(method)};`);
      return [`export interface ${spec.name} {`, this.indent(methods.join('\n'), INDENT), '}'].join('\n');
    }

    const declaration = spec.implementsRef
      ? `export class ${spec.name} implements ${spec.implementsRef.name} {`
      : `export class ${spec.name} {`;
    const blocks: string[] = [];

    const constructorParams = [
      ...spec.dependencies.map((dependency) => `private readonly ${dependency.fieldName}: ${dependency.type.name},`),
      ...spec.fields.map((field) => `public ${field.name}: ${this.mapType(field.type)},`),
    ];
    if (constructorParams.length > 0) {
      blocks.push(['constructor(', this.indent(constructorParams.join('\n'), INDENT), ') {}'].join('\n'));
    }

    spec.methods.forEach((method) => {
      blocks.push(`${this.signature(method)} {\n${this.indent(this.statement(method), INDENT)}\n}`);
    });

    return [declaration, this.indent(blocks.join('\n\n'), INDENT), '}'].join('\n');
  }

  private signature(method: MethodSpec): string {
    const params = method.params.map((param) => `${param.name}: ${this.mapType(param.type)}`).join(', ');
    return `${method.name}(${params}): ${this.mapType(method.returnType)}`;
  }

  private statement(method: MethodSpec): string {
    if (method.body.kind === 'delegate') {
      const call = `this.${method.body.target}.${method.body.method}(${method.body.args.join(', ')});`;
      return this.returnsValue(method) ? `return ${call}` : call;
    }
    return "throw new Error('No implementado');";
  }
}
