import type { ArchitectureStrategy } from '../core/architectures/ArchitectureStrategy';
import type { LanguageId, LanguageTemplate } from '../core/languages/LanguageTemplate';

const LANGUAGE_HINTS: Record<LanguageId, string> = {
  php: 'app/Controllers · PSR-4',
  python: 'app/controllers · snake_case',
  java: 'src/main/java · paquetes',
  typescript: 'src/controllers · módulos ES',
};

const LANGUAGE_MARKS: Record<LanguageId, string> = {
  php: 'php',
  python: 'py',
  java: 'jv',
  typescript: 'ts',
};

export function LanguageCards({
  languages,
  value,
  onChange,
  disabled = false,
}: {
  languages: LanguageTemplate[];
  value: LanguageId;
  onChange: (id: LanguageId) => void;
  disabled?: boolean;
}) {
  return (
    <div className="choice-grid choice-grid-4" role="radiogroup" aria-label="Lenguaje">
      {languages.map((language) => (
        <button
          key={language.getId()}
          type="button"
          role="radio"
          aria-checked={value === language.getId()}
          disabled={disabled}
          className={`choice${value === language.getId() ? ' is-selected' : ''}`}
          onClick={() => onChange(language.getId())}
        >
          <span className={`lang-mark lang-${language.getId()}`}>{LANGUAGE_MARKS[language.getId()]}</span>
          <strong>{language.getName()}</strong>
          <small>{LANGUAGE_HINTS[language.getId()]}</small>
        </button>
      ))}
    </div>
  );
}

export function ArchitectureCards({
  architectures,
  value,
  onChange,
  inlineId,
  disabled = false,
}: {
  architectures: ArchitectureStrategy[];
  value: string;
  onChange: (id: string) => void;
  inlineId?: string;
  disabled?: boolean;
}) {
  return (
    <div className="choice-grid" role="radiogroup" aria-label="Arquitectura">
      {architectures.map((architecture) => (
        <button
          key={architecture.getId()}
          type="button"
          role="radio"
          aria-checked={value === architecture.getId()}
          disabled={disabled}
          className={`choice choice-wide${value === architecture.getId() ? ' is-selected' : ''}`}
          onClick={() => onChange(architecture.getId())}
        >
          <span className="choice-title">
            <strong>{architecture.getName()}</strong>
            {!architecture.isBuiltIn() && <span className="tag">Propia</span>}
          </span>
          <small>{architecture.getDescription()}</small>
          <span className="chips">
            {architecture
              .getLayers()
              .slice(0, 6)
              .map((layer) => (
                <span key={layer.path} className="chip">
                  {layer.path}
                </span>
              ))}
            {architecture.getLayers().length > 6 && <span className="chip">+{architecture.getLayers().length - 6}</span>}
          </span>
        </button>
      ))}
      {inlineId && (
        <button
          type="button"
          role="radio"
          aria-checked={value === inlineId}
          disabled={disabled}
          className={`choice choice-wide${value === inlineId ? ' is-selected' : ''}`}
          onClick={() => onChange(inlineId)}
        >
          <span className="choice-title">
            <strong>Personalizada rápida</strong>
          </span>
          <small>Escribe tú mismo los nombres de las carpetas.</small>
          <span className="chips">
            <span className="chip chip-dashed">tus carpetas</span>
          </span>
        </button>
      )}
    </div>
  );
}
