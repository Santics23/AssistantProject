import type { ClassSpec, MethodSpec, TypeSpec } from '../domain/ClassSpec';
import { NamingConvention } from '../domain/NamingConvention';
import type { GeneratedFile } from '../domain/ProjectNode';
import type { ProjectLayout } from '../services/ProjectLayout';
import { LanguageTemplate, type LanguageId } from './LanguageTemplate';

const INDENT = '    ';

export class JavaTemplate extends LanguageTemplate {
  getId(): LanguageId {
    return 'java';
  }

  getName(): string {
    return 'Java';
  }

  getFileExtension(): string {
    return 'java';
  }

  getBasePackage(projectName: string): string[] {
    return ['com', NamingConvention.toLowerJoined(projectName)];
  }

  getSourceRoot(projectName: string): string[] {
    return ['src', 'main', 'java', ...this.getBasePackage(projectName)];
  }

  getTestRoot(projectName: string): string[] {
    return ['src', 'test', 'java', ...this.getBasePackage(projectName)];
  }

  formatDirectoryName(name: string): string {
    return NamingConvention.toLowerJoined(name);
  }

  getReservedWords(): string[] {
    return [
      'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const', 'continue',
      'default', 'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float', 'for', 'goto', 'if',
      'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native', 'new', 'package', 'private',
      'protected', 'public', 'return', 'short', 'static', 'strictfp', 'super', 'switch', 'synchronized', 'this',
      'throw', 'throws', 'transient', 'try', 'void', 'volatile', 'while', 'record', 'var', 'string', 'object',
    ];
  }

  formatFileName(className: string): string {
    return `${className}.java`;
  }

  getBootstrapFiles(layout: ProjectLayout): GeneratedFile[] {
    const artifact = NamingConvention.toKebabCase(layout.getProjectName());
    const group = this.getBasePackage(layout.getProjectName()).join('.');
    const pom = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<project xmlns="http://maven.apache.org/POM/4.0.0"',
      '         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
      '         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">',
      '    <modelVersion>4.0.0</modelVersion>',
      `    <groupId>${group}</groupId>`,
      `    <artifactId>${artifact}</artifactId>`,
      '    <version>1.0.0</version>',
      '    <properties>',
      '        <maven.compiler.release>17</maven.compiler.release>',
      '        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>',
      '    </properties>',
      '    <dependencies>',
      '        <dependency>',
      '            <groupId>org.junit.jupiter</groupId>',
      '            <artifactId>junit-jupiter</artifactId>',
      '            <version>5.10.2</version>',
      '            <scope>test</scope>',
      '        </dependency>',
      '    </dependencies>',
      '</project>',
      '',
    ].join('\n');
    return [{ path: 'pom.xml', content: pom }];
  }

  protected mapType(type: TypeSpec): string {
    const base = type.ref
      ? type.ref.name
      : ({ string: 'String', int: 'int', float: 'double', bool: 'boolean', date: 'LocalDate', void: 'void' } as const)[
          type.primitive ?? 'void'
        ];
    if (type.list) {
      return `List<${this.boxed(base)}>`;
    }
    if (type.nullable && type.ref) {
      return `Optional<${base}>`;
    }
    return base;
  }

  private boxed(type: string): string {
    return ({ int: 'Integer', double: 'Double', boolean: 'Boolean' } as Record<string, string>)[type] ?? type;
  }

  private packageOf(directory: string[]): string {
    return directory.slice(3).join('.');
  }

  protected renderHeader(_spec: ClassSpec, directory: string[]): string {
    return `package ${this.packageOf(directory)};`;
  }

  protected renderImports(spec: ClassSpec, directory: string[], layout: ProjectLayout): string[] {
    const imports = new Set<string>();
    const ownPackage = this.packageOf(directory);
    this.collectReferences(spec).forEach((reference) => {
      const referencePackage = this.packageOf(layout.getDirectoryForRole(reference.role));
      if (referencePackage !== ownPackage) {
        imports.add(`import ${referencePackage}.${reference.name};`);
      }
    });
    if (this.usesPrimitive(spec, 'date')) {
      imports.add('import java.time.LocalDate;');
    }
    if (this.usesList(spec)) {
      imports.add('import java.util.List;');
    }
    if (this.usesNullableReference(spec)) {
      imports.add('import java.util.Optional;');
    }
    if (spec.kind === 'test') {
      imports.add('import org.junit.jupiter.api.Disabled;');
      imports.add('import org.junit.jupiter.api.Test;');
    }
    return [...imports].sort();
  }

  protected renderBody(spec: ClassSpec): string {
    if (spec.kind === 'test') {
      return this.renderTest(spec);
    }
    if (spec.kind === 'interface') {
      const methods = spec.methods.map((method) => `${this.signature(method)};`);
      return [`public interface ${spec.name} {`, this.indent(methods.join('\n\n'), INDENT), '}'].join('\n');
    }

    const declaration = spec.implementsRef
      ? `public class ${spec.name} implements ${spec.implementsRef.name} {`
      : `public class ${spec.name} {`;
    const blocks: string[] = [];

    if (spec.dependencies.length > 0) {
      blocks.push(spec.dependencies.map((dependency) => `private final ${dependency.type.name} ${dependency.fieldName};`).join('\n'));
      const params = spec.dependencies.map((dependency) => `${dependency.type.name} ${dependency.fieldName}`).join(', ');
      const assignments = spec.dependencies.map((dependency) => `${INDENT}this.${dependency.fieldName} = ${dependency.fieldName};`);
      blocks.push([`public ${spec.name}(${params}) {`, ...assignments, '}'].join('\n'));
    }

    if (spec.fields.length > 0) {
      blocks.push(spec.fields.map((field) => `private ${this.mapType(field.type)} ${field.name};`).join('\n'));
      blocks.push(`public ${spec.name}() {\n}`);
      const params = spec.fields.map((field) => `${this.mapType(field.type)} ${field.name}`).join(', ');
      const assignments = spec.fields.map((field) => `${INDENT}this.${field.name} = ${field.name};`);
      blocks.push([`public ${spec.name}(${params}) {`, ...assignments, '}'].join('\n'));
      if (spec.accessors) {
        spec.fields.forEach((field) => {
          const type = this.mapType(field.type);
          const suffix = this.capitalize(field.name);
          const getter = type === 'boolean' ? 'is' : 'get';
          blocks.push(`public ${type} ${getter}${suffix}() {\n${INDENT}return ${field.name};\n}`);
          blocks.push(`public void set${suffix}(${type} ${field.name}) {\n${INDENT}this.${field.name} = ${field.name};\n}`);
        });
      }
    }

    spec.methods.forEach((method) => {
      const annotation = spec.implementsRef ? '@Override\n' : '';
      blocks.push(`${annotation}public ${this.signature(method)} {\n${this.indent(this.statement(method), INDENT)}\n}`);
    });

    return [declaration, this.indent(blocks.join('\n\n'), INDENT), '}'].join('\n');
  }

  private signature(method: MethodSpec): string {
    const params = method.params.map((param) => `${this.mapType(param.type)} ${param.name}`).join(', ');
    return `${this.mapType(method.returnType)} ${method.name}(${params})`;
  }

  private statement(method: MethodSpec): string {
    if (method.body.kind === 'delegate') {
      const call = `this.${method.body.target}.${method.body.method}(${method.body.args.join(', ')});`;
      return this.returnsValue(method) ? `return ${call}` : call;
    }
    return 'throw new UnsupportedOperationException("No implementado");';
  }

  private renderTest(spec: ClassSpec): string {
    const target = spec.testTarget?.name ?? spec.name;
    return [
      `class ${spec.name} {`,
      '',
      `${INDENT}@Test`,
      `${INDENT}@Disabled("Pendiente de implementar")`,
      `${INDENT}void ${NamingConvention.toCamelCase(`should create ${target}`)}() {`,
      `${INDENT}}`,
      '}',
    ].join('\n');
  }
}
