import type { SourceRange } from 'openscad-language-core';
import * as vscode from 'vscode';

import { libraryAccess } from '../hover/hover-provider';
import type { OpenscadExecutableManager } from '../preview/openscad-exe';
import { getParseResult } from './parse-cache';
import { referenceWorkspace } from './reference-provider';
import { planRename, renameTarget } from './rename';
import { libraryKey } from './visit-libraries';

function rangeOf({ start, end }: SourceRange) {
    return new vscode.Range(start.line, start.column, end.line, end.column);
}

export function registerRename(
    context: vscode.ExtensionContext,
    manager: OpenscadExecutableManager
) {
    context.subscriptions.push(
        vscode.languages.registerRenameProvider('scad', {
            async prepareRename(document, position, token) {
                const access = libraryAccess(document, manager, token);
                const target = await renameTarget(
                    document.fileName,
                    getParseResult(document),
                    document.offsetAt(position),
                    access
                );
                if (target && !access.cancelled())
                    return {
                        range: rangeOf(target.range),
                        placeholder: target.name,
                    };
            },
            async provideRenameEdits(document, position, name, token) {
                const { current, access, workspace, open, changed } =
                    referenceWorkspace(document, token, manager);
                const edits = await planRename(
                    document.fileName,
                    current,
                    document.offsetAt(position),
                    name,
                    access,
                    workspace
                );
                if (!edits || access.cancelled()) return;
                if (changed())
                    throw new Error(
                        'A document changed during rename. Try again.'
                    );
                const count = new Set(edits.map((e) => libraryKey(e.filename)))
                    .size;
                const metadata =
                    count > 1
                        ? {
                              needsConfirmation: true,
                              label:
                                  'Rename to ' +
                                  name +
                                  ' across ' +
                                  count +
                                  ' files',
                          }
                        : undefined;
                const result = new vscode.WorkspaceEdit();
                for (const edit of edits) {
                    const uri =
                        open.get(libraryKey(edit.filename))?.uri ??
                        vscode.Uri.file(edit.filename);
                    result.replace(uri, rangeOf(edit.range), name, metadata);
                }
                return result;
            },
        })
    );
}
