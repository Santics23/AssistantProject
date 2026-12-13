import { useState, type ChangeEvent } from 'react';
import type { AssistantProject } from '../core/AssistantProject';
import { ArchitectureDefinitionValidator } from '../core/architectures/ArchitectureDefinitionValidator';
import type { ArchitectureStrategy } from '../core/architectures/ArchitectureStrategy';
import { COMPONENT_IDS, COMPONENT_ROLES, type ArchitectureDefinition, type ComponentId } from '../core/domain/ArchitectureDefinition';
import { LAYER_ROLE_LABELS, type LayerRole } from '../core/domain/ClassSpec';
import { NamingConvention } from '../core/domain/NamingConvention';
import { ValidationError } from '../core/errors/AssistantError';
import type { CustomArchitectureStore } from '../infrastructure/storage/CustomArchitectureStore';
import { INLINE_ARCHITECTURE_ID } from './ProjectWizard';

interface ArchitectureManagerProps {
  assistant: AssistantProject;
  store: CustomArchitectureStore;
  onChanged: () => void;
}

interface LayerDraft {
  path: string;
  roles: LayerRole[];
}

const ROLES = (Object.keys(LAYER_ROLE_LABELS) as LayerRole[]).filter((role) => role !== 'tests');

const EMPTY_LAYERS: LayerDraft[] = [
  { path: 'Domain', roles: ['models'] },
  { path: 'Application', roles: ['services'] },
  { path: 'Infrastructure', roles: ['repositories'] },
  { path: 'Presentation', roles: ['controllers'] },
];

function downloadJson(definition: ArchitectureDefinition) {
  const blob = new Blob([`${JSON.stringify(definition, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${definition.id}.architecture.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export function ArchitectureManager({ assistant, store, onChanged }: ArchitectureManagerProps) {
  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [idEdited, setIdEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [layers, setLayers] = useState<LayerDraft[]>(EMPTY_LAYERS);
  const [moduleComponents, setModuleComponents] = useState<ComponentId[]>(['model', 'repository', 'service', 'controller']);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const [importErrors, setImportErrors] = useState<string[]>([]);

  const effectiveId = idEdited ? id : NamingConvention.toKebabCase(name);
  const presentRoles = new Set(layers.flatMap((layer) => layer.roles));

  const definition: ArchitectureDefinition = {
    id: effectiveId,
    name: name.trim(),
    description: description.trim() || 'Arquitectura personalizada.',
    layers: layers.map((layer) => ({ path: layer.path.trim(), roles: layer.roles })),
    moduleComponents: moduleComponents.filter((component) => component === 'test' || presentRoles.has(COMPONENT_ROLES[component])),
  };

  const resetForm = () => {
    setName('');
    setId('');
    setIdEdited(false);
    setDescription('');
    setLayers(EMPTY_LAYERS);
    setModuleComponents(['model', 'repository', 'service', 'controller']);
    setEditingId(null);
    setErrors([]);
  };

  const save = () => {
    setMessage(null);
    if (definition.id === INLINE_ARCHITECTURE_ID) {
      setErrors([`El id "${INLINE_ARCHITECTURE_ID}" está reservado para las carpetas rápidas.`]);
      return;
    }
    const validation = new ArchitectureDefinitionValidator().validate(definition);
    if (!validation.isValid()) {
      setErrors(validation.getMessages());
      return;
    }
    try {
      assistant.architectures.registerDefinition(definition, editingId === definition.id);
      store.saveFrom(assistant.architectures);
      onChanged();
      setMessage(`Arquitectura "${definition.name}" guardada. Ya aparece en las pestañas de generación.`);
      resetForm();
    } catch (error) {
      setErrors(error instanceof ValidationError ? error.issues : [String(error)]);
    }
  };

  const edit = (strategy: ArchitectureStrategy) => {
    const current = strategy.toDefinition();
    setName(current.name);
    setId(current.id);
    setIdEdited(true);
    setDescription(current.description);
    setLayers(current.layers.map((layer) => ({ path: layer.path, roles: [...layer.roles] })));
    setModuleComponents(current.moduleComponents);
    setEditingId(current.id);
    setErrors([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = (strategy: ArchitectureStrategy) => {
    assistant.architectures.unregister(strategy.getId());
    store.saveFrom(assistant.architectures);
    onChanged();
    setMessage(`Se eliminó "${strategy.getName()}".`);
  };

  const importDefinition = (json: string) => {
    setImportErrors([]);
    setMessage(null);
    try {
      const strategy = assistant.architectures.registerJson(json, true);
      if (strategy.getId() === INLINE_ARCHITECTURE_ID) {
        assistant.architectures.unregister(strategy.getId());
        throw new ValidationError([`El id "${INLINE_ARCHITECTURE_ID}" está reservado.`]);
      }
      store.saveFrom(assistant.architectures);
      onChanged();
      setImportText('');
      setMessage(`Se importó "${strategy.getName()}" sin tener que recompilar la aplicación.`);
    } catch (error) {
      setImportErrors(error instanceof ValidationError ? error.issues : [String(error)]);
    }
  };

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      importDefinition(await file.text());
    }
    event.target.value = '';
  };

  const updateLayer = (index: number, patch: Partial<LayerDraft>) =>
    setLayers((current) => current.map((layer, position) => (position === index ? { ...layer, ...patch } : layer)));

  const toggleRole = (index: number, role: LayerRole) => {
    const layer = layers[index];
    updateLayer(index, { roles: layer.roles.includes(role) ? layer.roles.filter((item) => item !== role) : [...layer.roles, role] });
  };

  return (
    <div className="workspace workspace-wide">
      <div className="form-column">
        <section className="card">
          <header className="card-header">
            <span className="step-badge">+</span>
            <div>
              <h3>{editingId ? `Editar "${editingId}"` : 'Nueva arquitectura'}</h3>
              <p className="muted">
                Define las carpetas y qué rol cumple cada una. Con los roles, la herramienta sabe dónde poner cada clase.
              </p>
            </div>
          </header>
          <div className="grid-2">
            <label className="field">
              <span>Nombre</span>
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Clean Architecture" />
            </label>
            <label className="field">
              <span>Identificador</span>
              <input
                value={effectiveId}
                spellCheck={false}
                disabled={editingId !== null}
                onChange={(event) => {
                  setId(event.target.value);
                  setIdEdited(true);
                }}
              />
            </label>
          </div>
          <label className="field">
            <span>Descripción</span>
            <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Para qué sirve" />
          </label>

          <div className="field">
            <span>Carpetas y roles</span>
            <div className="layer-list">
              {layers.map((layer, index) => (
                <div className="layer-row" key={index}>
                  <input
                    value={layer.path}
                    spellCheck={false}
                    placeholder="Carpeta/Subcarpeta"
                    onChange={(event) => updateLayer(index, { path: event.target.value })}
                  />
                  <div className="role-chips">
                    {ROLES.map((role) => (
                      <button
                        type="button"
                        key={role}
                        className={`chip chip-toggle${layer.roles.includes(role) ? ' is-on' : ''}`}
                        onClick={() => toggleRole(index, role)}
                      >
                        {LAYER_ROLE_LABELS[role]}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Quitar carpeta"
                    onClick={() => setLayers(layers.filter((_, position) => position !== index))}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <button type="button" className="button button-ghost small" onClick={() => setLayers([...layers, { path: '', roles: [] }])}>
              Agregar carpeta
            </button>
          </div>

          <div className="field">
            <span>Componentes del módulo completo</span>
            <div className="chips">
              {COMPONENT_IDS.map((component) => {
                const available = component === 'test' || presentRoles.has(COMPONENT_ROLES[component]);
                return (
                  <button
                    type="button"
                    key={component}
                    disabled={!available}
                    className={`chip chip-toggle${definition.moduleComponents.includes(component) ? ' is-on' : ''}`}
                    onClick={() =>
                      setModuleComponents(
                        moduleComponents.includes(component)
                          ? moduleComponents.filter((item) => item !== component)
                          : [...moduleComponents, component],
                      )
                    }
                  >
                    {assistant.components.get(component).getLabel()}
                  </button>
                );
              })}
            </div>
          </div>

          {errors.length > 0 && (
            <ul className="field-errors">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}
          {message && <p className="alert alert-success">{message}</p>}
          <div className="row-actions">
            {editingId && (
              <button type="button" className="button button-ghost" onClick={resetForm}>
                Cancelar edición
              </button>
            )}
            <button type="button" className="button button-primary" onClick={save}>
              {editingId ? 'Guardar cambios' : 'Guardar arquitectura'}
            </button>
          </div>
        </section>

        <section className="card">
          <header className="card-header">
            <span className="step-badge">{'{}'}</span>
            <div>
              <h3>Importar desde JSON</h3>
              <p className="muted">Pega una definición o sube un archivo .json exportado por otra persona del equipo.</p>
            </div>
          </header>
          <textarea
            rows={7}
            className="mono"
            spellCheck={false}
            value={importText}
            placeholder={JSON.stringify(assistant.architectures.get('hexagonal').toDefinition(), null, 2).slice(0, 260) + '…'}
            onChange={(event) => setImportText(event.target.value)}
          />
          {importErrors.length > 0 && (
            <ul className="field-errors">
              {importErrors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}
          <div className="row-actions">
            <label className="button button-ghost">
              Subir archivo .json
              <input type="file" accept="application/json,.json" hidden onChange={(event) => void readFile(event)} />
            </label>
            <button type="button" className="button button-primary" disabled={!importText.trim()} onClick={() => importDefinition(importText)}>
              Importar
            </button>
          </div>
        </section>
      </div>

      <section className="architecture-list" aria-label="Arquitecturas registradas">
        <h3 className="list-title">Arquitecturas registradas</h3>
        {assistant.architectures.list().map((strategy) => (
          <article key={strategy.getId()} className="card architecture-card">
            <header>
              <div>
                <strong>{strategy.getName()}</strong> <span className="tag">{strategy.isBuiltIn() ? 'Incluida' : 'Propia'}</span>
                <p className="muted">{strategy.getDescription()}</p>
              </div>
            </header>
            <table className="layer-table">
              <tbody>
                {strategy.getLayers().map((layer) => (
                  <tr key={layer.path}>
                    <td>
                      <code>{layer.path}/</code>
                    </td>
                    <td>{layer.roles.length > 0 ? layer.roles.map((role) => LAYER_ROLE_LABELS[role]).join(', ') : <span className="muted">sin rol</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row-actions">
              <button type="button" className="button button-ghost small" onClick={() => downloadJson(strategy.toDefinition())}>
                Exportar JSON
              </button>
              {!strategy.isBuiltIn() && (
                <>
                  <button type="button" className="button button-ghost small" onClick={() => edit(strategy)}>
                    Editar
                  </button>
                  <button type="button" className="button button-ghost small danger" onClick={() => remove(strategy)}>
                    Eliminar
                  </button>
                </>
              )}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
