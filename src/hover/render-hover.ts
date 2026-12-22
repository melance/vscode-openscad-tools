import { basename } from 'node:path';
import type { HoverInfo, SymbolScope } from 'openscad-language-core';
import * as vscode from 'vscode';

/** Builds the qualified name prefix for an enclosing scope. */
function scopePrefix(scope: SymbolScope): string {
    if (scope.kind === 'module' || scope.kind === 'function') {
        const parent = scope.parent ? scopePrefix(scope.parent) : '';
        const name = scope.name ?? '<anonymous>';

        return `${parent}${name}.`;
    }

    return '';
}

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

/** Formats the classification and fully qualified declaration. */
function formatHeader(info: HoverInfo): string {
    const prefix = scopePrefix(info.scope);

    switch (info.kind) {
        case 'variable':
        case 'parameter': {
            return `(${info.kind}) ${prefix}${info.assignment ?? info.name}`;
        }

        case 'module':
        case 'function': {
            const signature = info.signature;

            if (!signature) {
                return `${info.kind} ${prefix}${info.name}`;
            }

            const offset =
                info.declarationRange.start.offset -
                signature.range.start.offset;

            const before = signature.text.slice(0, offset);
            const after = signature.text.slice(offset);

            return `${before}${prefix}${after}`;
        }
    }
}

/** Renders language core hover information as Markdown. */
export function renderHover(info: HoverInfo): vscode.MarkdownString {
    const markdown = new vscode.MarkdownString();

    markdown.isTrusted = false;

    // Classification and declaration
    markdown.appendCodeblock(formatHeader(info), 'scad');

    // Owning declaration for parameters
    if (info.kind === 'parameter' && info.signature) {
        markdown.appendCodeblock(info.signature.text, 'scad');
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

    markdown.appendMarkdown('\n\n[');
    markdown.appendText(`${filename}:${line}`);
    markdown.appendMarkdown(`](<${uri.toString()}>)`);

    return markdown;
}
