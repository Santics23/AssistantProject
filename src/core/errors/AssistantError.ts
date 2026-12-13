export class AssistantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AssistantError';
  }
}

export class ValidationError extends AssistantError {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(issues.length === 1 ? issues[0] : `Se encontraron ${issues.length} problemas de validación.`);
    this.name = 'ValidationError';
    this.issues = issues;
  }
}

export class ConflictError extends AssistantError {
  readonly paths: string[];

  constructor(paths: string[]) {
    super(
      `La generación se canceló porque ${paths.length === 1 ? 'ya existe 1 archivo' : `ya existen ${paths.length} archivos`} en el destino. No se modificó nada.`,
    );
    this.name = 'ConflictError';
    this.paths = paths;
  }
}

export class GitHubApiError extends AssistantError {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
  }
}
