import * as assert from 'assert';
import { resolve } from 'node:path';

import { getPathEntries } from '../../completion/get-path-entries';
import type { PathEntry } from '../../completion/path-entry';
import type { ReadDirectory } from '../../completion/read-directory';

suite('Path Entries Test Suite', () => {
    const project = resolve('project');
    const sourceFile = resolve(project, 'model.scad');

    const libraryA = resolve('libraries', 'A');
    const libraryB = resolve('libraries', 'B');

    const libraryPaths = [libraryA, libraryB];

    function createReader(
        directories: Record<string, PathEntry[]>
    ): ReadDirectory {
        return async (directory) => {
            const entries = directories[directory];

            if (!entries) {
                throw new Error(`Directory not found: ${directory}`);
            }

            return entries;
        };
    }

    suite('Search locations', () => {
        test('Reads the source file directory', async () => {
            const readDirectory = createReader({
                [project]: [{ name: 'local.scad', kind: 'file' }],
            });

            const entries = await getPathEntries(
                sourceFile,
                '',
                [],
                readDirectory
            );

            assert.deepStrictEqual(entries, [
                { name: 'local.scad', kind: 'file' },
            ]);
        });

        test('Reads configured library directories', async () => {
            const readDirectory = createReader({
                [libraryA]: [{ name: 'first.scad', kind: 'file' }],
                [libraryB]: [{ name: 'second.scad', kind: 'file' }],
            });

            const entries = await getPathEntries(
                sourceFile,
                '',
                libraryPaths,
                readDirectory
            );

            assert.deepStrictEqual(
                entries.map((entry) => entry.name),
                ['first.scad', 'second.scad']
            );
        });

        test('Searches the source directory first', async () => {
            const readDirectory = createReader({
                [project]: [{ name: 'local.scad', kind: 'file' }],
                [libraryA]: [{ name: 'library.scad', kind: 'file' }],
            });

            const entries = await getPathEntries(
                sourceFile,
                '',
                libraryPaths,
                readDirectory
            );

            assert.deepStrictEqual(
                entries.map((entry) => entry.name),
                ['local.scad', 'library.scad']
            );
        });

        test('Preserves configured library order', async () => {
            const readDirectory = createReader({
                [libraryA]: [{ name: 'a.scad', kind: 'file' }],
                [libraryB]: [{ name: 'b.scad', kind: 'file' }],
            });

            const entries = await getPathEntries(
                sourceFile,
                '',
                [libraryB, libraryA],
                readDirectory
            );

            assert.deepStrictEqual(
                entries.map((entry) => entry.name),
                ['b.scad', 'a.scad']
            );
        });
    });

    suite('Path resolution', () => {
        test('Resolves a nested library directory', async () => {
            const readDirectory = createReader({
                [resolve(libraryA, 'BOSL2')]: [
                    { name: 'std.scad', kind: 'file' },
                ],
            });

            const entries = await getPathEntries(
                sourceFile,
                'BOSL2/',
                libraryPaths,
                readDirectory
            );

            assert.deepStrictEqual(entries, [
                { name: 'std.scad', kind: 'file' },
            ]);
        });

        test('Resolves multiple directory levels', async () => {
            const readDirectory = createReader({
                [resolve(project, 'lib', 'tools')]: [
                    { name: 'wall.scad', kind: 'file' },
                ],
            });

            const entries = await getPathEntries(
                sourceFile,
                'lib/tools/',
                libraryPaths,
                readDirectory
            );

            assert.strictEqual(entries[0]?.name, 'wall.scad');
        });

        test('Resolves parent directory references', async () => {
            const readDirectory = createReader({
                [resolve(project, '../shared')]: [
                    { name: 'common.scad', kind: 'file' },
                ],
            });

            const entries = await getPathEntries(
                sourceFile,
                '../shared/',
                [],
                readDirectory
            );

            assert.strictEqual(entries[0]?.name, 'common.scad');
        });

        test('Supports directory names containing spaces', async () => {
            const readDirectory = createReader({
                [resolve(libraryA, 'My Libraries')]: [
                    { name: 'Wall Tools.scad', kind: 'file' },
                ],
            });

            const entries = await getPathEntries(
                sourceFile,
                'My Libraries/',
                libraryPaths,
                readDirectory
            );

            assert.strictEqual(entries[0]?.name, 'Wall Tools.scad');
        });

        test('Searches only the supplied absolute path', async () => {
            const absolute = resolve('external', 'tools');
            const visited: string[] = [];

            const readDirectory: ReadDirectory = async (directory) => {
                visited.push(directory);
                return [];
            };

            await getPathEntries(
                sourceFile,
                absolute,
                libraryPaths,
                readDirectory
            );

            assert.deepStrictEqual(visited, [absolute]);
        });
    });

    suite('Error handling', () => {
        test('Returns an empty array when all directories are missing', async () => {
            const entries = await getPathEntries(
                sourceFile,
                '',
                libraryPaths,
                createReader({})
            );

            assert.deepStrictEqual(entries, []);
        });

        test('Continues when a directory is inaccessible', async () => {
            const readDirectory: ReadDirectory = async (directory) => {
                if (directory === libraryA) {
                    throw new Error('Access denied');
                }

                return directory === libraryB
                    ? [{ name: 'available.scad', kind: 'file' }]
                    : [];
            };

            const entries = await getPathEntries(
                sourceFile,
                '',
                libraryPaths,
                readDirectory
            );

            assert.deepStrictEqual(entries, [
                { name: 'available.scad', kind: 'file' },
            ]);
        });

        test('Handles empty directories', async () => {
            const readDirectory = createReader({
                [project]: [],
                [libraryA]: [],
                [libraryB]: [],
            });

            const entries = await getPathEntries(
                sourceFile,
                '',
                libraryPaths,
                readDirectory
            );

            assert.deepStrictEqual(entries, []);
        });
    });

    suite('Duplicate handling', () => {
        test('Reads each directory only once', async () => {
            const visited: string[] = [];

            const readDirectory: ReadDirectory = async (directory) => {
                visited.push(directory);
                return [];
            };

            await getPathEntries(
                sourceFile,
                '',
                [project, libraryA, libraryA, libraryB],
                readDirectory
            );

            assert.deepStrictEqual(visited, [project, libraryA, libraryB]);
        });

        test('Preserves duplicate filenames from different directories', async () => {
            const readDirectory = createReader({
                [libraryA]: [{ name: 'std.scad', kind: 'file' }],
                [libraryB]: [{ name: 'std.scad', kind: 'file' }],
            });

            const entries = await getPathEntries(
                sourceFile,
                '',
                libraryPaths,
                readDirectory
            );

            assert.strictEqual(entries.length, 2);
        });
    });
});
