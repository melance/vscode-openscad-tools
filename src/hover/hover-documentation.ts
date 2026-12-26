export interface HoverDocumentation {
    synopsis: string;
    details: string;
}

/** Split formatted DocsGen sections without reformatting examples or ordinary Markdown. */
export function splitDocumentation(
    markdown = '',
    kind?: string
): HoverDocumentation {
    const text = markdown.trim();
    const title =
        /^\*\*(?:Module|Function|Function&Module|Constant|Variable)\*\* [\u2014-] [^\n]+(?:\n\n|$)/.exec(
            text
        );
    if (!title) {
        if (kind === 'variable' && text && !text.includes('\n'))
            return { synopsis: text, details: '' };
        return { synopsis: '', details: markdown };
    }

    const body = text.slice(title[0].length);
    const sections = body.split(
        /\n\n(?=\*\*[A-Za-z][\w &-]*\*\*(?: [\u2014-] |\n|$))/
    );
    const index = sections.findIndex((section) =>
        section.startsWith('**Synopsis**')
    );
    if (index < 0) return { synopsis: '', details: body };
    const [summary] = sections.splice(index, 1);
    return {
        synopsis: summary
            .replace(/^\*\*Synopsis\*\*(?: [\u2014-] )?/, '')
            .trim(),
        details: sections.join('\n\n'),
    };
}
