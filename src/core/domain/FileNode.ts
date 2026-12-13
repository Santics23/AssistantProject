import { ProjectNode, type GeneratedFile } from './ProjectNode';

export class FileNode extends ProjectNode {
  private readonly content: string;
  private readonly optional: boolean;

  constructor(name: string, content: string, optional = false) {
    super(name);
    this.content = content;
    this.optional = optional;
  }

  isOptional(): boolean {
    return this.optional;
  }

  getContent(): string {
    return this.content;
  }

  isDirectory(): boolean {
    return false;
  }

  countFiles(): number {
    return 1;
  }

  collectFiles(parentPath: string): GeneratedFile[] {
    return [{ path: this.joinPath(parentPath), content: this.content, optional: this.optional }];
  }
}
