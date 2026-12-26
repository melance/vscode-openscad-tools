import * as assert from 'node:assert/strict';
import { basename, resolve } from 'node:path';
import { parseSource } from 'openscad-language-core';

import { planRename, renameTarget } from '../../language/rename';

suite('Rename Symbol', () => {
    function fixture(code: string, others: Record<string, string> = {}) {
        const filename = resolve('main.scad'),
            offset = code.indexOf('|');
        const files: Record<string, string> = {
            'main.scad': code.replace('|', ''),
            ...others,
        };
        function read(file: string) {
            const text = files[basename(file)];
            if (text) return { text, result: parseSource(file, text) };
        }
        const access = {
            paths: async () => [],
            read: async (f: string) => read(f),
            cancelled: () => false,
        };
        const current = read(filename)!;
        return {
            prepare: () =>
                renameTarget(filename, current.result, offset, access),
            async rename(name: string) {
                const edits = await planRename(
                    filename,
                    current,
                    offset,
                    name,
                    access,
                    async () => Object.keys(files).map((f) => resolve(f))
                );
                const result = { ...files };
                for (const e of [...(edits ?? [])].reverse()) {
                    const file = basename(e.filename);
                    result[file] =
                        result[file].slice(0, e.range.start.offset) +
                        name +
                        result[file].slice(e.range.end.offset);
                }
                return result;
            },
        };
    }
    test('preserves shadowing, strings and comments', async () => {
        const f = fixture('x=2; module m(x){echo(x);} echo(|x,"x",x); // x');
        assert.equal((await f.prepare())?.name, 'x');
        assert.equal(
            (await f.rename('longer'))['main.scad'],
            'longer=2; module m(x){echo(x);} echo(longer,"x",longer); // x'
        );
    });
    test('updates parameter references and labels across files', async () => {
        const f = fixture('use <lib.scad>\ntile(si|ze=2);', {
            'lib.scad': 'module tile(size){cube(size);}',
            'second.scad': 'include <lib.scad>\ntile(size=5);',
        });
        assert.equal((await f.prepare())?.name, 'size');
        assert.deepEqual(await f.rename('s'), {
            'main.scad': 'use <lib.scad>\ntile(s=2);',
            'lib.scad': 'module tile(s){cube(s);}',
            'second.scad': 'include <lib.scad>\ntile(s=5);',
        });
    });
    test('separates functions from modules', async () => {
        const f = fixture(
            'module tile(){} function tile()=1; |tile(); echo(tile());'
        );
        assert.equal(
            (await f.rename('block'))['main.scad'],
            'module block(){} function tile()=1; block(); echo(tile());'
        );
    });
    test('rejects builtins and invalid names', async () => {
        await assert.rejects(fixture('|cube(2);').prepare(), /Built-ins/);
        for (const name of ['', '2x', 'a-b', 'module', 'true', 'for', 'a b'])
            await assert.rejects(fixture('|x=2;').rename(name), /identifier/);
    });
    test('rejects duplicate declarations and capture in either direction', async () => {
        for (const source of [
            '|x=1;y=2;',
            '|x=1;module m(y){echo(x);}',
            'y=1;module m(|x){echo(y);}',
        ])
            await assert.rejects(fixture(source).rename('y'), /conflict/);
    });
    test('rejects imported references redirected to a local module', async () => {
        await assert.rejects(
            fixture('use <lib.scad>\nmodule wall(){} |tile();', {
                'lib.scad': 'module tile(){}',
            }).rename('wall'),
            /conflict/
        );
    });
});
