import {
    siteAt,
    type SourceRange,
    symbols,
    type SymbolSite,
    toSourceRange,
} from 'openscad-language-core';

import { importedDeclaration } from './find-definition';
import {
    type LibraryAccess,
    type LibraryDocument,
    libraryKey,
    visitLibraries,
} from './visit-libraries';

export interface ReferenceLocation {
    filename: string;
    range: SourceRange;
}

export async function findReferences(
    filename: string,
    current: LibraryDocument,
    offset: number,
    includeDeclaration: boolean,
    access: LibraryAccess,
    workspace: () => Promise<readonly string[]>
) {
    if (access.cancelled() || !current.result.ast) return [];
    const site = siteAt(current.result, offset);
    if (!site) return [];
    // A single parse per file keeps declaration identity stable across import paths.
    const documents = new Map<string, LibraryDocument | undefined>([
        [libraryKey(filename), current],
    ]);
    const files = new Set([filename]);
    const cached: LibraryAccess = {
        ...access,
        async read(file) {
            const id = libraryKey(file);
            if (!documents.has(id)) {
                const doc = await access.read(file);
                documents.set(id, doc);
                if (doc) files.add(file);
            }
            return documents.get(id);
        },
    };
    const root = symbols(current.result.ast);
    const resolution = root.resolveDeclaration(site);
    if (resolution.status === 'ambiguous') return [];
    const target =
        resolution.status === 'resolved'
            ? resolution.declaration
            : (await importedDeclaration(root, filename, site, cached))
                  ?.declaration;
    if (!target || access.cancelled()) return [];
    const locations: ReferenceLocation[] = [];
    function add(item: SymbolSite) {
        const span = item.token.span;
        locations.push({
            filename: span.start.file?.path ?? filename,
            range: toSourceRange(span),
        });
    }
    if (includeDeclaration) add(target);
    const exported = !(target.owner ?? target).scope.parent;
    if (exported) {
        // Include dependencies outside the workspace as well as reverse importers.
        await visitLibraries(
            filename,
            root.imports,
            cached,
            true,
            async () => false
        );
        if (access.cancelled()) return [];
        for (const file of await workspace()) files.add(file);
    }
    const seen = new Set<string>();
    for (const file of files) {
        if (access.cancelled()) return [];
        const id = libraryKey(file);
        if (seen.has(id)) continue;
        seen.add(id);
        const doc = await cached.read(file);
        if (!doc?.text.includes(target.name) || !doc.result.ast) continue;
        const index = symbols(doc.result.ast);
        const candidates = index.sites(target.kind, target.name);
        const labels =
            target.kind === 'parameter'
                ? index.labels.filter(
                      (label) =>
                          label.name === target.name &&
                          label.owner?.name === target.owner?.name &&
                          label.owner?.kind === target.owner?.kind
                  )
                : [];
        const imports = new Map<string, SymbolSite | undefined>();
        for (const candidate of [...candidates, ...labels]) {
            if (access.cancelled()) return [];
            const local = index.resolveDeclaration(candidate);
            if (local.status === 'resolved') {
                if (local.declaration === target) add(candidate);
                continue;
            }
            if (!exported || local.status === 'ambiguous') continue;
            if (
                candidate.isLabel &&
                candidate.owner &&
                index.resolveDeclaration(candidate.owner).status !==
                    'unresolved'
            )
                continue;
            if (target.kind === 'parameter' && !candidate.isLabel) continue;
            const key = candidate.isLabel ? 'label' : candidate.kind;
            if (!imports.has(key))
                imports.set(
                    key,
                    (await importedDeclaration(index, file, candidate, cached))
                        ?.declaration
                );
            if (imports.get(key) === target) add(candidate);
        }
    }
    return access.cancelled() ? [] : locations;
}
