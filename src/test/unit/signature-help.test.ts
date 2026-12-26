import * as assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { parseSource } from 'openscad-language-core';

import { signatureAt } from '../../completion/signature-help';

suite('Signature help', () => {
    const source = [
        '// Function&Module: tile()',
        '// Synopsis: Draw a tile.',
        '// Arguments:',
        '//   size = Dimensions.',
        '//   ---',
        '//   round, bevel = Edge treatment.',
        'module tile(size,round=0,bevel=false){}',
        'function tile(size,p)=p;',
    ].join('\n');
    async function help(code: string) {
        return signatureAt(
            resolve('main.scad'),
            code.replace('|', ''),
            code.indexOf('|'),
            {
                paths: async () => [],
                cancelled: () => false,
                async read(filename) {
                    return {
                        text: source,
                        result: parseSource(filename, source),
                    };
                },
            }
        );
    }
    async function active(code: string) {
        const h = await help(code);
        assert.ok(h);
        return h.label.slice(...h.parameters[h.active].range);
    }
    test('counts only top-level separators and restores outer calls', async () => {
        assert.equal(await active('cube([1,2,|3],false);'), 'size = 1');
        assert.equal(await active('cube([1,2,sin(|)]);'), 'x');
        assert.equal(await active('cube([1,2,sin(3)|]);'), 'size = 1');
        assert.equal(await active('cube([1,2,3], |'), 'center = false');
    });
    test('selects named arguments out of order and named-only options', async () => {
        assert.equal(
            await active('cube(center=|true,size=10);'),
            'center = false'
        );
        assert.equal(await active('sphere(d=|);'), 'd');
        assert.equal(await active('cube(center=true, |);'), 'size = 1');
    });
    test('uses local signatures with nested defaults', async () => {
        assert.equal(
            await active('module cube(a,b=[1,2],c=max(3,4)){} cube(1,2,|);'),
            'c=max(3,4)'
        );
        assert.equal(await active('function f(v,w)=v+w; a=f(2,|);'), 'w');
    });
    test('shows documentation from imported declarations', async () => {
        const h = await help('use <lib.scad>\ntile(bevel=|);');
        assert.ok(h);
        assert.equal(h.synopsis, 'Draw a tile.');
        assert.equal(h.parameters[h.active].documentation, 'Edge treatment.');
        assert.equal(await active('include <lib.scad>\nx=tile(3,|);'), 'p');
    });
    test('skips declarations, unknown calls, comments and completed calls', async () => {
        for (const code of [
            'module cube(|){}',
            'cube(2);|',
            'cube(// |',
            'cube(/* | */);',
            'unknown(|)',
            'cube(unknown(|));',
        ])
            assert.equal(await help(code), undefined, code);
    });
    test('handles variadic arguments', async () => {
        assert.equal(await active('echo(1,2,|);'), '...');
    });
});
