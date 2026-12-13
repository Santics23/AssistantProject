export interface GeneratedFile {
  path: string;
  content: string;
  optional?: boolean;
}

export abstract class ProjectNode {
  protected readonly name: string;

  constructor(name: string) {
    this.name = name;
  }

  getName(): string {
    return this.name;
  }

  abstract isDirectory(): boolean;

  abstract countFiles(): number;

  abstract collectFiles(parentPath: string): GeneratedFile[];

  protected joinPath(parentPath: string): string {
    return parentPath === '' ? this.name : `${parentPath}/${this.name}`;
  }
}
