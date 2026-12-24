import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'motion/react';

// the numbers come from evaluate.py and evaluate_rag.py, details are in the README
const ROWS = [
    { value: '91%', label: 'of medicine names read exactly right on Hindi and Marathi prescriptions', detail: '51 of 56 medicines', total: 56, right: 51, columns: 8 },
    { value: '100%', label: 'of doses and visit dates read correctly on the same prescriptions', detail: '30 prescriptions', total: 30, right: 30, columns: 6 },
    { value: '92%', label: 'of questions about a patient history answered correctly', detail: '56 of 61 questions', total: 61, right: 56, columns: 8 },
    { value: '9 of 9', label: 'questions refused when the answer was not in the records', detail: 'including questions about other patients', total: 9, right: 9, columns: 3 },
];

const Accuracy = () => {
    const sectionRef = useRef(null);
    const boxRef = useRef(null);
    const sceneRef = useRef(null);
    const isNear = useInView(sectionRef, { once: true, margin: '300px' });
    const isInView = useInView(sectionRef, { once: true, amount: 0.3 });
    const reduceMotion = useReducedMotion();
    const [selected, setSelected] = useState(0);
    const [has3d, setHas3d] = useState(false);
    const [no3d, setNo3d] = useState(false);

    useEffect(() => {
        if (!isNear) return;
        let isGone = false;
        import('../scenes/blister').then(({ createBlister }) => {
            if (isGone) return;
            sceneRef.current = createBlister(boxRef.current, { still: reduceMotion });
            setHas3d(true);
        }).catch(() => setNo3d(true)); // no graphics card, the numbers are enough
        return () => {
            isGone = true;
            sceneRef.current?.dispose();
            sceneRef.current = null;
            setHas3d(false);
        };
    }, [isNear, reduceMotion]);

    useEffect(() => {
        if (has3d && isInView) sceneRef.current?.show(ROWS[selected]);
    }, [has3d, isInView, selected]);

    const wrong = ROWS[selected].total - ROWS[selected].right;

    return (
        <section ref={sectionRef} id="accuracy" className="bg-white">
            <div className="max-w-page mx-auto px-5 sm:px-8 py-28 sm:py-36">
                <div className="grid lg:grid-cols-[1.1fr_1fr] gap-x-20 gap-y-6 items-end">
                    <h2 className="text-[clamp(36px,5vw,60px)] max-w-[13ch]">How often it gets it right</h2>
                    <p className="text-lg text-soft max-w-[50ch]">
                        Tested in October 2026 on made-up prescriptions and patients, because real records are private. Lab reports and recordings came later and are not part of it. Real handwriting is harder, so you always check the result yourself.
                    </p>
                </div>

                <div className={`grid gap-x-16 gap-y-10 items-center mt-12 ${no3d ? '' : 'lg:grid-cols-[1fr_1.15fr]'}`}>
                    <div className={no3d ? 'hidden' : ''}>
                        <div ref={boxRef} aria-hidden="true" className={`lg:h-[clamp(320px,42vw,540px)] ${has3d ? 'h-[340px]' : ''}`} />
                        {has3d && (
                            <p className="text-soft text-center">
                                {wrong > 0 ? `Every tablet is one test. The ${wrong} empty ones are what it got wrong.` : 'Every tablet is one test. It got none of these wrong.'}
                            </p>
                        )}
                    </div>
                    <ul className="border-t border-ink">
                        {ROWS.map((row, i) => (
                            <li key={row.value} className="border-b border-line">
                                <button
                                    type="button"
                                    aria-pressed={selected === i}
                                    onClick={() => setSelected(i)}
                                    className="w-full text-left grid sm:grid-cols-[180px_1fr] gap-x-8 gap-y-1 items-baseline py-6 group"
                                >
                                    <span className={`font-display text-[clamp(40px,4.6vw,56px)] leading-none tracking-tight tabular-nums transition-colors duration-150 ${selected === i ? 'text-blue' : 'group-hover:text-blue'}`}>{row.value}</span>
                                    <span><span className="text-lg block">{row.label}</span><span className="text-soft">{row.detail}</span></span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </section>
    );
};

export default Accuracy;
