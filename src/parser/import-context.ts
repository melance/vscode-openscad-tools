import { type Token, TOKEN_KIND } from './tokenizer';

/** Describes an import path currently being edited. */
export interface ImportContext {
    /** Import statement type. */
    readonly kind: 'include' | 'use';

    /** Complete path without angle brackets. */
    readonly path: string;

    /** Directory portion preceding the current path component. */
    readonly directory: string;

    /** Current path component up to the cursor. */
    readonly prefix: string;

    /** Inclusive start of the replacement range. */
    readonly start: number;

    /** Exclusive end of the replacement range. */
    readonly end: number;

    /** Whether the closing angle bracket already exists. */
    readonly hasClosingBracket: boolean;
}

/** Finds the index of the last token starting before the cursor. */
function tokenBeforeCursor(tokens: readonly Token[], offset: number): number {
    let low = 0;
    let high = tokens.length;

    while (low < high) {
        const middle = Math.floor((low + high) / 2);

        if (tokens[middle].start < offset) {
            low = middle + 1;
        } else {
            high = middle;
        }
    }

    return low - 1;
}

/** Finds the keyword preceding an import path. */
function importKeyword(
    tokens: readonly Token[],
    index: number
): ImportContext['kind'] | undefined {
    let previous = index - 1;

    while (
        tokens[previous]?.kind === TOKEN_KIND.LINE_COMMENT ||
        tokens[previous]?.kind === TOKEN_KIND.BLOCK_COMMENT
    ) {
        previous--;
    }

    const keyword = tokens[previous]?.value;

    return keyword === 'include' || keyword === 'use' ? keyword : undefined;
}

/**
Retrieves the import context at a cursor position,
including incomplete import statements.
*/
export function importContextAt(
    tokens: readonly Token[],
    offset: number
): ImportContext | undefined {
    if (!Number.isSafeInteger(offset) || offset < 0) {
        return undefined;
    }

    const index = tokenBeforeCursor(tokens, offset);
    const token = tokens[index];

    if (token?.kind !== TOKEN_KIND.INCLUDE_PATH) {
        return undefined;
    }

    const hasClosingBracket = token.value.endsWith('>');

    const path = token.value.slice(1, hasClosingBracket ? -1 : undefined);

    const cursor = offset - token.start - 1;

    if (cursor > path.length) return undefined;

    const kind = importKeyword(tokens, index);

    if (!kind) return undefined;

    // Determine the current directory and typed prefix.
    const left = path.slice(0, cursor);

    const split = Math.max(left.lastIndexOf('/'), left.lastIndexOf('\\')) + 1;

    const directory = left.slice(0, split);
    const prefix = left.slice(split);

    // Include the remainder of the current component when replacing.
    const separator = path.slice(cursor).search(/[\\/]/);

    const start = token.start + 1 + split;

    const end =
        separator < 0 ? token.start + 1 + path.length : offset + separator;

    return {
        kind,
        path,
        directory,
        prefix,
        start,
        end,
        hasClosingBracket,
    };
}
