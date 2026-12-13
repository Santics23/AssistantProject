import { ValidationError } from '../errors/AssistantError';

export interface ValidationIssue {
  field: string;
  message: string;
}

export class ValidationResult {
  private readonly issues: ValidationIssue[] = [];

  addError(field: string, message: string): this {
    this.issues.push({ field, message });
    return this;
  }

  merge(other: ValidationResult): this {
    other.getIssues().forEach((issue) => this.issues.push(issue));
    return this;
  }

  isValid(): boolean {
    return this.issues.length === 0;
  }

  getIssues(): ValidationIssue[] {
    return [...this.issues];
  }

  getMessages(): string[] {
    return this.issues.map((issue) => issue.message);
  }

  messageFor(field: string): string | undefined {
    return this.issues.find((issue) => issue.field === field)?.message;
  }

  throwIfInvalid(): void {
    if (!this.isValid()) {
      throw new ValidationError(this.getMessages());
    }
  }
}
