import { basename } from 'node:path';
import type { HoverInfo, SymbolScope } from 'openscad-language-core';
import * as vscode from 'vscode';

import type { BuiltinHover } from './builtin-hover';
import { splitDocumentation } from './hover-documentation';

/** Builds the qualified name prefix for an enclosing scope. */
function scopePrefix(scope: SymbolScope): string {
    if (scope.kind === 'module' || scope.kind === 'function') {
        const parent = scope.parent ? scopePrefix(scope.parent) : '';
        const name = scope.name ?? '<anonymous>';

        return `${parent}${name}.`;
    }

    return '';
}

/** Formats the classification and fully qualified declaration. */
function formatHeader(info: HoverInfo): string {
    const prefix = scopePrefix(info.scope);

    switch (info.kind) {
        case 'variable':
        case 'parameter': {
            return `(${info.customizer ? 'customizer' : info.kind}) ${prefix}${info.assignment ?? info.name}`;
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
export function renderHover(
    info: HoverInfo | Omit<BuiltinHover, 'range'>,
    libraryPrefix?: (filename: string) => string
): vscode.MarkdownString {
    const markdown = new vscode.MarkdownString();

    markdown.isTrusted = false;

    if ('builtin' in info) {
        markdown.appendCodeblock(`(built-in) ${info.signature}`, 'scad');
        markdown.appendMarkdown('\n\n');
        if (info.deprecated) markdown.appendMarkdown('**Deprecated** · ');
        markdown.appendText(info.synopsis);
        markdown.appendMarkdown(
            '\n\n[OpenSCAD ' +
                info.availability +
                ' · built-in ' +
                info.kind +
                '](<' +
                info.url +
                '>)'
        );
        markdown.appendMarkdown('\n\n**Description**\n\n');
        markdown.appendText(info.description);
        markdown.appendMarkdown('\n\n**Usage**\n\n');
        markdown.appendCodeblock(info.usage.join('\n'), 'scad');

        if (info.named) {
            markdown.appendMarkdown('\n\n**Named arguments**\n\n');
            markdown.appendCodeblock(info.named, 'scad');
        }
        return markdown;
    }

    // Classification and declaration
    markdown.appendCodeblock(
        (libraryPrefix?.(info.filename) ?? '') + formatHeader(info),
        'scad'
    );

    // Owning declaration for parameters
    if (info.kind === 'parameter' && info.signature) {
        markdown.appendCodeblock(info.signature.text, 'scad');
    }

    const { synopsis, details } = splitDocumentation(
        info.documentation,
        info.kind
    );
    if (synopsis) {
        markdown.appendMarkdown('\n\n');
        markdown.appendMarkdown(synopsis);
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

    if (info.customizer) {
        const c = info.customizer;
        markdown.appendMarkdown('\n\n**Customizer**\n\n');
        const fields = [
            ['Group', c.group],
            ['Control', c.control],
            ['Default', JSON.stringify(c.defaultValue)],
        ];
        if (c.maximum !== undefined)
            fields.push(['Range', c.minimum + ' to ' + c.maximum]);
        if (c.step !== undefined) fields.push(['Step', String(c.step)]);
        if (c.maxLength !== undefined)
            fields.push(['Maximum length', String(c.maxLength)]);
        if (c.options)
            fields.push([
                'Options',
                c.options
                    .map((o) =>
                        o.value === o.label
                            ? o.value
                            : o.value + ' (' + o.label + ')'
                    )
                    .join(', '),
            ]);
        for (const [label, value] of fields) {
            markdown.appendMarkdown('- **' + label + '** — ');
            markdown.appendText(value);
            markdown.appendMarkdown('\n');
        }
    }
    if (details) {
        markdown.appendMarkdown('\n\n');
        markdown.appendMarkdown(details);
    }

    return markdown;
}
