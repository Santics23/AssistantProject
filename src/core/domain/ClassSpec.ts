export type LayerRole =
  | 'controllers'
  | 'services'
  | 'repositories'
  | 'repositoryInterfaces'
  | 'models'
  | 'dtos'
  | 'useCases'
  | 'views'
  | 'tests';

export const LAYER_ROLE_LABELS: Record<LayerRole, string> = {
  controllers: 'Controladores',
  services: 'Servicios',
  repositories: 'Repositorios',
  repositoryInterfaces: 'Interfaces de repositorio',
  models: 'Modelos / Entidades',
  dtos: 'DTOs',
  useCases: 'Casos de uso',
  views: 'Vistas',
  tests: 'Pruebas',
};

export type PrimitiveType = 'string' | 'int' | 'float' | 'bool' | 'date' | 'void';

export interface TypeRef {
  name: string;
  role: LayerRole;
}

export interface TypeSpec {
  primitive?: PrimitiveType;
  ref?: TypeRef;
  list?: boolean;
  nullable?: boolean;
}

export interface FieldSpec {
  name: string;
  type: TypeSpec;
}

export interface ParamSpec {
  name: string;
  type: TypeSpec;
}

export type MethodBody =
  | { kind: 'notImplemented' }
  | { kind: 'delegate'; target: string; method: string; args: string[] }
  | { kind: 'abstract' };

export interface MethodSpec {
  name: string;
  params: ParamSpec[];
  returnType: TypeSpec;
  body: MethodBody;
}

export interface DependencySpec {
  fieldName: string;
  type: TypeRef;
}

export interface ClassSpec {
  name: string;
  role: LayerRole;
  kind: 'class' | 'interface' | 'test';
  implementsRef?: TypeRef;
  dependencies: DependencySpec[];
  fields: FieldSpec[];
  accessors: boolean;
  methods: MethodSpec[];
  testTarget?: TypeRef;
}
