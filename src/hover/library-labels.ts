import * as path from 'node:path';

// Match complete directory components and keep the first rule on ties.
export function libraryLabels(settings: unknown, paths = path) {
    const rules: { directory: string; label: string }[] = [];
    const normalize = (value: string) =>
        paths.normalize(value.replaceAll('\\', '/'));
    if (Array.isArray(settings))
        for (const item of settings) {
            if (
                typeof item?.path !== 'string' ||
                typeof item.library !== 'string'
            )
                continue;
            const directory = normalize(item.path);
            const label = item.library.trim();
            if (!paths.isAbsolute(directory) || !label || /[\r\n]/.test(label))
                continue;
            rules.push({ directory, label });
        }
    return (filename: string) => {
        if (!rules.length || !paths.isAbsolute(filename)) return '';
        const parent = paths.dirname(normalize(filename));
        let best = Infinity,
            prefix = '';
        for (const { directory, label } of rules) {
            const relative = paths.relative(directory, parent);
            if (
                relative === '..' ||
                relative.startsWith('..' + paths.sep) ||
                paths.isAbsolute(relative)
            )
                continue;
            if (relative.length < best) {
                best = relative.length;
                prefix = '(' + label + ') ';
            }
        }
        return prefix;
    };
}
