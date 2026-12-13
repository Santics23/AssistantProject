import { DirectoryNode } from '../domain/DirectoryNode';

export class TreeFormatter {
  format(root: DirectoryNode, rootLabel: string): string {
    const lines = [`${rootLabel}/`];
    this.appendChildren(root, '', lines);
    return lines.join('\n');
  }

  private appendChildren(directory: DirectoryNode, prefix: string, lines: string[]): void {
    const children = directory.getChildren();
    children.forEach((child, index) => {
      const isLast = index === children.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      lines.push(`${prefix}${connector}${child.getName()}${child.isDirectory() ? '/' : ''}`);
      if (child instanceof DirectoryNode) {
        this.appendChildren(child, `${prefix}${isLast ? '    ' : '│   '}`, lines);
      }
    });
  }
}
