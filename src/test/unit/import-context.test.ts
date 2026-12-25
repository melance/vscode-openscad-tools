import * as assert from 'assert';

import {
    type ImportContext,
    importContextAt,
} from '../../parser/import-context';
import { tokenize } from '../../parser/tokenizer';

/** Retrieves the import context at the marked cursor position. */
function contextAt(source: string): ImportContext | undefined {
    const offset = source.indexOf('|');

    assert.notStrictEqual(offset, -1, 'Missing cursor marker');
    assert.strictEqual(
        offset,
        source.lastIndexOf('|'),
        'Multiple cursor markers'
    );

    const text = source.replace('|', '');

    return importContextAt(tokenize(text), offset);
}

suite('Import Context Test Suite', () => {
    suite('Valid import contexts', () => {
        test('Recognizes an incomplete include statement', () => {
            const context = contextAt('include <|');

            assert.deepStrictEqual(context, {
                kind: 'include',
                path: '',
                directory: '',
                prefix: '',
                start: 9,
                end: 9,
                hasClosingBracket: false,
            });
        });

        test('Recognizes automatically closed angle brackets', () => {
            const context = contextAt('include <|>');

            assert.ok(context);
            assert.strictEqual(context.prefix, '');
            assert.strictEqual(context.hasClosingBracket, true);
        });

        test('Recognizes an incomplete use statement', () => {
            const context = contextAt('use <BOSL2/|');

            assert.ok(context);
            assert.strictEqual(context.kind, 'use');
            assert.strictEqual(context.directory, 'BOSL2/');
            assert.strictEqual(context.prefix, '');
        });

        test('Recognizes a partially typed filename', () => {
            const context = contextAt('include <BOSL2/sha|');

            assert.ok(context);
            assert.strictEqual(context.directory, 'BOSL2/');
            assert.strictEqual(context.prefix, 'sha');
            assert.strictEqual(context.hasClosingBracket, false);
        });

        test('Recognizes a filename before a closing bracket', () => {
            const context = contextAt('include <BOSL2/sha|>');

            assert.ok(context);
            assert.strictEqual(context.prefix, 'sha');
            assert.strictEqual(context.hasClosingBracket, true);
        });

        test('Recognizes the middle of an existing filename', () => {
            const context = contextAt('include <BOSL2/sha|pes3d.scad>');

            assert.deepStrictEqual(context, {
                kind: 'include',
                path: 'BOSL2/shapes3d.scad',
                directory: 'BOSL2/',
                prefix: 'sha',
                start: 15,
                end: 28,
                hasClosingBracket: true,
            });
        });

        test('Recognizes the middle of a directory name', () => {
            const context = contextAt('use <BO|SL2/std.scad>');

            assert.ok(context);
            assert.strictEqual(context.directory, '');
            assert.strictEqual(context.prefix, 'BO');
            assert.strictEqual(context.start, 5);
            assert.strictEqual(context.end, 10);
        });

        test('Supports Windows separators and intervening comments', () => {
            const context = contextAt('use /*x*/ <abc\\d|>');

            assert.ok(context);
            assert.strictEqual(context.directory, 'abc\\');
            assert.strictEqual(context.prefix, 'd');
        });

        test('Supports directories containing spaces', () => {
            const context = contextAt('use <My Libraries/wal|>');

            assert.ok(context);
            assert.strictEqual(context.directory, 'My Libraries/');
            assert.strictEqual(context.prefix, 'wal');
        });
    });

    suite('Invalid import contexts', () => {
        const cases = [
            {
                description: 'Cursor after closing bracket',
                source: 'include <a>|',
            },
            {
                description: 'Cursor before opening bracket',
                source: 'include |<a>',
            },
            {
                description: 'Import inside a single-line comment',
                source: '// include <|',
            },
            {
                description: 'Import inside a block comment',
                source: '/* use <| */',
            },
            {
                description: 'Import inside a string literal',
                source: 'echo("use <|");',
            },
            {
                description: 'Less-than comparison operator',
                source: 'x = a <| b;',
            },
            {
                description: 'Cursor on the following line',
                source: 'use <abc\r\n|x',
            },
        ];

        for (const { description, source } of cases) {
            test(description, () => {
                assert.strictEqual(contextAt(source), undefined);
            });
        }
    });
});
