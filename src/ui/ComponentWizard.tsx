import { useEffect, useMemo, useState } from 'react';
import type { AssistantProject } from '../core/AssistantProject';
import { CustomArchitecture } from '../core/architectures/CustomArchitecture';
import type { ArchitectureStrategy } from '../core/architectures/ArchitectureStrategy';
import type { ComponentId } from '../core/domain/ArchitectureDefinition';
import { LAYER_ROLE_LABELS } from '../core/domain/ClassSpec';
import type { GeneratedFile } from '../core/domain/ProjectNode';
import type { LanguageId } from '../core/languages/LanguageTemplate';
import type { GeneratedComponent } from '../core/services/ComponentGenerator';
import type { ProjectLayout } from '../core/services/ProjectLayout';
import { NameValidator } from '../core/validation/NameValidator';
import { ValidationResult } from '../core/validation/ValidationResult';
import { BranchNameBuilder } from '../infrastructure/github/BranchNameBuilder';
import { ChangeDescriber } from '../infrastructure/github/ChangeDescriber';
import { RepositoryInspector, type DetectedProject } from '../infrastructure/github/RepositoryInspector';
import { DestinationPanel, type DestinationMode } from './DestinationPanel';
import { ArchitectureCards, LanguageCards } from './Pickers';
import { PreviewPanel } from './PreviewPanel';
import { RepositoryPicker, type RepositorySelection } from './RepositoryPicker';
import type { GitHubConnection } from './useGitHub';

interface ComponentWizardProps {
  assistant: AssistantProject;
  github: GitHubConnection;
  onConnect: () => void;
  architecturesVersion: number;
}

type Source = 'repository' | 'manual';

interface Detection {
  loading: boolean;
  projects: DetectedProject[];
  selected: number;
  error: string | null;
}

export function ComponentWizard({ assistant, github, onConnect, architecturesVersion }: ComponentWizardProps) {
  const [source, setSource] = useState<Source>('repository');
  const [repository, setRepository] = useState<RepositorySelection | null>(null);
  const [detection, setDetection] = useState<Detection>({ loading: false, projects: [], selected: 0, error: null });
  const [projectName, setProjectName] = useState('MiProyecto');
  const [languageId, setLanguageId] = useState<LanguageId>('java');
  const [architectureId, setArchitectureId] = useState('layered');
  const [baseName, setBaseName] = useState('Producto');
  const [attributes, setAttributes] = useState('nombre:string, precio:float, stock:int');
  const [selectedIds, setSelectedIds] = useState<ComponentId[]>(['repository', 'service']);
  const [manualMode, setManualMode] = useState<DestinationMode>('zip');
  const [manualRepository, setManualRepository] = useState<RepositorySelection | null>(null);
  const [manualRootFolder, setManualRootFolder] = useState('');

  const repositoryKey = repository ? `${repository.repository.fullName}@${repository.branch}` : '';
  useEffect(() => {
    if (source !== 'repository' || !github.client || !repository) {
      setDetection({ loading: false, projects: [], selected: 0, error: null });
      return;
    }
    let cancelled = false;
    setDetection({ loading: true, projects: [], selected: 0, error: null });
    new RepositoryInspector(github.client)
      .detectProjects(repository.repository.owner, repository.repository.name, repository.branch)
      .then((projects) => {
        if (!cancelled) {
          setDetection({ loading: false, projects, selected: 0, error: null });
        }
      })
      .catch((error: Error) => {
        if (!cancelled) {
          setDetection({ loading: false, projects: [], selected: 0, error: error.message });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [source, github.client, repositoryKey]);

  const detected = source === 'repository' ? detection.projects[detection.selected] : undefined;

  const context = useMemo((): { layout: ProjectLayout; rootFolder: string } | null => {
    void architecturesVersion;
    if (source === 'repository') {
      if (!detected) {
        return null;
      }
      const definition = detected.manifest.architecture;
      const registered = assistant.architectures.find(definition.id);
      const architecture: ArchitectureStrategy =
        registered && registered.isBuiltIn() ? registered : new CustomArchitecture(definition);
      return {
        layout: assistant.createLayout(detected.manifest.projectName, detected.manifest.language, architecture),
        rootFolder: detected.rootFolder,
      };
    }
    const architecture = assistant.architectures.find(architectureId);
    if (!architecture) {
      return null;
    }
    return {
      layout: assistant.createLayout(projectName.trim() || 'MiProyecto', languageId, architecture),
      rootFolder: manualRootFolder.trim(),
    };
  }, [source, detected, assistant, architectureId, projectName, languageId, manualRootFolder, architecturesVersion]);

  const availability = useMemo(
    () =>
      assistant.components.list().map((type) => ({
        type,
        missing: context ? type.getMissingRoles(context.layout) : [],
      })),
    [assistant, context],
  );

  const activeIds = useMemo(
    () => selectedIds.filter((id) => availability.some((item) => item.type.getId() === id && item.missing.length === 0)),
    [selectedIds, availability],
  );

  const outcome = useMemo((): { components: GeneratedComponent[]; files: GeneratedFile[]; validation: ValidationResult } => {
    const validation = new ValidationResult();
    if (!context) {
      return { components: [], files: [], validation };
    }
    if (source === 'manual') {
      validation.merge(new NameValidator().validateProjectName(projectName));
      if (manualRootFolder.trim()) {
        validation.merge(new NameValidator().validateFolderPath(manualRootFolder.trim(), 'rootFolder'));
      }
    }
    const request = { baseName, attributes, componentIds: activeIds };
    validation.merge(assistant.componentGenerator.validate(request, context.layout));
    if (!validation.isValid()) {
      return { components: [], files: [], validation };
    }
    const components = assistant.componentGenerator.generate(request, context.layout);
    const files = assistant.componentGenerator.toFiles(components, context.layout, context.rootFolder);
    return { components, files, validation };
  }, [context, source, projectName, manualRootFolder, baseName, attributes, activeIds, assistant]);

  const description = useMemo(() => {
    if (!context || outcome.components.length === 0) {
      return null;
    }
    const componentPaths = new Set(outcome.components.map((component) => component.path));
    const prefix = context.rootFolder ? `${context.rootFolder}/` : '';
    const extras = outcome.files.filter((file) => !componentPaths.has(file.path.slice(prefix.length)));
    return new ChangeDescriber().describeComponents(context.layout, outcome.components, extras);
  }, [context, outcome]);

  const toggle = (id: ComponentId) =>
    setSelectedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  const selectModule = () => {
    if (context) {
      setSelectedIds([...context.layout.getArchitecture().getModuleComponents(), 'test']);
    }
  };

  const destinationMode: DestinationMode = source === 'repository' ? 'github' : manualMode;
  const blockedReason = !context
    ? source === 'repository'
      ? 'Selecciona un repositorio que tenga un proyecto creado con Assistant Project.'
      : 'Selecciona una arquitectura.'
    : !outcome.validation.isValid()
      ? 'Corrige los datos marcados en rojo para continuar.'
      : null;
  const prefix = context?.rootFolder ? `${context.rootFolder}/` : '';

  return (
    <div className="workspace">
      <div className="form-column">
        <section className="card">
          <header className="card-header">
            <span className="step-badge">1</span>
            <div>
              <h3>Proyecto destino</h3>
              <p className="muted">De dónde se toman el lenguaje, la arquitectura y las rutas.</p>
            </div>
          </header>
          <div className="segmented" role="tablist">
            <button type="button" className={source === 'repository' ? 'is-active' : ''} onClick={() => setSource('repository')}>
              Detectar desde GitHub
            </button>
            <button type="button" className={source === 'manual' ? 'is-active' : ''} onClick={() => setSource('manual')}>
              Configurar manualmente
            </button>
          </div>

          {source === 'repository' && github.status !== 'connected' && (
            <div className="connect-callout">
              <p>Conecta GitHub con tu token para leer el archivo assistant.json del repositorio.</p>
              <button type="button" className="button button-primary" onClick={onConnect}>
                Conectar con GitHub
              </button>
            </div>
          )}

          {source === 'repository' && github.status === 'connected' && (
            <div className="stack">
              <RepositoryPicker github={github} value={repository} onChange={setRepository} branchLabel="Rama a revisar" />
              {detection.loading && <p className="muted">Buscando assistant.json en el repositorio…</p>}
              {detection.error && <p className="alert alert-error">{detection.error}</p>}
              {repository && !detection.loading && !detection.error && detection.projects.length === 0 && (
                <p className="alert alert-warning">
                  Este repositorio no tiene un <code>assistant.json</code>. Crea la estructura primero o usa la configuración manual.
                </p>
              )}
              {detection.projects.length > 1 && (
                <label className="field">
                  <span>Proyecto encontrado</span>
                  <select
                    value={detection.selected}
                    onChange={(event) => setDetection({ ...detection, selected: Number(event.target.value) })}
                  >
                    {detection.projects.map((project, index) => (
                      <option key={project.manifestPath} value={index}>
                        {project.manifest.projectName} ({project.manifestPath})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {detected && context && (
                <div className="detected">
                  <span className="eyebrow">Proyecto detectado</span>
                  <strong>{detected.manifest.projectName}</strong>
                  <span>
                    {context.layout.getLanguage().getName()} · {context.layout.getArchitecture().getName()}
                    {detected.rootFolder ? ` · carpeta ${detected.rootFolder}/` : ' · raíz del repositorio'}
                  </span>
                </div>
              )}
            </div>
          )}

          {source === 'manual' && (
            <div className="stack">
              <div className="grid-2">
                <label className="field">
                  <span>Nombre del proyecto</span>
                  <input value={projectName} spellCheck={false} onChange={(event) => setProjectName(event.target.value)} />
                  {outcome.validation.messageFor('projectName') && (
                    <small className="field-error">{outcome.validation.messageFor('projectName')}</small>
                  )}
                </label>
                <label className="field">
                  <span>Carpeta raíz (opcional)</span>
                  <input
                    value={manualRootFolder}
                    spellCheck={false}
                    placeholder="vacío = raíz"
                    onChange={(event) => setManualRootFolder(event.target.value)}
                  />
                  {outcome.validation.messageFor('rootFolder') && (
                    <small className="field-error">{outcome.validation.messageFor('rootFolder')}</small>
                  )}
                </label>
              </div>
              <div className="field">
                <span>Lenguaje</span>
                <LanguageCards languages={assistant.languages.list()} value={languageId} onChange={setLanguageId} />
              </div>
              <div className="field">
                <span>Arquitectura</span>
                <ArchitectureCards architectures={assistant.architectures.list()} value={architectureId} onChange={setArchitectureId} />
              </div>
            </div>
          )}
        </section>

        <section className="card">
          <header className="card-header">
            <span className="step-badge">2</span>
            <div>
              <h3>Componentes</h3>
              <p className="muted">Elige qué archivos crear. Cada uno queda en la carpeta que le corresponde.</p>
            </div>
          </header>
          <div className="grid-2">
            <label className="field">
              <span>Nombre base</span>
              <input value={baseName} spellCheck={false} onChange={(event) => setBaseName(event.target.value)} placeholder="Producto" />
              {outcome.validation.messageFor('baseName') && (
                <small className="field-error">{outcome.validation.messageFor('baseName')}</small>
              )}
            </label>
            <label className="field">
              <span>Atributos (para modelo y DTO)</span>
              <input value={attributes} spellCheck={false} onChange={(event) => setAttributes(event.target.value)} />
              {outcome.validation.messageFor('attributes') && (
                <small className="field-error">{outcome.validation.messageFor('attributes')}</small>
              )}
            </label>
          </div>
          <div className="component-header">
            <span className="field-label">Tipos de archivo</span>
            <button type="button" className="link-button" onClick={selectModule} disabled={!context}>
              Seleccionar módulo completo
            </button>
          </div>
          <div className="component-grid">
            {availability.map(({ type, missing }) => {
              const id = type.getId();
              const disabled = !context || missing.length > 0;
              const className = context ? type.getClassName(baseName.trim() ? baseName.trim().charAt(0).toUpperCase() + baseName.trim().slice(1) : 'X') : '';
              return (
                <label key={id} className={`component-option${disabled ? ' is-disabled' : ''}${activeIds.includes(id) ? ' is-selected' : ''}`}>
                  <input type="checkbox" checked={activeIds.includes(id)} disabled={disabled} onChange={() => toggle(id)} />
                  <span>
                    <strong>{type.getLabel()}</strong>
                    <small>
                      {missing.length > 0
                        ? `No disponible: falta la capa ${missing.map((role) => LAYER_ROLE_LABELS[role]).join(', ')}`
                        : id === 'test'
                          ? type.getDescription()
                          : className}
                    </small>
                  </span>
                </label>
              );
            })}
          </div>
          {outcome.validation.messageFor('componentIds') && (
            <small className="field-error">{outcome.validation.messageFor('componentIds')}</small>
          )}
        </section>

        <DestinationPanel
          github={github}
          onConnect={onConnect}
          mode={destinationMode}
          onModeChange={(mode) => (source === 'repository' ? mode === 'zip' && setSource('manual') : setManualMode(mode))}
          files={outcome.files}
          description={description}
          suggestedBranch={new BranchNameBuilder().forComponents(baseName, activeIds)}
          zipRoot={source === 'manual' ? projectName.trim() || 'MiProyecto' : ''}
          zipName={`${baseName.trim() || 'componentes'}-componentes`}
          blockedReason={blockedReason}
          repository={source === 'repository' ? repository : manualRepository}
          onRepositoryChange={source === 'repository' ? undefined : setManualRepository}
        />
      </div>

      <PreviewPanel
        files={outcome.files}
        rootLabel={source === 'repository' ? repository?.repository.name ?? 'repositorio' : projectName.trim() || 'MiProyecto'}
        emptyMessage={
          context ? 'Selecciona al menos un componente válido para ver el código.' : 'Elige el proyecto destino para ver dónde se crean los archivos.'
        }
        highlightPaths={outcome.components.map((component) => `${prefix}${component.path}`)}
      />
    </div>
  );
}
