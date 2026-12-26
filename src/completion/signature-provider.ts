import * as vscode from 'vscode';

import { builtinOptions, libraryAccess } from '../hover/hover-provider';
import type { OpenscadExecutableManager } from '../preview/openscad-exe';
import { signatureAt } from './signature-help';

export function registerSignatureHelp(
    context: vscode.ExtensionContext,
    manager: OpenscadExecutableManager
) {
    context.subscriptions.push(
        vscode.languages.registerSignatureHelpProvider(
            'scad',
            {
                async provideSignatureHelp(document, position, token) {
                    const access = libraryAccess(document, manager, token);
                    const result = await signatureAt(
                        document.fileName,
                        document.getText(),
                        document.offsetAt(position),
                        access,
                        builtinOptions(document)
                    );
                    if (!result || access.cancelled()) return;
                    const signature = new vscode.SignatureInformation(
                        result.label,
                        new vscode.MarkdownString(result.synopsis)
                    );
                    signature.parameters = result.parameters.map(
                        (p) =>
                            new vscode.ParameterInformation(
                                p.range,
                                p.documentation
                                    ? new vscode.MarkdownString(p.documentation)
                                    : undefined
                            )
                    );
                    const help = new vscode.SignatureHelp();
                    help.signatures = [signature];
                    help.activeSignature = 0;
                    help.activeParameter = result.active;
                    return help;
                },
            },
            { triggerCharacters: ['(', ',', '='], retriggerCharacters: [')'] }
        )
    );
}
