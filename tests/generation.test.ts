import { describe, expect, it } from 'vitest';
import { AssistantProject } from '../src/core/AssistantProject';
import { ValidationError } from '../src/core/errors/AssistantError';
import type { LanguageId } from '../src/core/languages/LanguageTemplate';
import { MANIFEST_FILE_NAME } from '../src/core/services/ManifestService';

const assistant = new AssistantProject();

function generate(languageId: LanguageId, architectureId: string, withModule = true, rootFolder = '') {
  return assistant.projectGenerator.generate({
    projectName: 'TiendaOnline',
    languageId,
    architectureId,
    rootFolder,
    initialModule: withModule ? { name: 'Usuario', attributes: 'nombre:string, email:string' } : undefined,
  });
}

function paths(languageId: LanguageId, architectureId: string, withModule = true) {
  return generate(languageId, architectureId, withModule).files.map((file) => file.path);
}

describe('HU-01 · Seleccionar lenguaje y arquitectura', () => {
  it('CA-01.1 ofrece cuatro lenguajes y tres arquitecturas incluidas', () => {
    expect(assistant.languages.list().map((language) => language.getId())).toEqual(['php', 'python', 'java', 'typescript']);
    expect(assistant.architectures.list().map((architecture) => architecture.getId())).toEqual(['mvc', 'layered', 'hexagonal']);
  });

  it('CA-01.2 la misma arquitectura produce rutas distintas según el lenguaje', () => {
    expect(paths('php', 'layered')).toContain('app/Services/UsuarioService.php');
    expect(paths('python', 'layered')).toContain('app/services/usuario_service.py');
    expect(paths('java', 'layered')).toContain('src/main/java/com/tiendaonline/services/UsuarioService.java');
    expect(paths('typescript', 'layered')).toContain('src/services/UsuarioService.ts');
  });
});

describe('HU-02 · Crear carpetas y archivos de la estructura', () => {
  it('CA-02.1 crea todas las carpetas de la arquitectura hexagonal', () => {
    const result = generate('php', 'hexagonal', false);
    const folders = new Set(result.files.map((file) => file.path.split('/').slice(0, -1).join('/')));
    ['Domain/Entities', 'Domain/Repositories', 'Application/Services', 'Application/UseCases', 'Infrastructure/Persistence'].forEach(
      (folder) => expect(folders).toContain(`app/${folder}`),
    );
  });

  it('CA-02.2 conserva las carpetas vacías con .gitkeep para que Git las registre', () => {
    expect(paths('php', 'mvc', false)).toContain('app/Views/.gitkeep');
  });

  it('CA-02.3 en Python crea __init__.py en cada paquete', () => {
    const generated = paths('python', 'layered');
    expect(generated).toContain('app/__init__.py');
    expect(generated).toContain('app/services/__init__.py');
    expect(generated).toContain('tests/__init__.py');
  });

  it('CA-02.4 agrega README, manifiesto y archivo de dependencias del lenguaje', () => {
    expect(paths('java', 'mvc', false)).toEqual(expect.arrayContaining(['README.md', MANIFEST_FILE_NAME, 'pom.xml']));
    expect(paths('php', 'mvc', false)).toContain('composer.json');
    expect(paths('python', 'mvc', false)).toContain('requirements.txt');
    expect(paths('typescript', 'mvc', false)).toEqual(expect.arrayContaining(['package.json', 'tsconfig.json']));
  });

  it('CA-02.5 puede crear todo dentro de una carpeta raíz', () => {
    expect(generate('php', 'mvc', false, 'TiendaOnline').files.every((file) => file.path.startsWith('TiendaOnline/'))).toBe(true);
  });
});

describe('HU-04 · Respetar nombres y convenciones', () => {
  it('CA-04.1 Java usa el paquete según la carpeta y getters is para booleanos', () => {
    const result = assistant.projectGenerator.generate({
      projectName: 'TiendaOnline',
      languageId: 'java',
      architectureId: 'hexagonal',
      rootFolder: '',
      initialModule: { name: 'usuario', attributes: 'activo:bool' },
    });
    const model = result.components.find((component) => component.componentId === 'model')!;
    expect(model.className).toBe('Usuario');
    expect(model.content).toContain('package com.tiendaonline.domain.entities;');
    expect(model.content).toContain('public boolean isActivo()');
  });

  it('CA-04.2 PHP declara el namespace PSR-4 e importa sus dependencias', () => {
    const service = generate('php', 'layered').components.find((component) => component.componentId === 'service')!;
    expect(service.content).toContain('namespace App\\Services;');
    expect(service.content).toContain('use App\\Repositories\\UsuarioRepositoryInterface;');
  });

  it('CA-04.3 Python usa snake_case en archivos, carpetas y métodos', () => {
    const controller = generate('python', 'hexagonal').components.find((component) => component.componentId === 'controller')!;
    expect(controller.path).toBe('app/infrastructure/http/usuario_controller.py');
    expect(controller.content).toContain('def destroy(self, id: int) -> None:');
    expect(controller.content).toContain('return self._usuario_service.list_all()');
  });

  it('CA-04.4 TypeScript calcula los imports relativos entre carpetas', () => {
    const repository = generate('typescript', 'hexagonal').components.find((component) => component.componentId === 'repository')!;
    expect(repository.content).toContain("from '../../domain/repositories/UsuarioRepositoryInterface'");
  });
});

describe('HU-05 · Módulo funcional inicial (gestión de usuarios)', () => {
  it('CA-05.4 genera los componentes del módulo conectados por inyección de dependencias', () => {
    const result = generate('java', 'layered');
    expect(result.components.map((component) => component.componentId)).toEqual([
      'model',
      'dto',
      'repositoryInterface',
      'repository',
      'service',
      'controller',
    ]);
    const controller = result.components.find((component) => component.componentId === 'controller')!;
    expect(controller.content).toContain('private final UsuarioService usuarioService;');
    expect(controller.content).toContain('return this.usuarioService.listAll();');
  });

  it('CA-05.5 el repositorio implementa la interfaz cuando la arquitectura la tiene', () => {
    const repository = generate('java', 'hexagonal').components.find((component) => component.componentId === 'repository')!;
    expect(repository.content).toContain('public class UsuarioRepository implements UsuarioRepositoryInterface');
  });
});

describe('HU-06 · Generar componentes sueltos', () => {
  const layout = assistant.createLayout('TiendaOnline', 'php', assistant.architectures.get('layered'));

  it('CA-06.1 genera solo los componentes elegidos en su carpeta', () => {
    const components = assistant.componentGenerator.generate(
      { baseName: 'Producto', attributes: '', componentIds: ['repository', 'service'] },
      layout,
    );
    expect(components.map((component) => component.path)).toEqual([
      'app/Repositories/ProductoRepository.php',
      'app/Services/ProductoService.php',
    ]);
  });

  it('CA-06.2 bloquea componentes cuya capa no existe en la arquitectura', () => {
    const mvc = assistant.createLayout('TiendaOnline', 'php', assistant.architectures.get('mvc'));
    const result = assistant.componentGenerator.validate({ baseName: 'Producto', attributes: '', componentIds: ['service'] }, mvc);
    expect(result.isValid()).toBe(false);
    expect(result.getMessages()[0]).toContain('Servicios');
  });

  it('CA-06.3 en Python agrega __init__.py opcionales para los paquetes nuevos', () => {
    const pythonLayout = assistant.createLayout('TiendaOnline', 'python', assistant.architectures.get('layered'));
    const components = assistant.componentGenerator.generate({ baseName: 'Producto', attributes: '', componentIds: ['service'] }, pythonLayout);
    const files = assistant.componentGenerator.toFiles(components, pythonLayout, 'backend');
    expect(files.find((file) => file.path === 'backend/app/services/__init__.py')?.optional).toBe(true);
    expect(files.find((file) => file.path === 'backend/app/services/producto_service.py')?.optional).toBeUndefined();
  });
});

describe('HU-07 · Error controlado sin estructura incompleta', () => {
  it('CA-07.1 lanza ValidationError y no produce archivos si los datos son inválidos', () => {
    expect(() =>
      assistant.projectGenerator.generate({ projectName: 'Mi Proyecto', languageId: 'php', architectureId: 'mvc', rootFolder: '' }),
    ).toThrow(ValidationError);
  });
});
