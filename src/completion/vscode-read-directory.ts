import * as vscode from 'vscode';

import type { PathEntry } from './path-entry';
import type { ReadDirectory } from './read-directory';

/** Reads directory entries using the VS Code filesystem. */
export const vscodeReadDirectory: ReadDirectory = async (directory) => {
    const uri = vscode.Uri.file(directory);
    const entries = await vscode.workspace.fs.readDirectory(uri);

    const results: PathEntry[] = [];

    for (const [name, type] of entries) {
        if (type & vscode.FileType.Directory) {
            results.push({
                name,
                kind: 'directory',
            });
        } else if (type & vscode.FileType.File) {
            results.push({
                name,
                kind: 'file',
            });
        }
    }

    return results;
};
