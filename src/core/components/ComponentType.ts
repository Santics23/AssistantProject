import { COMPONENT_ROLES, type ComponentId } from '../domain/ArchitectureDefinition';
import type { ClassSpec, FieldSpec, LayerRole, MethodSpec, TypeRef, TypeSpec } from '../domain/ClassSpec';
import { NamingConvention } from '../domain/NamingConvention';
import type { ProjectLayout } from '../services/ProjectLayout';

export interface ComponentContext {
  baseName: string;
  fields: FieldSpec[];
  layout: ProjectLayout;
}

export abstract class ComponentType {
  abstract getId(): ComponentId;

  abstract getLabel(): string;

  abstract getDescription(): string;

  abstract getClassName(baseName: string): string;

  protected abstract createSpec(context: ComponentContext): ClassSpec;

  getRole(): LayerRole {
    return COMPONENT_ROLES[this.getId()];
  }

  getRequiredRoles(): LayerRole[] {
    return [this.getRole(), 'models'];
  }

  getMissingRoles(layout: ProjectLayout): LayerRole[] {
    return this.getRequiredRoles().filter((role) => !layout.supportsRole(role));
  }

  isAvailable(layout: ProjectLayout): boolean {
    return this.getMissingRoles(layout).length === 0;
  }

  buildSpec(context: ComponentContext): ClassSpec {
    return this.createSpec({ ...context, baseName: NamingConvention.toPascalCase(context.baseName) });
  }

  protected modelRef(baseName: string): TypeRef {
    return { name: baseName, role: 'models' };
  }

  protected modelType(baseName: string, options: Partial<TypeSpec> = {}): TypeSpec {
    return { ref: this.modelRef(baseName), ...options };
  }

  protected fieldNameFor(className: string): string {
    return NamingConvention.toCamelCase(className);
  }

  protected repositoryDependency(context: ComponentContext): { ref: TypeRef; fieldName: string } | null {
    const fieldName = this.fieldNameFor(`${context.baseName}Repository`);
    if (context.layout.supportsRole('repositoryInterfaces')) {
      return { ref: { name: `${context.baseName}RepositoryInterface`, role: 'repositoryInterfaces' }, fieldName };
    }
    if (context.layout.supportsRole('repositories')) {
      return { ref: { name: `${context.baseName}Repository`, role: 'repositories' }, fieldName };
    }
    return null;
  }

  protected crudMethods(
    baseName: string,
    names: { list: string; find: string; save: string; remove: string },
    body: (target: 'list' | 'find' | 'save' | 'remove', args: string[]) => MethodSpec['body'],
  ): MethodSpec[] {
    return [
      { name: names.list, params: [], returnType: this.modelType(baseName, { list: true }), body: body('list', []) },
      {
        name: names.find,
        params: [{ name: 'id', type: { primitive: 'int' } }],
        returnType: this.modelType(baseName, { nullable: true }),
        body: body('find', ['id']),
      },
      {
        name: names.save,
        params: [{ name: 'entity', type: this.modelType(baseName) }],
        returnType: this.modelType(baseName),
        body: body('save', ['entity']),
      },
      {
        name: names.remove,
        params: [{ name: 'id', type: { primitive: 'int' } }],
        returnType: { primitive: 'void' },
        body: body('remove', ['id']),
      },
    ];
  }

  protected emptySpec(name: string, role: LayerRole, kind: ClassSpec['kind'] = 'class'): ClassSpec {
    return { name, role, kind, dependencies: [], fields: [], accessors: false, methods: [] };
  }
}
