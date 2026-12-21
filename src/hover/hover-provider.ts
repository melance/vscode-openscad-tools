import { getHoverInfo } from 'openscad-language-core';
import * as vscode from 'vscode';

import { getParseResult } from '../language/parse-cache';
import { renderHover } from './render-hover';

/** Registers OpenSCAD hover support. */
export function registerHover(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
        vscode.languages.registerHoverProvider('scad', new ScadHoverProvider())
    );
}

/** Provides hover information for OpenSCAD identifiers. */
export class ScadHoverProvider implements vscode.HoverProvider {
    public provideHover(
        document: vscode.TextDocument,
        position: vscode.Position,
        token: vscode.CancellationToken
    ): vscode.Hover | undefined {
        if (token.isCancellationRequested) return undefined;

        const result = getParseResult(document);
        const offset = document.offsetAt(position);
        const info = getHoverInfo(result, offset);

        if (!info) return undefined;

        const range = new vscode.Range(
            document.positionAt(info.range.start.offset),
            document.positionAt(info.range.end.offset)
        );

        return new vscode.Hover(renderHover(info), range);
    }
}
