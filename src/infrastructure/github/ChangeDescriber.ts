import type { GeneratedFile } from '../../core/domain/ProjectNode';
import type { GeneratedComponent } from '../../core/services/ComponentGenerator';
import type { ProjectLayout } from '../../core/services/ProjectLayout';

export interface ChangeDescription {
  commitMessage: string;
  pullRequestTitle: string;
  pullRequestBody: string;
}

export class ChangeDescriber {
  describeProject(layout: ProjectLayout, files: GeneratedFile[], components: GeneratedComponent[]): ChangeDescription {
    const project = layout.getProjectName();
    const architecture = layout.getArchitecture().getName();
    const language = layout.getLanguage().getName();
    const folders = this.collectFolders(files);
    const body = [
      '## Estructura inicial generada con Assistant Project',
      '',
      '| Dato | Valor |',
      '| --- | --- |',
      `| Proyecto | ${project} |`,
      `| Lenguaje | ${language} |`,
      `| Arquitectura | ${architecture} |`,
      `| Carpetas | ${folders.length} |`,
      `| Archivos | ${files.length} |`,
      '',
      '### Carpetas que se agregan',
      '',
      ...folders.map((folder) => `- \`${folder}/\``),
      '',
    ];
    if (components.length > 0) {
      body.push('### Componentes del módulo inicial', '', ...components.map((component) => `- ${component.label}: \`${component.path}\``), '');
    }
    body.push('### Archivos', '', ...this.listFiles(files), '', '_Generado automáticamente por Assistant Project. Revisa los cambios antes de fusionar._');
    return {
      commitMessage: `feat: agrega estructura inicial de ${project} (${architecture}, ${language})`,
      pullRequestTitle: `Assistant Project: estructura inicial de ${project} (${architecture}, ${language})`,
      pullRequestBody: body.join('\n'),
    };
  }

  describeComponents(layout: ProjectLayout, components: GeneratedComponent[], extraFiles: GeneratedFile[] = []): ChangeDescription {
    const names = components.map((component) => component.className);
    const summary = names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} y ${names.length - 3} más`;
    const body = [
      '## Componentes generados con Assistant Project',
      '',
      `Lenguaje **${layout.getLanguage().getName()}** · Arquitectura **${layout.getArchitecture().getName()}**`,
      '',
      '| Componente | Clase | Ruta |',
      '| --- | --- | --- |',
      ...components.map((component) => `| ${component.label} | \`${component.className}\` | \`${component.path}\` |`),
      '',
    ];
    if (extraFiles.length > 0) {
      body.push('### Archivos de soporte', '', ...this.listFiles(extraFiles), '');
    }
    body.push('_Generado automáticamente por Assistant Project. Revisa los cambios antes de fusionar._');
    return {
      commitMessage: `feat: agrega ${summary}`,
      pullRequestTitle: `Assistant Project: agrega ${summary}`,
      pullRequestBody: body.join('\n'),
    };
  }

  private collectFolders(files: GeneratedFile[]): string[] {
    const folders = new Set<string>();
    files.forEach((file) => {
      const segments = file.path.split('/');
      for (let index = 1; index < segments.length; index += 1) {
        folders.add(segments.slice(0, index).join('/'));
      }
    });
    return [...folders].sort();
  }

  private listFiles(files: GeneratedFile[]): string[] {
    return [...files].sort((left, right) => left.path.localeCompare(right.path)).map((file) => `- \`${file.path}\``);
  }
}
