import * as assert from 'node:assert/strict';
import { parseSource } from 'openscad-language-core';

import { documentSymbols } from '../../language/document-symbols';

suite('Document symbols', () => {
    function outline(text: string) {
        return documentSymbols(parseSource('test.scad', text));
    }
    test('nests local declarations and covers the whole module body', () => {
        const source = [
            'Board_Size=[7,7];',
            '//#region Rendering Modules',
            'module board(size){',
            '  width=size.x;',
            '  function area(x)=x*x;',
            '  module piece(){h=2;cube(h);}',
            '  piece();',
            '}',
            'board(Board_Size);',
        ].join('\r\n');
        const items = outline(source);
        assert.deepEqual(
            items.map((i) => i.name),
            ['Board_Size', 'board']
        );
        const board = items[1];
        assert.deepEqual(
            board.children.map((i) => i.name),
            ['width', 'area', 'piece']
        );
        assert.equal(board.children[2].children[0].name, 'h');
        assert.equal(board.start, source.indexOf('module board'));
        assert.equal(board.end, source.lastIndexOf('}') + 1);
        for (const item of [...items, ...board.children])
            assert.equal(source.slice(item.nameStart, item.nameEnd), item.name);
        assert.equal(
            source.slice(items[0].start, items[0].end),
            'Board_Size=[7,7];'
        );
        const area = board.children[1];
        assert.equal(
            source.slice(area.start, area.end),
            'function area(x)=x*x;'
        );
    });
    test('handles unbraced transforms and both conditional branches', () => {
        const a = 'module a() translate([1,0,0]) cube(1);';
        const b = 'module b() if(true) a(); else sphere(1);';
        const source = a + '\n' + b + '\nnext=1;';
        const items = outline(source);
        assert.deepEqual(
            items.map((i) => source.slice(i.start, i.end)),
            [a, b, 'next=1;']
        );
    });
    test('excludes arguments, temporary bindings, imports and comments', () => {
        const items = outline(
            'include <foo.scad>\n// module hidden(){}\nfunction f(a)=let(t=2) a*t; xs=[for(i=[1:2]) f(i)]; cube(size=xs);'
        );
        assert.deepEqual(
            items.map((i) => i.kind),
            ['function', 'variable']
        );
    });
    test('keeps same-name declarations separate', () => {
        assert.deepEqual(
            outline('module pair(){} function pair()=1;').map((i) => i.kind),
            ['module', 'function']
        );
    });
});
