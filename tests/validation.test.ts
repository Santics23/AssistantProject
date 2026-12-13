import { describe, expect, it } from 'vitest';
import { AttributeParser } from '../src/core/validation/AttributeParser';
import { NameValidator } from '../src/core/validation/NameValidator';

const validator = new NameValidator();

describe('HU-03 · Validación de datos antes de generar', () => {
  it('CA-03.1 rechaza un nombre de proyecto vacío', () => {
    expect(validator.validateProjectName('   ').isValid()).toBe(false);
  });

  it('CA-03.2 rechaza nombres con espacios, tildes o símbolos', () => {
    expect(validator.validateProjectName('Mi Proyecto').isValid()).toBe(false);
    expect(validator.validateProjectName('Gestión').isValid()).toBe(false);
    expect(validator.validateProjectName('app$').isValid()).toBe(false);
  });

  it('CA-03.3 rechaza nombres reservados del sistema operativo', () => {
    expect(validator.validateProjectName('CON').isValid()).toBe(false);
  });

  it('CA-03.4 acepta nombres válidos con guiones y guiones bajos', () => {
    expect(validator.validateProjectName('Tienda-Online_2').isValid()).toBe(true);
  });

  it('CA-03.5 rechaza palabras reservadas del lenguaje como nombre de clase', () => {
    const result = validator.validateClassName('Class', ['class', 'interface']);
    expect(result.isValid()).toBe(false);
    expect(result.getMessages()[0]).toContain('palabra reservada');
  });

  it('CA-03.6 rechaza rutas de carpeta con ".." o barras sobrantes', () => {
    expect(validator.validateFolderPath('../secretos').isValid()).toBe(false);
    expect(validator.validateFolderPath('Domain//Entities').isValid()).toBe(false);
    expect(validator.validateFolderPath('Domain/Entities').isValid()).toBe(true);
  });

  it('CA-03.7 valida el nombre de la rama según las reglas de Git', () => {
    expect(validator.validateBranchName('assistant/modulo-producto').isValid()).toBe(true);
    expect(validator.validateBranchName('rama con espacios').isValid()).toBe(false);
    expect(validator.validateBranchName('rama..doble').isValid()).toBe(false);
    expect(validator.validateBranchName('rama.lock').isValid()).toBe(false);
  });
});

describe('HU-05 · Atributos del módulo', () => {
  const parser = new AttributeParser();

  it('CA-05.1 interpreta atributos con tipos en español o inglés', () => {
    const { fields, validation } = parser.parse('nombre:texto, precio:decimal, stock:int, activo:booleano, creado:fecha');
    expect(validation.isValid()).toBe(true);
    expect(fields.map((field) => field.type.primitive)).toEqual(['string', 'float', 'int', 'bool', 'date']);
  });

  it('CA-05.2 informa tipos desconocidos y atributos repetidos', () => {
    const { validation } = parser.parse('nombre:string, nombre:string, edad:numero');
    expect(validation.getMessages()).toHaveLength(2);
  });

  it('CA-05.3 no permite declarar el id porque se agrega automáticamente', () => {
    expect(parser.parse('id:int').validation.isValid()).toBe(false);
  });
});
