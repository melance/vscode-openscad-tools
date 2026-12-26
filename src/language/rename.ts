import { type ParseResult, parseSource, siteAt } from 'openscad-language-core';

import { catalog } from '../builtins/catalog';
import { findDefinition } from './find-definition';
import { findReferences, type ReferenceLocation } from './find-references';
import {
    type LibraryAccess,
    type LibraryDocument,
    libraryKey,
} from './visit-libraries';

const keywords = new Set(
    catalog.filter((e) => e.kind === 'keyword').map((e) => e.name)
);
export async function renameTarget(
    filename: string,
    result: ParseResult,
    offset: number,
    access: LibraryAccess
) {
    const site = siteAt(result, offset);
    if (site) {
        const target = await findDefinition(filename, result, offset, access);
        if (target?.range) return { name: site.name, range: target.origin };
    }
    if (!access.cancelled())
        throw new Error(
            'Rename requires a unique user-defined declaration. Built-ins cannot be renamed.'
        );
}

export async function planRename(
    filename: string,
    current: LibraryDocument,
    offset: number,
    name: string,
    access: LibraryAccess,
    workspace: () => Promise<readonly string[]>
) {
    if (access.cancelled()) return;
    const original = siteAt(current.result, offset)?.name;
    if (!original) throw new Error('Select a declared symbol.');
    if (name === original) return [];
    if (!/^\$?[A-Za-z_]\w*$/.test(name) || keywords.has(name))
        throw new Error(
            'Enter a valid OpenSCAD identifier that is not a keyword.'
        );
    const docs = new Map<string, LibraryDocument | undefined>([
        [libraryKey(filename), current],
    ]);
    const snapshot: LibraryAccess = {
        ...access,
        async read(file) {
            const id = libraryKey(file);
            if (!docs.has(id)) docs.set(id, await access.read(file));
            return docs.get(id);
        },
    };
    let files: Promise<readonly string[]> | undefined;
    const list = () => (files ??= workspace());
    const locations = await findReferences(
        filename,
        current,
        offset,
        true,
        snapshot,
        list
    );
    if (access.cancelled()) return;
    if (!locations.length)
        throw new Error(
            'Cannot rename a built-in, unresolved or ambiguous symbol.'
        );
    const groups = new Map<string, ReferenceLocation[]>();
    for (const location of locations) {
        const id = libraryKey(location.filename);
        const group = groups.get(id) ?? [];
        group.push(location);
        groups.set(id, group);
    }
    // Reparse the proposed edits and require identical bindings at the shifted offsets.
    const expected = new Set<string>();
    const declaration = locations[0];
    let anchor = 0;
    const conflict = () =>
        new Error(
            'Renaming to "' +
                name +
                '" would cause a naming conflict or change which declaration a reference uses.'
        );
    for (const [id, group] of groups) {
        if (access.cancelled()) return;
        const doc = docs.get(id);
        if (!doc || doc.result.errors.length)
            throw new Error(
                'Resolve syntax errors in ' +
                    group[0].filename +
                    ' before renaming.'
            );
        let text = '',
            cursor = 0;
        for (const location of group.sort(
            (a, b) => a.range.start.offset - b.range.start.offset
        )) {
            const { start, end } = location.range;
            if (doc.text.slice(start.offset, end.offset) !== original)
                throw new Error('Source changed during rename. Try again.');
            text += doc.text.slice(cursor, start.offset);
            if (location === declaration) anchor = text.length;
            expected.add(id + '#' + text.length);
            text += name;
            cursor = end.offset;
        }
        text += doc.text.slice(cursor);
        const result = parseSource(group[0].filename, text);
        if (!result.ast || result.errors.length) throw conflict();
        docs.set(id, { text, result });
    }
    const updated = docs.get(libraryKey(declaration.filename));
    if (!updated) throw conflict();
    const after = await findReferences(
        declaration.filename,
        updated,
        anchor,
        true,
        snapshot,
        async () => [
            ...(await list()),
            ...locations.map((item) => item.filename),
        ]
    );
    if (access.cancelled()) return;
    for (const item of after)
        if (
            !expected.delete(
                libraryKey(item.filename) + '#' + item.range.start.offset
            )
        )
            throw conflict();
    if (expected.size) throw conflict();
    return locations;
}
