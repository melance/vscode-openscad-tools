import * as vscode from 'vscode';

import { getParseResult } from '../language/parse-cache';
import { regionsEnabled } from './region-completion';
import {
    declarationAt,
    documentationSnippet,
    regionLines,
    type Templates,
} from './templates';

async function wrapRegion(editor: vscode.TextEditor) {
    const { document, selection } = editor;
    const { first, last } = regionLines(
        selection.start.line,
        selection.end.line,
        selection.end.character
    );
    const version = document.version;
    const name = await vscode.window.showInputBox({
        prompt: 'Region name',
        placeHolder: 'Rendering Modules',
    });
    if (
        name === undefined ||
        document.version !== version ||
        !regionsEnabled(document)
    )
        return;
    const begin = document.lineAt(first),
        finish = document.lineAt(last);
    const indent = begin.text.match(/^\s*/)?.[0] ?? '';
    const newline = document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n';
    const title = name.trim() ? ' ' + name.trim() : '';
    await editor.edit((edit) => {
        edit.insert(begin.range.start, indent + '//#region' + title + newline);
        edit.insert(finish.range.end, newline + indent + '//#endregion');
    });
}

function documentationTarget(editor: vscode.TextEditor) {
    const { document } = editor;
    if (document.languageId !== 'scad' || editor.selections.length !== 1)
        return;
    const declaration = declarationAt(
        getParseResult(document),
        document.getText(),
        document.offsetAt(editor.selection.active)
    );
    if (!declaration || declaration.documented) return;
    const position = document.positionAt(declaration.start);
    if (document.lineAt(position.line).text.slice(0, position.character).trim())
        return;
    return { declaration, position };
}
function trackDocumentationTarget(context: vscode.ExtensionContext) {
    let previous: boolean | undefined;
    function update() {
        const editor = vscode.window.activeTextEditor;
        const enabled = !!editor && !!documentationTarget(editor);
        if (enabled === previous) return;
        previous = enabled;
        void vscode.commands.executeCommand(
            'setContext',
            'openscad.canInsertDocumentation',
            enabled
        );
    }
    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor(update),
        vscode.window.onDidChangeTextEditorSelection((event) => {
            if (event.textEditor === vscode.window.activeTextEditor) update();
        }),
        vscode.workspace.onDidChangeTextDocument((event) => {
            if (
                event.contentChanges.length &&
                event.document === vscode.window.activeTextEditor?.document
            )
                update();
        })
    );
    update();
}
async function insertDocumentation(editor: vscode.TextEditor) {
    // Direct command invocation and menu context updates can race.
    const target = documentationTarget(editor);
    if (!target) return;
    const { declaration, position } = target;
    const { document } = editor;
    const config = vscode.workspace.getConfiguration('openscad', document.uri);
    const templates = {
        ...config.inspect<Templates>('documentationTemplates')?.defaultValue,
        ...config.get<Templates>('documentationTemplates'),
    } as Templates;
    const content = documentationSnippet(declaration, templates);
    if (!content) return;
    const snippet = new vscode.SnippetString(content + '\n');
    await editor.insertSnippet(snippet, position);
}

export function registerSnippets(context: vscode.ExtensionContext) {
    trackDocumentationTarget(context);
    for (const [command, action] of [
        ['openscad.wrapRegion', wrapRegion],
        ['openscad.insertDocumentation', insertDocumentation],
    ] as const) {
        context.subscriptions.push(
            vscode.commands.registerCommand(command, async () => {
                const editor = vscode.window.activeTextEditor;
                if (!editor || editor.document.languageId !== 'scad') return;
                if (
                    command === 'openscad.wrapRegion' &&
                    !regionsEnabled(editor.document)
                )
                    return;
                if (editor.selections.length !== 1) {
                    await vscode.window.showInformationMessage(
                        'Use one selection for this command.'
                    );
                    return;
                }
                await action(editor);
            })
        );
    }
}
