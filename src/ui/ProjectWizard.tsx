import { useMemo, useState } from 'react';
import type { AssistantProject } from '../core/AssistantProject';
import { ArchitectureRegistry } from '../core/architectures/ArchitectureRegistry';
import type { ArchitectureDefinition } from '../core/domain/ArchitectureDefinition';
import { ValidationError } from '../core/errors/AssistantError';
import type { LanguageId } from '../core/languages/LanguageTemplate';
import { ProjectGenerator, type ProjectGenerationResult } from '../core/services/ProjectGenerator';
import { NameValidator } from '../core/validation/NameValidator';
import { ValidationResult } from '../core/validation/ValidationResult';
import { BranchNameBuilder } from '../infrastructure/github/BranchNameBuilder';
import { ChangeDescriber } from '../infrastructure/github/ChangeDescriber';
import { DestinationPanel, type DestinationMode } from './DestinationPanel';
import { ArchitectureCards, LanguageCards } from './Pickers';
import { PreviewPanel } from './PreviewPanel';
import type { RepositorySelection } from './RepositoryPicker';
import type { GitHubConnection } from './useGitHub';

export const INLINE_ARCHITECTURE_ID = 'personalizada';

interface ProjectWizardProps {
  assistant: AssistantProject;
  github: GitHubConnection;
  onConnect: () => void;
  architecturesVersion: number;
  onManageArchitectures: () => void;
}

function parseFolders(input: string): string[] {
  return input
    .split(/[,\n]/)
    .map((folder) => folder.trim().replace(/\\/g, '/'))
    .filter((folder) => folder.length > 0);
}

export function ProjectWizard({ assistant, github, onConnect, architecturesVersion, onManageArchitectures }: ProjectWizardProps) {
  const [projectName, setProjectName] = useState('');
  const [languageId, setLanguageId] = useState<LanguageId>('java');
  const [architectureId, setArchitectureId] = useState('layered');
  const [customFolders, setCustomFolders] = useState('Core, Features, Shared/Utils');
  const [includeModule, setIncludeModule] = useState(true);
  const [moduleName, setModuleName] = useState('Usuario');
  const [attributes, setAttributes] = useState('nombre:string, email:string, activo:bool');
  const [mode, setMode] = useState<DestinationMode>('github');
  const [useSubfolder, setUseSubfolder] = useState(false);
  const [repository, setRepository] = useState<RepositorySelection | null>(null);

  const isInline = architectureId === INLINE_ARCHITECTURE_ID;

  const inline = useMemo(() => {
    const folders = parseFolders(customFolders);
    const validation = new ValidationResult();
    const validator = new NameValidator();
    if (folders.length === 0) {
      validation.addError('customFolders', 'Escribe al menos una carpeta.');
    }
    folders.forEach((folder) => validation.merge(validator.validateFolderPath(folder, 'customFolders')));
    const definition: ArchitectureDefinition = {
      id: INLINE_ARCHITECTURE_ID,
      name: 'Personalizada',
      description: 'Carpetas definidas por el usuario.',
      layers: folders.map((path) => ({ path, roles: [] })),
      moduleComponents: [],
    };
    return { definition, validation };
  }, [customFolders]);

  const generator = useMemo(() => {
    if (!isInline || !inline.validation.isValid()) {
      return assistant.projectGenerator;
    }
    const registry = ArchitectureRegistry.createDefault();
    try {
      registry.registerDefinition(inline.definition);
    } catch {
      return assistant.projectGenerator;
    }
    return new ProjectGenerator(assistant.languages, registry, assistant.componentGenerator);
  }, [assistant, isInline, inline]);

  const architecture = isInline ? null : assistant.architectures.find(architectureId);
  const moduleSupported = !isInline && (architecture?.getModuleComponents().length ?? 0) > 0;
  const moduleEnabled = includeModule && moduleSupported;
  const effectiveName = projectName.trim() || 'MiProyecto';
  const rootFolder = mode === 'github' && useSubfolder ? effectiveName : '';

  const outcome = useMemo((): { result: ProjectGenerationResult | null; validation: ValidationResult } => {
    void architecturesVersion;
    const config = {
      projectName: effectiveName,
      languageId,
      architectureId,
      rootFolder,
      initialModule: moduleEnabled ? { name: moduleName, attributes } : undefined,
    };
    const validation = new ValidationResult();
    validation.merge(new NameValidator().validateProjectName(projectName));
    if (isInline) {
      validation.merge(inline.validation);
    }
    try {
      const result = validation.isValid() ? generator.generate(config) : null;
      return { result, validation };
    } catch (error) {
      if (error instanceof ValidationError) {
        const merged = generator.validate(config);
        return { result: null, validation: validation.merge(merged.isValid() ? new ValidationResult().addError('general', error.message) : merged) };
      }
      return { result: null, validation: validation.addError('general', error instanceof Error ? error.message : 'Error inesperado.') };
    }
  }, [generator, effectiveName, projectName, languageId, architectureId, rootFolder, moduleEnabled, moduleName, attributes, isInline, inline, architecturesVersion]);

  const { result, validation } = outcome;
  const touchedName = projectName.length > 0;
  const nameError = touchedName ? validation.messageFor('projectName') : undefined;
  const moduleErrors = validation.getIssues().filter((issue) => ['baseName', 'attributes', 'componentIds'].includes(issue.field));
  const otherErrors = validation.getIssues().filter((issue) => ['general', 'rootFolder', 'architectureId'].includes(issue.field));

  const description = useMemo(
    () => (result ? new ChangeDescriber().describeProject(result.layout, result.files, result.components) : null),
    [result],
  );
  const suggestedBranch = new BranchNameBuilder().forProject(effectiveName, architectureId, languageId, moduleEnabled ? moduleName : undefined);
  const blockedReason = !touchedName
    ? 'Escribe el nombre del proyecto para continuar.'
    : !validation.isValid()
      ? 'Corrige los datos marcados en rojo para continuar.'
      : null;

  return (
    <div className="workspace">
      <div className="form-column">
        <section className="card">
          <header className="card-header">
            <span className="step-badge">1</span>
            <div>
              <h3>Proyecto</h3>
              <p className="muted">Nombre y lenguaje del proyecto que vas a crear.</p>
            </div>
          </header>
          <label className="field">
            <span>Nombre del proyecto</span>
            <input
              value={projectName}
              placeholder="TiendaOnline"
              spellCheck={false}
              onChange={(event) => setProjectName(event.target.value)}
              aria-invalid={nameError ? true : undefined}
            />
            {nameError && <small className="field-error">{nameError}</small>}
          </label>
          <div className="field">
            <span>Lenguaje</span>
            <LanguageCards languages={assistant.languages.list()} value={languageId} onChange={setLanguageId} />
          </div>
        </section>

        <section className="card">
          <header className="card-header">
            <span className="step-badge">2</span>
            <div>
              <h3>Arquitectura y módulo inicial</h3>
              <p className="muted">
                La arquitectura define las carpetas. ¿Necesitas otra?{' '}
                <button type="button" className="link-button" onClick={onManageArchitectures}>
                  Crea o importa una
                </button>
                .
              </p>
            </div>
          </header>
          <ArchitectureCards
            architectures={assistant.architectures.list()}
            value={architectureId}
            onChange={setArchitectureId}
            inlineId={INLINE_ARCHITECTURE_ID}
          />
          {isInline && (
            <label className="field">
              <span>Carpetas (separadas por comas; usa / para subcarpetas)</span>
              <textarea rows={2} value={customFolders} spellCheck={false} onChange={(event) => setCustomFolders(event.target.value)} />
              {!inline.validation.isValid() && <small className="field-error">{inline.validation.getMessages()[0]}</small>}
            </label>
          )}

          <div className={`module-box${moduleSupported ? '' : ' is-disabled'}`}>
            <label className="check">
              <input
                type="checkbox"
                checked={moduleEnabled}
                disabled={!moduleSupported}
                onChange={(event) => setIncludeModule(event.target.checked)}
              />
              <span>
                <strong>Generar un módulo funcional inicial</strong>
                <br />
                <small className="muted">
                  {moduleSupported
                    ? `Crea ${architecture
                        ?.getModuleComponents()
                        .map((id) => assistant.components.get(id).getLabel().toLowerCase())
                        .join(', ')} conectados entre sí.`
                    : 'Las carpetas personalizadas rápidas no tienen capas con rol. Define una arquitectura con roles para generar módulos.'}
                </small>
              </span>
            </label>
            {moduleEnabled && (
              <div className="grid-2">
                <label className="field">
                  <span>Nombre del módulo</span>
                  <input value={moduleName} spellCheck={false} onChange={(event) => setModuleName(event.target.value)} placeholder="Usuario" />
                </label>
                <label className="field">
                  <span>Atributos (nombre:tipo)</span>
                  <input value={attributes} spellCheck={false} onChange={(event) => setAttributes(event.target.value)} />
                </label>
              </div>
            )}
            {moduleEnabled && moduleErrors.length > 0 && (
              <ul className="field-errors">
                {moduleErrors.map((issue) => (
                  <li key={issue.message}>{issue.message}</li>
                ))}
              </ul>
            )}
            {moduleEnabled && <small className="muted">Tipos: string, int, float, bool, date. El atributo id se agrega solo.</small>}
          </div>
          {otherErrors.length > 0 && (
            <ul className="field-errors">
              {otherErrors.map((issue) => (
                <li key={issue.message}>{issue.message}</li>
              ))}
            </ul>
          )}
        </section>

        <DestinationPanel
          github={github}
          onConnect={onConnect}
          mode={mode}
          onModeChange={setMode}
          files={result?.files ?? []}
          description={description}
          suggestedBranch={suggestedBranch}
          zipRoot={effectiveName}
          zipName={effectiveName}
          blockedReason={blockedReason}
          repository={repository}
          onRepositoryChange={setRepository}
          githubOptions={
            <label className="check">
              <input type="checkbox" checked={useSubfolder} onChange={(event) => setUseSubfolder(event.target.checked)} />
              <span>
                Crear todo dentro de la carpeta <code>{effectiveName}/</code> (si no, se crea en la raíz del repositorio)
              </span>
            </label>
          }
        />
      </div>

      <PreviewPanel
        files={result?.files ?? []}
        rootLabel={mode === 'github' ? repository?.repository.name ?? 'repositorio' : effectiveName}
        emptyMessage={touchedName ? 'Corrige los datos para ver la estructura.' : 'Escribe el nombre del proyecto para ver la estructura que se va a crear.'}
        highlightPaths={result?.components.map((component) => (rootFolder ? `${rootFolder}/${component.path}` : component.path))}
      />
    </div>
  );
}
