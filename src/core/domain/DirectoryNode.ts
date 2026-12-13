import { FileNode } from './FileNode';
import { ProjectNode, type GeneratedFile } from './ProjectNode';

export class DirectoryNode extends ProjectNode {
  private readonly children: ProjectNode[] = [];

  isDirectory(): boolean {
    return true;
  }

  getChildren(): ProjectNode[] {
    return [...this.children].sort((left, right) => {
      if (left.isDirectory() !== right.isDirectory()) {
        return left.isDirectory() ? -1 : 1;
      }
      return left.getName().localeCompare(right.getName());
    });
  }

  findChild(name: string): ProjectNode | undefined {
    return this.children.find((child) => child.getName() === name);
  }

  addChild(node: ProjectNode): ProjectNode {
    const existing = this.findChild(node.getName());
    if (existing) {
      return existing;
    }
    this.children.push(node);
    return node;
  }

  ensureDirectory(segments: string[]): DirectoryNode {
    let current: DirectoryNode = this;
    for (const segment of segments) {
      const existing = current.findChild(segment);
      if (existing instanceof DirectoryNode) {
        current = existing;
      } else {
        const created = new DirectoryNode(segment);
        current.addChild(created);
        current = created;
      }
    }
    return current;
  }

  addFile(segments: string[], fileName: string, content: string, optional = false): FileNode {
    const directory = this.ensureDirectory(segments);
    const file = new FileNode(fileName, content, optional);
    directory.addChild(file);
    return file;
  }

  isEmpty(): boolean {
    return this.children.length === 0;
  }

  countFiles(): number {
    return this.children.reduce((total, child) => total + child.countFiles(), 0);
  }

  countDirectories(): number {
    return this.children.reduce(
      (total, child) => total + (child instanceof DirectoryNode ? 1 + child.countDirectories() : 0),
      0,
    );
  }

  collectFiles(parentPath: string): GeneratedFile[] {
    const ownPath = this.joinPath(parentPath);
    return this.getChildren().flatMap((child) => child.collectFiles(ownPath));
  }

  collectChildFiles(): GeneratedFile[] {
    return this.getChildren().flatMap((child) => child.collectFiles(''));
  }

  walkDirectories(visitor: (directory: DirectoryNode, segments: string[]) => void, segments: string[] = []): void {
    for (const child of this.children) {
      if (child instanceof DirectoryNode) {
        const childSegments = [...segments, child.getName()];
        visitor(child, childSegments);
        child.walkDirectories(visitor, childSegments);
      }
    }
  }
}
