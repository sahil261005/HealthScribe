import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { Upload } from 'lucide-react';
import FilePreview from './FilePreview';

// the picture on the "add a record" page. in 3d if the computer can do it, otherwise the plain preview
const Scanner = ({ file, kind, isReading, isDragging, isRecording, pointedAt, loudnessRef, className }) => {
    const boxRef = useRef(null);
    const sceneRef = useRef(null);
    const reduceMotion = useReducedMotion();
    const [status, setStatus] = useState('loading'); // loading, ready or failed

    useEffect(() => {
        let isGone = false;
        import('../scenes/scanner').then(({ createScanner }) => {
            if (isGone) return;
            sceneRef.current = createScanner(boxRef.current, { still: reduceMotion });
            loudnessRef.current = sceneRef.current.addLoudness;
            setStatus('ready');
        }).catch(() => { if (!isGone) setStatus('failed'); });
        return () => {
            isGone = true;
            loudnessRef.current = null;
            sceneRef.current?.dispose();
            sceneRef.current = null;
        };
    }, [reduceMotion, loudnessRef]);

    // status is in all of these because the scene can finish loading after the change
    useEffect(() => { sceneRef.current?.setFile(file, kind); }, [file, kind, status]);
    useEffect(() => { sceneRef.current?.setReading(isReading); }, [isReading, status]);
    useEffect(() => { sceneRef.current?.setDragging(isDragging); }, [isDragging, status]);
    useEffect(() => { sceneRef.current?.setRecording(isRecording); }, [isRecording, status]);
    useEffect(() => { sceneRef.current?.pointAt(pointedAt); }, [pointedAt, status]);

    return (
        <div className={`relative ${className}`}>
            {/* wider than its column, so the pages can float over the edge */}
            <div
                ref={boxRef}
                aria-hidden="true"
                className="absolute inset-y-0 -inset-x-4 sm:-inset-x-8 lg:-left-24 lg:-right-12"
                style={{ maskImage: 'linear-gradient(90deg, transparent, black 7%, black 93%, transparent)' }}
            />
            {status === 'failed' && (file
                ? <div className="absolute inset-0 grid content-center py-4"><FilePreview file={file} isReading={isReading} className="h-full max-h-[600px]" /></div>
                : (
                    <div className={`absolute inset-0 my-6 lg:my-24 rounded-lg border-2 border-dashed grid place-content-center justify-items-center text-soft ${isDragging ? 'border-blue bg-blue-wash' : 'border-[#A9B7C1]'}`}>
                        <Upload size={36} strokeWidth={1.4} className="text-blue mb-3" />
                        {isDragging ? 'Drop it here' : 'Your document shows up here'}
                    </div>
                )
            )}
            {isDragging && status === 'ready' && (
                <p className="absolute inset-0 grid place-items-center pointer-events-none"><span className="font-display text-3xl sm:text-5xl">Drop it here</span></p>
            )}
        </div>
    );
};

export default Scanner;
