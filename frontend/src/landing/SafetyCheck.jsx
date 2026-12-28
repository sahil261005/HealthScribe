import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'motion/react';
import { Check, TriangleAlert, X } from 'lucide-react';

// what the app already knows about this (made up) patient
const KNOWN = [
    { name: 'Penicillin', note: 'your allergy' },
    { name: 'Telma AM', note: 'blood pressure' },
    { name: 'Warf 5', note: 'blood thinner' },
    { name: 'Shelcal 500', note: 'calcium' },
];

// hits = number of the thing in KNOWN that it doesn't go with. reason = the sign on the line between them
const NEW_MEDICINES = [
    {
        name: 'Augmentin 625', about: 'You\'re allergic to it', inside: 'amoxicillin', hits: 0, reason: 'is a penicillin', result: 'Allergy warning',
        text: 'Augmentin contains amoxicillin. That is a penicillin, and you are allergic to penicillin.',
    },
    {
        name: 'Brufen 400', about: 'Clashes with a medicine', inside: 'ibuprofen', hits: 2, reason: 'can cause bleeding', result: 'Clash warning',
        text: 'Brufen contains ibuprofen. Taken together with Warf 5, a blood thinner, it can cause serious bleeding.',
    },
    {
        name: 'Cetirizine 10', about: 'Goes with everything', inside: 'cetirizine', result: 'Nothing found',
        text: 'It isn\'t on your allergy list, and there is no known serious clash with what you take.',
    },
];

const DETAILS = [
    { title: 'The allergy check', text: 'It looks up what a brand contains and compares that with your list. Related medicines count too: if you are allergic to penicillin, it also warns you about amoxicillin.' },
    { title: 'The clash check', text: 'Everything you take is looked up in DDInter, a database of known clashes. It also notices the same thing twice, like the paracetamol in both Dolo 650 and Zerodol P.' },
    { title: 'What to do with a warning', text: 'Call your doctor or pharmacist before you take it. HealthScribe is a second pair of eyes, it doesn\'t replace theirs, and it can miss things. If it could not check a medicine, it says so.' },
];

const SafetyCheck = () => {
    const boxRef = useRef(null);
    const titleRef = useRef(null);
    const reasonRef = useRef(null);
    const labelRefs = useRef([]);
    const sceneRef = useRef(null);
    const chosen = useRef(0);
    const isNear = useInView(boxRef, { once: true, margin: '300px' });
    const isInView = useInView(boxRef, { once: true, amount: 0.5 });
    const reduceMotion = useReducedMotion();
    const [selected, setSelected] = useState(0);
    const [checked, setChecked] = useState(KNOWN.length); // so many of KNOWN are compared
    const [has3d, setHas3d] = useState(false);

    useEffect(() => {
        if (!isNear) return;
        let isGone = false;
        // three.js is big, only load it when someone scrolls this far
        Promise.all([import('../scenes/pills'), document.fonts.load('700 20px "Familjen Grotesk"')]).then(([{ createPills }]) => {
            if (isGone) return;
            sceneRef.current = createPills(boxRef.current, {
                labels: labelRefs.current,
                title: titleRef.current,
                reason: reasonRef.current,
                still: reduceMotion,
                onCheck: setChecked,
            });
            setHas3d(true);
            setChecked(0);
        }).catch(() => {}); // no graphics card: then the names and the text below say it all
        return () => {
            isGone = true;
            sceneRef.current?.dispose();
            sceneRef.current = null;
            setHas3d(false);
        };
    }, [isNear, reduceMotion]);

    // start when it's on the screen, otherwise nobody sees the first one
    useEffect(() => {
        if (has3d && isInView) sceneRef.current?.choose(NEW_MEDICINES[chosen.current]);
    }, [has3d, isInView]);

    const handleSelect = (i) => {
        if (i === selected) return;
        chosen.current = i;
        setSelected(i);
        if (!has3d) return;
        setChecked(0);
        sceneRef.current.choose(NEW_MEDICINES[i]);
    };

    const medicine = NEW_MEDICINES[selected];
    const isDanger = medicine.hits !== undefined;
    const hasResult = checked > (medicine.hits ?? KNOWN.length - 1);
    const Icon = isDanger ? TriangleAlert : Check;

    return (
        <section id="safety">
            <div className="max-w-page mx-auto px-5 sm:px-8 py-28 sm:py-36">
                <div className="grid lg:grid-cols-[1.1fr_1fr] gap-x-20 gap-y-6 items-end">
                    <h2 className="text-[clamp(36px,5vw,60px)] max-w-[14ch]">Catches allergies and medicines that clash</h2>
                    <p className="text-lg text-soft max-w-[48ch]">
                        The name on the box doesn't tell you what's inside. When you save a prescription, HealthScribe looks at what each medicine really is, and compares it with your allergies and with everything else you take.
                    </p>
                </div>

                <h3 className="text-[21px] mt-14" id="new-medicine">Your doctor prescribes a new medicine</h3>
                <div className="mt-4 grid sm:grid-cols-3 gap-2 sm:gap-3" role="group" aria-labelledby="new-medicine">
                    {NEW_MEDICINES.map((entry, i) => (
                        <button
                            key={entry.name}
                            type="button"
                            aria-pressed={selected === i}
                            onClick={() => handleSelect(i)}
                            className={`rounded text-left px-5 py-3 border transition-colors duration-150 max-sm:flex max-sm:items-baseline max-sm:justify-between max-sm:gap-3 ${selected === i ? 'bg-ink border-ink text-white' : 'border-ink/25 hover:border-ink hover:bg-white'}`}
                        >
                            <span className="block font-display font-medium text-[19px] tracking-tight whitespace-nowrap">{entry.name}</span>
                            <span className={`block text-[15px] ${selected === i ? 'text-white/75' : 'text-soft'}`}>{entry.about}</span>
                        </button>
                    ))}
                </div>

                {/* top half: the new medicine and what's in it. bottom half: what you already have.
                    the 3d picture lies over both */}
                <div className="mt-3 rounded-lg overflow-hidden border border-line bg-white">
                    <div className="relative">
                        <div className={`${has3d ? 'absolute inset-x-0 top-0 h-[53%]' : 'pt-14 pb-8 text-center'}`}>
                            <p className="absolute left-4 sm:left-6 top-3 sm:top-5 text-[15px] text-soft">New on your prescription</p>
                            {!has3d && <p className="font-display text-[24px] font-medium">{medicine.name} contains {medicine.inside}</p>}
                        </div>
                        <div className={`bg-[#DDE6ED] ${has3d ? 'absolute inset-x-0 bottom-0 h-[47%]' : 'pt-14 pb-8 relative'}`}>
                            <p className={`absolute left-4 sm:left-6 text-[15px] leading-snug text-[#3E505D] ${has3d ? 'max-sm:bottom-3 sm:top-5 sm:w-[8ch]' : 'top-4'}`}>Already on your record</p>
                        </div>
                        <div ref={boxRef} aria-hidden="true" className={has3d ? 'relative h-[clamp(400px,41vw,570px)]' : 'h-0'} />
                        <p ref={titleRef} className="absolute left-0 top-0 font-display text-[clamp(18px,2vw,25px)] font-medium whitespace-nowrap opacity-0 pointer-events-none" aria-hidden="true" />
                        <ul className={has3d ? '' : 'relative bg-[#DDE6ED] flex flex-wrap justify-center gap-x-10 gap-y-5 px-5 pb-8'}>
                            {KNOWN.map((entry, i) => {
                                const isChecked = i < checked;
                                const isHit = medicine.hits === i;
                                return (
                                    <li key={entry.name} ref={(el) => { labelRefs.current[i] = el; }} className={`text-center leading-tight pointer-events-none ${has3d ? 'absolute left-0 top-0' : ''}`}>
                                        <span className="block font-medium text-[clamp(13px,1.4vw,17px)] whitespace-nowrap">{entry.name}</span>
                                        <span className={`block text-[clamp(12px,1.2vw,15px)] whitespace-nowrap ${i === 0 ? 'text-alert' : 'text-[#3E505D]'}`}>{entry.note}</span>
                                        <span className={`mt-2 inline-flex items-center gap-1 rounded-full pl-1.5 pr-2.5 py-1 text-[clamp(12px,1.1vw,15px)] font-medium whitespace-nowrap text-white transition-[opacity,transform] duration-200 ${isHit ? 'bg-alert' : 'bg-ok'} ${isChecked ? '' : 'opacity-0 scale-75'}`}>
                                            {isHit ? <X size={16} strokeWidth={3} aria-hidden="true" /> : <Check size={16} strokeWidth={3} aria-hidden="true" />}
                                            {isHit ? 'Clash' : 'Fine'}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                        <p ref={reasonRef} className="absolute left-0 top-0 rounded bg-alert text-white font-medium text-[clamp(14px,1.4vw,18px)] px-3 py-1.5 whitespace-nowrap opacity-0 pointer-events-none" aria-hidden="true" />
                    </div>

                    <div aria-live="polite" className={`min-h-[112px] border-t transition-colors duration-300 ${hasResult && isDanger ? 'bg-alert-wash border-alert/30' : 'bg-white border-line'}`}>
                        {hasResult && (
                            <div className="max-w-[820px] mx-auto px-5 sm:px-6 py-6 flex gap-4 animate-[fade-in_300ms]">
                                <Icon size={28} className={`flex-none ${isDanger ? 'text-alert' : 'text-ok'}`} aria-hidden="true" />
                                <p className="text-lg">
                                    <strong className={`block font-display text-[24px] leading-tight font-semibold tracking-tight mb-1 ${isDanger ? 'text-alert' : 'text-ink'}`}>{medicine.result}</strong>
                                    {medicine.text}
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                <div className="grid md:grid-cols-3 gap-x-10 gap-y-8 mt-16">
                    {DETAILS.map(detail => (
                        <div key={detail.title} className="border-t border-ink pt-5">
                            <h3 className="text-[21px]">{detail.title}</h3>
                            <p className="text-soft mt-2">{detail.text}</p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
};

export default SafetyCheck;
