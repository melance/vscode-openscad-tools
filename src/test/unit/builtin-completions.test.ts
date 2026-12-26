import * as assert from 'node:assert/strict';

import { builtinCompletions } from '../../completion/builtin-completions';

suite('Built-in autocomplete', () => {
    function names(text: string, options = {}) {
        return (
            builtinCompletions(text, text.length, options)?.entries.map(
                (e) => e.name
            ) ?? []
        );
    }
    test('child modules after a transform', () => {
        const items = names('module m(){ x=1; translate([sin(x),0,0]) cu');
        assert.ok(items.includes('cube'));
        assert.ok(!items.includes('sin'));
    });
    test('functions and constants in expressions', () => {
        for (const text of [
            'x=cos(1)+s',
            'cube([1,s',
            'function f(x)=s',
            'if (s',
        ]) {
            const items = names(text);
            assert.ok(items.includes('sin') && items.includes('PI'));
            assert.ok(!items.includes('cube'));
        }
    });
    test('skips comments, strings, import paths, members and declarations', () => {
        for (const text of [
            '// cu',
            '/* cu',
            'echo("a\\"cu',
            'use <lib/cu',
            'include <cu',
            'obj.cu',
            'module cu',
            'function cu',
        ])
            assert.deepEqual(names(text), [], text);
        assert.ok(names('include <a.scad>\n/* ok */ cu').includes('cube'));
    });
    test('replaces the whole special variable', () => {
        const result = builtinCompletions('x=$fn', 3);
        assert.equal(result?.start, 2);
        assert.equal(result?.end, 5);
        assert.ok(result?.entries.some((e) => e.name === '$fn'));
        assert.ok(result?.entries.every((e) => e.kind === 'variable'));
    });
    test('preserves existing argument lists', () => {
        const result = builtinCompletions('cube (2);', 2);
        assert.equal(result?.end, 4);
        assert.equal(result?.hasCall, true);
    });
    test('respects target and experimental settings', () => {
        assert.ok(!names('x=').includes('object'));
        assert.ok(names('x=', { target: 'nightly' }).includes('object'));
        assert.ok(!names('', { target: 'nightly' }).includes('roof'));
        assert.ok(
            names('', { target: 'nightly', experimental: ['roof'] }).includes(
                'roof'
            )
        );
    });
});
