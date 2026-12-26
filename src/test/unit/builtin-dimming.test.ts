import * as assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { parseSource } from 'openscad-language-core';

import { builtinOpacity, builtinRanges } from '../../builtins/builtin-ranges';
import type { BuiltinOptions } from '../../hover/builtin-hover';

suite('Built-in dimming', () => {
    async function names(
        text: string,
        options: BuiltinOptions = {},
        library?: string
    ) {
        const file = resolve('main.scad');
        const ranges = await builtinRanges(
            file,
            parseSource(file, text),
            options,
            {
                paths: async () => [],
                cancelled: () => false,
                async read(filename) {
                    if (library)
                        return {
                            text: library,
                            result: parseSource(filename, library),
                        };
                },
            }
        );
        return ranges
            .sort((a, b) => a.start.offset - b.start.offset)
            .map((r) => text.slice(r.start.offset, r.end.offset));
    }
    test('reduces opacity by the configured percentage', () => {
        assert.equal(builtinOpacity(15), '0.85');
        assert.equal(builtinOpacity(0), '1');
        assert.equal(builtinOpacity(100), '0.5');
    });
    test('limits decorations to built-in identifiers', async () => {
        assert.deepEqual(
            await names(
                'module board(size){cube(size=sin(30));} board(size=2); // sphere()\necho("cube",PI,$fn);'
            ),
            ['cube', 'sin', 'echo', 'PI', '$fn']
        );
    });
    test('leaves declarations, local overrides and labels alone', async () => {
        assert.deepEqual(
            await names(
                'module cube(sin){} cube(sin=5); function cos(x)=x; x=cos(5)+sin(30);'
            ),
            ['sin']
        );
    });
    test('honors imported overrides and distinguishes include from use', async () => {
        const lib = 'module cube(x){} function sin(y)=y; PI=3;';
        const text = ' <lib.scad>\ncube(sin(PI));';
        assert.deepEqual(await names('include' + text, {}, lib), []);
        assert.deepEqual(await names('use' + text, {}, lib), ['PI']);
    });
    test('applies version and feature filters', async () => {
        const text = 'roof() square();';
        assert.deepEqual(await names(text), ['square']);
        assert.deepEqual(
            await names(text, { target: 'nightly', experimental: ['roof'] }),
            ['roof', 'square']
        );
    });
});
