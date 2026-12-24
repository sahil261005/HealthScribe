import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'motion/react';
import PrescriptionSheet from '../components/PrescriptionSheet';

// line = id in samplePrescription.js
const FIELDS = [
    { line: 'symptom', label: 'Symptoms', value: 'High blood pressure, sore throat' },
    { line: 'bp', label: 'Vitals', value: 'BP 126/82, pulse 74' },
    { line: 'allergy', label: 'Allergy', value: 'Penicillin' },
    { line: 'med1', label: 'Medicine', value: 'Telma AM, 1-0-0' },
    { line: 'med2', label: 'Medicine', value: 'Azithral 500, 1-0-0 for 3 days' },
];

const STEPS = [
    { title: 'It reads the page', text: 'Google Gemini looks at your photo. If it\'s in Hindi, Marathi or another Indian language, Sarvam, an engine built for those scripts, reads it first and the two are checked against each other.' },
    { title: 'You check the result', text: 'It opens next to your original, and you can change every field. Nothing is saved before you say so.' },
    { title: 'It looks for danger', text: 'When you save, the new medicines are compared with your allergies and your recent medicines. If something doesn\'t fit, you see it right away.' },
    { title: 'It remembers', text: 'The visit is now part of your history. It shows up in your charts, and you can ask about it from then on.' },
];

const HowItReads = () => {
    const ref = useRef(null);
    const isInView = useInView(ref, { amount: 0.4 });
    const reduceMotion = useReducedMotion();
    const [active, setActive] = useState(0);
    const [isTouched, setIsTouched] = useState(false);

    // goes through the lines by itself until you point at one
    useEffect(() => {
        if (!isInView || isTouched || reduceMotion) return;
        const timer = setInterval(() => setActive(i => (i + 1) % FIELDS.length), 1800);
        return () => clearInterval(timer);
    }, [isInView, isTouched, reduceMotion]);

    const select = (line) => {
        const i = FIELDS.findIndex(field => field.line === line);
        if (i < 0) return;
        setActive(i);
        setIsTouched(true);
    };

    return (
        <section id="reading" className="max-w-page mx-auto px-5 sm:px-8 py-28 sm:py-40">
            <div ref={ref} className="grid lg:grid-cols-[1fr_1fr] gap-x-20 gap-y-14 items-center">
                <div
                    className="w-full max-w-[520px] mx-auto -rotate-1 shadow-[0_50px_90px_-40px_rgba(15,30,43,0.45)]"
                    onPointerOver={(e) => select(e.target.closest('[data-line]')?.dataset.line)}
                >
                    <PrescriptionSheet marked={FIELDS[active].line} className="text-[clamp(9px,2.75vw,16px)]" />
                </div>

                <div>
                    <h2 className="text-[clamp(36px,5vw,60px)]">It reads what your pharmacist squints at</h2>
                    <p className="text-lg text-soft mt-6 max-w-[46ch]">
                        It also knows what the scribbles mean: "c/o" starts a complaint, "P 74" is a pulse and "1-0-0" is a dose. Each one ends up in the right field.
                    </p>
                    <dl className="mt-10 border-t border-ink">
                        {FIELDS.map((field, i) => (
                            <div key={field.line} onPointerEnter={() => select(field.line)} className="grid grid-cols-[110px_1fr] gap-4 py-3.5 border-b border-line">
                                <dt className="text-soft">{field.label}</dt>
                                <dd className="font-medium">
                                    <span
                                        className="bg-no-repeat transition-[background-size] duration-500 ease-out px-1 -mx-1"
                                        style={{ backgroundImage: 'linear-gradient(#FFE45C, #FFE45C)', backgroundSize: active === i ? '100% 100%' : '0% 100%' }}
                                    >
                                        {field.value}
                                    </span>
                                </dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </div>

            <h3 className="text-[clamp(26px,3vw,36px)] mt-28">What happens to a page you add</h3>
            <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-10 gap-y-10 mt-8">
                {STEPS.map((step, i) => (
                    <li key={step.title} className="border-t border-ink pt-5">
                        <h4 className="font-display text-[21px] font-medium tracking-tight">{i + 1}. {step.title}</h4>
                        <p className="text-soft mt-2">{step.text}</p>
                    </li>
                ))}
            </ol>
        </section>
    );
};

export default HowItReads;
