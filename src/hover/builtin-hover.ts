import {
    type ParseResult,
    siteAt,
    symbols,
    tokenAt,
    toSourceRange,
} from 'openscad-language-core';

import {
    type BuiltinKind,
    type BuiltinTarget,
    catalog,
} from '../builtins/catalog';

export interface BuiltinOptions {
    target?: BuiltinTarget;
    experimental?: readonly string[];
}

export function builtinHover(
    result: ParseResult,
    offset: number,
    options: BuiltinOptions = {}
) {
    const token = tokenAt(result.tokens, offset);
    if (!token) return;
    const { start, end } = token.span;
    const name = start.file?.code.slice(start.char, end.char);
    if (!name || !/^\$?[A-Za-z_]\w*$/.test(name)) return;

    const site = result.ast && siteAt(result, offset);
    let kind: BuiltinKind;
    if (site && result.ast) {
        if (
            site.isLabel ||
            site.kind === 'parameter' ||
            symbols(result.ast).resolveDeclaration(site).status !== 'unresolved'
        )
            return;
        kind =
            site.kind === 'variable' && name === 'PI' ? 'constant' : site.kind;
    } else {
        // The parser models legacy assign() as a binding scope without a call site.
        if (name === 'assign' && result.ast) {
            const i = result.tokens.indexOf(token);
            const previous = result.tokens[i - 1];
            if (
                previous?.lexeme === '.' ||
                result.tokens[i + 1]?.lexeme !== '('
            )
                return;
            kind = 'module';
        } else {
            // In expressions these two keywords have no call site in the parser.
            kind =
                name === 'echo' || name === 'assert' ? 'function' : 'keyword';
        }
    }

    const target = options.target ?? '2021.01';
    const entry = catalog.find(
        ({ kind: category, name: identifier, availability }) =>
            category === kind &&
            identifier === name &&
            (availability === 'both' ||
                availability === target ||
                (availability === 'roof' &&
                    target === 'nightly' &&
                    options.experimental?.includes('roof')))
    );
    if (!entry) return;
    const { synopsis, manual: page, availability, parameters, named } = entry;
    const signature =
        parameters === undefined
            ? name
            : kind + ' ' + name + '(' + parameters + ')';
    const version = target === 'nightly' ? 'Nightly' : target;
    return {
        builtin: true as const,
        kind,
        name,
        signature,
        synopsis,
        description: entry.description,
        usage: entry.usage,
        deprecated: entry.deprecated,
        named,
        range: toSourceRange(token.span),
        availability:
            version + (availability === 'roof' ? ' (experimental)' : ''),
        url: page
            ? 'https://en.wikibooks.org/wiki/OpenSCAD_User_Manual/' + page
            : 'https://openscad.org/cheatsheet/',
    };
}

export type BuiltinHover = NonNullable<ReturnType<typeof builtinHover>>;
