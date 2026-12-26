import {
    type ParseResult,
    type SourceRange,
    symbols,
    toSourceRange,
} from 'openscad-language-core';

import { availableBuiltins, type BuiltinOptions } from '../hover/builtin-hover';
import {
    type LibraryAccess,
    visitLibraries,
} from '../language/visit-libraries';

export function builtinOpacity(percent: number) {
    return String((100 - Math.min(50, Math.max(0, percent))) / 100);
}

// Module names and expression values occupy separate namespaces.
function key(kind: string, name: string) {
    return (kind === 'module' ? 'module:' : 'value:') + name;
}

export async function builtinRanges(
    filename: string,
    result: ParseResult,
    options: BuiltinOptions,
    access: LibraryAccess
) {
    if (!result.ast || access.cancelled()) return [];
    const index = symbols(result.ast);
    const supported = new Set(
        availableBuiltins(options)
            .filter((e) => e.kind !== 'keyword')
            .map(
                (e) =>
                    (e.kind === 'constant' ? 'variable' : e.kind) + ':' + e.name
            )
    );
    const candidates = new Map<string, SourceRange[]>();
    for (const [i, token] of result.tokens.entries()) {
        const name = token.lexeme;
        const site = index.siteForToken(token);
        let kind = site?.kind;
        if (site) {
            if (
                site.isLabel ||
                site.kind === 'parameter' ||
                index.resolveDeclaration(site).status !== 'unresolved'
            )
                continue;
        } else if (
            ['echo', 'assert', 'assign'].includes(name) &&
            result.tokens[i + 1]?.lexeme === '(' &&
            result.tokens[i - 1]?.lexeme !== '.'
        ) {
            kind = name === 'assign' ? 'module' : 'function';
        }
        if (!kind || !supported.has(kind + ':' + name)) continue;
        const id = key(kind, name);
        const ranges = candidates.get(id) ?? [];
        ranges.push(toSourceRange(token.span));
        candidates.set(id, ranges);
    }
    if (!candidates.size) return [];
    // Resolve all possible library overrides in a single traversal.
    await visitLibraries(
        filename,
        index.imports,
        access,
        true,
        async (doc, throughUse) => {
            if (!doc.result.ast) return false;
            const library = symbols(doc.result.ast);
            for (const item of library.declarations) {
                if (
                    item.scope !== library.root ||
                    item.kind === 'parameter' ||
                    (throughUse && item.kind === 'variable')
                )
                    continue;
                candidates.delete(key(item.kind, item.name));
            }
            return candidates.size === 0;
        }
    );
    return access.cancelled() ? [] : [...candidates.values()].flat();
}
