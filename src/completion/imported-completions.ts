import {
    getHoverInfo,
    getSignature,
    type ImportSite,
    type ParseResult,
    symbols,
} from 'openscad-language-core';

import { documented } from '../hover/find-hover';
import {
    type LibraryAccess,
    type LibraryDocument,
    visitLibraries,
} from '../language/visit-libraries';
import type { Token } from '../parser/tokenizer';
import { argumentItems } from './named-arguments';
import type { symbolCompletions } from './symbol-completions';

export interface Exported {
    name: string;
    kind: 'module' | 'function' | 'variable';
    parameters?: string;
    signature: string;
    offset: number;
}

const cache = new WeakMap<ParseResult, Exported[]>();
function declarations(result: ParseResult) {
    const cached = cache.get(result);
    if (cached) return cached;
    if (!result.ast) return [];
    const index = symbols(result.ast);
    const entries: Exported[] = [];
    for (const site of index.declarations) {
        const { kind, name } = site;
        if (site.scope !== index.root || kind === 'parameter') continue;
        const signature =
            kind === 'variable' ? undefined : getSignature(site)?.text;
        entries.push({
            name,
            kind,
            signature: signature ?? kind + ' ' + name,
            parameters: signature?.slice(signature.indexOf('(') + 1, -1).trim(),
            offset: site.token.span.start.char,
        });
    }
    cache.set(result, entries);
    return entries;
}

// The active document often has an unfinished expression and no usable AST.
export function importsFrom(tokens: readonly Token[]) {
    const imports: Pick<ImportSite, 'kind' | 'filename'>[] = [];
    for (const [i, t] of tokens.entries()) {
        if (t.kind !== 'includePath' || !t.value.endsWith('>')) continue;
        const kind = tokens[i - 1]?.value;
        if (kind === 'include' || kind === 'use')
            imports.push({ kind, filename: t.value.slice(1, -1) });
    }
    return imports;
}

export async function withLibraries(
    filename: string,
    context: NonNullable<ReturnType<typeof symbolCompletions>>,
    access: LibraryAccess
) {
    const key = (entry: { name: string; kind: string }) =>
        (entry.kind === 'module' ? 'module:' : 'value:') + entry.name;
    const { call } = context;
    let target: Exported | undefined;
    const taken = new Set(
        context.entries.filter((e) => 'declaration' in e).map(key)
    );
    const imported = new Map<string, Exported & { library: LibraryDocument }>();
    await visitLibraries(
        filename,
        context.imports,
        access,
        true,
        async (library, throughUse) => {
            for (const entry of declarations(library.result)) {
                if (
                    call &&
                    !target &&
                    entry.kind === call.kind &&
                    entry.name === call.position.callee.value
                )
                    target = entry;
                if (
                    entry.kind === 'variable'
                        ? throughUse
                        : entry.kind !==
                          (context.statement ? 'module' : 'function')
                )
                    continue;
                if (context.special && !entry.name.startsWith('$')) continue;
                const id = key(entry);
                if (!taken.has(id) && !imported.has(id))
                    imported.set(id, { ...entry, library });
            }
            return false;
        }
    );
    const signature = call?.local ?? target ?? call?.builtin;
    return [
        ...(call && signature ? argumentItems(call.position, signature) : []),
        ...context.entries.filter((e) => !imported.has(key(e))),
        ...imported.values(),
    ];
}

export async function importedDocumentation(
    entry: Exported & { library: LibraryDocument },
    access: LibraryAccess
) {
    const { result, text } = entry.library;
    const info = getHoverInfo(result, entry.offset);
    if (info) return documented(info, result, access, text);
}
