import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'motion/react';
import { Check, TriangleAlert } from 'lucide-react';
import api from '../api';
import { formatDate, formatDoctorName, isTaken, joinWords } from '../utils';
import AllergyCard from './AllergyCard';

const MAX_IN_3D = 9; // more than that is only a mess, the list below has all of them
const MAX_MODERATE = 3;

const takenNow = (check) => (check?.medicines || []).filter(isTaken);
const findByName = (medicines, names) => names.map(name => medicines.find(med => med.name === name)).filter(Boolean);

const fromClash = (clash, medicines) => ({
    key: `clash-${clash.id}-${clash.medicines.join()}`,
    title: joinWords(clash.medicines),
    text: `${clash.level === 'Major' ? 'Known serious clash' : 'Known clash'} between ${clash.ingredients.map((inside, i) => `${inside} (in ${clash.medicines[i]})`).join(' and ')}.`,
    medicines: findByName(medicines, clash.medicines),
    clash,
});

// everything that needs a question to the doctor: allergies, serious clashes, and the same thing twice
export const findProblems = (check) => {
    if (!check) return [];
    const medicines = takenNow(check);
    return [
        ...medicines.filter(med => med.allergy).map(med => ({
            key: `allergy-${med.id}`,
            title: med.name,
            text: `You are allergic to ${med.allergy.toLowerCase()}${med.ingredients.length > 0 ? `, and this medicine contains ${joinWords(med.ingredients)}` : ''}.`,
            medicines: [med],
        })),
        ...check.clashes.filter(clash => clash.level === 'Major').map(clash => fromClash(clash, medicines)),
        ...check.duplicates.map(double => ({
            key: `double-${double.ingredient}`,
            title: joinWords(double.medicines),
            text: `${double.medicines.length === 2 ? 'Both' : 'All of them'} contain ${double.ingredient}, so you may be taking it twice.`,
            medicines: findByName(medicines, double.medicines),
        })),
    ];
};

const prescribedBy = (med) => [formatDoctorName(med.doctor_name), formatDate(med.date)].filter(Boolean).join(', ');

// the clash comes from the database, only this sentence is written by the AI
const WhatCanHappen = ({ clash }) => {
    const [text, setText] = useState(clash.explanation);
    const [status, setStatus] = useState('');

    const load = async () => {
        setStatus('loading');
        try {
            const response = await api.get(`interactions/${clash.id}/explain/`, { timeout: 90000 });
            setText(response.data.explanation);
        } catch (error) {
            setStatus(error.response?.data?.error || 'We can\'t explain it right now. The warning still counts.');
        }
    };

    if (text) return <p className="pb-4">{text}</p>;
    return (
        <div className="pb-4" aria-live="polite">
            {status && status !== 'loading' && <p className="text-[15px] text-soft mb-2">{status}</p>}
            <button type="button" onClick={load} disabled={status === 'loading'} className="btn btn-line btn-small bg-white">
                {status === 'loading' ? 'One moment...' : 'What can happen?'}
            </button>
        </div>
    );
};

const Problem = ({ problem, isSelected, onSelect, onOpenVisit, isSerious }) => (
    <li className={`border-b border-line -mx-4 px-4 transition-colors duration-200 ${isSelected ? (isSerious ? 'bg-alert-wash' : 'bg-blue-wash') : ''}`}>
        <button type="button" onClick={onSelect} aria-pressed={isSelected} className="w-full text-left pt-4 pb-1">
            <span className={`block font-medium text-lg leading-snug ${isSerious ? 'text-alert' : ''}`}>{problem.title}</span>
            <span className="block mt-1">{problem.text}</span>
        </button>
        <ul className="pb-4 text-[15px]">
            {isSerious && problem.medicines.map(med => (
                <li key={med.id} className="text-soft">
                    {problem.medicines.length > 1 && `${med.name}: `}
                    <button type="button" onClick={() => onOpenVisit(med.record_id)} aria-label={`Open the visit, ${prescribedBy(med)}`} className="underline underline-offset-4 decoration-line hover:text-ink text-left">{prescribedBy(med)}</button>
                </li>
            ))}
        </ul>
        {problem.clash && <WhatCanHappen clash={problem.clash} />}
    </li>
);

// do the medicines go with the allergies and with each other? always on the dashboard, not only after an upload
const SafetySection = ({ check, status, onRetry, onTaking, allergies, onAllergiesChange, onOpenVisit, isPaused }) => {
    const boxRef = useRef(null);
    const labelRefs = useRef([]);
    const webRef = useRef(null);
    const isNear = useInView(boxRef, { once: true, margin: '200px' });
    const isInView = useInView(boxRef, { once: true, amount: 0.3 });
    const reduceMotion = useReducedMotion();
    const [has3d, setHas3d] = useState(false);
    const [selected, setSelected] = useState([]); // ids of the chosen medicines
    const [showModerate, setShowModerate] = useState(false);

    const medicines = takenNow(check);
    const problems = findProblems(check);
    const moderate = (check?.clashes || []).filter(clash => clash.level !== 'Major').map(clash => fromClash(clash, medicines));
    const notChecked = check?.not_checked || [];
    const shown = medicines.slice(0, MAX_IN_3D);
    const inTrouble = problems.flatMap(problem => problem.medicines.map(med => med.id));

    // only what the picture needs. as text, so it's not built again when nothing changed
    const picture = JSON.stringify({
        items: shown.map(({ id, name, dosage, allergy }) => ({ id, name, dosage, allergy })),
        allergies: allergies.length,
        // the same thing in three medicines is three pairs
        clashes: problems.flatMap(({ medicines: together }) => together.flatMap((a, i) => together.slice(i + 1).map(b => [shown.indexOf(a), shown.indexOf(b)])))
            .filter(pair => !pair.includes(-1)),
    });

    useEffect(() => {
        if (!isNear) return;
        let isGone = false;
        import('../scenes/web').then(({ createWeb }) => {
            if (isGone) return;
            webRef.current = createWeb(boxRef.current, {
                labels: () => labelRefs.current,
                still: reduceMotion,
                onSelect: (i) => setSelected(i === null ? [] : [Number(labelRefs.current[i + 1]?.dataset.id)]),
            });
            setHas3d(true);
        }).catch(() => {}); // no graphics card, the list says the same
        return () => {
            isGone = true;
            webRef.current?.dispose();
            webRef.current = null;
            setHas3d(false);
        };
    }, [isNear, reduceMotion]);

    // wait until it's on the screen, otherwise nobody sees how it's built
    useEffect(() => {
        if (has3d && isInView) webRef.current.setData(JSON.parse(picture));
    }, [has3d, isInView, picture]);
    useEffect(() => { webRef.current?.setPaused(isPaused); }, [isPaused, has3d]);
    useEffect(() => {
        const ids = JSON.parse(picture).items.map(item => item.id);
        const numbers = selected.map(id => ids.indexOf(id)).filter(i => i >= 0);
        webRef.current?.setFocus(numbers.length > 0 ? numbers : null);
    }, [selected, picture, has3d]);

    const isSelected = (ids) => selected.length === ids.length && ids.every(id => selected.includes(id));
    const toggle = (ids) => setSelected(isSelected(ids) ? [] : ids);
    const showProblem = (problem, isSerious) => {
        const ids = problem.medicines.map(med => med.id);
        return <Problem key={problem.key} problem={problem} isSerious={isSerious} isSelected={isSelected(ids)} onSelect={() => toggle(ids)} onOpenVisit={onOpenVisit} />;
    };

    let headline = 'Nothing found that clashes';
    if (status === 'loading') headline = 'One moment...';
    else if (status === 'failed') headline = 'We could not check this right now';
    else if (problems.length > 0) headline = `${problems.length} ${problems.length === 1 ? 'thing' : 'things'} to ask your doctor about`;
    else if (medicines.length === 0) headline = 'You take no medicines at the moment';
    else if (notChecked.length > 0) headline = 'Nothing found in what we could check';
    else if (moderate.length > 0) headline = 'Nothing serious found';
    const isAllGood = status === 'done' && medicines.length > 0 && problems.length === 0 && notChecked.length === 0;

    return (
        <section aria-labelledby="safety-title" id="safety">
            <h2 id="safety-title" className="text-[30px]">Do your medicines go together?</h2>
            <p className="text-soft mt-2 mb-6 max-w-[72ch]">Everything you take now, compared with your allergies and with each other. What counts is what's inside, not the name on the box.</p>

            <div className={`bg-white rounded-lg overflow-hidden grid ${has3d ? 'lg:grid-cols-[1fr_400px] lg:grid-rows-[auto_1fr]' : ''}`}>
                <div className={`relative min-w-0 ${has3d ? '' : 'h-0 overflow-hidden'}`}>
                    <div ref={boxRef} aria-hidden="true" className="h-[340px] sm:h-[440px] lg:h-[560px] touch-pan-y cursor-grab active:cursor-grabbing" />
                    <p ref={(el) => { labelRefs.current[0] = el; }} className="absolute left-0 top-0 text-center leading-tight pointer-events-none text-[15px] whitespace-nowrap [text-shadow:0_0_3px_#fff,0_0_3px_#fff,0_0_5px_#fff]" aria-hidden="true">
                        <span className={`font-medium block ${allergies.length > 0 ? 'text-alert' : 'text-soft'}`}>{allergies.length > 0 ? allergies.slice(0, 3).join(', ') : 'No allergies added'}</span>
                    </p>
                    {shown.map((med, i) => (
                        <button
                            key={med.id}
                            ref={(el) => { labelRefs.current[i + 1] = el; }}
                            data-id={med.id}
                            type="button"
                            tabIndex={-1}
                            aria-hidden="true"
                            onClick={() => toggle([med.id])}
                            className={`absolute left-0 top-0 px-1.5 rounded text-[15px] font-medium whitespace-nowrap opacity-0 [text-shadow:0_0_3px_#fff,0_0_3px_#fff,0_0_5px_#fff] ${inTrouble.includes(med.id) ? 'text-alert' : ''} ${selected.includes(med.id) ? 'underline underline-offset-4' : ''}`}
                        >
                            {med.name}
                        </button>
                    ))}
                    <p className="absolute left-5 sm:left-7 right-5 top-5 text-sm text-soft pointer-events-none">Drag to turn it, click a medicine to find it in the list</p>
                </div>

                <div className={`px-5 sm:px-7 py-7 ${has3d ? 'lg:border-l border-line lg:row-span-2' : ''}`}>
                    <div role="status" className="flex gap-3">
                        {problems.length > 0 && <TriangleAlert size={24} className="text-alert flex-none mt-0.5" aria-hidden="true" />}
                        {isAllGood && <Check size={24} className="text-ok flex-none mt-0.5" aria-hidden="true" />}
                        <p className="font-display text-[24px] font-medium leading-tight tracking-tight">{headline}</p>
                    </div>

                    {status === 'failed' && (
                        <>
                            <p className="mt-4 mb-4 text-soft">Your medicines were not compared with each other. That doesn't mean they are safe together, so ask your doctor or pharmacist.</p>
                            <button type="button" onClick={onRetry} className="btn btn-line btn-small">Try again</button>
                        </>
                    )}
                    {status === 'done' && medicines.length === 0 && (
                        <p className="mt-3 text-soft">Add a prescription and its medicines show up here.</p>
                    )}
                    {status === 'done' && medicines.length === 1 && problems.length === 0 && (
                        <p className="mt-3 text-soft">You only take one. As soon as there is a second one, they are compared.</p>
                    )}
                    {problems.length > 0 && <ul className="mt-5 border-t border-line">{problems.map(problem => showProblem(problem, true))}</ul>}

                    {moderate.length > 0 && (
                        <div className="mt-6">
                            <h3 className="font-sans text-[15px] font-medium tracking-normal">Less serious, but worth asking your doctor about</h3>
                            {(showModerate || moderate.length <= MAX_MODERATE) && <ul className="mt-2 border-t border-line">{moderate.map(problem => showProblem(problem, false))}</ul>}
                            {moderate.length > MAX_MODERATE && (
                                <button type="button" onClick={() => setShowModerate(!showModerate)} aria-expanded={showModerate} className="link mt-2 text-[15px]">
                                    {showModerate ? 'Hide them' : `Show ${moderate.length} pairs`}
                                </button>
                            )}
                        </div>
                    )}

                    {notChecked.length > 0 && (
                        <p className="mt-6">We could not fully check <span className="font-medium">{joinWords(notChecked)}</span>, because not everything in {notChecked.length === 1 ? 'it' : 'them'} is in our database.</p>
                    )}

                    <div className="mt-7 border-t border-line pt-5">
                        <AllergyCard allergies={allergies} onChange={onAllergiesChange} />
                    </div>
                </div>

                {medicines.length > 0 && (
                    <div className={`border-t border-line px-5 sm:px-7 pt-6 pb-7 ${has3d ? 'lg:col-start-1 lg:row-start-2' : ''}`}>
                        <h3 className="text-[22px]">What you take now</h3>
                        <ul className="mt-4 grid sm:grid-cols-2 gap-x-10">
                            {medicines.map(med => (
                                <li key={med.id} className={`border-t border-line py-4 -mx-3 px-3 transition-colors duration-200 ${selected.includes(med.id) ? 'bg-blue-wash' : ''}`}>
                                    <p><span className={`font-medium text-lg ${inTrouble.includes(med.id) ? 'text-alert' : ''}`}>{med.name}</span>{med.dosage && <span className="text-soft"> {med.dosage}</span>}</p>
                                    {med.ingredients.length > 0 && <p className="text-[15px]">Contains {joinWords(med.ingredients)}</p>}
                                    <p className="text-[15px] text-soft">{[med.reason && `For ${med.reason.toLowerCase()}`, med.until && `until ${formatDate(med.until)}`].filter(Boolean).join(', ')}</p>
                                    {med.status === 'active' ? (
                                        <button type="button" onClick={() => onTaking(med.id, false)} aria-label={`I stopped taking ${med.name}`} className="text-[15px] text-soft underline underline-offset-4 decoration-line hover:text-ink mt-1">I stopped taking this</button>
                                    ) : (
                                        <div className="mt-2.5 flex flex-wrap items-center gap-2" role="group" aria-label={`Still taking ${med.name}?`}>
                                            <span className="mr-1">Still taking this?</span>
                                            <button type="button" onClick={() => onTaking(med.id, true)} className="btn btn-line btn-small">Yes</button>
                                            <button type="button" onClick={() => onTaking(med.id, false)} className="btn btn-line btn-small">No</button>
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                <p className={`border-t border-line px-5 sm:px-7 py-4 text-sm text-soft ${has3d ? 'lg:col-span-2' : ''}`}>
                    Clashes come from the DDInter database. It can miss something. Don't stop or start a medicine without asking your doctor.
                </p>
            </div>
        </section>
    );
};

export default SafetySection;
