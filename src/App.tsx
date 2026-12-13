import { useMemo, useState } from 'react';
import { AssistantProject } from './core/AssistantProject';
import { CustomArchitectureStore } from './infrastructure/storage/CustomArchitectureStore';
import { ArchitectureManager } from './ui/ArchitectureManager';
import { ComponentWizard } from './ui/ComponentWizard';
import { ProjectWizard } from './ui/ProjectWizard';
import { TokenDialog } from './ui/TokenDialog';
import { useGitHub } from './ui/useGitHub';

type Tab = 'project' | 'components' | 'architectures';

const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: 'project', label: 'Nueva estructura', hint: 'Carpetas, archivos base y un módulo inicial' },
  { id: 'components', label: 'Generar componentes', hint: 'Repositorios, servicios, controladores y más' },
  { id: 'architectures', label: 'Arquitecturas', hint: 'Crea, importa y exporta estructuras' },
];

function createAssistant(): { assistant: AssistantProject; store: CustomArchitectureStore } {
  const assistant = new AssistantProject();
  const store = new CustomArchitectureStore(window.localStorage);
  store.restoreInto(assistant.architectures);
  return { assistant, store };
}

export default function App() {
  const { assistant, store } = useMemo(createAssistant, []);
  const github = useGitHub();
  const [tab, setTab] = useState<Tab>('project');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [architecturesVersion, setArchitecturesVersion] = useState(0);
  const openDialog = () => setDialogOpen(true);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <div>
            <strong>Assistant Project</strong>
            <small>Generador de estructuras y componentes</small>
          </div>
        </div>
        <nav className="tabs" role="tablist" aria-label="Secciones">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`tab${tab === item.id ? ' is-active' : ''}`}
              onClick={() => setTab(item.id)}
              title={item.hint}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="account">
          {github.status === 'checking' && <span className="muted">Verificando token…</span>}
          {github.status === 'disconnected' && (
            <button type="button" className="button button-dark" onClick={openDialog}>
              <GitHubIcon />
              Conectar GitHub
            </button>
          )}
          {github.status === 'connected' && github.user && (
            <button type="button" className="account-chip" onClick={openDialog} title="Cambiar token o desconectar">
              <img src={github.user.avatarUrl} alt="" width={26} height={26} />
              <span>
                <strong>{github.user.login}</strong>
                <small>{github.remembered ? 'Token recordado' : 'Token de esta sesión'}</small>
              </span>
            </button>
          )}
        </div>
      </header>

      <main className="main">
        <div className="page-intro">
          <h1>{TABS.find((item) => item.id === tab)?.label}</h1>
          <p>{TABS.find((item) => item.id === tab)?.hint}. Todo se valida antes de crear algo y nada se escribe a medias.</p>
        </div>
        {tab === 'project' && (
          <ProjectWizard
            assistant={assistant}
            github={github}
            onConnect={openDialog}
            architecturesVersion={architecturesVersion}
            onManageArchitectures={() => setTab('architectures')}
          />
        )}
        {tab === 'components' && (
          <ComponentWizard assistant={assistant} github={github} onConnect={openDialog} architecturesVersion={architecturesVersion} />
        )}
        {tab === 'architectures' && (
          <ArchitectureManager assistant={assistant} store={store} onChanged={() => setArchitecturesVersion((value) => value + 1)} />
        )}
      </main>

      <footer className="footer">
        Assistant Project · Proyecto de software · Corporación Universitaria Iberoamericana · 2026
      </footer>

      {dialogOpen && <TokenDialog github={github} onClose={() => setDialogOpen(false)} />}
    </div>
  );
}

function GitHubIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.65-.89-3.65-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}
