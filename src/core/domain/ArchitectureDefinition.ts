import type { LayerRole } from './ClassSpec';

export type ComponentId =
  | 'model'
  | 'dto'
  | 'repositoryInterface'
  | 'repository'
  | 'service'
  | 'useCase'
  | 'controller'
  | 'test';

export const COMPONENT_ROLES: Record<ComponentId, LayerRole> = {
  model: 'models',
  dto: 'dtos',
  repositoryInterface: 'repositoryInterfaces',
  repository: 'repositories',
  service: 'services',
  useCase: 'useCases',
  controller: 'controllers',
  test: 'tests',
};

export const COMPONENT_IDS = Object.keys(COMPONENT_ROLES) as ComponentId[];

export interface LayerDefinition {
  path: string;
  roles: LayerRole[];
}

export interface ArchitectureDefinition {
  id: string;
  name: string;
  description: string;
  layers: LayerDefinition[];
  moduleComponents: ComponentId[];
}
