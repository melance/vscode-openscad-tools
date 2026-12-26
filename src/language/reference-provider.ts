import { type ParseResult, parseSource } from 'openscad-language-core';
import * as vscode from 'vscode';

import { libraryAccess } from '../hover/hover-provider';
import type { OpenscadExecutableManager } from '../preview/openscad-exe';
import { findReferences } from './find-references';
import { getParseResult } from './parse-cache';
import type { LibraryAccess } from './visit-libraries';
import { libraryKey } from './visit-libraries';

export function registerReferences(
    context: vscode.ExtensionContext,
    manager: OpenscadExecutableManager
) {
    context.subscriptions.push(
        vscode.languages.registerReferenceProvider('scad', {
            async provideReferences(document, position, request, token) {
                const { access, current, workspace, open } = referenceWorkspace(
                    document,
                    token,
                    manager
                );
                const locations = await findReferences(
                    document.fileName,
                    current,
                    document.offsetAt(position),
                    request.includeDeclaration,
                    access,
                    workspace
                );
                if (access.cancelled()) return;
                return locations.map(
                    ({ filename, range }) =>
                        new vscode.Location(
                            open.get(libraryKey(filename))?.uri ??
                                vscode.Uri.file(filename),
                            new vscode.Range(
                                range.start.line,
                                range.start.column,
                                range.end.line,
                                range.end.column
                            )
                        )
                );
            },
        })
    );
}

export function referenceWorkspace(
    document: vscode.TextDocument,
    token: vscode.CancellationToken,
    manager: OpenscadExecutableManager
) {
    const versions = new Map<vscode.TextDocument, number>();
    const access = libraryAccess(document, manager, token);

    const open = new Map(
        vscode.workspace.textDocuments
            .filter((d) => d.languageId === 'scad')
            .map((d) => [libraryKey(d.fileName), d])
    );
    const snapshot = (d: vscode.TextDocument) => ({
        text: d.getText(),
        result: getParseResult(d),
    });
    const reader: LibraryAccess = {
        ...access,
        async read(filename) {
            const editor = open.get(libraryKey(filename));
            if (editor) {
                versions.set(editor, editor.version);
                return snapshot(editor);
            }
            // Do not open every workspace file as an editor document.
            try {
                const bytes = await vscode.workspace.fs.readFile(
                    vscode.Uri.file(filename)
                );
                if (access.cancelled()) return;
                const text = new TextDecoder().decode(bytes);
                let parsed: ParseResult | undefined;
                return {
                    text,
                    get result() {
                        return (parsed ??= parseSource(filename, text));
                    },
                };
            } catch {
                return undefined;
            }
        },
    };
    const workspace = async () => {
        const files = await vscode.workspace.findFiles(
            '**/*.[sS][cC][aA][dD]',
            undefined,
            undefined,
            token
        );
        return [...open.values()]
            .map((d) => d.fileName)
            .concat(
                files.filter((f) => f.scheme === 'file').map((f) => f.fsPath)
            );
    };
    return {
        access: reader,
        current: snapshot(document),
        workspace,
        open,
        changed: () =>
            [...versions].some(
                ([doc, version]) => doc.version !== version || doc.isClosed
            ),
    };
}
