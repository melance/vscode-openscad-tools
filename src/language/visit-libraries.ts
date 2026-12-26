import { resolve } from 'node:path';
import {
    type ImportSite,
    type ParseResult,
    resolveImport,
    symbols,
} from 'openscad-language-core';

export interface LibraryDocument {
    result: ParseResult;
    text: string;
}

export interface LibraryAccess {
    paths(): Promise<readonly string[]>;
    read(filename: string): Promise<LibraryDocument | undefined>;
    cancelled(): boolean;
    configuration?(filename: string): Promise<string | undefined>;
    location?(filename: string, line: number, column: number): string;
}

export function libraryKey(filename: string): string {
    const full = resolve(filename);
    return process.platform === 'win32' ? full.toLowerCase() : full;
}

export async function visitLibraries(
    filename: string,
    rootImports: readonly Pick<ImportSite, 'kind' | 'filename'>[],
    access: LibraryAccess,
    allowUse: boolean,
    visit: (doc: LibraryDocument, throughUse: boolean) => Promise<boolean>
): Promise<void> {
    if (!rootImports.length || access.cancelled()) return;
    const paths = await access.paths();
    const visited = new Set([libraryKey(filename)]);
    const opened = new Map<string, LibraryDocument | undefined>();

    const used: string[] = [];

    async function available(candidate: string): Promise<boolean> {
        if (access.cancelled()) return false;
        const id = libraryKey(candidate);
        if (!opened.has(id)) opened.set(id, await access.read(candidate));
        return !!opened.get(id);
    }

    // Includes export declarations. A used file exports its own and included
    // callables, but does not re-export names from its own use directives.
    async function search(
        file: string,
        imports: readonly Pick<ImportSite, 'kind' | 'filename'>[],
        throughUse: boolean
    ): Promise<boolean> {
        for (let i = imports.length - 1; i >= 0; i--) {
            if (access.cancelled()) return false;
            const entry = imports[i];
            if (entry.kind === 'use' && (throughUse || !allowUse)) continue;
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
        return false;
    }

    async function inspect(
        file: string,
        throughUse: boolean
    ): Promise<boolean> {
        const id = libraryKey(file);
        if (visited.has(id) || access.cancelled()) return false;
        visited.add(id);
        const doc = opened.get(id);
        if (!doc?.result.ast) return false;
        if (await visit(doc, throughUse)) return true;
        return search(file, symbols(doc.result.ast).imports, throughUse);
    }

    const included = await search(filename, rootImports, false);
    if (included) return;
    for (const file of used) {
        const found = await inspect(file, true);
        if (found) return;
    }
}
