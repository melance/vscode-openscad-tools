import { basename } from 'node:path';
import type { HoverInfo, SymbolScope } from 'openscad-language-core';
import * as vscode from 'vscode';

/** Formats the complete hierarchy of an enclosing scope. */
function formatScope(scope: SymbolScope): string {
    if (scope.kind === 'global' || scope.kind === 'local') {
        return scope.kind;
    }

    if (!('parent' in scope || 'name' in scope)) {
        return 'anonymous function';
    }

    const name = scope.name ? `${scope.name}()` : 'anonymous function';

    return scope.parent ? `${formatScope(scope.parent)} → ${name}` : name;
}

/** Renders language core hover information as Markdown. */
export function renderHover(info: HoverInfo): vscode.MarkdownString {
    const markdown = new vscode.MarkdownString();

    markdown.isTrusted = false;

    // Symbol classification
    markdown.appendMarkdown(`*(${info.kind})* **${info.name}**`);
    markdown.appendMarkdown('\n\n');

    // Declaration scope
    if (info.kind === 'variable' || info.kind === 'parameter') {
        markdown.appendMarkdown('*Scope:* ');
        markdown.appendText(formatScope(info.scope));
        markdown.appendMarkdown('\n\n');
    }

    // Assignment expression or declaration signature
    const expression =
        info.kind === 'variable' ? info.assignment : info.signature?.text;

    if (expression) {
        markdown.appendCodeblock(expression, 'scad');
    }

    // Documentation
    if (info.documentation) {
        markdown.appendMarkdown('\n\n');
        markdown.appendMarkdown(info.documentation);
    }

    // Declaration location
    const filename = basename(info.filename);
    const line = info.declarationRange.start.line + 1;
    const column = info.declarationRange.start.column + 1;

    const uri = vscode.Uri.file(info.filename).with({
        fragment: `L${line},${column}`,
    });

    markdown.appendMarkdown('\n\n---\n\n');
    markdown.appendMarkdown('[');
    markdown.appendText(`${filename}:${line}`);
    markdown.appendMarkdown(`](<${uri.toString()}>)`);

    return markdown;
}
