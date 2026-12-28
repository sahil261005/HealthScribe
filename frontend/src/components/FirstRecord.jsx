import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Camera, Mic, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAccepted } from '../files';
import MiniSheet from '../landing/MiniSheet';
import { ChestXray, HindiPrescription, LabReport, Spreadsheet, VisitVideo, VoiceNote } from '../landing/samples';
import { VISITS } from '../landing/sampleVisits';
import AllergyCard from './AllergyCard';
import Handwriting from './Handwriting';
import SampleButton from './SampleButton';

// what sticks out of the folder. turn = nobody puts papers in perfectly straight
const PAPERS = [
    { view: <MiniSheet visit={VISITS[0]} className="text-[15px] shadow-[0_10px_24px_-14px_rgba(15,30,43,0.6)]" />, place: 'left-[6%] top-[26px] w-[37%]', turn: -6 },
    { view: <ChestXray />, place: 'right-[6%] top-[34px] w-[36%]', turn: 6 },
    { view: <LabReport />, place: 'left-[31%] top-[36px] sm:top-[8px] w-[38%]', turn: 1 },
];

// what lies around the folder. every one is a button for that kind of file, kinds is empty for the voice note
const AROUND = [
    { name: 'Add a photo of a prescription in Hindi', hand: 'hindi works too', view: <HindiPrescription />, kinds: ['image', 'pdf'], place: 'left-0 top-0', turn: -5 },
    { name: 'Record a voice note', hand: 'or simply say it', view: <VoiceNote />, place: 'left-[2%] bottom-0', turn: 3 },
    { name: 'Add a video', hand: 'a video of the visit', view: <VisitVideo />, kinds: ['video'], place: 'right-0 top-[4%]', turn: 4 },
    { name: 'Add a spreadsheet', hand: 'your own numbers', view: <Spreadsheet />, kinds: ['office', 'text'], place: 'right-[3%] bottom-0', turn: -3 },
];

const STEPS = [
    ['We read it', 'Medicines, doses, readings and dates, also from messy handwriting.'],
    ['You check it', 'Next to your own document. Nothing is saved before you say so.'],
    ['It becomes your history', 'With charts, a check of your medicines, and questions you can ask.'],
];

const Tablet = ({ className }) => (
    <span className={`absolute w-9 h-9 rounded-full bg-[radial-gradient(circle_at_35%_28%,#F3F8FD,#B9D3EE_65%,#94B7DC)] shadow-[0_8px_12px_-6px_rgba(15,30,43,0.5)] grid place-items-center ${className}`}><span className="w-6 h-0.5 rounded bg-[#7C9FC4] -rotate-[28deg]" /></span>
);
const Capsule = ({ className }) => (
    <span className={`absolute w-11 h-[19px] rounded-full bg-[linear-gradient(90deg,#0B62C4_50%,#F4F7F9_50%)] shadow-[inset_0_4px_5px_-2px_rgba(255,255,255,0.7),inset_0_-5px_6px_-3px_rgba(15,30,43,0.3),0_8px_10px_-6px_rgba(15,30,43,0.6)] ${className}`} />
);

// what a new account sees: an empty folder to put the first paper in
const FirstRecord = ({ onAdd, allergies, onAllergiesChange }) => {
    const { user } = useAuth();
    const inputRef = useRef(null);
    const cameraRef = useRef(null);
    const [isOver, setIsOver] = useState(false);
    const [isDragging, setIsDragging] = useState(false);

    const handlePicked = (e) => {
        if (e.target.files[0]) onAdd(e.target.files[0]);
        e.target.value = ''; // so the same file can be chosen again
    };

    // dropping works everywhere on the page. always stop the browser, it would open the file
    const dropArea = {
        onDragOver: (e) => {
            e.preventDefault();
            if (e.dataTransfer.types.includes('Files')) setIsDragging(true);
        },
        onDragLeave: (e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setIsDragging(false);
        },
        onDrop: (e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files[0]) onAdd(e.dataTransfer.files[0]);
        },
    };

    const openPicker = (kinds) => {
        inputRef.current.accept = getAccepted(kinds);
        inputRef.current.click();
    };

    const lift = isDragging ? -30 : isOver ? -12 : 0;

    return (
        <div {...dropArea} className="min-h-[calc(100dvh-68px)] flex flex-col justify-center gap-12 py-10">
            <div className="relative">
                <div className="hidden lg:block" aria-hidden="true">
                    <Tablet className="left-[17.5%] top-[45%]" />
                    <Capsule className="left-[13%] top-[53%] rotate-[24deg]" />
                    <Capsule className="right-[17%] top-[48%] -rotate-[38deg]" />
                    <Tablet className="right-[1%] top-[44%]" />
                </div>
                {AROUND.map(({ name, hand, view, kinds, place, turn }, i) => (
                    <motion.button
                        key={name}
                        type="button"
                        aria-label={name}
                        onClick={() => (kinds ? openPicker(kinds) : onAdd())}
                        className={`group absolute hidden lg:block w-[18.5%] text-left ${place}`}
                        initial={{ opacity: 0, x: place.startsWith('left') ? -36 : 36 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.6, delay: 0.35 + i * 0.09, ease: [0.22, 1, 0.36, 1] }}
                    >
                        <span className="block transition-transform duration-300 ease-out rotate-[var(--turn)] group-hover:rotate-0 group-hover:-translate-y-1.5" style={{ '--turn': `${turn}deg` }}>
                            <span className="block [zoom:0.6]">{view}</span>
                        </span>
                        <span className="relative block w-fit mx-auto mt-3 px-2">
                            <span className="absolute inset-x-0 inset-y-1 bg-marker -rotate-1 origin-left scale-x-0 transition-transform duration-300 ease-out group-hover:scale-x-100 group-focus-visible:scale-x-100" />
                            <Handwriting text={hand} seed={hand.length} className="relative h-[34px] text-[#1B3F8B]" />
                        </span>
                    </motion.button>
                ))}

                <div className="relative w-full max-w-[580px] lg:max-w-[52%] xl:max-w-[580px] mx-auto">
                    <div className="relative pt-[118px] sm:pt-[132px]" onPointerEnter={() => setIsOver(true)} onPointerLeave={() => setIsOver(false)}>
                        {/* the back of the folder, with its tab */}
                        <div className="absolute inset-x-0 top-[74px] bottom-0 rounded-[14px] bg-[#C6D6E3]" />
                        <div className="absolute left-0 top-[54px] w-[34%] h-10 rounded-t-[12px] bg-[#C6D6E3]" />

                        {PAPERS.map(({ view, place, turn }, i) => (
                            <motion.div
                                key={turn}
                                className={`absolute ${place}`}
                                initial={{ y: -46, opacity: 0, rotate: turn * 2 }}
                                animate={{ y: lift, opacity: 1, rotate: turn * (isDragging ? 1.6 : 1) }}
                                transition={{ type: 'spring', stiffness: 170, damping: 20, delay: lift ? i * 0.03 : i * 0.08 }}
                                aria-hidden="true"
                            >
                                <div className="[zoom:0.48] sm:[zoom:0.74]">{view}</div>
                            </motion.div>
                        ))}

                        {/* the front opens a bit while you hold a file over the page */}
                        <div
                            className="relative rounded-[14px] bg-white px-6 pt-9 pb-8 sm:px-10 sm:pt-10 text-center shadow-[0_-10px_22px_-14px_rgba(15,30,43,0.45),0_26px_44px_-30px_rgba(15,30,43,0.5)] origin-bottom transition-transform duration-300 ease-out"
                            style={{ transform: `perspective(1100px) rotateX(${isDragging ? -13 : 0}deg)` }}
                        >
                            <h1 className="text-[32px] sm:text-[38px]">{isDragging ? 'Let go, we\'ll read it' : 'Add your first record'}</h1>
                            <p className="text-soft mt-3 mx-auto max-w-[40ch]">
                                A photo of a prescription is enough. <span className="touch:hidden">Drop it here, or choose it from your computer.</span>
                            </p>
                            <div className="flex flex-wrap justify-center gap-2 mt-6">
                                <button type="button" onClick={() => openPicker()} className="btn btn-primary"><Upload size={18} />Choose a file</button>
                                {/* only phones and tablets have a camera you can point at paper */}
                                <button type="button" onClick={() => cameraRef.current.click()} className="btn btn-line hidden touch:inline-flex"><Camera size={18} />Take a photo</button>
                                <button type="button" onClick={() => onAdd()} className="btn btn-line"><Mic size={18} />Record a voice note</button>
                            </div>
                            <p className="text-sm text-soft mt-6">Lab reports, X-rays and PDFs work too<span className="lg:hidden">, and so do recordings and videos</span>.</p>
                            {!user?.is_sample && <p className="mt-4 text-[15px]">Nothing at hand? <SampleButton className="link" label="See a sample patient" /></p>}
                        </div>
                    </div>

                    {/* asked before the first upload, because that one gets checked too */}
                    <div className="mt-9 px-1"><AllergyCard allergies={allergies} onChange={onAllergiesChange} /></div>
                </div>
            </div>

            <ol className="grid md:grid-cols-3 gap-x-10 border-t border-line pt-6 gap-y-5">
                {STEPS.map(([title, text], i) => (
                    <li key={title} className="flex gap-3.5">
                        <span className="flex-none w-7 h-7 rounded-full border border-ink/30 grid place-items-center text-sm font-medium">{i + 1}</span>
                        <div>
                            <h2 className="text-[19px] leading-7">{title}</h2>
                            <p className="text-soft text-[15px] mt-0.5">{text}</p>
                        </div>
                    </li>
                ))}
            </ol>
            <input ref={inputRef} type="file" onChange={handlePicked} className="hidden" />
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={handlePicked} className="hidden" />
        </div>
    );
};

export default FirstRecord;
