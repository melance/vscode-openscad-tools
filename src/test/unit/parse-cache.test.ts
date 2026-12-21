import * as assert from 'assert';

import { getParseResult } from '../../language/parse-cache';
import { mockDocument } from '../helpers/mock-document';

suite('Parse Cache Test Suite', () => {
    test('Parses an OpenSCAD document', () => {
        const mock = mockDocument('module Wall() {}');

        const result = getParseResult(mock.document);

        assert.ok(result.ast);
        assert.strictEqual(result.errors.length, 0);
    });

    test('Reuses cached parse results', () => {
        const mock = mockDocument('module Wall() {}');

        const first = getParseResult(mock.document);
        const second = getParseResult(mock.document);

        assert.strictEqual(first, second);
    });

    test('Avoids redundant document reads', () => {
        const mock = mockDocument('module Wall() {}');

        getParseResult(mock.document);
        getParseResult(mock.document);
        getParseResult(mock.document);

        assert.strictEqual(mock.reads, 1);
    });

    test('Invalidates cached results after edits', () => {
        const mock = mockDocument('module Wall() {}');

        const first = getParseResult(mock.document);

        mock.edit('module Floor() {}');

        const second = getParseResult(mock.document);

        assert.notStrictEqual(first, second);
        assert.strictEqual(mock.reads, 2);
    });

    test('Maintains independent document caches', () => {
        const first = mockDocument('module Wall() {}');
        const second = mockDocument('module Wall() {}');

        const a = getParseResult(first.document);
        const b = getParseResult(second.document);

        assert.notStrictEqual(a, b);
    });

    test('Caches unsuccessful parsing attempts', () => {
        const mock = mockDocument('echo("unfinished');

        const first = getParseResult(mock.document);
        const second = getParseResult(mock.document);

        assert.ok(first.errors.length > 0);
        assert.strictEqual(first, second);
    });

    test('Recovers after invalid source is corrected', () => {
        const mock = mockDocument('echo("unfinished');

        const first = getParseResult(mock.document);

        mock.edit('echo("finished");');

        const second = getParseResult(mock.document);

        assert.ok(first.errors.length > 0);
        assert.strictEqual(second.errors.length, 0);
        assert.ok(second.ast);
    });
});
