import { type ParseResult, parseSource } from 'openscad-language-core';
import type * as vscode from 'vscode';

import { VSCodeDocument } from '../vscode-document';

/** Cached parsing results for individual document versions. */
const cache = new WeakMap<VSCodeDocument, ParseResult>();

/** Retrieves or creates the parse result for the current document version. */
export function getParseResult(document: vscode.TextDocument): ParseResult {
    const source = VSCodeDocument.get(document);
    const cached = cache.get(source);

    if (cached) return cached;

    const result = parseSource(document.fileName, source.text);

    cache.set(source, result);

    return result;
}
