import * as vscode from 'vscode';

import { documentSymbols, type OutlineSymbol } from './document-symbols';
import { getParseResult } from './parse-cache';

const kinds = {
    module: vscode.SymbolKind.Module,
    function: vscode.SymbolKind.Function,
    variable: vscode.SymbolKind.Variable,
};

export function registerDocumentSymbols(context: vscode.ExtensionContext) {
    context.subscriptions.push(
        vscode.languages.registerDocumentSymbolProvider('scad', {
            provideDocumentSymbols(document, token) {
                if (token.isCancellationRequested) return;
                function convert(item: OutlineSymbol): vscode.DocumentSymbol {
                    const symbol = new vscode.DocumentSymbol(
                        item.name,
                        '',
                        kinds[item.kind],
                        new vscode.Range(
                            document.positionAt(item.start),
                            document.positionAt(item.end)
                        ),
                        new vscode.Range(
                            document.positionAt(item.nameStart),
                            document.positionAt(item.nameEnd)
                        )
                    );
                    symbol.children = item.children.map(convert);
                    return symbol;
                }
                return documentSymbols(getParseResult(document)).map(convert);
            },
        })
    );
}
