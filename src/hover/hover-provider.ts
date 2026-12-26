import { dirname, join } from 'node:path';
import * as vscode from 'vscode';

import { getParseResult } from '../language/parse-cache';
import type { OpenscadExecutableManager } from '../preview/openscad-exe';
import { findEditorHover } from './find-hover';
import { libraryLabels } from './library-labels';
import { renderHover } from './render-hover';

/** Read only the declaration directory's optional DocsGen settings. */
async function readConfiguration(
    filename: string
): Promise<string | undefined> {
    const uri = vscode.Uri.file(
        join(dirname(filename), '.openscad_docsgen_rc')
    );
    const open = vscode.workspace.textDocuments.find(
        (doc) => doc.uri.toString() === uri.toString()
    );
    if (open) return open.getText();
    try {
        const data = await vscode.workspace.fs.readFile(uri);
        // Some BOSL2 releases use single-byte nonbreaking spaces in headers.
        try {
            return new TextDecoder('utf-8', { fatal: true }).decode(data);
        } catch {
            return new TextDecoder('windows-1252').decode(data);
        }
    } catch {
        return undefined;
    }
}

/** Registers OpenSCAD hover support. */
export function registerHover(
    context: vscode.ExtensionContext,
    manager: OpenscadExecutableManager
): void {
    context.subscriptions.push(
        vscode.languages.registerHoverProvider(
            'scad',
            new ScadHoverProvider(manager)
        )
    );
}

/** Provides hover information for OpenSCAD identifiers. */
export class ScadHoverProvider implements vscode.HoverProvider {
    public constructor(private readonly manager: OpenscadExecutableManager) {}

    public async provideHover(
        document: vscode.TextDocument,
        position: vscode.Position,
        token: vscode.CancellationToken
    ): Promise<vscode.Hover | undefined> {
        if (token.isCancellationRequested) return undefined;

        const result = getParseResult(document);
        const offset = document.offsetAt(position);
        const version = document.version;

        const info = await findEditorHover(
            document.fileName,
            result,
            offset,
            libraryAccess(document, this.manager, token),
            builtinOptions(document)
        );

        if (
            !info ||
            token.isCancellationRequested ||
            version !== document.version
        )
            return undefined;

        const range = new vscode.Range(
            document.positionAt(info.range.start.offset),
            document.positionAt(info.range.end.offset)
        );

        return new vscode.Hover(
            renderHover(info, documentLabels(document)),
            range
        );
    }
}

export function builtinOptions(document: vscode.TextDocument) {
    const settings = vscode.workspace.getConfiguration(
        'openscad',
        document.uri
    );
    return {
        target:
            settings.get<string>('targetVersion', '2021.01') === 'nightly'
                ? 'nightly'
                : '2021.01',
        experimental: settings.get<string[]>('experimentalFeatures', []),
    } as const;
}

export function libraryAccess(
    document: vscode.TextDocument,
    manager: OpenscadExecutableManager,
    token: vscode.CancellationToken
): import('../language/visit-libraries').LibraryAccess {
    const version = document.version;
    return {
        configuration: readConfiguration,
        location: (file, line, column) =>
            vscode.Uri.file(file)
                .with({ fragment: 'L' + line + ',' + column })
                .toString(),
        paths: () => manager.getLibraryPaths(),
        cancelled: () =>
            token.isCancellationRequested || version !== document.version,
        async read(filename) {
            let library: vscode.TextDocument;
            try {
                library = await vscode.workspace.openTextDocument(
                    vscode.Uri.file(filename)
                );
            } catch {
                return undefined;
            }
            if (token.isCancellationRequested) return undefined;
            return {
                result: getParseResult(library),
                text: library.getText(),
            };
        },
    };
}

export function documentLabels(document: vscode.TextDocument) {
    return libraryLabels(
        vscode.workspace
            .getConfiguration('openscad', document.uri)
            .get('libraryLabels')
    );
}
