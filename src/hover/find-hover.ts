import { resolve } from 'node:path';
import {
    formatDocumentation,
    getHoverInfo,
    type HoverInfo,
    type ParseResult,
    resolveImport,
    siteAt,
    symbols,
    toSourceRange,
} from 'openscad-language-core';

import { builtinHover, type BuiltinOptions } from './builtin-hover';

interface LibraryDocument {
    result: ParseResult;
    text: string;
}

interface LibraryAccess {
    paths(): Promise<readonly string[]>;
    read(filename: string): Promise<LibraryDocument | undefined>;
    cancelled(): boolean;
    configuration?(filename: string): Promise<string | undefined>;
    location?(filename: string, line: number, column: number): string;
}

function key(filename: string): string {
    const full = resolve(filename);
    return process.platform === 'win32' ? full.toLowerCase() : full;
}

// BOSL2 sometimes separates its named documentation block from the declaration.
function libraryDocumentation(
    info: HoverInfo,
    text: string
): string | undefined {
    const start =
        info.signature?.range.start.offset ??
        info.declarationRange.start.offset;
    const lines = text.slice(0, start).trimEnd().split(/\r?\n/);
    let first = lines.length;
    while (first && /^\s*\/\//.test(lines[first - 1])) first--;
    const block = lines.slice(first).join('\n');
    const title =
        /^\s*\/\/\s*(Module|Function|Function&Module|Constant|Variable):\s*(\$?\w+)/m.exec(
            block
        );
    if (!title || title[2] !== info.name) return;
    const kind = title[1].toLowerCase();
    if (
        kind === info.kind ||
        (kind === 'function&module' && info.kind !== 'variable') ||
        (kind === 'constant' && info.kind === 'variable')
    )
        return block;
}

/** Render in the declaration's context, even for an imported symbol. */
async function documented(
    info: HoverInfo,
    result: ParseResult,
    access: LibraryAccess,
    source?: string
): Promise<HoverInfo> {
    const raw =
        info.rawDocumentation ?? (source && libraryDocumentation(info, source));
    if (!raw) return info;
    if (
        !/^\s*\/\/\s*(?:Function&Module|Function|Module|Constant|Variable):/.test(
            raw
        )
    )
        return info;
    const configuration = await access.configuration?.(info.filename);
    const documentation = formatDocumentation(raw, {
        configuration,
        reference(name) {
            if (!result.ast || !access.location) return;
            const index = symbols(result.ast);
            const callable = name.endsWith('()');
            const identifier = callable ? name.slice(0, -2) : name;
            const matches = index.declarations.filter(
                (item) =>
                    item.scope === index.root &&
                    item.name === identifier &&
                    (callable
                        ? item.kind === 'module' || item.kind === 'function'
                        : item.kind === 'variable')
            );
            if (matches.length !== 1) return;
            const { line, col } = matches[0].token.span.start;
            return access.location(info.filename, line + 1, col + 1);
        },
    });
    return { ...info, documentation };
}

/** Resolve a reference locally first, then follow the importing document's search paths. */
export async function findHover(
    filename: string,
    result: ParseResult,
    offset: number,
    access: LibraryAccess
): Promise<HoverInfo | undefined> {
    if (access.cancelled() || !result.ast) return;
    const local = getHoverInfo(result, offset);
    if (local) return documented(local, result, access);
    const site = siteAt(result, offset);
    const index = symbols(result.ast);
    if (
        !site ||
        site.isLabel ||
        !index.imports.length ||
        index.resolveDeclaration(site).status !== 'unresolved'
    )
        return;

    const paths = await access.paths();
    const visited = new Set([key(filename)]);
    const opened = new Map<string, LibraryDocument | undefined>();
    const range = toSourceRange(site.token.span);
    const used: string[] = [];

    async function available(candidate: string): Promise<boolean> {
        if (access.cancelled()) return false;
        const id = key(candidate);
        if (!opened.has(id)) opened.set(id, await access.read(candidate));
        return !!opened.get(id);
    }

    // Includes export declarations. A used file exports its own and included
    // callables, but does not re-export names from its own use directives.
    async function search(
        file: string,
        parsed: ParseResult,
        throughUse: boolean
    ): Promise<HoverInfo | undefined> {
        if (!parsed.ast || access.cancelled()) return;
        const current = symbols(parsed.ast);
        const imports = current.imports;
        for (let i = imports.length - 1; i >= 0; i--) {
            if (access.cancelled()) return;
            const entry = imports[i];
            if (
                entry.kind === 'use' &&
                (throughUse || site?.kind === 'variable')
            )
                continue;
            const target = await resolveImport(
                file,
                entry.filename,
                paths,
                available
            );
            if (!target || access.cancelled()) continue;
            if (entry.kind === 'use') {
                used.push(target);
                continue;
            }
            const found = await inspect(target, throughUse);
            if (found) return found;
        }
    }

    async function inspect(
        file: string,
        throughUse: boolean
    ): Promise<HoverInfo | undefined> {
        const id = key(file);
        if (visited.has(id) || access.cancelled()) return;
        visited.add(id);
        const doc = opened.get(id);
        if (!doc?.result.ast || !site) return;
        const library = symbols(doc.result.ast);
        const declaration = library
            .definitions(site.kind, site.name)
            .find(
                (item) => item.scope === library.root && item.kind === site.kind
            );
        if (declaration) {
            const info = getHoverInfo(
                doc.result,
                declaration.token.span.start.char
            );
            if (info)
                return documented(
                    { ...info, range },
                    doc.result,
                    access,
                    doc.text
                );
        }
        return search(file, doc.result, throughUse);
    }

    const included = await search(filename, result, false);
    if (included) return included;
    for (const file of used) {
        const found = await inspect(file, true);
        if (found) return found;
    }
}

/** Built-ins are the last choice after lexical and library declarations. */
export async function findEditorHover(
    filename: string,
    result: ParseResult,
    offset: number,
    access: LibraryAccess,
    options: BuiltinOptions = {}
) {
    const declaration = await findHover(filename, result, offset, access);
    if (access.cancelled()) return;
    return declaration ?? builtinHover(result, offset, options);
}
