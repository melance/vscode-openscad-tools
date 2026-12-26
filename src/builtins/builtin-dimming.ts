import * as vscode from 'vscode';

import { builtinOptions, libraryAccess } from '../hover/hover-provider';
import { getParseResult } from '../language/parse-cache';
import type { OpenscadExecutableManager } from '../preview/openscad-exe';
import { builtinOpacity, builtinRanges } from './builtin-ranges';

export function registerBuiltinDimming(
    context: vscode.ExtensionContext,
    manager: OpenscadExecutableManager
) {
    const styles = new Map<number, vscode.TextEditorDecorationType>();
    let pending: ReturnType<typeof setTimeout> | undefined;
    let source: vscode.CancellationTokenSource | undefined;

    function reset() {
        if (pending) clearTimeout(pending);
        source?.cancel();
        source?.dispose();
        source = undefined;
        for (const style of styles.values()) style.dispose();
        styles.clear();
    }

    async function refresh(token: vscode.CancellationToken) {
        for (const editor of vscode.window.visibleTextEditors) {
            if (token.isCancellationRequested) return;
            const document = editor.document;
            if (document.languageId !== 'scad') continue;
            const percent = vscode.workspace
                .getConfiguration('openscad', document.uri)
                .get<number>('builtinDimming', 15);
            if (!Number.isFinite(percent) || percent <= 0) continue;
            const access = libraryAccess(document, manager, token);
            const ranges = await builtinRanges(
                document.fileName,
                getParseResult(document),
                builtinOptions(document),
                access
            );
            if (access.cancelled()) return;
            let style = styles.get(percent);
            if (!style) {
                style = vscode.window.createTextEditorDecorationType({
                    opacity: builtinOpacity(percent),
                    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
                });
                styles.set(percent, style);
            }
            editor.setDecorations(
                style,
                ranges.map(
                    ({ start, end }) =>
                        new vscode.Range(
                            start.line,
                            start.column,
                            end.line,
                            end.column
                        )
                )
            );
        }
    }

    function schedule() {
        if (pending) clearTimeout(pending);
        source?.cancel();
        source?.dispose();
        if (vscode.window.activeColorTheme.kind !== vscode.ColorThemeKind.Dark)
            return;
        source = new vscode.CancellationTokenSource();
        const { token } = source;
        pending = setTimeout(() => {
            void refresh(token).catch((error: unknown) => {
                if (!token.isCancellationRequested)
                    console.error(
                        'OpenSCAD built-in highlighting failed',
                        error
                    );
            });
        }, 200);
    }
    function restart() {
        reset();
        schedule();
    }
    context.subscriptions.push(
        { dispose: reset },
        vscode.window.onDidChangeActiveColorTheme(restart),
        vscode.window.onDidChangeVisibleTextEditors(restart),
        vscode.workspace.onDidChangeConfiguration((e) => {
            if (e.affectsConfiguration('openscad')) restart();
        }),
        vscode.workspace.onDidChangeTextDocument((e) => {
            if (e.contentChanges.length && e.document.languageId === 'scad')
                schedule();
        })
    );
    schedule();
}
