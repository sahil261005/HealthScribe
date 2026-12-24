import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';

const MAX_SECONDS = 15 * 60;

// tells how loud it is right now (0 to 1) until you call the function it returns
const listenTo = (stream, onLoudness) => {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const timer = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        onLoudness(Math.min(1, Math.max(...samples.map(Math.abs)) * 2.5));
    }, 70);
    return () => {
        clearInterval(timer);
        context.close();
    };
};

// records a voice note with the microphone, for people who only have the story and no paper
const VoiceRecorder = ({ onRecorded, onError, onRecording, onLoudness }) => {
    const [seconds, setSeconds] = useState(null); // null = not recording
    const recorderRef = useRef(null);
    const keepRef = useRef(true);

    useEffect(() => {
        if (seconds === null) return;
        const timer = setTimeout(() => {
            if (seconds + 1 >= MAX_SECONDS) recorderRef.current?.stop();
            else setSeconds(seconds + 1);
        }, 1000);
        return () => clearTimeout(timer);
    }, [seconds]);

    // if the popup is closed while recording, turn the microphone off and throw the recording away
    useEffect(() => {
        keepRef.current = true;
        return () => {
            keepRef.current = false;
            if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
        };
    }, []);

    const start = async () => {
        let stream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch {
            onError('We need permission to use the microphone. You can also upload a recording.');
            return;
        }
        if (!keepRef.current) {
            stream.getTracks().forEach(track => track.stop());
            return;
        }

        const recorder = new MediaRecorder(stream);
        const stopListening = listenTo(stream, onLoudness);
        const chunks = [];
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.onstop = () => {
            stopListening();
            stream.getTracks().forEach(track => track.stop());
            if (!keepRef.current) return;
            setSeconds(null);
            onRecording(false);
            // chrome and firefox record webm / ogg, safari records mp4
            const type = (recorder.mimeType || 'audio/webm').split(';')[0];
            const extension = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
            onRecorded(new File(chunks, `voice-note.${extension}`, { type }));
        };
        recorderRef.current = recorder;
        recorder.start();
        setSeconds(0);
        onRecording(true);
    };

    if (seconds !== null) {
        return (
            <button type="button" onClick={() => recorderRef.current.stop()} className="btn btn-danger">
                <Square size={15} fill="currentColor" />
                Stop, {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
            </button>
        );
    }
    return <button type="button" onClick={start} className="btn btn-line"><Mic size={18} />Record a voice note</button>;
};

export default VoiceRecorder;
