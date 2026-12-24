import { useRef } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { Check, FileText, Image, Mic, Sheet, TriangleAlert, Video, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import Handwriting from '../components/Handwriting';
import { HindiPrescription, LabReport, Spreadsheet, VisitVideo, VoiceNote } from './samples';
import { VISITS } from './sampleVisits';

// ---------- the eight parts of the record in the middle ----------

const Reading = () => (
    <div>
        <Handwriting text="Telma AM  1-0-0" seed={14} className="h-[52px] text-[#1B3F8B] max-w-full" />
        <p className="bg-marker w-fit px-2 py-0.5 font-medium mt-1">Telma AM, 1-0-0</p>
    </div>
);

const Kinds = () => (
    <ul className="flex justify-between w-full max-w-[230px] text-[13px] text-soft text-center">
        {[[<Image />, 'Photo'], [<FileText />, 'PDF'], [<Mic />, 'Voice'], [<Video />, 'Video'], [<Sheet />, 'Excel']].map(([icon, name]) => (
            <li key={name} className="[&>svg]:w-[26px] [&>svg]:h-[26px] [&>svg]:stroke-[1.5] [&>svg]:text-ink [&>svg]:mx-auto [&>svg]:mb-1.5">{icon}{name}</li>
        ))}
    </ul>
);

const Allergy = () => (
    <div>
        <p className="text-[13px] text-soft">Allergic to penicillin</p>
        <p className="flex items-center gap-2 font-medium text-alert mt-1"><TriangleAlert size={20} className="flex-none" /> Augmentin 625</p>
        <p className="flex items-center gap-2 font-medium mt-1"><Check size={20} className="text-ok flex-none" /> Azithral 500</p>
    </div>
);

const Clash = () => (
    <p className="flex items-center gap-2.5 font-medium whitespace-nowrap">
        <span className="border border-ink/30 rounded-full px-3 py-1.5">Brufen 400</span>
        <X size={22} strokeWidth={3} className="text-alert flex-none" />
        <span className="border border-ink/30 rounded-full px-3 py-1.5">Warf 5</span>
    </p>
);

const Answer = () => (
    <div>
        <p className="bg-paper rounded-[14px_14px_14px_3px] px-3 py-2 text-[15px] leading-snug">Last time I took an antibiotic?</p>
        <p className="bg-marker w-fit px-2 py-0.5 font-medium mt-2 ml-auto">12 December 2026</p>
    </div>
);

const Doctors = () => (
    <div className="grid grid-cols-2 gap-4 w-full text-[15px] leading-snug">
        <p className="border-t-2 border-blue pt-2"><span className="block text-[13px] text-soft">Dr. Iyer</span><strong className="font-medium">Telma 40<br />Amlong 5</strong></p>
        <p className="border-t-2 border-ink pt-2"><span className="block text-[13px] text-soft">Dr. Deshmukh</span><strong className="font-medium">Telma AM</strong></p>
    </div>
);

// upper number of the blood pressure, oldest first
const PRESSURE = VISITS.filter(visit => visit.bp).map(visit => parseInt(visit.bp, 10)).reverse();
const DOTS = PRESSURE.map((value, i) => [10 + (i / (PRESSURE.length - 1)) * 200, 10 + (158 - value) * 1.5]);

const Pressure = () => (
    <div className="w-full">
        <svg viewBox="0 0 220 68" className="w-full overflow-visible">
            <polyline points={DOTS.map(dot => dot.join(',')).join(' ')} fill="none" stroke="#0B62C4" strokeWidth="2.5" strokeLinejoin="round" />
            {DOTS.map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.6" fill="#0B62C4" stroke="white" strokeWidth="2" />)}
        </svg>
        <p className="flex justify-between text-[13px] text-soft mt-1.5"><span>BP 158/98, Nov 2025</span><span className="font-medium text-ink">126/82 now</span></p>
    </div>
);

const Code = () => (
    <div className="flex items-center gap-4">
        <QRCodeSVG value={window.location.origin} size={84} fgColor="#0F1E2B" bgColor="transparent" />
        <p className="text-[13px] text-soft leading-snug">Open on<br />any phone,<br />for 7 days</p>
    </div>
);

// two columns of the record, from top to bottom. id = the section further down that shows it
const LEFT = [
    { id: 'reading', view: Reading, title: 'Reads the handwriting', text: 'Medicine, dose, readings and doctor, from a photo. In English, Hindi, Marathi and nine other Indian languages.' },
    { id: 'formats', view: Kinds, title: 'Takes any kind of record', text: 'Lab reports, recordings, Excel sheets and hospital exports all go in the same way.' },
    { id: 'safety', view: Allergy, title: 'Warns you about allergies', text: 'It knows that Augmentin is a penicillin, even though the name doesn\'t say so.' },
    { id: 'safety', view: Clash, title: 'Finds medicines that clash', text: 'Every new medicine is compared with what you take now. Also when two of them contain the same thing.' },
];
const RIGHT = [
    { id: 'ask', view: Answer, title: 'Answers your questions', text: 'In plain words, with the date and the doctor. Only from your own records.' },
    { id: 'compare', view: Doctors, title: 'Compares your doctors', text: 'They don\'t see each other\'s prescriptions. You see where they overlap.' },
    { id: 'over-time', view: Pressure, title: 'Keeps track over time', text: 'Readings and lab results turn into charts, medicines into a timeline.' },
    { id: 'share', view: Code, title: 'Goes to the next doctor', text: 'One QR code opens one page: what you take, your allergies, clashes and changes. No account needed.' },
];

// where the loose papers lie before they fly into the record: [paper, left %, top %, turn, width]
const PAPERS = [
    [<HindiPrescription />, -2, 0, -13, 330], [<LabReport />, 74, 4, 11, 330], [<VoiceNote />, 2, 46, 8, 290],
    [<VisitVideo />, 76, 46, -9, 290], [<Spreadsheet />, 38, 66, 6, 330],
];

const Feature = ({ feature, side, row, isIn }) => {
    const View = feature.view;
    const isLeft = side === 'left';
    const delay = 0.75 + row * 0.13;

    return (
        <li className="xl:contents max-xl:border-t max-xl:border-ink max-xl:py-7">
            {/* the part of the record */}
            <motion.div
                aria-hidden="true"
                className={`relative flex items-center max-xl:mb-5 xl:px-7 xl:py-6 xl:border-line ${row > 0 ? 'xl:border-t' : ''} ${isLeft ? 'xl:col-start-2 xl:border-r' : 'xl:col-start-3'}`}
                style={{ gridRow: row + 2 }}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={isIn ? { opacity: 1, scale: 1 } : {}}
                transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
            >
                <View />
            </motion.div>
            {/* the note in the margin that explains it */}
            <motion.div
                className={`relative xl:self-center ${isLeft ? 'xl:col-start-1 xl:text-right xl:pr-14' : 'xl:col-start-4 xl:pl-14'}`}
                style={{ gridRow: row + 2 }}
                initial={{ opacity: 0 }}
                animate={isIn ? { opacity: 1 } : {}}
                transition={{ duration: 0.45, delay: delay + 0.25 }}
            >
                <svg viewBox="0 0 56 20" className={`max-xl:hidden absolute top-[3px] w-14 h-5 text-blue overflow-visible ${isLeft ? '-right-2.5' : '-left-2.5 -scale-x-100'}`} aria-hidden="true">
                    <motion.path
                        d="M4 11c14-5 30-5 46-1M42 3.5l8.5 6.6-9.5 5.9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
                        initial={{ pathLength: 0 }} animate={isIn ? { pathLength: 1 } : {}} transition={{ duration: 0.4, delay: delay + 0.35 }}
                    />
                </svg>
                <h3 className="text-[22px] leading-tight">
                    <button
                        type="button"
                        onClick={() => document.getElementById(feature.id).scrollIntoView({ behavior: 'smooth' })}
                        className={`underline decoration-transparent decoration-2 underline-offset-4 hover:decoration-blue transition-colors duration-150 ${isLeft ? 'text-left xl:text-right' : 'text-left'}`}
                    >
                        {feature.title}
                    </button>
                </h3>
                <p className="text-soft mt-2 text-[15px]">{feature.text}</p>
            </motion.div>
        </li>
    );
};

const Features = () => {
    const ref = useRef(null);
    const isIn = useInView(ref, { once: true, amount: 0.35 });
    const reduceMotion = useReducedMotion();

    return (
        <section id="features" className="bg-white overflow-hidden">
            <div className="max-w-page mx-auto px-5 sm:px-8 py-24 sm:py-32">
                <div className="grid lg:grid-cols-[1.1fr_1fr] gap-x-20 gap-y-6 items-end">
                    <h2 className="text-[clamp(36px,5vw,60px)] max-w-[13ch]">One place for everything your doctors tell you</h2>
                    <p className="text-lg text-soft max-w-[48ch]">
                        Prescriptions end up in drawers, lab reports in emails, and half of what was said in the room is forgotten on the way home. HealthScribe reads all of it, keeps it in order, and tells you when something doesn't fit together.
                    </p>
                </div>

                <div ref={ref} className="relative mt-14">
                    <ul className="grid sm:max-xl:grid-cols-2 gap-x-12 xl:gap-x-0 xl:grid-cols-[1fr_300px_300px_1fr] xl:grid-rows-[auto_repeat(4,minmax(158px,auto))]">
                        {/* the record itself, everything lies on top of it */}
                        <li aria-hidden="true" className="max-xl:hidden col-start-2 col-span-2 row-start-1 row-span-5 bg-white border border-line rounded-lg shadow-[0_60px_90px_-50px_rgba(15,30,43,0.5)]" />
                        <li aria-hidden="true" className="max-xl:hidden relative col-start-2 col-span-2 row-start-1 flex items-baseline justify-between px-7 py-5 border-b-2 border-ink">
                            <span className="font-display font-semibold text-[21px] tracking-tight">Aarav M</span>
                            <span className="text-soft text-[15px]">{VISITS.length} records since November 2025</span>
                        </li>
                        {LEFT.map((feature, i) => <Feature key={feature.title} feature={feature} side="left" row={i} isIn={isIn} />)}
                        {RIGHT.map((feature, i) => <Feature key={feature.title} feature={feature} side="right" row={i} isIn={isIn} />)}
                    </ul>

                    {/* first it's a mess, then it all goes into the record */}
                    {!reduceMotion && (
                        <div className="max-xl:hidden absolute inset-0 pointer-events-none" aria-hidden="true">
                            {PAPERS.map(([paper, left, top, turn, width], i) => (
                                <motion.div
                                    key={left}
                                    className="absolute"
                                    style={{ width }}
                                    initial={{ left: `${left}%`, top: `${top}%`, rotate: turn, scale: 1, opacity: 1 }}
                                    animate={isIn ? { left: '36%', top: '30%', rotate: 0, scale: 0.12, opacity: [1, 1, 0] } : {}}
                                    transition={{ duration: 0.8, delay: 0.25 + i * 0.12, ease: [0.6, 0, 0.3, 1], opacity: { duration: 0.8, delay: 0.25 + i * 0.12, times: [0, 0.8, 1] } }}
                                >
                                    {paper}
                                </motion.div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
};

export default Features;
