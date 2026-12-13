import { ArchitectureDefinitionValidator } from '../architectures/ArchitectureDefinitionValidator';
import type { ArchitectureDefinition } from '../domain/ArchitectureDefinition';
import { ValidationError } from '../errors/AssistantError';
import type { LanguageId } from '../languages/LanguageTemplate';
import type { ProjectLayout } from './ProjectLayout';

export const MANIFEST_FILE_NAME = 'assistant.json';

export interface ProjectManifest {
  generator: 'assistant-project';
  version: 1;
  projectName: string;
  language: LanguageId;
  architecture: ArchitectureDefinition;
  createdAt: string;
}

const LANGUAGES: LanguageId[] = ['php', 'python', 'java', 'typescript'];

export class ManifestService {
  private readonly validator = new ArchitectureDefinitionValidator();

  create(layout: ProjectLayout, createdAt: Date = new Date()): ProjectManifest {
    return {
      generator: 'assistant-project',
      version: 1,
      projectName: layout.getProjectName(),
      language: layout.getLanguage().getId(),
      architecture: layout.getArchitecture().toDefinition(),
      createdAt: createdAt.toISOString(),
    };
  }

  serialize(manifest: ProjectManifest): string {
    return `${JSON.stringify(manifest, null, 2)}\n`;
  }

  parse(content: string): ProjectManifest {
    let raw: Record<string, unknown>;
    try {
      raw = JSON.parse(content) as Record<string, unknown>;
    } catch {
      throw new ValidationError([`El archivo ${MANIFEST_FILE_NAME} no contiene un JSON válido.`]);
    }
    if (raw.generator !== 'assistant-project') {
      throw new ValidationError([`El archivo ${MANIFEST_FILE_NAME} no fue creado por Assistant Project.`]);
    }
    const language = String(raw.language ?? '') as LanguageId;
    if (!LANGUAGES.includes(language)) {
      throw new ValidationError([`El lenguaje "${language}" del manifiesto no está soportado.`]);
    }
    const architecture = this.validator.normalize(raw.architecture);
    this.validator.validate(architecture).throwIfInvalid();
    return {
      generator: 'assistant-project',
      version: 1,
      projectName: String(raw.projectName ?? ''),
      language,
      architecture,
      createdAt: String(raw.createdAt ?? ''),
    };
  }
}
