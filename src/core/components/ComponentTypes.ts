import type { ComponentId } from '../domain/ArchitectureDefinition';
import type { ClassSpec, LayerRole, TypeRef } from '../domain/ClassSpec';
import type { ProjectLayout } from '../services/ProjectLayout';
import { ComponentType, type ComponentContext } from './ComponentType';

const REPOSITORY_METHODS = { list: 'findAll', find: 'findById', save: 'save', remove: 'delete' };
const SERVICE_METHODS = { list: 'listAll', find: 'getById', save: 'create', remove: 'remove' };
const CONTROLLER_METHODS = { list: 'index', find: 'show', save: 'store', remove: 'destroy' };

export class ModelComponent extends ComponentType {
  getId(): ComponentId {
    return 'model';
  }

  getLabel(): string {
    return 'Modelo / Entidad';
  }

  getDescription(): string {
    return 'Clase con los atributos del módulo, constructor y métodos de acceso.';
  }

  getClassName(baseName: string): string {
    return baseName;
  }

  getRequiredRoles(): LayerRole[] {
    return ['models'];
  }

  protected createSpec(context: ComponentContext): ClassSpec {
    return {
      ...this.emptySpec(this.getClassName(context.baseName), 'models'),
      fields: [{ name: 'id', type: { primitive: 'int' } }, ...context.fields],
      accessors: true,
    };
  }
}

export class DtoComponent extends ComponentType {
  getId(): ComponentId {
    return 'dto';
  }

  getLabel(): string {
    return 'DTO';
  }

  getDescription(): string {
    return 'Objeto de transferencia de datos sin identificador.';
  }

  getClassName(baseName: string): string {
    return `${baseName}DTO`;
  }

  getRequiredRoles(): LayerRole[] {
    return ['dtos'];
  }

  protected createSpec(context: ComponentContext): ClassSpec {
    return {
      ...this.emptySpec(this.getClassName(context.baseName), 'dtos'),
      fields: [...context.fields],
      accessors: true,
    };
  }
}

export class RepositoryInterfaceComponent extends ComponentType {
  getId(): ComponentId {
    return 'repositoryInterface';
  }

  getLabel(): string {
    return 'Interfaz de repositorio';
  }

  getDescription(): string {
    return 'Contrato con las operaciones de persistencia (puerto).';
  }

  getClassName(baseName: string): string {
    return `${baseName}RepositoryInterface`;
  }

  protected createSpec(context: ComponentContext): ClassSpec {
    return {
      ...this.emptySpec(this.getClassName(context.baseName), 'repositoryInterfaces', 'interface'),
      methods: this.crudMethods(context.baseName, REPOSITORY_METHODS, () => ({ kind: 'abstract' })),
    };
  }
}

export class RepositoryComponent extends ComponentType {
  getId(): ComponentId {
    return 'repository';
  }

  getLabel(): string {
    return 'Repositorio';
  }

  getDescription(): string {
    return 'Implementación de acceso a datos con las operaciones CRUD.';
  }

  getClassName(baseName: string): string {
    return `${baseName}Repository`;
  }

  protected createSpec(context: ComponentContext): ClassSpec {
    const implementsRef: TypeRef | undefined = context.layout.supportsRole('repositoryInterfaces')
      ? { name: `${context.baseName}RepositoryInterface`, role: 'repositoryInterfaces' }
      : undefined;
    return {
      ...this.emptySpec(this.getClassName(context.baseName), 'repositories'),
      implementsRef,
      methods: this.crudMethods(context.baseName, REPOSITORY_METHODS, () => ({ kind: 'notImplemented' })),
    };
  }
}

export class ServiceComponent extends ComponentType {
  getId(): ComponentId {
    return 'service';
  }

  getLabel(): string {
    return 'Servicio';
  }

  getDescription(): string {
    return 'Lógica de aplicación que usa el repositorio por inyección de dependencias.';
  }

  getClassName(baseName: string): string {
    return `${baseName}Service`;
  }

  protected createSpec(context: ComponentContext): ClassSpec {
    const repository = this.repositoryDependency(context);
    return {
      ...this.emptySpec(this.getClassName(context.baseName), 'services'),
      dependencies: repository ? [{ fieldName: repository.fieldName, type: repository.ref }] : [],
      methods: this.crudMethods(context.baseName, SERVICE_METHODS, (target, args) =>
        repository
          ? { kind: 'delegate', target: repository.fieldName, method: REPOSITORY_METHODS[target], args }
          : { kind: 'notImplemented' },
      ),
    };
  }
}

export class UseCaseComponent extends ComponentType {
  getId(): ComponentId {
    return 'useCase';
  }

  getLabel(): string {
    return 'Caso de uso';
  }

  getDescription(): string {
    return 'Acción concreta del negocio (crear un registro) con un método execute.';
  }

  getClassName(baseName: string): string {
    return `Create${baseName}UseCase`;
  }

  protected createSpec(context: ComponentContext): ClassSpec {
    const repository = this.repositoryDependency(context);
    return {
      ...this.emptySpec(this.getClassName(context.baseName), 'useCases'),
      dependencies: repository ? [{ fieldName: repository.fieldName, type: repository.ref }] : [],
      methods: [
        {
          name: 'execute',
          params: [{ name: 'entity', type: this.modelType(context.baseName) }],
          returnType: this.modelType(context.baseName),
          body: repository
            ? { kind: 'delegate', target: repository.fieldName, method: 'save', args: ['entity'] }
            : { kind: 'notImplemented' },
        },
      ],
    };
  }
}

export class ControllerComponent extends ComponentType {
  getId(): ComponentId {
    return 'controller';
  }

  getLabel(): string {
    return 'Controlador';
  }

  getDescription(): string {
    return 'Punto de entrada que recibe las peticiones y llama al servicio.';
  }

  getClassName(baseName: string): string {
    return `${baseName}Controller`;
  }

  protected createSpec(context: ComponentContext): ClassSpec {
    const hasService = context.layout.supportsRole('services');
    const serviceName = `${context.baseName}Service`;
    const fieldName = this.fieldNameFor(serviceName);
    return {
      ...this.emptySpec(this.getClassName(context.baseName), 'controllers'),
      dependencies: hasService ? [{ fieldName, type: { name: serviceName, role: 'services' } }] : [],
      methods: this.crudMethods(context.baseName, CONTROLLER_METHODS, (target, args) =>
        hasService ? { kind: 'delegate', target: fieldName, method: SERVICE_METHODS[target], args } : { kind: 'notImplemented' },
      ),
    };
  }
}

export class TestComponent extends ComponentType {
  getId(): ComponentId {
    return 'test';
  }

  getLabel(): string {
    return 'Prueba unitaria';
  }

  getDescription(): string {
    return 'Esqueleto de prueba para el servicio (o el controlador si no hay servicios).';
  }

  getClassName(baseName: string): string {
    return `${baseName}Test`;
  }

  getRequiredRoles(): LayerRole[] {
    return ['tests'];
  }

  isAvailable(layout: ProjectLayout): boolean {
    return this.resolveTarget('X', layout) !== null;
  }

  getMissingRoles(layout: ProjectLayout): LayerRole[] {
    return this.isAvailable(layout) ? [] : ['services'];
  }

  private resolveTarget(baseName: string, layout: ProjectLayout): TypeRef | null {
    if (layout.supportsRole('services')) {
      return { name: `${baseName}Service`, role: 'services' };
    }
    if (layout.supportsRole('controllers')) {
      return { name: `${baseName}Controller`, role: 'controllers' };
    }
    if (layout.supportsRole('models')) {
      return { name: baseName, role: 'models' };
    }
    return null;
  }

  protected createSpec(context: ComponentContext): ClassSpec {
    const target = this.resolveTarget(context.baseName, context.layout) ?? { name: context.baseName, role: 'models' };
    return {
      ...this.emptySpec(this.getClassName(target.name), 'tests', 'test'),
      testTarget: target,
    };
  }
}
