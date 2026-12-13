import { useCallback, useEffect, useMemo, useState } from 'react';
import { GitHubClient, type GitHubRepository, type GitHubUser } from '../infrastructure/github/GitHubClient';
import { TokenStore } from '../infrastructure/storage/TokenStore';

export type ConnectionStatus = 'disconnected' | 'checking' | 'connected';

export interface GitHubConnection {
  status: ConnectionStatus;
  user: GitHubUser | null;
  client: GitHubClient | null;
  remembered: boolean;
  repositories: GitHubRepository[];
  repositoriesLoading: boolean;
  repositoriesError: string | null;
  connect: (token: string, remember: boolean) => Promise<void>;
  disconnect: () => void;
  loadRepositories: (force?: boolean) => Promise<void>;
}

export function useGitHub(): GitHubConnection {
  const store = useMemo(() => TokenStore.fromBrowser(), []);
  const [token, setToken] = useState<string | null>(() => store.load());
  const [user, setUser] = useState<GitHubUser | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>(() => (store.load() ? 'checking' : 'disconnected'));
  const [remembered, setRemembered] = useState(() => store.isRemembered());
  const [repositories, setRepositories] = useState<GitHubRepository[]>([]);
  const [repositoriesLoading, setRepositoriesLoading] = useState(false);
  const [repositoriesError, setRepositoriesError] = useState<string | null>(null);

  const client = useMemo(() => (token && user ? new GitHubClient(token) : null), [token, user]);

  useEffect(() => {
    if (!token || user) {
      return;
    }
    let cancelled = false;
    new GitHubClient(token)
      .getAuthenticatedUser()
      .then((authenticated) => {
        if (!cancelled) {
          setUser(authenticated);
          setStatus('connected');
        }
      })
      .catch(() => {
        if (!cancelled) {
          store.clear();
          setToken(null);
          setStatus('disconnected');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, user, store]);

  const connect = useCallback(
    async (newToken: string, remember: boolean) => {
      const authenticated = await new GitHubClient(newToken).getAuthenticatedUser();
      store.save(newToken, remember);
      setRepositories([]);
      setUser(authenticated);
      setToken(newToken.trim());
      setRemembered(remember);
      setStatus('connected');
    },
    [store],
  );

  const disconnect = useCallback(() => {
    store.clear();
    setToken(null);
    setUser(null);
    setRepositories([]);
    setRemembered(false);
    setStatus('disconnected');
  }, [store]);

  const loadRepositories = useCallback(
    async (force = false) => {
      if (!client || (repositories.length > 0 && !force)) {
        return;
      }
      setRepositoriesLoading(true);
      setRepositoriesError(null);
      try {
        setRepositories(await client.listRepositories());
      } catch (error) {
        setRepositoriesError(error instanceof Error ? error.message : 'No se pudieron cargar los repositorios.');
      } finally {
        setRepositoriesLoading(false);
      }
    },
    [client, repositories.length],
  );

  return {
    status,
    user,
    client,
    remembered,
    repositories,
    repositoriesLoading,
    repositoriesError,
    connect,
    disconnect,
    loadRepositories,
  };
}
