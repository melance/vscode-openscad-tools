import {
    customizerParameters,
    formatDocumentation,
    getHoverInfo,
    type HoverInfo,
    type ParseResult,
    siteAt,
    symbols,
    toSourceRange,
} from 'openscad-language-core';

import { importedDeclaration } from '../language/find-definition';
import { type LibraryAccess } from '../language/visit-libraries';
import { builtinHover, type BuiltinOptions } from './builtin-hover';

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
export async function documented(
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
    if (local) {
        const info = await documented(local, result, access);
        if (info.kind !== 'variable') return info;
        const customizer = customizerParameters(result).get(
            info.declarationRange.start.offset
        );
        return customizer ? { ...info, customizer } : info;
    }
    const site = siteAt(result, offset);
    if (!site || site.isLabel) return;
    const found = await importedDeclaration(
        symbols(result.ast),
        filename,
        site,
        access
    );
    if (!found || access.cancelled()) return;
    const { doc, declaration } = found;
    const info = getHoverInfo(doc.result, declaration.token.span.start.char);
    if (info)
        return documented(
            { ...info, range: toSourceRange(site.token.span) },
            doc.result,
            access,
            doc.text
        );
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
