import * as assert from 'node:assert/strict';

import { splitDocumentation } from '../../hover/hover-documentation';

suite('Hover documentation', () => {
    test('places one-line variable comments above the location', () => {
        const text = 'Number of squares x,y';
        assert.deepEqual(splitDocumentation(text, 'variable'), {
            synopsis: text,
            details: '',
        });
        const longer = 'Line one\nLine two';
        assert.deepEqual(splitDocumentation(longer, 'variable'), {
            synopsis: '',
            details: longer,
        });
    });
    test('keeps the synopsis separate from examples and argument tables', () => {
        const details =
            '**Usage**\n\n```scad\nxcopies(10) cube(1);\n```\n\n**Arguments**\n\n| Name | Value |\n| --- | --- |';
        const docs =
            '**Function&Module** \u2014 xcopies()\n\n**Synopsis** \u2014 Copies along X.\n\n' +
            details;
        assert.deepEqual(splitDocumentation(docs), {
            synopsis: 'Copies along X.',
            details,
        });
    });
    test('avoids duplicating a standalone synopsis', () => {
        assert.deepEqual(
            splitDocumentation('**Module** - wall()\n\n**Synopsis** - A wall.'),
            { synopsis: 'A wall.', details: '' }
        );
    });
    test('keeps all remaining sections without a synopsis', () => {
        assert.deepEqual(
            splitDocumentation(
                '**Constant** - RED\n\n**Description**\n\nA color.'
            ),
            { synopsis: '', details: '**Description**\n\nA color.' }
        );
    });
    test('preserves ordinary Markdown and empty documentation', () => {
        const text = 'A wall.\n\n**Example**\n\n`wall();`';
        assert.deepEqual(splitDocumentation(text), {
            synopsis: '',
            details: text,
        });
        assert.deepEqual(splitDocumentation(), { synopsis: '', details: '' });
    });
});
