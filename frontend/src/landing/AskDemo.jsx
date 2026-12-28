import { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { ArrowUp } from 'lucide-react';
import { formatDate } from '../utils';
import MiniSheet from './MiniSheet';
import { VISITS } from './sampleVisits';

// found = visit id -> lines on that page the answer comes from. *words* come straight from a page
const QUESTIONS = [
    {
        question: 'When did I last take an antibiotic?',
        answer: ['*Azithral 500*, on *12\u00A0December 2026*.', 'Dr.\u00A0Meera Iyer prescribed it for a sore throat, for 3\u00A0days.', 'Before that you had it in February, for a fever.'],
        found: { 10: [2], 3: [0] },
    },
    {
        question: 'What was I prescribed last time for a fever?',
        answer: ['*Azithral 500* for 3\u00A0days, and *Dolo 650* three times a day.', 'That was on 2\u00A0February 2026, from Dr.\u00A0Rohan Deshmukh.'],
        found: { 3: [0, 1] },
    },
    {
        question: 'What did I get for acidity last time?',
        answer: ['Dr.\u00A0Meera Iyer gave you *Pan 40*, one in the morning before food.', 'That was on 15\u00A0September 2026.'],
        found: { 7: [1] },
    },
    {
        question: 'How has my blood pressure changed?',
        answer: ['It came down.', 'It was *158/98* in November 2025, *134/86* in May', 'and *126/82* at your last visit on 12\u00A0December 2026.'],
        found: { 10: [0], 5: [0], 1: [0] },
    },
    {
        question: 'What did I get for the itching?',
        answer: ['*Cetirizine*, one at night, and *Candid B cream*.', 'Dr.\u00A0Sana Qureshi prescribed both on 30\u00A0July 2026.'],
        found: { 6: [0, 1] },
    },
    {
        question: 'What was high in my last blood test?',
        answer: ['*Cholesterol, 212*, and *glucose, 104*.', 'Both were a little over the normal range on your report from 4\u00A0November 2026.'],
        found: { 8: [0, 1] },
    },
    {
        question: 'What is my blood group?',
        answer: ['I don\'t have that information in your records.'],
        found: {},
    },
];

const PAGES = [...VISITS].reverse(); // oldest on the left
const LAST = PAGES.length - 1;
const LOOK_TIME = 0.11; // seconds per page
const TYPE_TIME = 22; // milliseconds per letter

// where page i starts. --w is the width of a page
const leftOf = (i) => `calc((100% - var(--w)) * ${(i / LAST).toFixed(3)})`;

const AskDemo = () => {
    const ref = useRef(null);
    const isInView = useInView(ref, { once: true, amount: 0.45 });
    const reduceMotion = useReducedMotion();
    const [selected, setSelected] = useState(0);
    const [letters, setLetters] = useState(0);
    const [isDone, setIsDone] = useState(false);
    const { question, answer, found } = QUESTIONS[selected];
    const typed = reduceMotion ? question.length : letters;
    const hasFound = reduceMotion ? isInView : isDone;
    const sources = VISITS.filter(visit => found[visit.id]);
    const isLooking = isInView && typed >= question.length && !hasFound;

    // type the question, look through the pages, show the answer
    useEffect(() => {
        if (!isInView || reduceMotion) return;
        const typing = setInterval(() => setLetters(count => Math.min(count + 1, question.length)), TYPE_TIME);
        const looking = setTimeout(() => setIsDone(true), question.length * TYPE_TIME + (PAGES.length * LOOK_TIME + 0.6) * 1000);
        return () => {
            clearInterval(typing);
            clearTimeout(looking);
        };
    }, [isInView, question, reduceMotion]);

    const handleAsk = (i) => {
        if (i === selected) return;
        setIsDone(false);
        setLetters(0);
        setSelected(i);
    };

    const movePage = (visit) => {
        if (hasFound && found[visit.id]) return { y: '-9%', rotateY: 0, scale: 1.1 };
        if (isLooking) return { y: ['0%', '-10%', '0%'], rotateY: 34, scale: 1 };
        return { y: '0%', rotateY: 34, scale: 1 };
    };

    return (
        <section id="ask" className="bg-ink text-white overflow-hidden">
            <div className="max-w-page mx-auto px-5 sm:px-8 py-20 sm:pt-[72px]">
                <div className="grid lg:grid-cols-[1.1fr_1fr] gap-x-20 gap-y-5 items-end">
                    <h2 className="text-[clamp(34px,4.2vw,52px)] max-w-[16ch]">Ask your whole medical history a question</h2>
                    <p className="text-lg text-[#B4C3CE] max-w-[46ch]">
                        No more going through a folder page by page. HealthScribe searches every prescription, report and recording you've saved, and answers in a few seconds. Ask in English, Hindi or a mix of both.
                    </p>
                </div>

                <div ref={ref} className="mt-7 [--w:clamp(150px,25svh,165px)] sm:[--w:clamp(170px,25svh,260px)]">
                    <div className="flex items-center justify-between gap-4 bg-white text-ink rounded-lg pl-5 sm:pl-6 pr-2.5 h-[60px]" aria-hidden="true">
                        <p className="font-display text-[clamp(16px,2.1vw,25px)] tracking-tight whitespace-nowrap overflow-hidden">
                            {question.slice(0, typed)}
                            <span className={`inline-block w-0.5 h-[1.1em] align-[-0.2em] ml-1 bg-blue ${typed < question.length ? '' : 'opacity-0'}`} />
                        </p>
                        <span className={`flex-none w-10 h-10 rounded-full flex items-center justify-center text-white transition-colors duration-200 ${typed < question.length ? 'bg-[#A9B7C1]' : 'bg-blue'}`}><ArrowUp size={22} /></span>
                    </div>
                    <ul className="flex sm:flex-wrap gap-2 mt-3 max-sm:-mx-5 max-sm:px-5 max-sm:overflow-x-auto" aria-label="Questions to try">
                        {QUESTIONS.map((entry, i) => (
                            <li key={entry.question}>
                                <button
                                    type="button"
                                    aria-pressed={selected === i}
                                    onClick={() => handleAsk(i)}
                                    className={`rounded-full border px-3.5 py-1.5 text-[15px] text-left whitespace-nowrap transition-colors duration-150 ${selected === i ? 'border-white bg-white/15 text-white' : 'border-white/30 text-[#B4C3CE] hover:border-white/70 hover:text-white'}`}
                                >
                                    {entry.question}
                                </button>
                            </li>
                        ))}
                    </ul>

                    {/* every page you ever saved, from old to new. a light goes over them, and the ones with
                        the answer step out of the row */}
                    <div className="relative h-[calc(var(--w)*1.12)] mt-6 sm:mt-7" aria-hidden="true">
                        {isLooking && (
                            <motion.span
                                className="absolute -inset-y-10 z-40 w-[220px] -ml-[110px] bg-[radial-gradient(closest-side,rgba(190,220,255,0.42),transparent)]"
                                initial={{ left: '4%', opacity: 0 }}
                                animate={{ left: '94%', opacity: [0, 1, 1, 0] }}
                                transition={{ duration: PAGES.length * LOOK_TIME + 0.3, ease: 'linear' }}
                            />
                        )}
                        {PAGES.map((visit, i) => {
                            const isFound = hasFound && Boolean(found[visit.id]);
                            return (
                                <motion.div
                                    key={visit.id}
                                    className="absolute bottom-0 w-[var(--w)] h-[calc(var(--w)*0.86)]"
                                    style={{ left: leftOf(i), zIndex: isFound ? 30 + i : i, transformPerspective: 1100, originX: 0.5, originY: 1 }}
                                    initial={{ y: '0%', rotateY: 34 }}
                                    animate={movePage(visit)}
                                    transition={isLooking ? { duration: 0.45, delay: i * LOOK_TIME } : { duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                                >
                                    <MiniSheet
                                        visit={visit}
                                        marked={isFound ? found[visit.id] : []}
                                        className="h-full text-[calc(var(--w)*0.0545)] rounded-[3px] shadow-[-18px_0_36px_-10px_rgba(6,14,22,0.7)]"
                                    />
                                    {/* in the dark until the light comes by */}
                                    <motion.span
                                        className="absolute inset-0 bg-ink rounded-[3px]"
                                        initial={{ opacity: 0.62 }}
                                        animate={{ opacity: isFound ? 0 : isLooking ? [0.62, 0, 0.62] : hasFound ? 0.72 : 0.62 }}
                                        transition={isLooking ? { duration: 0.45, delay: i * LOOK_TIME } : { duration: 0.4 }}
                                    />
                                </motion.div>
                            );
                        })}
                    </div>

                    {/* from the pages down to the answer */}
                    <div className="relative h-8 border-t border-white/40" aria-hidden="true">
                        {hasFound && PAGES.map((visit, i) => found[visit.id] && (
                            <motion.span
                                key={visit.id}
                                className="absolute top-0 h-full w-0.5 bg-marker origin-top"
                                style={{ left: leftOf(i), marginLeft: 'calc(var(--w) / 2)' }}
                                initial={{ scaleY: 0 }}
                                animate={{ scaleY: 1 }}
                                transition={{ duration: 0.35, delay: 0.35, ease: 'easeOut' }}
                            />
                        ))}
                        {hasFound && sources.length > 0 && (
                            <motion.span className="absolute inset-x-0 bottom-0 h-0.5 bg-marker origin-center" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5, delay: 0.65, ease: [0.65, 0, 0.35, 1] }} />
                        )}
                    </div>

                    <div className="pt-5 min-h-[230px] sm:min-h-[150px]" aria-live="polite">
                        {hasFound ? (
                            <>
                                <p className="font-display text-[clamp(22px,2.4vw,31px)] leading-[1.3] tracking-[-0.02em] max-w-[36em]">
                                    {answer.map((phrase, i) => (
                                        <motion.span key={phrase} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.6 + i * 0.3 }}>
                                            {phrase.split('*').map((words, k) => (k % 2 ? <span key={words} className="bg-marker text-ink px-[0.18em] -mx-[0.04em] [box-decoration-break:clone]">{words}</span> : words))}{' '}
                                        </motion.span>
                                    ))}
                                </p>
                                <p className="text-[#B4C3CE] mt-3">
                                    {sources.length > 0
                                        ? `Looked through ${VISITS.length} pages. The answer comes from ${sources.map(visit => formatDate(visit.date)).join(', ')}.`
                                        : `Looked through ${VISITS.length} pages. It says so when something isn't in there, and doesn't guess.`}
                                </p>
                            </>
                        ) : (
                            <p className="text-[#B4C3CE]">{isLooking ? `Looking through ${VISITS.length} pages` : ''}</p>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
};

export default AskDemo;
