import { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { Check, GitCompareArrows, TriangleAlert } from 'lucide-react';
import MiniSheet from './MiniSheet';

// every row is one ingredient: the medicine it's in from the first doctor (left) and from the second (right)
const PROBLEMS = [
    {
        name: 'High blood pressure', short: 'Only other names', icon: Check, tone: 'text-ok', verdict: 'They agree',
        sheets: [
            { id: 4, doctor: 'Dr. Meera Iyer', date: '2026-03-18', hand: ['Telma 40  1-0-0', 'Amlong 5  0-0-1'] },
            { id: 5, doctor: 'Dr. Rohan Deshmukh', date: '2026-05-21', hand: ['Telma AM  1-0-0'] },
        ],
        rows: [
            { inside: 'Telmisartan', left: 'Telma 40', right: 'Telma AM', lines: [[0], [0]] },
            { inside: 'Amlodipine', left: 'Amlong 5', right: 'Telma AM', lines: [[1], [0]] },
        ],
        text: 'Dr. Iyer wrote it as two tablets, Dr. Deshmukh as one tablet that holds both. So Telma AM replaces the other two, and you shouldn\'t take all three.',
    },
    {
        name: 'Fever', short: 'One thing twice', icon: TriangleAlert, tone: 'text-alert', verdict: 'Don\'t take both',
        sheets: [
            { id: 11, doctor: 'Dr. Meera Iyer', date: '2026-08-10', hand: ['Dolo 650  1-1-1'] },
            { id: 12, doctor: 'Dr. Sana Qureshi', date: '2026-08-12', hand: ['Calpol 650  1-0-1', 'Azithral 500 x 3d'] },
        ],
        rows: [
            { inside: 'Paracetamol', left: 'Dolo 650', right: 'Calpol 650', lines: [[0], [0]] },
            { inside: 'Azithromycin', right: 'Azithral 500', lines: [[], [1]] },
        ],
        text: 'Dolo and Calpol are both paracetamol, so together that\'s a double dose. Dr. Qureshi also added an antibiotic, which Dr. Iyer didn\'t.',
    },
    {
        name: 'Acidity', short: 'Two different ways', icon: GitCompareArrows, tone: 'text-blue', verdict: 'They chose differently',
        sheets: [
            { id: 13, doctor: 'Dr. Meera Iyer', date: '2026-09-15', hand: ['Pan 40  1-0-0'] },
            { id: 14, doctor: 'Dr. Rohan Deshmukh', date: '2026-10-02', hand: ['Famocid 20  0-0-1'] },
        ],
        rows: [
            { inside: 'Pantoprazole', left: 'Pan 40', lines: [[0], []] },
            { inside: 'Famotidine', right: 'Famocid 20', lines: [[], [0]] },
        ],
        text: 'Both lower the acid in your stomach, but in different ways. Ask which of the two you should go on with before you mix them.',
    },
];

const shortName = (doctor) => `Dr. ${doctor.split(' ').pop()}`;

const Sheet = ({ sheet, side, marked }) => (
    <motion.div
        initial={{ opacity: 0, x: side * 60, rotate: side * 9 }}
        whileInView={{ opacity: 1, x: 0, rotate: side * 2.2 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className={`lg:row-start-1 ${side < 0 ? 'lg:col-start-1' : 'lg:col-start-3'}`}
    >
        <div className={`h-2 ${side < 0 ? 'bg-blue' : 'bg-[#F2B199]'}`} />
        <MiniSheet visit={sheet} marked={marked} className="text-[clamp(7.5px,2.15vw,14px)] lg:text-[14px] min-h-[150px] lg:min-h-[220px] border border-t-0 border-line shadow-[0_36px_60px_-36px_rgba(15,30,43,0.45)]" />
    </motion.div>
);

const CompareDoctors = () => {
    const boxRef = useRef(null);
    const labelRefs = useRef([{}, {}]);
    const sceneRef = useRef(null);
    const isNear = useInView(boxRef, { once: true, margin: '300px' });
    const isInView = useInView(boxRef, { once: true, amount: 0.5 });
    const reduceMotion = useReducedMotion();
    const [selected, setSelected] = useState(0);
    const [has3d, setHas3d] = useState(false);
    const [isDone, setIsDone] = useState(true);
    const [pointed, setPointed] = useState(null);
    const problem = PROBLEMS[selected];

    useEffect(() => {
        if (!isNear) return;
        let isGone = false;
        import('../scenes/doctors').then(({ createDoctors }) => {
            if (isGone) return;
            sceneRef.current = createDoctors(boxRef.current, {
                labels: labelRefs.current, still: reduceMotion, onDone: () => setIsDone(true), onPoint: setPointed,
            });
            setHas3d(true);
            setIsDone(false);
        }).catch(() => {}); // no graphics card: then it's a list
        return () => {
            isGone = true;
            sceneRef.current?.dispose();
            sceneRef.current = null;
            setHas3d(false);
        };
    }, [isNear, reduceMotion]);

    useEffect(() => {
        if (has3d && isInView) sceneRef.current?.choose(PROBLEMS[selected]);
    }, [has3d, isInView, selected]);

    const handleSelect = (i) => {
        if (i === selected) return;
        setSelected(i);
        setPointed(null);
        if (has3d) setIsDone(false);
    };

    // both lines light up when they're compared, or only the ones of the capsule you point at
    const markedOf = (side) => (isDone ? problem.rows.filter((_, i) => pointed === null || pointed === i).flatMap(row => row.lines[side]) : []);
    const Icon = problem.icon;

    return (
        <section id="compare" className="bg-white overflow-hidden">
            <div className="max-w-page mx-auto px-5 sm:px-8 py-24 sm:py-28">
                <div className="grid lg:grid-cols-[1.1fr_1fr] gap-x-20 gap-y-6 items-end">
                    <h2 className="text-[clamp(36px,5vw,60px)] max-w-[13ch]">Two doctors, two prescriptions, one problem</h2>
                    <p className="text-lg text-soft max-w-[48ch]">
                        When you see more than one doctor for the same thing, it's hard to tell if they agree. HealthScribe finds those visits, compares what's inside the medicines, and shows what is the same under another name, what was added and what is missing.{has3d && ' Point at a capsule to look inside.'}
                    </p>
                </div>

                <div className="grid sm:grid-cols-3 gap-2 sm:gap-3 mt-12" role="group" aria-label="Problems that two doctors treated">
                    {PROBLEMS.map((entry, i) => (
                        <button
                            key={entry.name}
                            type="button"
                            aria-pressed={selected === i}
                            onClick={() => handleSelect(i)}
                            className={`rounded text-left px-5 py-3 border transition-colors duration-150 max-sm:flex max-sm:items-baseline max-sm:justify-between max-sm:gap-3 ${selected === i ? 'bg-ink border-ink text-white' : 'border-ink/25 hover:border-ink'}`}
                        >
                            <span className="block font-display font-medium text-[19px] tracking-tight whitespace-nowrap">{entry.name}</span>
                            <span className={`block text-[15px] ${selected === i ? 'text-white/75' : 'text-soft'}`}>{entry.short}</span>
                        </button>
                    ))}
                </div>

                <div className="relative mt-8 grid grid-cols-2 lg:grid-cols-[290px_1fr_290px] gap-x-4 items-center">
                    <Sheet key={`left${problem.sheets[0].id}`} sheet={problem.sheets[0]} side={-1} marked={markedOf(0)} />
                    <Sheet key={`right${problem.sheets[1].id}`} sheet={problem.sheets[1]} side={1} marked={markedOf(1)} />

                    <div className={`relative col-span-2 ${has3d ? 'h-[400px] lg:h-[430px] lg:col-start-1 lg:col-span-3 lg:row-start-1' : 'lg:col-span-3 mt-8'} pointer-events-none`}>
                        <div ref={boxRef} className={has3d ? 'absolute inset-0' : 'h-1'} aria-hidden="true" />
                        <ul className={has3d ? '' : 'max-w-[640px] mx-auto divide-y divide-line'}>
                            {[0, 1].map(i => {
                                const row = problem.rows[i];
                                const isSame = Boolean(row?.left && row?.right);
                                const at = has3d ? 'absolute left-0 top-0 opacity-0' : '';
                                const only = row && shortName(problem.sheets[row.left ? 0 : 1].doctor);
                                return (
                                    <li key={i} className={`${has3d ? '' : 'flex items-center justify-between gap-4 py-3'} ${row ? '' : 'hidden'}`}>
                                        <span ref={(el) => { labelRefs.current[i].left = el; }} className={`${at} font-medium whitespace-nowrap text-[15px] sm:text-[17px] ${row?.left ? '' : 'text-soft font-normal'}`}>{row?.left || 'nothing'}</span>
                                        <span ref={(el) => { labelRefs.current[i].name = el; }} className={`${at} text-center whitespace-nowrap ${has3d ? '' : 'order-last'}`}>
                                            <span className="block font-display font-semibold text-[21px] sm:text-[24px] leading-tight tracking-tight">{row?.inside}</span>
                                            <span className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[14px] sm:text-[15px] font-medium ${isSame ? 'bg-ok text-white' : 'border border-ink/30'}`}>
                                                {isSame && <Check size={15} strokeWidth={3} aria-hidden="true" />}{isSame ? 'from both' : `only from ${only}`}
                                            </span>
                                        </span>
                                        <span ref={(el) => { labelRefs.current[i].right = el; }} className={`${at} font-medium whitespace-nowrap text-[15px] sm:text-[17px] ${row?.right ? '' : 'text-soft font-normal'}`}>{row?.right || 'nothing'}</span>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                </div>

                <div aria-live="polite" className="mt-6 min-h-[132px] border-t border-ink pt-6">
                    {isDone && (
                        <div className="max-w-[860px] mx-auto flex gap-4 animate-[fade-in_300ms]">
                            <Icon size={30} className={`flex-none ${problem.tone}`} aria-hidden="true" />
                            <div>
                                <h3 className={`text-[26px] ${problem.tone}`}>{problem.verdict}</h3>
                                <p className="text-lg mt-1.5">{problem.text}</p>
                                <p className="text-soft text-[15px] mt-2">The patient is made up. Ask either doctor if you're not sure.</p>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
};

export default CompareDoctors;
