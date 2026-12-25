export interface PathCandidate {
    readonly label: string;
    readonly insertText: string;
    readonly kind: 'directory' | 'file';
}
