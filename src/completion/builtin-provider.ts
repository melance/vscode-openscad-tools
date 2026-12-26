import * as vscode from 'vscode';

import { describeBuiltin } from '../hover/builtin-hover';
import {
    builtinOptions,
    documentLabels,
    libraryAccess,
} from '../hover/hover-provider';
import { renderHover } from '../hover/render-hover';
import type { OpenscadExecutableManager } from '../preview/openscad-exe';
import { importedDocumentation, withLibraries } from './imported-completions';
import { symbolCompletions } from './symbol-completions';

const showHints = {
    command: 'editor.action.triggerParameterHints',
    title: 'Show parameter hints',
};
const kinds = {
    argument: vscode.CompletionItemKind.Field,
    parameter: vscode.CompletionItemKind.Variable,
    module: vscode.CompletionItemKind.Module,
    function: vscode.CompletionItemKind.Function,
    variable: vscode.CompletionItemKind.Variable,
    constant: vscode.CompletionItemKind.Constant,
    keyword: vscode.CompletionItemKind.Keyword,
};

export function registerSymbolCompletion(
    context: vscode.ExtensionContext,
    manager: OpenscadExecutableManager
): void {
    const resolveDocs = new WeakMap<
        vscode.CompletionItem,
        () => Promise<void>
    >();
    context.subscriptions.push(
        vscode.languages.registerCompletionItemProvider(
            'scad',
            {
                async resolveCompletionItem(item, token) {
                    if (!token.isCancellationRequested)
                        await resolveDocs.get(item)?.();
                    return item;
                },
                async provideCompletionItems(
                    document,
                    position,
                    token,
                    request
                ) {
                    if (token.isCancellationRequested) return;
                    const options = builtinOptions(document);
                    const result = symbolCompletions(
                        document.getText(),
                        document.offsetAt(position),
                        options
                    );
                    if (!result) return;
                    const punctuation =
                        request.triggerCharacter === '(' ||
                        request.triggerCharacter === ',';
                    if (punctuation && !result.call) return;
                    const range = new vscode.Range(
                        document.positionAt(result.start),
                        document.positionAt(result.end)
                    );
                    const access = libraryAccess(document, manager, token);
                    const entries = await withLibraries(
                        document.fileName,
                        result,
                        access
                    );
                    if (
                        access.cancelled() ||
                        (punctuation &&
                            !entries.some((e) => e.kind === 'argument'))
                    )
                        return;
                    const prefix = documentLabels(document);
                    const localPrefix = prefix(document.fileName);
                    return entries.map((entry) => {
                        const item = new vscode.CompletionItem(
                            entry.name,
                            kinds[entry.kind]
                        );
                        item.range = range;
                        if (entry.kind === 'argument') {
                            item.detail = entry.detail;
                            item.insertText = entry.insertion;
                            item.command = showHints;
                            item.sortText = '!' + entry.name;
                            return item;
                        }
                        if ('library' in entry) {
                            item.detail = entry.signature;
                            item.sortText = '1' + entry.name;
                            resolveDocs.set(item, async () => {
                                const info = await importedDocumentation(
                                    entry,
                                    access
                                );
                                if (info)
                                    item.documentation = renderHover(
                                        info,
                                        prefix
                                    );
                            });
                        } else if ('signature' in entry) {
                            item.detail = entry.signature;
                            item.sortText = '0' + entry.name;
                            const line =
                                document.positionAt(entry.declaration).line + 1;
                            item.documentation = new vscode.MarkdownString()
                                .appendCodeblock(
                                    localPrefix + entry.signature,
                                    'scad'
                                )
                                .appendText('\n\nCurrent file, line ' + line);
                        } else {
                            item.detail = entry.synopsis;
                            item.sortText = '2' + entry.name;
                            item.documentation = renderHover(
                                describeBuiltin(entry, options)
                            );
                            if (entry.deprecated)
                                item.tags = [
                                    vscode.CompletionItemTag.Deprecated,
                                ];
                        }
                        if (!result.hasCall && entry.parameters !== undefined) {
                            const snippet =
                                new vscode.SnippetString().appendText(
                                    entry.name + '('
                                );
                            if (entry.parameters) snippet.appendTabstop(0);
                            if (entry.parameters) item.command = showHints;
                            item.insertText = snippet.appendText(')');
                        }
                        return item;
                    });
                },
            },
            '$',
            '(',
            ','
        )
    );
}
