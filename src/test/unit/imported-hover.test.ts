import * as assert from 'node:assert/strict';
import { basename, resolve } from 'node:path';
import { parseSource } from 'openscad-language-core';

import { findHover } from '../../hover/find-hover';

const library = `// Module: cuboid()
// Synopsis: A cube.
// Side Effects:
//   See {{show_anchors()}}.

module cuboid(size) {}
// Module: show_anchors()
// Synopsis: Show anchors.
module show_anchors() {}
function twice(x) = x * 2;
width = 5;
module outer() { module hidden() {} }`;

function lookup(source: string, name: string, cancelled = false) {
    const file = resolve('main.scad');
    const files = new Map([
        [resolve('libs', 'BOSL2', 'std.scad'), 'include <shapes.scad>'],
        [
            resolve('libs', 'BOSL2', 'shapes.scad'),
            library + '\ninclude <std.scad>',
        ],
    ]);
    return findHover(
        file,
        parseSource(file, source),
        source.lastIndexOf(name),
        {
            configuration: async (filename) =>
                basename(filename) === 'shapes.scad'
                    ? 'DefineHeader(BulletList): Side Effects'
                    : undefined,
            location: (filename, line) => basename(filename) + '#L' + line,
            paths: async () => [resolve('libs')],
            cancelled: () => cancelled,
            async read(filename) {
                const text = files.get(filename);
                if (text) return { text, result: parseSource(filename, text) };
            },
        }
    );
}

suite('Imported symbol hover', () => {
    const header = 'include <BOSL2/std.scad>\n';
    const source = header + 'cuboid(5) show_anchors();';
    for (const name of ['cuboid', 'show_anchors']) {
        test(
            'resolves ' + name + ' and preserves the caller range',
            async () => {
                const info = await lookup(source, name);
                assert.ok(info);
                assert.equal(basename(info.filename), 'shapes.scad');
                assert.equal(info.range.start.offset, source.indexOf(name));
                assert.ok(info.documentation?.includes('**Synopsis**'));
                assert.ok(info.signature?.text.includes(name));
            }
        );
    }
    test('uses the declaration library configuration and line numbers', async () => {
        const info = await lookup(source, 'cuboid');
        const line = library
            .split('module show_anchors()')[0]
            .split('\n').length;
        assert.ok(
            info?.documentation?.includes(
                '- See [`show_anchors()`](<shapes.scad#L' + line + '>).'
            )
        );
    });

    test('use exposes callables but hides included variables', async () => {
        const used = 'use <BOSL2/std.scad>\ncuboid(twice(width));';
        assert.equal((await lookup(used, 'twice'))?.kind, 'function');
        assert.equal((await lookup(used, 'cuboid'))?.kind, 'module');
        assert.equal(await lookup(used, 'width'), undefined);
        assert.equal((await lookup(header + used, 'width'))?.kind, 'variable');
    });
    test('prefers a local declaration', async () => {
        const info = await lookup(header + 'width=9; echo(width);', 'width');
        assert.equal(info?.filename, resolve('main.scad'));
    });
    test('handles cycles, unavailable files, and private scopes', async () => {
        assert.equal(await lookup(header + 'hidden();', 'hidden'), undefined);
        assert.equal(
            await lookup('include <missing.scad>\ncuboid();', 'cuboid'),
            undefined
        );
    });
    test('honors cancellation', async () => {
        assert.equal(await lookup(source, 'cuboid', true), undefined);
    });
});
