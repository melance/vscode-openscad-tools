/**-----------------------------------------------------------------------------
 * openscad-exe
 *
 * Manages access to the Openscad executable file
 *----------------------------------------------------------------------------*/

import * as child from 'child_process'; // node:child_process
import { type } from 'os'; // node:os
import { promisify } from 'util';

// 'command-exists' is an older package and is declared with 'export =', so it
// needs to use require() unless we turn on a TS flag.
// eslint-disable-next-line @typescript-eslint/no-require-imports
import commandExists = require('command-exists');
import { realpath } from 'fs/promises';
import * as path from 'node:path';
import {
    getLibraryPaths as getDefaultLibraryPaths,
    parseLibraryInfo,
} from 'openscad-language-core';
import { ExtensionContext, workspace } from 'vscode';

import { LoggingService } from 'src/logging-service';

const execFile = promisify(child.execFile);

const pathByPlatform = {
    Linux: 'openscad',
    Darwin: '/Applications/OpenSCAD.app/Contents/MacOS/OpenSCAD',
    Windows_NT: String.raw`C:\Program Files\Openscad\openscad.exe`,
} as const;

export interface OpenscadVersionRequirement {
    major: number;
    minor: number;
}

export class OpenscadVersion {
    public readonly major?: number;
    public readonly minor?: number;
    public readonly suffix?: string;

    public constructor(public readonly raw: string) {
        const match = raw.match(/^(\d+)\.(\d+)(.*)$/);
        if (match) {
            this.major = Number(match[1]);
            this.minor = Number(match[2]);
            this.suffix = match[3];
        }
    }

    public isAtLeast(requirement: OpenscadVersionRequirement): boolean {
        if (this.major === undefined || this.minor === undefined) {
            return false;
        }

        return (
            this.major > requirement.major ||
            (this.major === requirement.major &&
                this.minor >= requirement.minor)
        );
    }
}

export interface OpenscadExecutable {
    version: OpenscadVersion;
    filePath: string;
    arguments_: string[];
}

/** Open an instance of OpenSCAD to preview a file */
export class OpenscadExecutableManager {
    // Paths
    private openscadExecutable?: OpenscadExecutable;
    private openscadPath?: string;
    private arguments_: string[] = [];

    private libraryPaths?: Promise<readonly string[]>;

    public constructor(
        private readonly loggingService: LoggingService,
        private readonly context: ExtensionContext
    ) {}

    private getFallbackLibraryPaths(): string[] {
        return getDefaultLibraryPaths({
            workingDirectory: this.context.extensionPath,
            environmentPaths: process.env.OPENSCADPATH,
        });
    }

    private async discoverLibraryPaths(
        executable: OpenscadExecutable
    ): Promise<readonly string[]> {
        const workingDirectory = this.context.extensionPath;

        const { stdout, stderr } = await execFile(
            executable.filePath,
            [...executable.arguments_, '--info'],
            {
                cwd: workingDirectory,
                windowsHide: true,
                timeout: 10_000,
            }
        );

        const directories = parseLibraryInfo(`${stdout}\n${stderr}`);

        if (directories.length === 0) {
            throw new Error('No OpenSCAD library paths found.');
        }

        const normalized = directories.map((directory) =>
            path.resolve(workingDirectory, directory)
        );

        return [...new Set(normalized)];
    }

    private async getOpenscadVersion(
        openscadPath: string,
        arguments_: string[] = []
    ): Promise<string | undefined> {
        try {
            const { stdout, stderr } = await execFile(
                openscadPath,
                [...arguments_, '--version'],
                { cwd: this.context.extensionPath.toString() }
            );

            // For some reason, OpenSCAD seems to use stderr for all console output...
            // If there is no error, assume stderr should be treated as stdout
            // For more info. see: https://github.com/openscad/openscad/issues/3358
            const output = stdout || stderr;

            return output.trim().match(/version (\S+)/)?.[1];
        } catch (error) {
            this.loggingService.logError(
                `Error getting OpenSCAD version: ${error}`
            );
            return undefined;
        }
    }

    /** Set the path to `openscad.exe` on the system.
     *
     * Note: Must be called before opening children.
     */
    public async updateScadPath(
        newOpenscadPath?: string,
        newArguments: string[] = [],
        skipLaunchPathValidation = false
    ): Promise<void> {
        if (
            newOpenscadPath === this.openscadPath &&
            newArguments === this.arguments_
        ) {
            return;
        }

        this.openscadPath = newOpenscadPath;
        this.arguments_ = newArguments;
        this.openscadExecutable = undefined;
        this.libraryPaths = undefined;

        // Use platform default if not specified
        let openscadPath = this.getPath();

        this.loggingService.logInfo(
            `Checking OpenSCAD path: '${openscadPath}'`
        );

        // Resolve potential symlinks
        try {
            const newPath = await realpath(openscadPath);
            if (newPath !== openscadPath) {
                this.loggingService.logInfo(
                    `Configured path is a link. Using resolved path: '${openscadPath}'`
                );
                openscadPath = newPath;
            }
        } catch (error) {
            // An ENOENT error (Error No Entity) is expected if openscadPath is
            // invalid and is ok. Otherwise, throw the error
            if (
                !(error instanceof Error) ||
                !('code' in error) ||
                error.code !== 'ENOENT'
            ) {
                throw error;
            }
        }

        // TODO: Replace with something less nested
        commandExists(openscadPath, async (error: null, exists: boolean) => {
            if (!exists) {
                this.loggingService.logWarning(
                    `'${openscadPath}' is not a valid path or command.`
                );
                if (!skipLaunchPathValidation) {
                    return;
                }
                this.loggingService.logInfo('Skipping OpenSCAD path check.');
            }
            let version = await this.getOpenscadVersion(
                openscadPath,
                this.arguments_
            );
            // Should we throw an error here?
            if (!version) {
                this.loggingService.logWarning(
                    `Unable to determine OpenSCAD version with 'openscad --version'.`
                );
                if (!skipLaunchPathValidation) {
                    return;
                }
                this.loggingService.logInfo('Skipping OpenSCAD version check.');
                version = 'unknown';
            }
            this.openscadExecutable = {
                version: new OpenscadVersion(version),
                filePath: openscadPath,
                arguments_: this.arguments_,
            };
            this.loggingService.logInfo(
                'Using OpenSCAD:',
                this.openscadExecutable
            );
        });
    }

    /** A valid openscad executable or undefined */
    public get executable() {
        return this.openscadExecutable;
    }

    /** Returns the ordered OpenSCAD library search paths. */
    public getLibraryPaths(): Promise<readonly string[]> {
        const executable = this.openscadExecutable;

        if (!workspace.isTrusted || !executable) {
            return Promise.resolve(this.getFallbackLibraryPaths());
        }

        if (this.libraryPaths) {
            return this.libraryPaths;
        }

        const pending = this.discoverLibraryPaths(executable).catch(
            (error: unknown) => {
                this.loggingService.logWarning(
                    `Unable to discover OpenSCAD library paths: ${error}`
                );

                if (this.libraryPaths === pending) {
                    this.libraryPaths = undefined;
                }

                return this.getFallbackLibraryPaths();
            }
        );

        this.libraryPaths = pending;

        return pending;
    }

    /** The current path the manager is looking for openscad at. Not guaranteed
     * to be valid. */
    public getPath() {
        return (
            this.openscadPath ||
            pathByPlatform[type() as keyof typeof pathByPlatform]
        );
    }
}
