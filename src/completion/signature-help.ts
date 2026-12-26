import { formatDocumentation } from 'openscad-language-core';

import type { BuiltinOptions } from '../hover/builtin-hover';
import { splitDocumentation } from '../hover/hover-documentation';
import type { LibraryAccess } from '../language/visit-libraries';
import { type Token, tokenize } from '../parser/tokenizer';
import { importedDocumentation, withLibraries } from './imported-completions';
import { parts } from './named-arguments';
import { symbolCompletions } from './symbol-completions';

function isCode(t: Token) {
    return t.kind !== 'lineComment' && t.kind !== 'blockComment';
}

function activeCall(tokens: Token[], offset: number) {
    const stack: { open: number; index: number }[] = [];
    for (const [i, t] of tokens.entries()) {
        if (t.start >= offset) break;
        if (['(', '[', '{'].includes(t.value))
            stack.push({ open: i, index: 0 });
        else if ([')', ']', '}'].includes(t.value)) stack.pop();
        else if (t.value === ',' && stack.length)
            stack[stack.length - 1].index++;
    }
    for (const { open, index } of stack.reverse()) {
        if (tokens[open].value === '{') return;
        const callee = tokens[open - 1];
        if (tokens[open].value !== '(' || callee?.kind !== 'identifier')
            continue;
        if (['module', 'function', '.'].includes(tokens[open - 2]?.value))
            return;
        const groups = parts(tokens, open + 1);
        const current = groups[index] ?? [];
        const named = current[1]?.value === '=' ? current[0].value : undefined;
        return { callee, index, named, groups };
    }
}

function localDocs(text: string, offset: number) {
    const lines = text.slice(0, offset).trimEnd().split(/\r?\n/);
    lines.pop();
    let start = lines.length;
    while (start && /^\s*\/\//.test(lines[start - 1])) start--;
    return formatDocumentation(lines.slice(start).join('\n'));
}

function descriptions(markdown: string) {
    const docs = new Map<string, string>();
    const section = markdown.split(/^\*\*Arguments\*\*\s*$/m)[1];
    if (section)
        for (const line of section.trim().split('\n')) {
            if (!line.startsWith('|')) break;
            const cells = /^\|\s*([^|]+)\|(.+)\|$/.exec(line);
            if (!cells) continue;
            for (const match of cells[1].matchAll(/\x60(\$?\w+)\x60/g))
                docs.set(match[1], cells[2].trim().replaceAll('\\|', '|'));
        }
    return docs;
}

export async function signatureAt(
    filename: string,
    text: string,
    offset: number,
    access: LibraryAccess,
    options: BuiltinOptions = {}
) {
    const all = tokenize(text);
    if (
        all.some(
            (t) =>
                !isCode(t) &&
                t.start < offset &&
                (offset < t.end ||
                    (offset === t.end &&
                        (t.kind === 'lineComment' || !t.value.endsWith('*/'))))
        )
    )
        return;
    const call = activeCall(all.filter(isCode), offset);
    if (!call || access.cancelled()) return;
    const context = symbolCompletions(text, call.callee.start, options);
    if (!context) return;
    const kind = context.statement ? 'module' : 'function';
    const entries = await withLibraries(filename, context, access);
    const entry = entries.find(
        (e) => e.kind === kind && e.name === call.callee.value
    );
    if (!entry || entry.parameters === undefined || access.cancelled()) return;
    const raw =
        'library' in entry
            ? (await importedDocumentation(entry, access))?.documentation
            : 'declaration' in entry
              ? localDocs(text, entry.declaration)
              : undefined;
    const docs = descriptions(raw ?? '');
    const synopsis =
        'synopsis' in entry ? entry.synopsis : splitDocumentation(raw).synopsis;
    let label = kind + ' ' + entry.name + '(';
    const parameters: {
        name: string;
        range: [number, number];
        documentation?: string;
    }[] = [];
    function append(source: string) {
        for (const group of parts(tokenize(source).filter(isCode), 0)) {
            if (!group.length) continue;
            const detail = source
                .slice(group[0].start, group[group.length - 1].end)
                .replace(/\s*\r?\n\s*/g, ' ');
            const name = detail === '...' ? detail : group[0].value;
            if (parameters.length) label += ', ';
            const start = label.length;
            label += detail;
            parameters.push({
                name,
                range: [start, label.length],
                documentation: docs.get(name),
            });
        }
    }
    append(entry.parameters);
    if ('named' in entry && entry.named) append(entry.named);
    let active = call.index;
    if (call.named) active = parameters.findIndex((p) => p.name === call.named);
    else if (parameters[0]?.name === '...') active = 0;
    else if (
        call.groups.slice(0, call.index).some((g) => g[1]?.value === '=')
    ) {
        const used = new Set(
            call.groups
                .slice(0, call.index)
                .map((g, i) =>
                    g[1]?.value === '=' ? g[0].value : parameters[i]?.name
                )
        );
        active = parameters.findIndex((p) => !used.has(p.name));
    }
    return {
        label: label + ')',
        parameters,
        active:
            active < 0 || active >= parameters.length
                ? parameters.length
                : active,
        synopsis,
    };
}
