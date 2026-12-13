import { useMemo, useState } from 'react';
import type { GeneratedFile } from '../core/domain/ProjectNode';

interface PreviewPanelProps {
  files: GeneratedFile[];
  rootLabel: string;
  emptyMessage: string;
  highlightPaths?: string[];
}

interface TreeEntry {
  name: string;
  path: string;
  children: Map<string, TreeEntry>;
  file?: GeneratedFile;
}

function buildTree(files: GeneratedFile[]): TreeEntry {
  const root: TreeEntry = { name: '', path: '', children: new Map() };
  files.forEach((file) => {
    const segments = file.path.split('/');
    let current = root;
    segments.forEach((segment, index) => {
      const path = segments.slice(0, index + 1).join('/');
      let next = current.children.get(segment);
      if (!next) {
        next = { name: segment, path, children: new Map() };
        current.children.set(segment, next);
      }
      if (index === segments.length - 1) {
        next.file = file;
      }
      current = next;
    });
  });
  return root;
}

function sortEntries(entries: TreeEntry[]): TreeEntry[] {
  return entries.sort((left, right) => {
    const leftIsFolder = !left.file;
    const rightIsFolder = !right.file;
    if (leftIsFolder !== rightIsFolder) {
      return leftIsFolder ? -1 : 1;
    }
    return left.name.localeCompare(right.name);
  });
}

function TreeRows({
  entry,
  depth,
  selected,
  onSelect,
  highlight,
}: {
  entry: TreeEntry;
  depth: number;
  selected: string | null;
  onSelect: (path: string) => void;
  highlight: Set<string>;
}) {
  return (
    <>
      {sortEntries([...entry.children.values()]).map((child) => (
        <div key={child.path}>
          {child.file ? (
            <button
              type="button"
              className={`tree-row tree-file${selected === child.path ? ' is-selected' : ''}${highlight.has(child.path) ? ' is-new' : ''}`}
              style={{ paddingLeft: 12 + depth * 16 }}
              onClick={() => onSelect(child.path)}
            >
              <span className="tree-icon" aria-hidden="true">
                ▤
              </span>
              {child.name}
            </button>
          ) : (
            <>
              <div className="tree-row tree-folder" style={{ paddingLeft: 12 + depth * 16 }}>
                <span className="tree-icon" aria-hidden="true">
                  ▸
                </span>
                {child.name}/
              </div>
              <TreeRows entry={child} depth={depth + 1} selected={selected} onSelect={onSelect} highlight={highlight} />
            </>
          )}
        </div>
      ))}
    </>
  );
}

export function PreviewPanel({ files, rootLabel, emptyMessage, highlightPaths = [] }: PreviewPanelProps) {
  const tree = useMemo(() => buildTree(files), [files]);
  const highlight = useMemo(() => new Set(highlightPaths), [highlightPaths]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const preferred = highlightPaths.find((path) => files.some((file) => file.path === path));
  const selected =
    files.find((file) => file.path === selectedPath) ??
    files.find((file) => file.path === preferred) ??
    files.find((file) => !file.optional && !file.path.endsWith('.md')) ??
    files[0];
  const folderCount = useMemo(() => {
    const folders = new Set<string>();
    files.forEach((file) => {
      const segments = file.path.split('/');
      for (let index = 1; index < segments.length; index += 1) {
        folders.add(segments.slice(0, index).join('/'));
      }
    });
    return folders.size;
  }, [files]);

  return (
    <section className="preview" aria-label="Vista previa">
      <header className="preview-header">
        <div>
          <span className="eyebrow">Vista previa</span>
          <strong className="preview-root">{rootLabel}/</strong>
        </div>
        {files.length > 0 && (
          <span className="preview-stats">
            {folderCount} carpetas · {files.length} archivos
          </span>
        )}
      </header>
      {files.length === 0 ? (
        <div className="preview-empty">{emptyMessage}</div>
      ) : (
        <div className="preview-body">
          <nav className="tree" aria-label="Árbol de archivos">
            <TreeRows entry={tree} depth={0} selected={selected?.path ?? null} onSelect={setSelectedPath} highlight={highlight} />
          </nav>
          <div className="code">
            <div className="code-path">{selected?.path}</div>
            <pre>
              <code>{selected?.content.length ? selected.content : '(archivo vacío para conservar la carpeta en Git)'}</code>
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
