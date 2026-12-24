import { useEffect, useRef, useState } from 'react';
import { AudioLines, FileSpreadsheet, FileText, ScanLine, ZoomIn, ZoomOut } from 'lucide-react';
import { getFileKind } from '../files';
import { formatFileSize } from '../utils';

const ICONS = { audio: AudioLines, dicom: ScanLine };

const FileTile = ({ file, kind }) => {
    const Icon = ICONS[kind] || (/\.(xlsx?|ods|csv|tsv)$/i.test(file.name) ? FileSpreadsheet : FileText);
    return (
        <div className="grid place-items-center text-center py-12 px-6">
            <Icon size={44} strokeWidth={1.25} className="text-blue" aria-hidden="true" />
            <p className="font-medium mt-4 break-all">{file.name}</p>
            <p className="text-sm text-soft">{formatFileSize(file.size)}</p>
        </div>
    );
};

// a photo you can zoom into. with a mouse the picture follows the pointer, on phones you drag it
const Photo = ({ url, name, onError }) => {
    const boxRef = useRef(null);
    const [isZoomed, setIsZoomed] = useState(false);

    const follow = (e) => {
        if (!isZoomed || e.pointerType !== 'mouse') return;
        const box = boxRef.current;
        const rect = box.getBoundingClientRect();
        box.scrollLeft = ((e.clientX - rect.left) / rect.width) * (box.scrollWidth - box.clientWidth);
        box.scrollTop = ((e.clientY - rect.top) / rect.height) * (box.scrollHeight - box.clientHeight);
    };

    return (
        <>
            <div ref={boxRef} onPointerMove={follow} onClick={() => setIsZoomed(!isZoomed)} className={`h-full overflow-auto overscroll-contain ${isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in grid place-items-center'}`}>
                <img src={url} alt={`Preview of ${name}`} onError={onError} className={isZoomed ? 'w-[230%] max-w-none' : 'max-w-full max-h-full min-h-0'} />
            </div>
            <button type="button" onClick={() => setIsZoomed(!isZoomed)} className="btn btn-small absolute right-3 bottom-3 bg-white border border-line hover:border-ink">
                {isZoomed ? <ZoomOut size={16} /> : <ZoomIn size={16} />}{isZoomed ? 'Zoom out' : 'Zoom in'}
            </button>
        </>
    );
};

// what is inside of the frame, depends on the type of file
const Preview = ({ file }) => {
    const kind = getFileKind(file);
    const [cantShow, setCantShow] = useState(false);
    const [text, setText] = useState('');
    const [url, setUrl] = useState('');

    // make the preview url once per file and free it when the file changes,
    // otherwise it leaks memory
    useEffect(() => {
        const newUrl = URL.createObjectURL(file);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the url has to be created and freed together
        setUrl(newUrl);
        return () => URL.revokeObjectURL(newUrl);
    }, [file]);

    useEffect(() => {
        if (kind !== 'text') return;
        let ignore = false;
        file.slice(0, 4000).text().then(content => { if (!ignore) setText(content); });
        return () => { ignore = true; };
    }, [file, kind]);

    if (!url) return null;

    // most browsers can't show heic and tiff photos, onError switches to the plain tile
    if (kind === 'image' && !cantShow) {
        return <Photo url={url} name={file.name} onError={() => setCantShow(true)} />;
    }
    if (kind === 'pdf') {
        return <iframe src={`${url}#toolbar=0&view=FitH`} title={`Preview of ${file.name}`} className="w-full h-full border-0" />;
    }
    if (kind === 'video') return <video src={url} controls className="w-full h-full bg-ink" />;
    if (kind === 'text') {
        return <pre className="p-5 text-[13px] leading-relaxed whitespace-pre-wrap break-words h-full overflow-y-auto overscroll-contain">{text}</pre>;
    }

    return (
        <div className="h-full grid content-center">
            <FileTile file={file} kind={kind} />
            {kind === 'audio' && <audio src={url} controls className="w-full px-4 pb-5" />}
        </div>
    );
};

// shows the user's own file next to what the AI read from it
const FilePreview = ({ file, className, isReading = false }) => (
    <div className={`relative bg-white rounded-lg overflow-hidden border border-line ${className}`}>
        <Preview file={file} />
        {isReading && (
            <span
                aria-hidden="true"
                className="absolute inset-x-0 h-16 -mt-8 pointer-events-none"
                style={{ animation: 'scan 3.2s ease-in-out infinite', background: 'linear-gradient(transparent, rgba(255,228,92,0.75) 50%, transparent)' }}
            />
        )}
    </div>
);

export default FilePreview;
