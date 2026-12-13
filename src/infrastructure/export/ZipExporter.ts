import JSZip from 'jszip';
import type { GeneratedFile } from '../../core/domain/ProjectNode';

export class ZipExporter {
  async createArchive(files: GeneratedFile[], rootFolder: string): Promise<Blob> {
    const zip = new JSZip();
    const prefix = rootFolder.trim().length > 0 ? `${rootFolder.trim()}/` : '';
    files.forEach((file) => zip.file(`${prefix}${file.path}`, file.content));
    return zip.generateAsync({ type: 'blob' });
  }

  async download(files: GeneratedFile[], rootFolder: string, fileName: string): Promise<void> {
    const blob = await this.createArchive(files, rootFolder);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName.endsWith('.zip') ? fileName : `${fileName}.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }
}
