import * as assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSource } from 'openscad-language-core';

import {
    declarationAt,
    documentationSnippet,
    regionLines,
    type Templates,
} from '../../snippets/templates';

const defaults: Templates = JSON.parse(readFileSync('package.json', 'utf8'))
    .contributes.configuration.properties['openscad.documentationTemplates']
    .default;
function target(code: string) {
    const text = code.replace('|', '');
    return declarationAt(
        parseSource('test.scad', text),
        text,
        code.indexOf('|')
    );
}

suite('Documentation and region snippets', () => {
    test('generates editable BOSL2 module comments with nested defaults', () => {
        const d = target(
            'module w|all(size, p=[1,2], height=max(1,2)) {cube(size);}'
        );
        assert.ok(d);
        assert.deepEqual(
            d.parameters.map((p) => p.defaultValue),
            ['', '[1,2]', 'max(1,2)']
        );
        const result = documentationSnippet(d, defaults);
        assert.ok(
            result.startsWith(
                '// Module: wall()\n// Synopsis: $' + '{1:Short summary}'
            )
        );
        assert.ok(result.includes('//   wall(size, p, height);'));
        assert.ok(result.includes('//   height = $' + '{5:Description}'));
    });
    test('allows alternative syntax with no BOSL2 headings', () => {
        const d = target('|function scale_by(x,factor=2)=x*factor;');
        assert.ok(d);
        assert.equal(
            documentationSnippet(d, {
                ...defaults,
                function: [
                    '/** {{name}}({{parameters}})',
                    '{{arguments}}',
                    ' */',
                ],
                argumentsHeader: '',
                argument: ' * @param {{argument}} {{default}}',
            }),
            '/** scale_by(x, factor)\n * @param x \n * @param factor 2\n */'
        );
    });
    test('finds nested declarations on the next line', () => {
        const d = target(
            'module parent(){\r\n  |\r\n  function child()=2;\r\n}'
        );
        assert.ok(d);
        const content = documentationSnippet(d, defaults);
        assert.ok(content.startsWith('// Function: child()'));
        assert.ok(content.includes('result = child();'));
        assert.ok(!content.includes('Arguments:'));
    });
    test('supports variables and escapes special parameters', () => {
        const variable = target('Board_|Size=[7,7];');
        assert.ok(variable);
        assert.ok(
            documentationSnippet(variable, defaults).startsWith(
                '// Constant: Board_Size'
            )
        );
        const module = target('module |m($fn=5){}');
        assert.ok(module);
        assert.ok(documentationSnippet(module, defaults).includes('\\$fn'));
    });
    test('ignores top-level calls', () =>
        assert.equal(target('cu|be(1);'), undefined));
    test('does not wrap a following unselected line', () => {
        assert.deepEqual(regionLines(1, 4, 0), { first: 1, last: 3 });
        assert.deepEqual(regionLines(1, 4, 2), { first: 1, last: 4 });
        assert.deepEqual(regionLines(3, 3, 0), { first: 3, last: 3 });
    });
});

suite('Existing documentation', () => {
    test('detects ordinary comments and custom block templates', () => {
        for (const code of [
            '// Width in mm\n|width=5;',
            '/** Calculates area. */\nfunction |area(x)=x*x;',
            '// Module: board()\n// Synopsis: Render.\n\nmodule |board(){}',
        ])
            assert.equal(target(code)?.documented, true, code);
    });
    test('recognizes shared BOSL2 documentation', () => {
        assert.equal(
            target(
                '// Function&Module: pair()\nmodule pair(){}\nfunction |pair()=2;'
            )?.documented,
            true
        );
    });
    test('preserves access after region and group markers, detached or trailing comments', () => {
        for (const code of [
            '//#region Models\nmodule |board(){}',
            '/* [Board] */\n|width=5;',
            '// Detached\n\n|width=5;',
            'x=1; // Other\n|width=5;',
        ])
            assert.equal(target(code)?.documented, false, code);
    });
    test('checks the innermost declaration independently', () => {
        assert.equal(
            target('// Parent\nmodule outer(){\nmodule |inner(){}\n}')
                ?.documented,
            false
        );
        assert.equal(
            target('module outer(){\n// Child\nmodule |inner(){}\n}')
                ?.documented,
            true
        );
    });
});
