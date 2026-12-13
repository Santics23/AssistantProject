import { useEffect, useState, type ReactNode } from 'react';
import { ConflictError, ValidationError } from '../core/errors/AssistantError';
import type { GeneratedFile } from '../core/domain/ProjectNode';
import { BranchNameBuilder } from '../infrastructure/github/BranchNameBuilder';
import type { ChangeDescription } from '../infrastructure/github/ChangeDescriber';
import { GitHubPublisher, type PublishResult, type PublishStep } from '../infrastructure/github/GitHubPublisher';
import { ZipExporter } from '../infrastructure/export/ZipExporter';
import { NameValidator } from '../core/validation/NameValidator';
import { RepositoryPicker, type RepositorySelection } from './RepositoryPicker';
import type { GitHubConnection } from './useGitHub';

export type DestinationMode = 'github' | 'zip';

interface DestinationPanelProps {
  github: GitHubConnection;
  onConnect: () => void;
  mode: DestinationMode;
  onModeChange: (mode: DestinationMode) => void;
  files: GeneratedFile[];
  description: ChangeDescription | null;
  suggestedBranch: string;
  zipRoot: string;
  zipName: string;
  blockedReason: string | null;
  repository: RepositorySelection | null;
  onRepositoryChange?: (selection: RepositorySelection | null) => void;
  githubOptions?: ReactNode;
}

const STEPS: { id: PublishStep; label: string }[] = [
  { id: 'validating', label: 'Validando la rama nueva' },
  { id: 'checking', label: 'Revisando que no existan archivos repetidos' },
  { id: 'committing', label: 'Creando un único commit con todos los archivos' },
  { id: 'branching', label: 'Creando la rama' },
  { id: 'pullRequest', label: 'Abriendo el Pull Request' },
];

interface PublishError {
  message: string;
  details: string[];
}

export function DestinationPanel(props: DestinationPanelProps) {
  const { github, mode, files, description, suggestedBranch, repository } = props;
  const [branchName, setBranchName] = useState(suggestedBranch);
  const [branchEdited, setBranchEdited] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [step, setStep] = useState<PublishStep | null>(null);
  const [result, setResult] = useState<PublishResult | null>(null);
  const [error, setError] = useState<PublishError | null>(null);
  const [zipDone, setZipDone] = useState(false);

  useEffect(() => {
    if (!branchEdited) {
      setBranchName(suggestedBranch);
    }
  }, [suggestedBranch, branchEdited]);

  useEffect(() => {
    setResult(null);
    setError(null);
    setZipDone(false);
  }, [files]);

  const branchValidation = new NameValidator().validateBranchName(branchName);
  const busy = step !== null && step !== 'done';

  const publish = async () => {
    if (!github.client || !repository || !description) {
      return;
    }
    setError(null);
    setResult(null);
    const { owner, name } = repository.repository;
    try {
      setStep('validating');
      const finalBranch = branchEdited
        ? branchName.trim()
        : await new BranchNameBuilder().ensureUnique(branchName.trim(), (candidate) =>
            github.client!.branchExists(owner, name, candidate),
          );
      if (!branchEdited) {
        setBranchName(finalBranch);
      }
      const publishResult = await new GitHubPublisher(github.client).publish(
        {
          owner,
          repo: name,
          baseBranch: repository.branch,
          branchName: finalBranch,
          files,
          commitMessage: description.commitMessage,
          pullRequestTitle: description.pullRequestTitle,
          pullRequestBody: description.pullRequestBody,
        },
        setStep,
      );
      setResult(publishResult);
      setStep('done');
    } catch (publishError) {
      setStep(null);
      if (publishError instanceof ConflictError) {
        setError({ message: publishError.message, details: publishError.paths });
      } else if (publishError instanceof ValidationError) {
        setError({ message: publishError.message, details: publishError.issues.length > 1 ? publishError.issues : [] });
      } else {
        setError({ message: publishError instanceof Error ? publishError.message : 'Ocurrió un error inesperado.', details: [] });
      }
    }
  };

  const downloadZip = async () => {
    await new ZipExporter().download(files, props.zipRoot, props.zipName);
    setZipDone(true);
  };

  const stepIndex = STEPS.findIndex((item) => item.id === step);

  return (
    <section className="card destination">
      <header className="card-header">
        <span className="step-badge">3</span>
        <div>
          <h3>Destino</h3>
          <p className="muted">Elige dónde crear los archivos.</p>
        </div>
      </header>

      <div className="segmented" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'github'}
          className={mode === 'github' ? 'is-active' : ''}
          onClick={() => props.onModeChange('github')}
        >
          Rama nueva en GitHub
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'zip'}
          className={mode === 'zip' ? 'is-active' : ''}
          onClick={() => props.onModeChange('zip')}
        >
          Descargar .zip
        </button>
      </div>

      {mode === 'github' && github.status !== 'connected' && (
        <div className="connect-callout">
          <p>Conecta tu cuenta de GitHub con tu propio token para elegir un repositorio.</p>
          <button type="button" className="button button-primary" onClick={props.onConnect}>
            Conectar con GitHub
          </button>
        </div>
      )}

      {mode === 'github' && github.status === 'connected' && (
        <div className="stack">
          {props.onRepositoryChange ? (
            <RepositoryPicker github={github} value={repository} onChange={props.onRepositoryChange} />
          ) : (
            repository && (
              <div className="fixed-repo">
                <span className="eyebrow">Repositorio detectado</span>
                <strong>{repository.repository.fullName}</strong>
                <span className="muted">a partir de la rama {repository.branch}</span>
              </div>
            )
          )}
          {props.githubOptions}
          <label className="field">
            <span>Nombre de la rama nueva</span>
            <input
              value={branchName}
              spellCheck={false}
              onChange={(event) => {
                setBranchName(event.target.value);
                setBranchEdited(true);
              }}
            />
            {!branchValidation.isValid() ? (
              <small className="field-error">{branchValidation.getMessages()[0]}</small>
            ) : (
              <small className="muted">
                Se crea a partir de <code>{repository?.branch ?? 'la rama base'}</code> y se abre un Pull Request hacia ella.
              </small>
            )}
          </label>
          {description && (
            <div className="pr-preview">
              <button type="button" className="link-button" onClick={() => setShowDetails(!showDetails)}>
                {showDetails ? 'Ocultar' : 'Ver'} el commit y el Pull Request que se van a crear
              </button>
              {showDetails && (
                <div className="pr-details">
                  <span className="eyebrow">Commit</span>
                  <code className="block">{description.commitMessage}</code>
                  <span className="eyebrow">Título del Pull Request</span>
                  <code className="block">{description.pullRequestTitle}</code>
                  <span className="eyebrow">Descripción</span>
                  <pre className="block">{description.pullRequestBody}</pre>
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            className="button button-primary button-large"
            disabled={busy || !repository || props.blockedReason !== null || !branchValidation.isValid() || files.length === 0}
            onClick={() => void publish()}
          >
            {busy ? 'Publicando…' : `Crear rama y Pull Request (${files.length} archivos)`}
          </button>
          {props.blockedReason && <small className="muted">{props.blockedReason}</small>}
        </div>
      )}

      {mode === 'zip' && (
        <div className="stack">
          <p className="muted">
            Se descarga <code>{props.zipName}.zip</code> con la carpeta <code>{props.zipRoot || '(raíz)'}/</code> y todo su contenido.
          </p>
          <button
            type="button"
            className="button button-primary button-large"
            disabled={props.blockedReason !== null || files.length === 0}
            onClick={() => void downloadZip()}
          >
            Descargar .zip ({files.length} archivos)
          </button>
          {props.blockedReason && <small className="muted">{props.blockedReason}</small>}
          {zipDone && <p className="alert alert-success">Descarga lista. Descomprime el archivo donde quieras trabajar.</p>}
        </div>
      )}

      {step && step !== 'done' && (
        <ol className="progress">
          {STEPS.map((item, index) => (
            <li key={item.id} className={index < stepIndex ? 'is-done' : index === stepIndex ? 'is-current' : ''}>
              {item.label}
            </li>
          ))}
        </ol>
      )}

      {error && (
        <div className="alert alert-error">
          <strong>{error.message}</strong>
          {error.details.length > 0 && (
            <ul>
              {error.details.slice(0, 12).map((detail) => (
                <li key={detail}>
                  <code>{detail}</code>
                </li>
              ))}
              {error.details.length > 12 && <li>y {error.details.length - 12} más…</li>}
            </ul>
          )}
        </div>
      )}

      {result && (
        <div className="alert alert-success result">
          <strong>Pull Request #{result.pullRequestNumber} creado</strong>
          <p>
            Se agregaron {result.filesCreated.length} archivos en la rama <code>{result.branchName}</code> con un solo commit.
            {result.skippedOptional.length > 0 && ` Se omitieron ${result.skippedOptional.length} archivos auxiliares que ya existían.`}
          </p>
          <div className="result-actions">
            <a className="button button-primary" href={result.pullRequestUrl} target="_blank" rel="noreferrer">
              Abrir Pull Request
            </a>
            <a className="button button-ghost" href={result.commitUrl} target="_blank" rel="noreferrer">
              Ver commit
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
