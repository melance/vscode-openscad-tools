import * as vscode from 'vscode';

import { libraryAccess } from '../hover/hover-provider';
import type { OpenscadExecutableManager } from '../preview/openscad-exe';
import { findDefinition } from './find-definition';
import { getParseResult } from './parse-cache';

export function registerDefinition(
    context: vscode.ExtensionContext,
    manager: OpenscadExecutableManager
) {
    context.subscriptions.push(
        vscode.languages.registerDefinitionProvider('scad', {
            async provideDefinition(document, position, token) {
                const access = libraryAccess(document, manager, token);
                if (access.cancelled()) return;
                const result = await findDefinition(
                    document.fileName,
                    getParseResult(document),
                    document.offsetAt(position),
                    access
                );
                if (!result || access.cancelled()) return;
                const { origin, range } = result;
                const targetRange = range
                    ? new vscode.Range(
                          range.start.line,
                          range.start.column,
                          range.end.line,
                          range.end.column
                      )
                    : new vscode.Range(0, 0, 0, 0);
                return [
                    {
                        originSelectionRange: new vscode.Range(
                            document.positionAt(origin.start.offset),
                            document.positionAt(origin.end.offset)
                        ),
                        targetUri: result.local
                            ? document.uri
                            : vscode.Uri.file(result.filename),
                        targetRange,
                        targetSelectionRange: targetRange,
                    },
                ];
            },
        })
    );
}
