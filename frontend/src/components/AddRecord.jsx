import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, Check, Upload } from 'lucide-react';
import api, { aiService } from '../api';
import { checkFile, getAccepted, getFileKind } from '../files';
import { describeFound, toFormData, toSaveData } from '../reviewData';
import ConfirmDialog from './ConfirmDialog';
import FilePreview from './FilePreview';
import Modal from './Modal';
import ReviewForm from './ReviewForm';
import Scanner from './Scanner';
import VoiceRecorder from './VoiceRecorder';

const LANGUAGES = [
    ['hi-IN', 'Hindi'], ['mr-IN', 'Marathi'], ['bn-IN', 'Bengali'], ['gu-IN', 'Gujarati'], ['kn-IN', 'Kannada'], ['ml-IN', 'Malayalam'],
    ['od-IN', 'Odia'], ['pa-IN', 'Punjabi'], ['ta-IN', 'Tamil'], ['te-IN', 'Telugu'], ['ur-IN', 'Urdu'],
];

// same order as the things in the 3d picture, pointing at a row lifts the one it belongs to
const THINGS = [
    { title: 'Prescriptions', text: 'A photo or a PDF. Handwriting is fine.', kinds: ['image', 'pdf'] },
    { title: 'Lab reports', text: 'PDF, photo, Word, Excel or an export from the lab.', kinds: ['pdf', 'image', 'office', 'text'] },
    { title: 'X-rays and scans', text: 'A photo, a PDF or the DICOM file.', kinds: ['image', 'pdf', 'dicom'] },
    { title: 'Voice notes and videos', text: 'Of the visit, if your doctor agrees.', kinds: ['audio', 'video'] },
];

const READING_TEXT = {
    image: 'Reading the page',
    pdf: 'Reading the PDF',
    audio: 'Listening to the recording. This can take a minute',
    video: 'Watching the video. This can take a minute',
};

const STEPS = ['Add', 'Read', 'Check'];

const Steps = ({ current }) => (
    <ol className="flex items-center gap-2 sm:gap-3 text-[15px]">
        {STEPS.map((name, i) => (
            <li key={name} aria-current={i === current ? 'step' : undefined} className="flex items-center gap-2 sm:gap-3">
                {i > 0 && (
                    <span className="block w-4 sm:w-12 h-0.5 bg-line overflow-hidden" aria-hidden="true">
                        <span className={`block h-full bg-blue origin-left transition-transform duration-500 ${i <= current ? '' : 'scale-x-0'}`} />
                    </span>
                )}
                <span className={`w-7 h-7 rounded-full grid place-items-center text-sm font-medium border transition-colors duration-300 ${i < current ? 'bg-blue border-blue text-white' : i === current ? 'border-blue text-blue bg-white' : 'border-line text-soft'}`}>
                    {i < current ? <Check size={15} aria-hidden="true" /> : i + 1}
                </span>
                <span className={i === current ? 'font-medium hidden sm:inline' : 'text-soft hidden md:inline'}>{name}</span>
            </li>
        ))}
    </ol>
);

// one step fades away and the next one comes in
const Panel = ({ children }) => (
    <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -16, transition: { duration: 0.15 } }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
        {children}
    </motion.div>
);

const AddRecordContent = ({ step, setStep, firstFile, onClose, onSaved }) => {
    const firstProblem = firstFile ? checkFile(firstFile) : '';
    const [file, setFile] = useState(firstProblem ? null : firstFile);
    const [form, setForm] = useState(null);
    const [uploadPercent, setUploadPercent] = useState(0);
    const [language, setLanguage] = useState(''); // empty = gemini, a language = sarvam
    const [isDragging, setIsDragging] = useState(false);
    const [pointedAt, setPointedAt] = useState(null);
    const [isRecording, setIsRecording] = useState(false);
    const [errorMessage, setErrorMessage] = useState(firstProblem);
    const abortRef = useRef(null);
    const inputRef = useRef(null);
    const cameraRef = useRef(null);
    const loudnessRef = useRef(null); // the 3d wave listens here while you record

    // stop the upload when the page closes. without this the answer for the old file
    // could show up next to a new one
    useEffect(() => () => abortRef.current?.abort(), []);

    const kind = file ? getFileKind(file) : null;
    // sarvam only reads photos and pdfs, gemini handles the rest
    const canUseSarvam = kind === 'image' || kind === 'pdf';
    const useSarvam = canUseSarvam && language !== '';
    const canAddFile = step === 'pick' && !isRecording;
    const isReading = step === 'reading';
    const isReviewing = step === 'review' || step === 'saving';

    const handleFile = (newFile) => {
        if (!newFile) return;
        const problem = checkFile(newFile);
        setErrorMessage(problem);
        setPointedAt(null);
        if (!problem) setFile(newFile);
    };

    // a screenshot can be pasted with ctrl + v
    useEffect(() => {
        if (!canAddFile) return;
        const handlePaste = (e) => handleFile(e.clipboardData.files[0]);
        window.addEventListener('paste', handlePaste);
        return () => window.removeEventListener('paste', handlePaste);
    }, [canAddFile]);

    // dropping works everywhere on the page. always stop the browser, it would open the file
    // and everything typed in the form would be gone
    const dropArea = {
        onDragOver: (e) => {
            e.preventDefault();
            if (canAddFile && e.dataTransfer.types.includes('Files')) setIsDragging(true);
        },
        onDragLeave: (e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setIsDragging(false);
        },
        onDrop: (e) => {
            e.preventDefault();
            setIsDragging(false);
            if (canAddFile) handleFile(e.dataTransfer.files[0]);
        },
    };

    const openPicker = (kinds) => {
        inputRef.current.accept = getAccepted(kinds);
        inputRef.current.click();
    };
    const handlePicked = (e) => {
        handleFile(e.target.files[0]);
        e.target.value = ''; // so the same file can be chosen again
    };

    const goBack = () => {
        abortRef.current?.abort();
        setStep('pick');
        setForm(null);
        setErrorMessage('');
    };

    // send the file to the AI service for extraction
    const handleExtract = async () => {
        const controller = new AbortController();
        abortRef.current = controller;
        setErrorMessage('');
        setUploadPercent(0);
        setStep('reading');

        try {
            const formData = new FormData();
            formData.append('uploaded_file', file);
            const response = await aiService.post('/extract_data', formData, {
                params: useSarvam ? { engine: 'sarvam', language } : { engine: 'gemini' },
                signal: controller.signal,
                timeout: 300000, // recordings take a while
                onUploadProgress: (e) => setUploadPercent(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
            });
            if (controller.signal.aborted) return;
            setForm(toFormData(response.data));
            setStep('review');
        } catch (error) {
            if (controller.signal.aborted) return;
            const message = error.friendlyMessage || 'We could not read this file. Please try again.';
            // the two readers don't depend on each other
            const isBusy = [429, 500, 503].includes(error.response?.status);
            setErrorMessage(canUseSarvam && !useSarvam && isBusy ? `${message} You can also try the other reader above.` : message);
            setStep('pick');
        }
    };

    // save the verified data to django
    const handleSave = async () => {
        setErrorMessage('');
        setStep('saving');
        try {
            // the server can be asleep and needs a minute to wake up
            const response = await api.post('save_record/', { verified_data: toSaveData(form) }, { timeout: 90000 });
            onSaved({
                warnings: response.data.warnings || [],
                notChecked: response.data.not_checked || [],
            });
        } catch (error) {
            setStep('review');
            // after a timeout we don't know if it was saved, a second try could save it twice
            setErrorMessage(error.response
                ? 'Could not save the record. Please try again.'
                : 'The server did not answer. Close this and check your records before you save it again.');
        }
    };

    if (isReviewing) {
        const found = describeFound(form);
        const isSaving = step === 'saving';
        return (
            <div {...dropArea} className="flex-1 flex flex-col">
                <div className="flex-1 max-w-page w-full mx-auto px-4 sm:px-8 py-6 lg:py-8 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-8 lg:gap-10 items-start">
                    <motion.div initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="lg:sticky lg:top-[100px] min-w-0">
                        <FilePreview file={file} className="h-[38dvh] lg:h-[calc(100dvh-212px)]" />
                    </motion.div>
                    <Panel>
                        <h3 className="text-[28px] sm:text-[34px]">{found ? `We found ${found}` : 'We could not find much here'}</h3>
                        <p className="mt-3 mb-8 text-soft max-w-[60ch]">
                            Everything in <span className="marked marked-draw font-medium text-ink">yellow</span> was read by {form.read_by || 'the AI'}. Compare it with your document, especially medicine names and doses.
                        </p>
                        {form.note && <p role="status" className="rounded bg-alert-wash text-alert px-3 py-2.5 -mt-4 mb-6">{form.note}</p>}
                        <div className="bg-white border border-line rounded-lg p-4 sm:p-7"><ReviewForm form={form} setForm={setForm} /></div>
                    </Panel>
                </div>
                <div className="sticky bottom-0 z-10 bg-white border-t border-line">
                    <div className="max-w-page mx-auto px-4 sm:px-8 py-4">
                        {errorMessage && <p role="alert" className="rounded bg-alert-wash text-alert px-3 py-2.5 mb-3">{errorMessage}</p>}
                        <div className="flex items-center gap-2">
                            <button type="button" onClick={goBack} disabled={isSaving} className="btn btn-line">Back</button>
                            <p className="text-soft text-[15px] px-3 hidden lg:block">After saving, the medicines are compared with your allergies and with each other.</p>
                            <button type="button" onClick={onClose} disabled={isSaving} className="btn hidden sm:inline-flex text-soft hover:text-ink ml-auto">Discard</button>
                            <button type="button" onClick={handleSave} disabled={isSaving} className="btn btn-primary ml-auto sm:ml-0">
                                {isSaving ? 'Saving and checking...' : 'Save to my records'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    const error = errorMessage && <p role="alert" className="rounded bg-alert-wash text-alert px-3 py-2.5 mt-5">{errorMessage}</p>;

    return (
        <div {...dropArea} className="flex-1 max-w-page w-full mx-auto px-4 sm:px-8 grid content-start lg:content-stretch lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12">
            <Scanner
                file={file}
                kind={kind}
                isReading={isReading}
                isDragging={isDragging}
                isRecording={isRecording}
                pointedAt={pointedAt}
                loudnessRef={loudnessRef}
                className="h-[36dvh] min-h-[250px] lg:h-[calc(100dvh-68px)] lg:sticky lg:top-[68px]"
            />

            <div className="lg:self-center pb-10 lg:py-10 min-w-0">
                <AnimatePresence mode="wait" initial={false}>
                    {!file && (
                        <Panel key="pick">
                            <h3 className="text-[34px] sm:text-[46px]">What did the doctor give you?</h3>
                            <p className="text-soft text-lg mt-4 max-w-[46ch]">A photo of the paper is enough. We read it, you check it, and it becomes part of your history.</p>
                            <div className="flex flex-wrap gap-2 mt-7">
                                <button type="button" onClick={() => openPicker()} disabled={isRecording} className="btn btn-primary"><Upload size={18} />Choose a file</button>
                                {/* only phones and tablets have a camera you can point at paper */}
                                <button type="button" onClick={() => cameraRef.current.click()} disabled={isRecording} className="btn btn-line hidden touch:inline-flex"><Camera size={18} />Take a photo</button>
                                <VoiceRecorder onRecorded={handleFile} onError={setErrorMessage} onRecording={setIsRecording} onLoudness={(value) => loudnessRef.current?.(value)} />
                            </div>
                            <p className="text-[15px] text-soft mt-3">
                                {isRecording ? 'Say what the doctor told you: the problem, the medicines and how to take them.' : <span className="touch:hidden">You can also drop a file anywhere on this page, or paste a screenshot.</span>}
                            </p>
                            {error}

                            <ul className="mt-7 border-t border-line">
                                {THINGS.map((thing, i) => (
                                    <li key={thing.title} className="border-b border-line">
                                        <button
                                            type="button"
                                            disabled={isRecording}
                                            onClick={() => openPicker(thing.kinds)}
                                            onPointerEnter={() => setPointedAt(i)}
                                            onPointerLeave={() => setPointedAt(null)}
                                            onFocus={() => setPointedAt(i)}
                                            onBlur={() => setPointedAt(null)}
                                            className="group w-full text-left py-3.5 sm:grid sm:grid-cols-[13rem_1fr] gap-4 transition-[padding,background-color] duration-200 hover:bg-white hover:px-3 disabled:opacity-60"
                                        >
                                            <span className="font-medium block group-hover:text-blue">{thing.title}</span>
                                            <span className="text-soft text-[15px] block">{thing.text}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <input ref={inputRef} type="file" onChange={handlePicked} className="hidden" />
                            <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={handlePicked} className="hidden" />
                        </Panel>
                    )}

                    {file && !isReading && (
                        <Panel key="ready">
                            <h3 className="text-[34px] sm:text-[42px]">Is this the right one?</h3>
                            <p className="text-soft mt-3 mb-8 break-all">{file.name}</p>
                            {canUseSarvam && (
                                <fieldset className="mb-6">
                                    <legend className="font-medium mb-3">What is it written in?</legend>
                                    {[['', 'English', 'Read by Google Gemini'], [language || 'hi-IN', 'Hindi, Marathi or another Indian language', 'Read by Sarvam, an Indian AI made for these languages']].map(([value, label, help], i) => (
                                        <label key={label} className={`flex gap-3 p-4 border rounded-lg cursor-pointer mb-2 transition-colors ${(i === 0) === (language === '') ? 'border-blue bg-white' : 'border-line hover:border-soft'}`}>
                                            <input type="radio" name="language" checked={(i === 0) === (language === '')} onChange={() => setLanguage(value)} className="form-radio mt-1 text-blue" />
                                            <span><span className="font-medium block">{label}</span><span className="text-sm text-soft">{help}</span></span>
                                        </label>
                                    ))}
                                    {language && (
                                        <label className="block mt-3">
                                            <span className="field-label">Main language</span>
                                            <select value={language} onChange={(e) => setLanguage(e.target.value)} className="form-select field py-0">
                                                {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                                            </select>
                                        </label>
                                    )}
                                </fieldset>
                            )}
                            <div className="flex flex-wrap gap-2">
                                <button type="button" onClick={handleExtract} className="btn btn-primary">Read this file</button>
                                <button type="button" onClick={() => { setFile(null); setErrorMessage(''); }} className="btn btn-line">Choose another</button>
                            </div>
                            {error}
                            <p className="text-[15px] text-soft mt-7 max-w-[56ch]">HealthScribe doesn't keep your file, only the details you save. {useSarvam ? 'Sarvam keeps it for 45 days.' : 'Gemini runs on a free plan, where people at Google can look at files.'} This is a demo project, so please use made-up documents.</p>
                        </Panel>
                    )}

                    {isReading && (
                        <Panel key="reading">
                            <p role="status" className="font-display text-[34px] sm:text-[42px] leading-[1.05] tracking-tight">
                                {uploadPercent < 100 ? 'Uploading your file' : `${READING_TEXT[kind] || 'Reading the file'}...`}
                            </p>
                            {/* only the upload has a real percentage, we don't know how long the AI needs */}
                            {uploadPercent < 100 && (
                                <div className="h-1.5 rounded-full bg-line mt-6 overflow-hidden max-w-[420px]">
                                    <div className="h-full bg-blue transition-[width] duration-200" style={{ width: `${uploadPercent}%` }} />
                                </div>
                            )}
                            <p className="text-soft text-lg mt-5 max-w-[46ch]">We look for medicines and doses, symptoms, blood pressure and other vitals, lab results and allergies. Next you compare it with the original.</p>
                            <button type="button" onClick={goBack} className="btn btn-line mt-8">Stop</button>
                        </Panel>
                    )}
                </AnimatePresence>
            </div>

            {isDragging && <div aria-hidden="true" className="fixed inset-3 top-20 rounded-lg border-2 border-dashed border-blue pointer-events-none" />}
        </div>
    );
};

// a page of its own on top of the dashboard. the content is a separate component so it starts
// fresh every time you open it
// firstFile = a file that was already dropped on the page before
const AddRecord = ({ open, firstFile, onClose, onSaved }) => {
    const [step, setStep] = useState('pick'); // pick, reading, review or saving
    const [isAsking, setIsAsking] = useState(false);

    const close = () => {
        setIsAsking(false);
        setStep('pick');
        onClose();
    };
    // closing it while saving would hide it if the save fails, and after reading there is work to lose
    const handleClose = () => {
        if (step === 'review') setIsAsking(true);
        else if (step !== 'saving') close();
    };
    const handleSaved = (result) => {
        setStep('pick');
        onSaved(result);
    };

    return (
        <Modal open={open} onClose={handleClose} title="Add a record" isPage aside={<Steps current={{ pick: 0, reading: 1 }[step] ?? 2} />}>
            <AddRecordContent step={step} setStep={setStep} firstFile={firstFile} onClose={handleClose} onSaved={handleSaved} />
            <ConfirmDialog
                open={isAsking}
                onClose={() => setIsAsking(false)}
                onConfirm={close}
                title="Discard this record?"
                text="Nothing is saved yet. What we read and what you changed will be gone."
                confirmLabel="Discard it"
            />
        </Modal>
    );
};

export default AddRecord;
