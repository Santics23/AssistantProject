import {
  COMPONENT_IDS,
  COMPONENT_ROLES,
  type ArchitectureDefinition,
  type ComponentId,
} from '../domain/ArchitectureDefinition';
import { LAYER_ROLE_LABELS, type LayerRole } from '../domain/ClassSpec';
import { ValidationError } from '../errors/AssistantError';
import { NameValidator } from '../validation/NameValidator';
import { ValidationResult } from '../validation/ValidationResult';

const VALID_ROLES = Object.keys(LAYER_ROLE_LABELS).filter((role) => role !== 'tests') as LayerRole[];

export class ArchitectureDefinitionValidator {
  private readonly nameValidator = new NameValidator();

  parseJson(json: string): ArchitectureDefinition {
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch {
      throw new ValidationError(['El archivo no contiene un JSON válido.']);
    }
    const definition = this.normalize(raw);
    this.validate(definition).throwIfInvalid();
    return definition;
  }

  normalize(raw: unknown): ArchitectureDefinition {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new ValidationError(['La definición de arquitectura debe ser un objeto JSON.']);
    }
    const source = raw as Record<string, unknown>;
    const layers = Array.isArray(source.layers) ? source.layers : [];
    return {
      id: String(source.id ?? '').trim(),
      name: String(source.name ?? '').trim(),
      description: String(source.description ?? '').trim(),
      layers: layers.map((layer) => {
        const value = (typeof layer === 'object' && layer !== null ? layer : {}) as Record<string, unknown>;
        return {
          path: String(value.path ?? '').trim(),
          roles: (Array.isArray(value.roles) ? value.roles : []).map((role) => String(role)) as LayerRole[],
        };
      }),
      moduleComponents: (Array.isArray(source.moduleComponents) ? source.moduleComponents : []).map((component) =>
        String(component),
      ) as ComponentId[],
    };
  }

  validate(definition: ArchitectureDefinition): ValidationResult {
    const result = new ValidationResult();
    if (!/^[a-z][a-z0-9-]{1,39}$/.test(definition.id)) {
      result.addError('id', 'El "id" debe tener entre 2 y 40 caracteres en minúscula, números o guiones, empezando por letra.');
    }
    if (definition.name.length === 0) {
      result.addError('name', 'La arquitectura necesita un "name".');
    }
    if (definition.layers.length === 0) {
      result.addError('layers', 'La arquitectura debe tener al menos una carpeta en "layers".');
    }

    const seenPaths = new Set<string>();
    const seenRoles = new Map<LayerRole, string>();
    definition.layers.forEach((layer) => {
      result.merge(this.nameValidator.validateFolderPath(layer.path, 'layers'));
      const normalizedPath = layer.path.toLowerCase();
      if (seenPaths.has(normalizedPath)) {
        result.addError('layers', `La carpeta "${layer.path}" está repetida.`);
      }
      seenPaths.add(normalizedPath);
      layer.roles.forEach((role) => {
        if (!VALID_ROLES.includes(role)) {
          result.addError('layers', `El rol "${role}" de "${layer.path}" no existe. Roles válidos: ${VALID_ROLES.join(', ')}.`);
          return;
        }
        const previous = seenRoles.get(role);
        if (previous) {
          result.addError('layers', `El rol "${role}" está asignado a "${previous}" y a "${layer.path}". Cada rol va en una sola carpeta.`);
        }
        seenRoles.set(role, layer.path);
      });
    });

    definition.moduleComponents.forEach((component) => {
      if (!COMPONENT_IDS.includes(component)) {
        result.addError('moduleComponents', `El componente "${component}" no existe. Válidos: ${COMPONENT_IDS.join(', ')}.`);
        return;
      }
      const role = COMPONENT_ROLES[component];
      if (role !== 'tests' && !seenRoles.has(role)) {
        result.addError(
          'moduleComponents',
          `El componente "${component}" necesita una carpeta con el rol "${role}" y la arquitectura no la tiene.`,
        );
      }
    });

    return result;
  }
}
