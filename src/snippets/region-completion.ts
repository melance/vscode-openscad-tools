import * as vscode from 'vscode';

import { DEFAULT_CONFIG } from '../config';

export function regionsEnabled(document: vscode.TextDocument) {
    return vscode.workspace
        .getConfiguration('openscad', document.uri)
        .get('regions.enabled', DEFAULT_CONFIG.regionsEnabled);
}
// Static snippets cannot check a resource-specific setting.
export function registerRegionCompletion(context: vscode.ExtensionContext) {
    context.subscriptions.push(
        vscode.languages.registerCompletionItemProvider('scad', {
            provideCompletionItems(document, position) {
                if (!regionsEnabled(document)) return;
                const before = document
                    .lineAt(position.line)
                    .text.slice(0, position.character)
                    .trimStart();
                if (!'region'.startsWith(before.toLowerCase())) return;
                const item = new vscode.CompletionItem(
                    'region',
                    vscode.CompletionItemKind.Snippet
                );
                item.detail = 'Wrap with Region';
                item.documentation =
                    'Wrap the selection or create a folding region';
                item.insertText = new vscode.SnippetString(
                    '//#region ${1:Region}\n${TM_SELECTED_TEXT:$0}\n//#endregion'
                );
                return [item];
            },
        })
    );
}
