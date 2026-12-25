import * as assert from 'assert';

import { getPathCandidates } from '../../completion/get-path-candidates';
import type { PathEntry } from '../../completion/path-entry';

suite('Path Candidates Test Suite', () => {
    const entries: PathEntry[] = [
        { name: 'shapes3d.scad', kind: 'file' },
        { name: 'BOSL2', kind: 'directory' },
        { name: 'README.md', kind: 'file' },
        { name: 'shapes2d.scad', kind: 'file' },
        { name: 'My Libraries', kind: 'directory' },
        { name: 'std.scad', kind: 'file' },
    ];

    suite('Filtering', () => {
        test('Returns an empty array for empty entries', () => {
            assert.deepStrictEqual(getPathCandidates([], ''), []);
        });

        test('Returns all eligible entries for an empty prefix', () => {
            const candidates = getPathCandidates(entries, '');

            assert.strictEqual(candidates.length, 5);
        });

        test('Filters directories by prefix', () => {
            const candidates = getPathCandidates(entries, 'BO');

            assert.deepStrictEqual(candidates, [
                {
                    label: 'BOSL2',
                    insertText: 'BOSL2/',
                    kind: 'directory',
                },
            ]);
        });

        test('Filters files by prefix', () => {
            const candidates = getPathCandidates(entries, 'sha');

            assert.deepStrictEqual(
                candidates.map((candidate) => candidate.label),
                ['shapes2d.scad', 'shapes3d.scad']
            );
        });

        test('Matches prefixes regardless of case', () => {
            const candidates = getPathCandidates(entries, 'bos');

            assert.strictEqual(candidates[0]?.label, 'BOSL2');
        });

        test('Returns an empty array when nothing matches', () => {
            assert.deepStrictEqual(getPathCandidates(entries, 'xyz'), []);
        });

        test('Excludes non-OpenSCAD files', () => {
            assert.deepStrictEqual(getPathCandidates(entries, 'README'), []);
        });

        test('Accepts uppercase OpenSCAD extensions', () => {
            const candidates = getPathCandidates(
                [{ name: 'Example.SCAD', kind: 'file' }],
                ''
            );

            assert.strictEqual(candidates.length, 1);
        });

        test('Supports directory names containing spaces', () => {
            const candidates = getPathCandidates(entries, 'My Lib');

            assert.strictEqual(candidates[0]?.insertText, 'My Libraries/');
        });
    });

    suite('Insertion', () => {
        test('Appends a forward slash to directories', () => {
            const candidates = getPathCandidates(entries, 'BOSL2');

            assert.strictEqual(candidates[0]?.insertText, 'BOSL2/');
        });

        test('Preserves filenames without modification', () => {
            const candidates = getPathCandidates(entries, 'std');

            assert.deepStrictEqual(candidates, [
                {
                    label: 'std.scad',
                    insertText: 'std.scad',
                    kind: 'file',
                },
            ]);
        });

        test('Preserves original capitalization', () => {
            const candidates = getPathCandidates(entries, 'bosl2');

            assert.strictEqual(candidates[0]?.insertText, 'BOSL2/');
        });
    });

    suite('Ordering', () => {
        test('Places directories before files', () => {
            const candidates = getPathCandidates(entries, '');

            assert.deepStrictEqual(
                candidates.map((candidate) => candidate.kind),
                ['directory', 'directory', 'file', 'file', 'file']
            );
        });

        test('Sorts entries alphabetically within each kind', () => {
            const candidates = getPathCandidates(entries, '');

            assert.deepStrictEqual(
                candidates.map((candidate) => candidate.label),
                [
                    'BOSL2',
                    'My Libraries',
                    'shapes2d.scad',
                    'shapes3d.scad',
                    'std.scad',
                ]
            );
        });
    });

    suite('Duplicates', () => {
        test('Removes duplicate files', () => {
            const candidates = getPathCandidates(
                [
                    { name: 'std.scad', kind: 'file' },
                    { name: 'std.scad', kind: 'file' },
                ],
                ''
            );

            assert.strictEqual(candidates.length, 1);
        });

        test('Removes duplicate directories', () => {
            const candidates = getPathCandidates(
                [
                    { name: 'BOSL2', kind: 'directory' },
                    { name: 'BOSL2', kind: 'directory' },
                ],
                ''
            );

            assert.strictEqual(candidates.length, 1);
        });

        test('Preserves entries differing only by case', () => {
            const candidates = getPathCandidates(
                [
                    { name: 'Tools.scad', kind: 'file' },
                    { name: 'tools.scad', kind: 'file' },
                ],
                ''
            );

            assert.strictEqual(candidates.length, 2);
        });
    });
});
