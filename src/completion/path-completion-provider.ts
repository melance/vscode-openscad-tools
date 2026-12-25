import * as vscode from 'vscode';

import { importContextAt } from '../parser/import-context';
import { tokenize } from '../parser/tokenizer';
import type { OpenscadExecutableManager } from '../preview/openscad-exe';
import { DirectoryCache } from './directory-cache';
import { getPathCandidates } from './get-path-candidates';
import { getPathEntries } from './get-path-entries';
import { vscodeReadDirectory } from './vscode-read-directory';

/** Registers OpenSCAD import path completion. */
export function registerPathCompletion(
    context: vscode.ExtensionContext,
    executableManager: OpenscadExecutableManager
): void {
    context.subscriptions.push(
        vscode.languages.registerCompletionItemProvider(
            { language: 'scad', scheme: 'file' },
            new PathCompletionProvider(executableManager),
            '<',
            '/',
            '\\'
        )
    );
}

/** Provides path completion for OpenSCAD include and use statements. */
export class PathCompletionProvider implements vscode.CompletionItemProvider {
    private readonly directoryCache = new DirectoryCache(vscodeReadDirectory);

    public constructor(
        private readonly executableManager: OpenscadExecutableManager
    ) {}

    public async provideCompletionItems(
        document: vscode.TextDocument,
        position: vscode.Position,
        token: vscode.CancellationToken
    ): Promise<vscode.CompletionItem[] | undefined> {
        if (token.isCancellationRequested) return undefined;

        const text = document.getText();
        const offset = document.offsetAt(position);
        const context = importContextAt(tokenize(text), offset);

        if (!context) return undefined;

        const libraryPaths = await this.executableManager.getLibraryPaths();

        if (token.isCancellationRequested) return undefined;

        const entries = await getPathEntries(
            document.uri.fsPath,
            context.directory,
            libraryPaths,
            (directory) => this.directoryCache.read(directory)
        );

        if (token.isCancellationRequested) return undefined;

        const candidates = getPathCandidates(entries, context.prefix);

        const range = new vscode.Range(
            document.positionAt(context.start),
            document.positionAt(context.end)
        );

        const hasFollowingSeparator =
            text[context.end] === '/' || text[context.end] === '\\';

        const items: vscode.CompletionItem[] = [];

        for (const candidate of candidates) {
            const isDirectory = candidate.kind === 'directory';

            if (hasFollowingSeparator && !isDirectory) {
                continue;
            }

            const item = new vscode.CompletionItem(
                candidate.label,
                isDirectory
                    ? vscode.CompletionItemKind.Folder
                    : vscode.CompletionItemKind.File
            );

            item.range = range;
            item.sortText = `${isDirectory ? '0' : '1'}${candidate.label}`;

            if (isDirectory) {
                item.insertText = hasFollowingSeparator
                    ? candidate.label
                    : candidate.insertText;

                if (!hasFollowingSeparator) {
                    item.command = {
                        command: 'editor.action.triggerSuggest',
                        title: 'Suggest directory contents',
                    };
                }
            } else {
                item.insertText = context.hasClosingBracket
                    ? candidate.insertText
                    : `${candidate.insertText}>`;
            }

            items.push(item);
        }

        return items;
    }
}
