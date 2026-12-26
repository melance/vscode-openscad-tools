import * as assert from 'node:assert/strict';
import { basename, resolve } from 'node:path';
import { parseSource } from 'openscad-language-core';

import { findReferences } from '../../language/find-references';

suite('Find All References', () => {
    const library =
        'module tile(size){cube(size);}\nfunction tile(x)=x*2;\nwidth=5;';
    const files: Record<string, string> = {
        'shapes.scad': library,
        'std.scad': 'include <shapes.scad>\ninclude <cycle.scad>',
        'cycle.scad': 'include <std.scad>',
        'main.scad':
            'include <std.scad>\ntile(size=width); echo(tile(2)); // tile(size=width)',
        'other.scad': 'use <shapes.scad>\ntile(size=width); echo("tile");',
        'shadow.scad':
            'include <shapes.scad>\nmodule tile(size){} tile(size=1);',
        'unrelated.scad': 'tile(size=width);',
    };
    async function search(file: string, needle: string, include = true) {
        function read(name: string) {
            const text = files[basename(name)];
            if (text) return { text, result: parseSource(resolve(name), text) };
        }
        const result = await findReferences(
            resolve(file),
            read(file)!,
            files[file].indexOf(needle),
            include,
            {
                paths: async () => [],
                read: async (f) => read(f),
                cancelled: () => false,
            },
            async () =>
                Object.keys(files)
                    .concat(file)
                    .map((f) => resolve(f))
        );
        return result
            .map(
                ({ filename, range }) =>
                    basename(filename) + ':' + range.start.offset
            )
            .sort();
    }
    test('matches declarations and references in either direction through cycles', async () => {
        const expected = ['main.scad:19', 'other.scad:18', 'shapes.scad:7'];
        assert.deepEqual(await search('main.scad', 'tile(size'), expected);
        assert.deepEqual(await search('shapes.scad', 'tile(size'), expected);
        assert.deepEqual(
            await search('other.scad', 'tile(size', false),
            expected.slice(0, 2)
        );
    });
    test('separates same-name functions and modules', async () => {
        assert.deepEqual(await search('main.scad', 'tile(2)', false), [
            'main.scad:' + files['main.scad'].indexOf('tile(2)'),
        ]);
    });
    test('includes named labels and parameter reads only on the matching owner', async () => {
        assert.deepEqual(await search('other.scad', 'size=', false), [
            'main.scad:24',
            'other.scad:23',
            'shapes.scad:23',
        ]);
    });
    test('excludes use-only variables, comments and unrelated files', async () => {
        assert.deepEqual(await search('shapes.scad', 'width', false), [
            'main.scad:29',
        ]);
        assert.deepEqual(await search('other.scad', 'width'), []);
    });
    test('keeps nested locals isolated without a workspace scan', async () => {
        const file = resolve('nested.scad'),
            text = 'x=1; module m(){module inner(x){echo(x);}} echo(x);';
        const refs = await findReferences(
            file,
            { text, result: parseSource(file, text) },
            text.indexOf('x)'),
            false,
            {
                paths: async () => [],
                read: async () => undefined,
                cancelled: () => false,
            },
            async () => assert.fail('unexpected scan')
        );
        assert.deepEqual(
            refs.map((r) => r.range.start.offset),
            [text.indexOf('x);')]
        );
    });
});
