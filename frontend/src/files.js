// which files we accept and how big they can be. the AI service checks the real content again
// (ai_service/file_types.py), this is only so the user finds out before a long upload.
// keep both lists the same
const FILE_KINDS = [
    { kind: 'image', maxMB: 15, extensions: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'tif', 'tiff', 'bmp', 'gif', 'avif'] },
    { kind: 'pdf', maxMB: 25, extensions: ['pdf'] },
    { kind: 'office', maxMB: 15, extensions: ['docx', 'xlsx'] },
    { kind: 'text', maxMB: 1, extensions: ['txt', 'md', 'csv', 'tsv', 'json', 'xml', 'html', 'htm', 'hl7'] },
    { kind: 'dicom', maxMB: 30, extensions: ['dcm', 'dicom'] },
    { kind: 'audio', maxMB: 25, extensions: ['mp3', 'm4a', 'wav', 'ogg', 'oga', 'opus', 'flac', 'weba'] },
    { kind: 'video', maxMB: 50, extensions: ['mp4', 'mov', 'webm', 'm4v'] },
];

// for the file picker, without kinds it's everything we can read
export const getAccepted = (kinds) => FILE_KINDS
    .filter(k => !kinds || kinds.includes(k.kind))
    .flatMap(k => k.extensions.map(ext => `.${ext}`))
    .join(',');

const getExtension = (file) => file.name.split('.').pop().toLowerCase();

export const getFileKind = (file) => {
    const match = FILE_KINDS.find(k => k.extensions.includes(getExtension(file)));
    if (!match) return null;
    // voice notes recorded in the browser are .webm too, only the type says it's audio
    return file.type.startsWith('audio/') ? 'audio' : match.kind;
};

// returns an error message, or '' if the file is fine
export const checkFile = (file) => {
    const kind = getFileKind(file);
    if (!kind) return `We can't read .${getExtension(file)} files yet. Try a photo, PDF, Word or Excel file, or a recording.`;
    if (file.size === 0) return 'This file is empty.';
    const { maxMB } = FILE_KINDS.find(k => k.kind === kind);
    if (file.size > maxMB * 1024 * 1024) return `This file is too large. The limit for this type is ${maxMB} MB.`;
    return '';
};
