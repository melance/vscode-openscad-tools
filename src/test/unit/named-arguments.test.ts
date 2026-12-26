import * as assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { parseSource } from 'openscad-language-core';

import { withLibraries } from '../../completion/imported-completions';
import { symbolCompletions } from '../../completion/symbol-completions';

suite('Named argument completion', () => {
    async function args(code: string) {
        const context = symbolCompletions(
            code.replace('|', ''),
            code.indexOf('|')
        );
        if (!context) return [];
        const entries = await withLibraries(resolve('main.scad'), context, {
            paths: async () => [],
            cancelled: () => false,
            async read(filename) {
                const text =
                    'module cuboid(size, rounding=0, anchor=[0,0,0]){} function cuboid(size,p)=p; module cube(edge){}';
                return { text, result: parseSource(filename, text) };
            },
        });
        return entries.filter((e) => e.kind === 'argument');
    }
    async function names(code: string) {
        return (await args(code)).map((e) => e.name);
    }
    test('offers both positional and named-only builtin parameters', async () => {
        assert.deepEqual(await names('sphere(|'), ['r=', 'd=']);
        assert.deepEqual(await names('cube([1,2,3], |);'), ['center=']);
        assert.deepEqual(await names('echo(|);'), []);
    });
    test('uses the correct imported declaration for each call kind', async () => {
        const head = 'use <lib.scad>\n';
        assert.deepEqual(await names(head + 'cuboid(size=20, ro|)'), [
            'rounding=',
            'anchor=',
        ]);
        assert.deepEqual(await names(head + 'x=cuboid(20, |);'), ['p=']);
        assert.deepEqual(await names(head + 'cube(|);'), ['edge=']);
    });
    test('respects local shadowing and nested defaults', async () => {
        const source =
            'include <lib.scad>\nmodule cube(a=[1,2], b=max(1,2), c="a,b"){} cube(a=true, |, c="x");';
        const items = await args(source);
        assert.deepEqual(
            items.map((e) => e.name),
            ['b=']
        );
        assert.equal(items[0].detail, 'b=max(1,2)');
    });
    test('preserves existing assignment and the rest of the call', async () => {
        assert.equal(
            (await args('cube(| = 10, center=true);'))[0].insertion,
            'size'
        );
        const items = await args('cube(si|ze = 10, center=true);');
        assert.deepEqual(
            items.map((e) => e.insertion),
            ['size']
        );
    });
    test('selects the innermost call and skips values and declarations', async () => {
        assert.deepEqual(
            await names('function calc(x,y)=x+y; cube(calc(1, |),true);'),
            ['y=']
        );
        for (const source of [
            'cube(size=|);',
            'cube([1,|]);',
            'cube(1 + |);',
            'module cube(|){}',
            'cube( /* | */ );',
            'cube("a|");',
            'cube(unknown(|));',
        ])
            assert.deepEqual(await names(source), [], source);
    });
    test('handles comments and later supplied names', async () => {
        assert.deepEqual(await names('cube(/* a */ |, center=true);'), [
            'size=',
        ]);
        assert.deepEqual(await names('cube(size=[1,2,3], /* next */ |'), [
            'center=',
        ]);
    });
});
