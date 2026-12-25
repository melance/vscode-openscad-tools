import * as assert from 'node:assert/strict';
import { parseSource } from 'openscad-language-core';

import { catalog } from '../../builtins/catalog';
import { builtinHover, type BuiltinOptions } from '../../hover/builtin-hover';
import { findEditorHover } from '../../hover/find-hover';

function lookup(text: string, name: string, options?: BuiltinOptions) {
    return builtinHover(
        parseSource('main.scad', text),
        text.lastIndexOf(name),
        options
    );
}

suite('OpenSCAD built-in hover', () => {
    test('includes the signature, synopsis, manual and precise source range', () => {
        const info = lookup('  cube(1);', 'cube');
        assert.ok(info);
        assert.equal(info.signature, 'module cube(size = 1, center = false)');
        assert.match(info.synopsis, /rectangular solid/);
        assert.match(info.url, /Primitive_Solids#cube/);
        assert.equal(info.availability, '2021.01');
        assert.deepEqual(
            [info.range.start.offset, info.range.end.offset],
            [2, 6]
        );
    });
    test('distinguishes expressions, modules and named-only parameters', () => {
        assert.equal(
            lookup('echo(sin(30));', 'sin')?.signature,
            'function sin(x)'
        );
        assert.equal(lookup('sin(30);', 'sin'), undefined);
        assert.equal(lookup('echo(cube(1));', 'cube'), undefined);
        assert.equal(
            lookup('cylinder(d=5);', 'cylinder')?.named,
            'r, d, d1, d2'
        );
        assert.equal(lookup('x = assert(true) 2;', 'assert')?.kind, 'function');
        assert.equal(lookup('assert(true);', 'assert')?.kind, 'module');
    });
    test('handles special variables, constants, and control keywords', () => {
        assert.equal(lookup('echo($fn);', '$fn')?.kind, 'variable');
        assert.equal(lookup('echo(PI);', 'PI')?.kind, 'constant');
        for (const keyword of [
            'for',
            'if',
            'true',
            'each',
            'undef',
            'module',
            'function',
            'include',
            'use',
            'let',
            'else',
            'false',
            'intersection_for',
        ]) {
            const text =
                'include <a.scad>\nuse <b.scad>\nmodule m(){for(i=[1:2]) if(true) cube(); else intersection_for(j=[1:2]) sphere();} function f()=let(x=false) [for(i=[1:2]) each [undef]];';
            assert.equal(lookup(text, keyword)?.kind, 'keyword', keyword);
        }
    });
    test('excludes strings, comments, labels and shadowed names', () => {
        assert.equal(lookup('echo("cube");', 'cube'), undefined);
        assert.equal(lookup('// sin(90)', 'sin'), undefined);
        assert.equal(lookup('draw($fn=3);', '$fn'), undefined);
        assert.equal(lookup('module cube() {} cube();', 'cube'), undefined);
        assert.equal(lookup('function f(PI) = PI;', 'PI'), undefined);
        assert.equal(
            lookup('module cube() {} module cube(x) {} cube();', 'cube'),
            undefined
        );
    });
    test('respects target-specific names and signatures', () => {
        const nightly = { target: 'nightly' } as const;
        assert.equal(lookup('x=object(a=1);', 'object'), undefined);
        assert.equal(
            lookup('x=object(a=1);', 'object', nightly)?.kind,
            'function'
        );
        assert.equal(
            lookup('x=is_object(x);', 'is_object', nightly)?.kind,
            'function'
        );
        assert.equal(lookup('assign() cube();', 'assign', nightly), undefined);
        assert.equal(lookup('roof() square();', 'roof', nightly), undefined);
        assert.ok(
            lookup('roof() square();', 'roof', {
                ...nightly,
                experimental: ['roof'],
            })
        );
        assert.equal(
            lookup('linear_extrude(2) square();', 'linear_extrude', nightly)
                ?.named,
            'v, segments, h'
        );
    });
    test('resolves library overrides first and falls back for other names', async () => {
        const text = 'use <lib.scad>\ncube(); sphere();';
        const result = parseSource('main.scad', text);
        const source = 'module cube(custom) {}';
        const access = {
            paths: async () => [],
            cancelled: () => false,
            read: async (filename: string) => ({
                result: parseSource(filename, source),
                text: source,
            }),
        };
        const custom = await findEditorHover(
            'main.scad',
            result,
            text.indexOf('cube'),
            access
        );
        assert.ok(
            custom &&
                'filename' in custom &&
                custom.filename.endsWith('lib.scad')
        );
        const builtin = await findEditorHover(
            'main.scad',
            result,
            text.indexOf('sphere'),
            access
        );
        assert.ok(builtin && 'builtin' in builtin);
        assert.equal(
            await findEditorHover('main.scad', result, text.indexOf('sphere'), {
                ...access,
                cancelled: () => true,
            }),
            undefined
        );
    });
});

suite('Built-in catalog', () => {
    test('documents every profile with a description, usage and deprecation status', () => {
        for (const entry of catalog) {
            assert.ok(entry.description.trim());
            assert.notEqual(entry.description, entry.synopsis);
            assert.ok(entry.usage.length > 0);
            assert.ok(
                entry.usage.every((example) => example.trim().length > 0)
            );
            assert.equal(typeof entry.deprecated, 'boolean');
        }
    });

    test('returns examples for the selected kind and profile', () => {
        const cube = lookup('cube(1);', 'cube');
        assert.ok(cube?.usage.includes('cube([20, 10, 5], center=true);'));
        assert.equal(cube?.deprecated, false);
        const legacy = lookup('assign(x=1) cube(x);', 'assign');
        assert.equal(legacy?.deprecated, true);
        assert.match(legacy.description, /let/);
        const imported = lookup('data = import("data.json");', 'import', {
            target: 'nightly',
        });
        assert.match(imported?.usage[0] ?? '', /data = import/);
        assert.equal(imported?.deprecated, false);
    });
    test('resolves every callable and value in its declared profile', () => {
        for (const { kind, name, availability } of catalog) {
            if (kind === 'keyword') continue;
            const expression = kind === 'function' ? name + '()' : name;
            const text =
                kind === 'module' ? name + '();' : 'x = ' + expression + ';';
            const targets =
                availability === 'both'
                    ? (['2021.01', 'nightly'] as const)
                    : [availability];
            for (const target of targets) {
                const result = lookup(text, name, {
                    target: target === '2021.01' ? target : 'nightly',
                    experimental: target === 'roof' ? ['roof'] : [],
                });
                assert.equal(result?.kind, kind, target + ' ' + text);
                assert.ok(result.synopsis);
            }
        }
    });
});
