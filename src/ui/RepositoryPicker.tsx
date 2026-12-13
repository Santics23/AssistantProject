import { useEffect, useMemo, useState } from 'react';
import type { GitHubRepository } from '../infrastructure/github/GitHubClient';
import type { GitHubConnection } from './useGitHub';

export interface RepositorySelection {
  repository: GitHubRepository;
  branch: string;
}

interface RepositoryPickerProps {
  github: GitHubConnection;
  value: RepositorySelection | null;
  onChange: (selection: RepositorySelection | null) => void;
  branchLabel?: string;
}

export function RepositoryPicker({ github, value, onChange, branchLabel = 'Rama base' }: RepositoryPickerProps) {
  const [filter, setFilter] = useState('');
  const [branches, setBranches] = useState<string[]>([]);
  const [branchesError, setBranchesError] = useState<string | null>(null);
  const { loadRepositories, client } = github;

  useEffect(() => {
    void loadRepositories();
  }, [loadRepositories]);

  const repositoryName = value?.repository.fullName;
  useEffect(() => {
    if (!client || !value) {
      setBranches([]);
      return;
    }
    let cancelled = false;
    setBranchesError(null);
    client
      .listBranches(value.repository.owner, value.repository.name)
      .then((names) => {
        if (!cancelled) {
          setBranches(names);
        }
      })
      .catch((error: Error) => {
        if (!cancelled) {
          setBranchesError(error.message);
          setBranches([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [client, repositoryName]);

  const filtered = useMemo(() => {
    const term = filter.trim().toLowerCase();
    return github.repositories.filter((repository) => repository.fullName.toLowerCase().includes(term));
  }, [github.repositories, filter]);

  return (
    <div className="repo-picker">
      <div className="field">
        <span>Repositorio</span>
        <div className="repo-search">
          <input
            type="search"
            placeholder={github.repositoriesLoading ? 'Cargando repositorios…' : `Buscar entre ${github.repositories.length} repositorios`}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          <button type="button" className="button button-ghost small" onClick={() => void loadRepositories(true)}>
            Recargar
          </button>
        </div>
        <select
          size={Math.min(6, Math.max(3, filtered.length))}
          value={value?.repository.fullName ?? ''}
          onChange={(event) => {
            const repository = github.repositories.find((item) => item.fullName === event.target.value);
            onChange(repository ? { repository, branch: repository.defaultBranch } : null);
          }}
        >
          {filtered.map((repository) => (
            <option key={repository.fullName} value={repository.fullName}>
              {repository.isPrivate ? '🔒 ' : ''}
              {repository.fullName}
            </option>
          ))}
        </select>
        {github.repositoriesError && <small className="field-error">{github.repositoriesError}</small>}
        {!github.repositoriesLoading && github.repositories.length === 0 && !github.repositoriesError && (
          <small className="muted">No hay repositorios con permiso de escritura para este token.</small>
        )}
      </div>
      {value && (
        <label className="field">
          <span>{branchLabel}</span>
          <select value={value.branch} onChange={(event) => onChange({ ...value, branch: event.target.value })}>
            {(branches.length > 0 ? branches : [value.branch]).map((branch) => (
              <option key={branch} value={branch}>
                {branch}
                {branch === value.repository.defaultBranch ? ' (predeterminada)' : ''}
              </option>
            ))}
          </select>
          {branchesError && <small className="field-error">{branchesError}</small>}
        </label>
      )}
    </div>
  );
}
