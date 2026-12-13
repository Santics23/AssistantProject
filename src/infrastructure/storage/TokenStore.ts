export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const TOKEN_KEY = 'assistant-project.github-token';

export class TokenStore {
  private readonly sessionStorage: KeyValueStorage;
  private readonly persistentStorage: KeyValueStorage;

  constructor(sessionStorage: KeyValueStorage, persistentStorage: KeyValueStorage) {
    this.sessionStorage = sessionStorage;
    this.persistentStorage = persistentStorage;
  }

  static fromBrowser(): TokenStore {
    return new TokenStore(window.sessionStorage, window.localStorage);
  }

  save(token: string, remember: boolean): void {
    this.clear();
    (remember ? this.persistentStorage : this.sessionStorage).setItem(TOKEN_KEY, token.trim());
  }

  load(): string | null {
    return this.sessionStorage.getItem(TOKEN_KEY) ?? this.persistentStorage.getItem(TOKEN_KEY);
  }

  isRemembered(): boolean {
    return this.persistentStorage.getItem(TOKEN_KEY) !== null;
  }

  clear(): void {
    this.sessionStorage.removeItem(TOKEN_KEY);
    this.persistentStorage.removeItem(TOKEN_KEY);
  }
}
