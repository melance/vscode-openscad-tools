import {
    getAssignment,
    getLeadingComments,
    type ParseResult,
    symbols,
} from 'openscad-language-core';

import {
    documentSymbols,
    type OutlineSymbol,
} from '../language/document-symbols';

export interface Templates {
    module: string[];
    function: string[];
    variable: string[];
    argument: string;
    argumentsHeader: string;
}

export interface Declaration {
    kind: OutlineSymbol['kind'];
    name: string;
    start: number;
    documented: boolean;
    parameters: { name: string; defaultValue: string }[];
}

const outlines = new WeakMap<ParseResult, OutlineSymbol[]>();
const targets = new WeakMap<OutlineSymbol, Declaration>();

// Prefer a declaration on the cursor line or directly below an empty line.
// Otherwise use the innermost declaration containing the cursor.
export function declarationAt(
    result: ParseResult,
    text: string,
    offset: number
): Declaration | undefined {
    if (!result.ast) return;
    const line = text.lastIndexOf('\n', offset - 1) + 1;
    const end = text.indexOf('\n', offset);
    const blank = !text.slice(line, end < 0 ? text.length : end).trim();
    const cursor = blank
        ? offset + (text.slice(offset).match(/^\s*/)?.[0].length ?? 0)
        : offset;
    function pick(items: OutlineSymbol[]): OutlineSymbol | undefined {
        for (const item of items) {
            if (
                (item.start <= cursor && cursor <= item.end) ||
                (item.start >= offset &&
                    item.start < (end < 0 ? text.length : end) &&
                    !text.slice(offset, item.start).trim())
            ) {
                return pick(item.children) ?? item;
            }
        }
        return;
    }
    let outline = outlines.get(result);
    if (!outline) {
        outline = documentSymbols(result);
        outlines.set(result, outline);
    }
    const item = pick(outline);
    if (!item) return;
    const cached = targets.get(item);
    if (cached) return cached;
    const declarations = symbols(result.ast).declarations;
    const owner = declarations.find(
        (d) => d.token.span.start.char === item.nameStart
    );
    if (!owner) return;
    const parameters = declarations
        .filter((d) => d.kind === 'parameter' && d.owner === owner)
        .map((d) => {
            const assignment = getAssignment(d) ?? '';
            return {
                name: d.name,
                defaultValue: assignment
                    .slice(assignment.indexOf('=') + 1)
                    .trim()
                    .replace(/\r?\n\s*/g, ' '),
            };
        });
    const target = {
        kind: item.kind,
        name: item.name,
        start: item.start,
        parameters,
        documented: !!getLeadingComments(owner),
    };
    targets.set(item, target);
    return target;
}

function escapeSnippet(text: string) {
    return text.replace(/[\\$}]/g, (character) => '\\' + character);
}

export function documentationSnippet(
    declaration: Declaration,
    templates: Templates
) {
    const { kind, name, parameters } = declaration;
    const names = parameters.map((p) => p.name).join(', ');
    const call = name + '(' + names + ')';
    const usage =
        kind === 'module'
            ? call + ';'
            : kind === 'function'
              ? 'result = ' + call + ';'
              : name;
    const lines = templates[kind];
    if (
        !Array.isArray(lines) ||
        !lines.every((line) => typeof line === 'string') ||
        typeof templates.argument !== 'string' ||
        typeof templates.argumentsHeader !== 'string'
    )
        throw new Error('Check openscad.documentationTemplates in Settings.');
    let tab = 0;
    function render(line: string, param?: Declaration['parameters'][number]) {
        const fields = new Map([
            ['name', name],
            ['kind', kind],
            ['parameters', names],
            ['usage', usage],
            ['argument', param?.name ?? ''],
            ['default', param?.defaultValue ?? ''],
        ]);
        let output = '',
            last = 0;
        for (const match of line.matchAll(/\{\{([^{}]+)\}\}/g)) {
            output += escapeSnippet(line.slice(last, match.index));
            const key = match[1].trim();
            if (key.startsWith('edit:'))
                output +=
                    '$' +
                    '{' +
                    ++tab +
                    ':' +
                    escapeSnippet(key.slice(5).trim()) +
                    '}';
            else output += escapeSnippet(fields.get(key) ?? match[0]);
            last = match.index + match[0].length;
        }
        return output + escapeSnippet(line.slice(last));
    }
    return lines
        .flatMap((line) => {
            if (line.trim() !== '{{arguments}}') return [render(line)];
            if (!parameters.length || !templates.argument) return [];
            return [
                ...(templates.argumentsHeader
                    ? [render(templates.argumentsHeader)]
                    : []),
                ...parameters.map((p) => render(templates.argument, p)),
            ];
        })
        .join('\n');
}

export function regionLines(start: number, end: number, endColumn: number) {
    return {
        first: start,
        last: end > start && endColumn === 0 ? end - 1 : end,
    };
}
