import type { FieldSpec, PrimitiveType } from '../domain/ClassSpec';
import { ValidationResult } from './ValidationResult';

const TYPE_ALIASES: Record<string, PrimitiveType> = {
  string: 'string',
  str: 'string',
  texto: 'string',
  text: 'string',
  int: 'int',
  integer: 'int',
  entero: 'int',
  number: 'int',
  float: 'float',
  double: 'float',
  decimal: 'float',
  bool: 'bool',
  boolean: 'bool',
  booleano: 'bool',
  date: 'date',
  fecha: 'date',
};

export interface AttributeParseResult {
  fields: FieldSpec[];
  validation: ValidationResult;
}

export class AttributeParser {
  static readonly SUPPORTED_TYPES = ['string', 'int', 'float', 'bool', 'date'];

  parse(input: string, field = 'attributes'): AttributeParseResult {
    const validation = new ValidationResult();
    const fields: FieldSpec[] = [];
    const names = new Set<string>();
    const entries = input
      .split(/[,\n]/)
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);

    for (const entry of entries) {
      const [rawName, rawType = 'string', ...rest] = entry.split(':').map((part) => part.trim());
      if (rest.length > 0) {
        validation.addError(field, `El atributo "${entry}" tiene más de un ":". Usa el formato nombre:tipo.`);
        continue;
      }
      if (!/^[A-Za-z][A-Za-z0-9]*$/.test(rawName)) {
        validation.addError(field, `El atributo "${rawName}" debe empezar con una letra y solo usar letras sin tildes y números.`);
        continue;
      }
      const primitive = TYPE_ALIASES[rawType.toLowerCase()];
      if (!primitive) {
        validation.addError(
          field,
          `El tipo "${rawType}" del atributo "${rawName}" no es válido. Usa: ${AttributeParser.SUPPORTED_TYPES.join(', ')}.`,
        );
        continue;
      }
      const name = rawName.charAt(0).toLowerCase() + rawName.slice(1);
      if (name === 'id') {
        validation.addError(field, 'El atributo "id" se genera automáticamente; no es necesario escribirlo.');
        continue;
      }
      if (names.has(name)) {
        validation.addError(field, `El atributo "${name}" está repetido.`);
        continue;
      }
      names.add(name);
      fields.push({ name, type: { primitive } });
    }

    return { fields, validation };
  }
}
