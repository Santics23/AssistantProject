import { ValidationResult } from './ValidationResult';

const WINDOWS_RESERVED = new Set([
  'con', 'prn', 'aux', 'nul',
  'com1', 'com2', 'com3', 'com4', 'com5', 'com6', 'com7', 'com8', 'com9',
  'lpt1', 'lpt2', 'lpt3', 'lpt4', 'lpt5', 'lpt6', 'lpt7', 'lpt8', 'lpt9',
]);

export class NameValidator {
  validateProjectName(name: string, field = 'projectName'): ValidationResult {
    const result = new ValidationResult();
    const value = name.trim();
    if (value.length === 0) {
      return result.addError(field, 'El nombre del proyecto es obligatorio.');
    }
    if (value.length < 2 || value.length > 60) {
      result.addError(field, 'El nombre del proyecto debe tener entre 2 y 60 caracteres.');
    }
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(value)) {
      result.addError(
        field,
        'El nombre del proyecto debe empezar con una letra y solo puede tener letras sin tildes, números, guiones y guiones bajos.',
      );
    }
    if (WINDOWS_RESERVED.has(value.toLowerCase())) {
      result.addError(field, `"${value}" es un nombre reservado del sistema operativo.`);
    }
    return result;
  }

  validateClassName(name: string, reservedWords: string[], field = 'className'): ValidationResult {
    const result = new ValidationResult();
    const value = name.trim();
    if (value.length === 0) {
      return result.addError(field, 'El nombre del módulo o componente es obligatorio.');
    }
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(value)) {
      result.addError(
        field,
        'El nombre del componente debe empezar con una letra y solo puede tener letras sin tildes y números (sin espacios).',
      );
    }
    if (value.length > 50) {
      result.addError(field, 'El nombre del componente no puede superar 50 caracteres.');
    }
    if (reservedWords.includes(value.toLowerCase())) {
      result.addError(field, `"${value}" es una palabra reservada del lenguaje seleccionado.`);
    }
    return result;
  }

  validateFolderPath(path: string, field = 'folder'): ValidationResult {
    const result = new ValidationResult();
    const segments = path.split('/').map((segment) => segment.trim());
    if (path.trim().length === 0) {
      return result.addError(field, 'El nombre de la carpeta no puede estar vacío.');
    }
    if (path.startsWith('/') || path.endsWith('/') || segments.some((segment) => segment.length === 0)) {
      return result.addError(field, `La ruta "${path}" tiene barras sobrantes.`);
    }
    for (const segment of segments) {
      if (segment === '.' || segment === '..') {
        result.addError(field, `La ruta "${path}" no puede contener "." ni "..".`);
      } else if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(segment)) {
        result.addError(
          field,
          `La carpeta "${segment}" debe empezar con una letra y solo usar letras sin tildes, números, guiones o guiones bajos.`,
        );
      } else if (WINDOWS_RESERVED.has(segment.toLowerCase())) {
        result.addError(field, `"${segment}" es un nombre reservado del sistema operativo.`);
      }
    }
    return result;
  }

  validateBranchName(name: string, field = 'branchName'): ValidationResult {
    const result = new ValidationResult();
    const value = name.trim();
    if (value.length === 0) {
      return result.addError(field, 'El nombre de la rama es obligatorio.');
    }
    const invalid =
      /[\s~^:?*[\\]/.test(value) ||
      value.includes('..') ||
      value.includes('//') ||
      value.includes('@{') ||
      value.startsWith('/') ||
      value.startsWith('-') ||
      value.endsWith('/') ||
      value.endsWith('.') ||
      value.endsWith('.lock');
    if (invalid) {
      result.addError(field, `"${value}" no es un nombre de rama válido para Git.`);
    }
    if (value.length > 100) {
      result.addError(field, 'El nombre de la rama no puede superar 100 caracteres.');
    }
    return result;
  }
}
