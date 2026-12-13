export class NamingConvention {
  static removeAccents(value: string): string {
    return value.normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  static splitWords(value: string): string[] {
    return NamingConvention.removeAccents(value)
      .replace(/([A-Z]{2,})s(?![a-z])/g, (_match, acronym: string) => `${acronym.charAt(0)}${acronym.slice(1).toLowerCase()}s`)
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
      .split(/[^A-Za-z0-9]+/)
      .filter((word) => word.length > 0);
  }

  static toPascalCase(value: string): string {
    return NamingConvention.splitWords(value)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join('');
  }

  static toCamelCase(value: string): string {
    const words = NamingConvention.splitWords(value);
    if (words.length === 1 && /^[A-Z]+s?$/.test(words[0])) {
      return words[0].toLowerCase();
    }
    return words
      .map((word, index) =>
        index === 0 ? word.charAt(0).toLowerCase() + word.slice(1) : word.charAt(0).toUpperCase() + word.slice(1),
      )
      .join('');
  }

  static toSnakeCase(value: string): string {
    return NamingConvention.splitWords(value)
      .map((word) => word.toLowerCase())
      .join('_');
  }

  static toKebabCase(value: string): string {
    return NamingConvention.splitWords(value)
      .map((word) => word.toLowerCase())
      .join('-');
  }

  static toLowerJoined(value: string): string {
    return NamingConvention.splitWords(value)
      .map((word) => word.toLowerCase())
      .join('');
  }
}
