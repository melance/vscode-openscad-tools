import * as assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { parseSource } from 'openscad-language-core';

import {
    importedDocumentation,
    withLibraries,
} from '../../completion/imported-completions';
import { symbolCompletions } from '../../completion/symbol-completions';

suite('Imported completions', () => {
    const files = new Map([
        [
            resolve('libs', 'base.scad'),
            'include <nested.scad>\nuse <private.scad>\nwidth=4;\n// Module: wall()\n// Synopsis: A wall.\nmodule wall(size){ module hidden(){} } function twice(x)=x*2; module cube(custom){}',
        ],
        [
            resolve('libs', 'nested.scad'),
            'include <base.scad>\nheight=2; module tile(){} function triple(x)=3*x;',
        ],
        [resolve('libs', 'private.scad'), 'module helper(){} secret=5;'],
    ]);
    function fixture() {
        const reads = new Map<string, number>();
        const access = {
            paths: async () => [resolve('libs')],
            cancelled: () => false,
            async read(filename: string) {
                const text = files.get(filename);
                if (!text) return;
                reads.set(filename, (reads.get(filename) ?? 0) + 1);
                return { text, result: parseSource(filename, text) };
            },
        };
        async function complete(source: string) {
            const context = symbolCompletions(source, source.length);
            assert.ok(context);
            return withLibraries(resolve('main.scad'), context, access);
        }
        async function names(source: string) {
            return (await complete(source))
                .filter((e) => 'library' in e)
                .map((e) => e.name)
                .sort();
        }
        return { complete, names, reads, access };
    }
    test('includes nested exports once, even with cycles and a missing file', async () => {
        const { names, reads } = fixture();
        assert.deepEqual(
            await names('include <missing.scad>\ninclude <base.scad>\nwa'),
            ['cube', 'height', 'helper', 'tile', 'wall', 'width']
        );
        assert.deepEqual([...reads.values()], [1, 1, 1]);
    });
    test('use exposes included callables but hides variables and private imports', async () => {
        const { names } = fixture();
        assert.deepEqual(await names('use <base.scad>\nwa'), [
            'cube',
            'tile',
            'wall',
        ]);
        assert.deepEqual(await names('use <base.scad>\nx=sin(t'), [
            'triple',
            'twice',
        ]);
    });
    test('include wins over repeated use and ignores commented directives', async () => {
        assert.deepEqual(
            await fixture().names(
                'include /* here */ <base.scad>\nuse <base.scad>\n// include <private.scad>\nx='
            ),
            ['height', 'triple', 'twice', 'width']
        );
    });
    test('prefers locals then libraries then builtins', async () => {
        const { complete } = fixture();
        for (const prefix of ['', 'module cube(local){}']) {
            const cubes = (
                await complete('include <base.scad>\n' + prefix + ' cu')
            ).filter((e) => e.name === 'cube');
            assert.equal(cubes.length, 1);
            assert.equal(cubes[0].parameters, prefix ? 'local' : 'custom');
        }
    });
    test('resolves documentation from the defining file', async () => {
        const { complete, access } = fixture();
        const wall = (await complete('use <base.scad>\nw')).find(
            (e) => e.name === 'wall'
        );
        assert.ok(wall && 'library' in wall);
        const info = await importedDocumentation(wall, access);
        assert.ok(info?.documentation?.includes('A wall.'));
    });
});
