import {
    importAt,
    type ParseResult,
    resolveImport,
    siteAt,
    type SymbolIndex,
    symbols,
    type SymbolSite,
    toSourceRange,
} from 'openscad-language-core';

import {
    type LibraryAccess,
    type LibraryDocument,
    visitLibraries,
} from './visit-libraries';

export async function importedDeclaration(
    index: SymbolIndex,
    filename: string,
    site: SymbolSite,
    access: LibraryAccess
) {
    const target = site.isLabel ? site.owner : site;
    if (
        !target ||
        !index.imports.length ||
        index.resolveDeclaration(target).status !== 'unresolved'
    )
        return;
    let match: { doc: LibraryDocument; declaration: SymbolSite } | undefined;
    await visitLibraries(
        filename,
        index.imports,
        access,
        target.kind !== 'variable',
        async (doc) => {
            if (!doc.result.ast) return false;
            const library = symbols(doc.result.ast);
            const candidates = library
                .definitions(target.kind, target.name)
                .filter(
                    (item) =>
                        item.scope === library.root && item.kind === target.kind
                );
            if (!candidates.length) return false;
            // Once the owner is found, never look up a missing argument on a different overload.
            if (candidates.length !== 1) return true;
            const owner = candidates[0];
            const matches = site.isLabel
                ? library
                      .definitions('parameter', site.name)
                      .filter(
                          (item) =>
                              item.kind === 'parameter' && item.owner === owner
                      )
                : [owner];
            if (matches.length === 1) match = { doc, declaration: matches[0] };
            return true;
        }
    );
    return match;
}

export async function findDefinition(
    filename: string,
    result: ParseResult,
    offset: number,
    access: LibraryAccess
) {
    if (access.cancelled() || !result.ast) return;
    const path = importAt(result, offset);
    if (path) {
        const file = await resolveImport(
            filename,
            path.filename,
            await access.paths(),
            async (candidate) =>
                !access.cancelled() && !!(await access.read(candidate))
        );
        if (file && !access.cancelled())
            return {
                filename: file,
                origin: toSourceRange(path.token.span),
                range: undefined,
                local: false,
            };
        return;
    }
    const site = siteAt(result, offset);
    if (!site) return;
    const index = symbols(result.ast);
    const resolution = index.resolveDeclaration(site);
    const origin = toSourceRange(site.token.span);
    if (resolution.status === 'resolved')
        return {
            filename,
            origin,
            range: toSourceRange(resolution.declaration.token.span),
            local: true,
        };
    if (resolution.status === 'ambiguous') return;
    const found = await importedDeclaration(index, filename, site, access);
    const token = found?.declaration.token;
    const file = token?.span.start.file?.path;
    if (token && file && !access.cancelled())
        return {
            filename: file,
            origin,
            range: toSourceRange(token.span),
            local: false,
        };
}
