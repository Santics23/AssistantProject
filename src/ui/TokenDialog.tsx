import { useState, type FormEvent } from 'react';
import { GitHubClient } from '../infrastructure/github/GitHubClient';
import type { GitHubConnection } from './useGitHub';

interface TokenDialogProps {
  github: GitHubConnection;
  onClose: () => void;
}

const FINE_GRAINED_URL = 'https://github.com/settings/personal-access-tokens/new';
const CLASSIC_URL = 'https://github.com/settings/tokens/new?scopes=repo&description=Assistant%20Project';

export function TokenDialog({ github, onClose }: TokenDialogProps) {
  const [token, setToken] = useState('');
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!GitHubClient.isValidTokenFormat(token)) {
      setError('El texto no parece un token de GitHub. Debe empezar por "github_pat_" o "ghp_".');
      return;
    }
    setLoading(true);
    try {
      await github.connect(token, remember);
      onClose();
    } catch (connectError) {
      setError(connectError instanceof Error ? connectError.message : 'No se pudo validar el token.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="token-title" onMouseDown={onClose}>
      <form className="dialog" onMouseDown={(event) => event.stopPropagation()} onSubmit={submit}>
        <header className="dialog-header">
          <h2 id="token-title">{github.user ? 'Cambiar token de GitHub' : 'Conectar con GitHub'}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </header>
        <p className="muted">
          Cada persona usa su propio token. Se guarda solo en este navegador y se envía únicamente a <code>api.github.com</code>.
        </p>
        <ol className="steps-list">
          <li>
            Crea un token <a href={FINE_GRAINED_URL} target="_blank" rel="noreferrer">fine-grained</a> con acceso al repositorio y
            permisos <strong>Contents</strong> y <strong>Pull requests</strong> en <em>Read and write</em>.
          </li>
          <li>
            O usa un <a href={CLASSIC_URL} target="_blank" rel="noreferrer">token clásico</a> con el permiso <code>repo</code>.
          </li>
          <li>Pégalo aquí abajo.</li>
        </ol>
        <label className="field">
          <span>Token personal</span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="github_pat_…"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            autoFocus
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
          <span>Recordar en este navegador (si no, se borra al cerrar la pestaña)</span>
        </label>
        {error && <p className="alert alert-error">{error}</p>}
        <footer className="dialog-footer">
          {github.user && (
            <button
              type="button"
              className="button button-ghost danger"
              onClick={() => {
                github.disconnect();
                onClose();
              }}
            >
              Desconectar
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="button button-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="button button-primary" disabled={loading || token.trim().length === 0}>
            {loading ? 'Validando…' : 'Conectar'}
          </button>
        </footer>
      </form>
    </div>
  );
}
