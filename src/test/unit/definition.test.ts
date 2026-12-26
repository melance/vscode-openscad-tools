import * as assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { parseSource } from 'openscad-language-core';

import { findDefinition } from '../../language/find-definition';

suite('Go to Definition', () => {
    const main = resolve('main.scad');
    const lib = resolve('libs', 'shapes.scad');
    const source =
        'include <std.scad>\r\nmodule tile(size){cube(size);}\r\nfunction tile(x)=x*2;\r\nwidth=4;';
    const files = new Map([
        [resolve('libs', 'std.scad'), 'include <shapes.scad>'],
        [lib, source],
    ]);
    function lookup(code: string, cancelled = false) {
        const text = code.replace('|', '');
        return findDefinition(
            main,
            parseSource(main, text),
            code.indexOf('|'),
            {
                paths: async () => [resolve('libs')],
                cancelled: () => cancelled,
                async read(filename) {
                    const text = files.get(filename);
                    if (text)
                        return { text, result: parseSource(filename, text) };
                },
            }
        );
    }
    test('selects the nearest parameter and preserves the reference range', async () => {
        const code = 'width=1;\r\nmodule m(width){ echo(wi|dth); }';
        const result = await lookup(code);
        assert.equal(result?.filename, main);
        assert.equal(result?.range?.start.offset, code.indexOf('width', 10));
        assert.equal(result?.range?.end.offset, code.indexOf('width', 10) + 5);
        assert.equal(result?.origin.start.offset, code.indexOf('wi|'));
    });
    test('resolves local callables and named parameters', async () => {
        const code = 'module m(a){} m(a=2);';
        assert.equal(
            (await lookup(code.replace(' m(a=', ' |m(a=')))?.range?.start
                .offset,
            7
        );
        assert.equal(
            (await lookup(code.replace('a=', '|a=')))?.range?.start.offset,
            9
        );
    });
    test('distinguishes same-name imported functions and modules through a cycle', async () => {
        for (const [call, name] of [
            ['ti|le(1);', 'tile(size)'],
            ['a=ti|le(2);', 'tile(x)'],
            ['tile(si|ze=3);', 'size'],
            ['a=tile(|x=2);', 'x)'],
        ]) {
            const result = await lookup('use <std.scad>\n' + call);
            assert.equal(result?.filename, lib, call);
            assert.equal(
                result?.range?.start.offset,
                source.indexOf(name),
                call
            );
        }
    });
    test('respects include versus use for variables', async () => {
        assert.equal(
            (await lookup('include <std.scad>\necho(w|idth);'))?.filename,
            lib
        );
        assert.equal(await lookup('use <std.scad>\necho(w|idth);'), undefined);
    });
    test('links paths to the file start', async () => {
        for (const kind of ['include', 'use']) {
            const result = await lookup(kind + ' <sh|apes.scad>');
            assert.equal(result?.filename, lib);
            assert.equal(result?.range, undefined);
        }
    });
    test('does not invent targets for builtins, missing symbols or cancelled requests', async () => {
        for (const code of [
            'cu|be(1);',
            'use <std.scad>\nmi|ssing();',
            'use <ba|d.scad>',
            'use <std.scad>\ntile(ba|d=1);',
            'use <std.scad>\nmodule tile(other){} tile(si|ze=1);',
        ])
            assert.equal(await lookup(code), undefined, code);
        assert.equal(await lookup('a=1; echo(|a);', true), undefined);
    });
});
