# Assistant Project

Herramienta web para generar la estructura inicial de proyectos de software y componentes (modelos, DTO, repositorios, servicios, casos de uso, controladores y pruebas) siguiendo arquitecturas definidas. Los archivos se pueden descargar en `.zip` o publicar en un repositorio de GitHub, en una rama nueva con un Pull Request que describe lo que se agrega.

- **Aplicación desplegada:** https://assistant-project-ochre.vercel.app
- **Mockups (Figma):** https://www.figma.com/design/yWEh3bWvr8bnRdSaDeV7C2
- **Curso:** Proyecto de software, Ingeniería de Software, Corporación Universitaria Iberoamericana
- **Equipo:** Cristian Arismendy, Jairo Castillo, Diego Rojas

## Funcionalidades

- Lenguajes: PHP, Python, Java y TypeScript, cada uno con sus convenciones (PSR-4, snake_case, paquetes Java, imports relativos).
- Arquitecturas incluidas: MVC, por capas y hexagonal; arquitecturas propias con roles por carpeta e importación/exportación en JSON.
- Módulo funcional inicial con las clases conectadas por inyección de dependencias.
- Generación de componentes sueltos en un proyecto existente, detectado a partir de su `assistant.json`.
- Validación de nombres, palabras reservadas, rutas, atributos y ramas antes de generar.
- Publicación en GitHub con el token propio de cada usuario: un solo commit, rama nueva y Pull Request; si algo falla no queda nada a medias.
- Vista previa del árbol de archivos y del código.

## Requisitos

- Node.js 20 o superior y npm.

## Uso local

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # 44 pruebas automatizadas (Vitest)
npm run build     # verificación de tipos y build de producción en dist/
```

## Estructura

```
src/
├── core/             Núcleo orientado a objetos (sin interfaz)
│   ├── architectures/   Strategy: MVC, capas, hexagonal, personalizada
│   ├── components/      Tipos de componente
│   ├── domain/          Árbol Composite, especificación de clases, convenciones
│   ├── errors/          Errores de validación, conflicto y GitHub
│   ├── languages/       Template Method: PHP, Python, Java, TypeScript
│   ├── services/        ProjectGenerator, ComponentGenerator, ProjectLayout
│   └── validation/      Validación de datos
├── infrastructure/   GitHub, almacenamiento en el navegador y .zip
└── ui/               Interfaz en React
tests/                Pruebas (Vitest)
```

## Conectar GitHub

1. Crear un token *fine-grained* con acceso al repositorio y permisos **Contents** y **Pull requests** en *Read and write* (o un token clásico con el permiso `repo`).
2. En la aplicación, pulsar **Conectar GitHub** y pegarlo. El token se guarda solo en el navegador (sesión o, si se elige, almacenamiento local) y únicamente se envía a `api.github.com`.

## Agregar una arquitectura

Desde la pestaña **Arquitecturas** o importando un JSON:

```json
{
  "id": "clean",
  "name": "Clean Architecture",
  "description": "Capas concéntricas",
  "layers": [
    { "path": "Entities", "roles": ["models"] },
    { "path": "UseCases", "roles": ["useCases", "services"] },
    { "path": "Adapters/Gateways", "roles": ["repositories", "repositoryInterfaces"] },
    { "path": "Adapters/Controllers", "roles": ["controllers"] }
  ],
  "moduleComponents": ["model", "repositoryInterface", "repository", "useCase", "controller"]
}
```

Roles válidos: `controllers`, `services`, `repositories`, `repositoryInterfaces`, `models`, `dtos`, `useCases`, `views`.

## Despliegue

Vercel con el preajuste de Vite (`npm run build`, salida `dist`). No requiere variables de entorno.



