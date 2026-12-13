import type { ClassSpec, MethodSpec, TypeSpec } from '../domain/ClassSpec';
import { NamingConvention } from '../domain/NamingConvention';
import type { GeneratedFile } from '../domain/ProjectNode';
import type { ProjectLayout } from '../services/ProjectLayout';
import { LanguageTemplate, type LanguageId } from './LanguageTemplate';

const INDENT = '    ';

export class PhpTemplate extends LanguageTemplate {
  getId(): LanguageId {
    return 'php';
  }

  getName(): string {
    return 'PHP';
  }

  getFileExtension(): string {
    return 'php';
  }

  getSourceRoot(): string[] {
    return ['app'];
  }

  getTestRoot(): string[] {
    return ['tests'];
  }

  formatDirectoryName(name: string): string {
    return /^[A-Z]+s?$/.test(name) ? name : NamingConvention.toPascalCase(name);
  }

  getReservedWords(): string[] {
    return [
      'abstract', 'and', 'array', 'as', 'break', 'callable', 'case', 'catch', 'class', 'clone', 'const', 'continue',
      'declare', 'default', 'do', 'echo', 'else', 'elseif', 'empty', 'enum', 'extends', 'final', 'finally', 'fn',
      'for', 'foreach', 'function', 'global', 'goto', 'if', 'implements', 'include', 'instanceof', 'insteadof',
      'interface', 'isset', 'list', 'match', 'namespace', 'new', 'or', 'print', 'private', 'protected', 'public',
      'readonly', 'require', 'return', 'static', 'switch', 'throw', 'trait', 'try', 'unset', 'use', 'var', 'while',
      'xor', 'yield', 'string', 'int', 'float', 'bool', 'object', 'mixed', 'void', 'null', 'true', 'false',
    ];
  }

  getBootstrapFiles(layout: ProjectLayout): GeneratedFile[] {
    const name = `assistant/${NamingConvention.toKebabCase(layout.getProjectName())}`;
    const composer = {
      name,
      description: `Proyecto ${layout.getProjectName()} generado con Assistant Project`,
      type: 'project',
      require: { php: '>=8.1' },
      'require-dev': { 'phpunit/phpunit': '^10.5' },
      autoload: { 'psr-4': { 'App\\': 'app/' } },
      'autoload-dev': { 'psr-4': { 'Tests\\': 'tests/' } },
    };
    return [{ path: 'composer.json', content: `${JSON.stringify(composer, null, 4)}\n` }];
  }

  protected mapType(type: TypeSpec): string {
    if (type.list) {
      return 'array';
    }
    const base = type.ref
      ? type.ref.name
      : ({ string: 'string', int: 'int', float: 'float', bool: 'bool', date: '\\DateTimeImmutable', void: 'void' } as const)[
          type.primitive ?? 'void'
        ];
    return type.nullable ? `?${base}` : base;
  }

  private namespaceOf(directory: string[]): string {
    return directory.map((segment) => NamingConvention.toPascalCase(segment)).join('\\');
  }

  protected renderHeader(_spec: ClassSpec, directory: string[]): string {
    return `<?php\n\ndeclare(strict_types=1);\n\nnamespace ${this.namespaceOf(directory)};`;
  }

  protected renderImports(spec: ClassSpec, directory: string[], layout: ProjectLayout): string[] {
    const imports = new Set<string>();
    const ownNamespace = this.namespaceOf(directory);
    this.collectReferences(spec).forEach((reference) => {
      const namespace = this.namespaceOf(layout.getDirectoryForRole(reference.role));
      if (namespace !== ownNamespace) {
        imports.add(`use ${namespace}\\${reference.name};`);
      }
    });
    if (spec.kind === 'test') {
      imports.add('use PHPUnit\\Framework\\TestCase;');
    }
    return [...imports].sort();
  }

  protected renderBody(spec: ClassSpec): string {
    if (spec.kind === 'test') {
      const target = spec.testTarget?.name ?? spec.name;
      return [
        `final class ${spec.name} extends TestCase`,
        '{',
        `${INDENT}public function test${target}CanBeCreated(): void`,
        `${INDENT}{`,
        `${INDENT}${INDENT}$this->markTestIncomplete('Pendiente de implementar');`,
        `${INDENT}}`,
        '}',
      ].join('\n');
    }

    if (spec.kind === 'interface') {
      const methods = spec.methods.map((method) => `${this.signature(method)};`);
      return [`interface ${spec.name}`, '{', this.indent(methods.join('\n\n'), INDENT), '}'].join('\n');
    }

    const declaration = spec.implementsRef ? `class ${spec.name} implements ${spec.implementsRef.name}` : `class ${spec.name}`;
    const blocks: string[] = [];

    const promoted = [
      ...spec.dependencies.map((dependency) => `private readonly ${dependency.type.name} $${dependency.fieldName},`),
      ...spec.fields.map((field) => `private ${this.mapType(field.type)} $${field.name},`),
    ];
    if (promoted.length > 0) {
      blocks.push(['public function __construct(', this.indent(promoted.join('\n'), INDENT), ') {', '}'].join('\n'));
    }

    if (spec.accessors) {
      spec.fields.forEach((field) => {
        const type = this.mapType(field.type);
        const suffix = this.capitalize(field.name);
        blocks.push(`public function get${suffix}(): ${type}\n{\n${INDENT}return $this->${field.name};\n}`);
        blocks.push(
          `public function set${suffix}(${type} $${field.name}): void\n{\n${INDENT}$this->${field.name} = $${field.name};\n}`,
        );
      });
    }

    spec.methods.forEach((method) => {
      blocks.push(`${this.signature(method)}\n{\n${this.indent(this.statement(method), INDENT)}\n}`);
    });

    return [declaration, '{', this.indent(blocks.join('\n\n'), INDENT), '}'].join('\n');
  }

  private signature(method: MethodSpec): string {
    const params = method.params.map((param) => `${this.mapType(param.type)} $${param.name}`).join(', ');
    return `public function ${method.name}(${params}): ${this.mapType(method.returnType)}`;
  }

  private statement(method: MethodSpec): string {
    if (method.body.kind === 'delegate') {
      const args = method.body.args.map((arg) => `$${arg}`).join(', ');
      const call = `$this->${method.body.target}->${method.body.method}(${args});`;
      return this.returnsValue(method) ? `return ${call}` : call;
    }
    return "throw new \\RuntimeException('No implementado');";
  }
}
