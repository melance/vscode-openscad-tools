import * as assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { parseSource } from 'openscad-language-core';

import { findHover } from '../../hover/find-hover';

suite('Customizer hover', () => {
    const main = resolve('main.scad');
    const board =
        '/* [Board] */\n// Number of squares x,y\nBoard_Size=[7,7];\n';
    const access = {
        paths: async () => [],
        cancelled: () => false,
        async read(filename: string) {
            return { text: board, result: parseSource(filename, board) };
        },
    };
    test('keeps documentation and metadata on declarations and references', async () => {
        const text = board + 'echo(Board_Size);';
        const result = parseSource(main, text);
        for (const offset of [
            text.indexOf('Board_Size'),
            text.lastIndexOf('Board_Size'),
        ]) {
            const info = await findHover(main, result, offset, access);
            assert.equal(info?.customizer?.control, 'Vector');
            assert.equal(info?.customizer?.group, 'Board');
            assert.equal(info?.documentation, 'Number of squares x,y');
        }
    });
    test('leaves included variables unmarked', async () => {
        const text = 'include <board.scad>\necho(Board_Size);';
        const info = await findHover(
            main,
            parseSource(main, text),
            text.indexOf('Board_Size'),
            access
        );
        assert.equal(info?.name, 'Board_Size');
        assert.equal(info?.customizer, undefined);
    });
});
