import { motion } from 'motion/react';
import { ArrowRight, Check, GitCompareArrows } from 'lucide-react';
import { doctorKey, formatDate, formatDoctorName, problemKey } from '../utils';

const same = (a, b) => (a || '').toLowerCase().trim() === (b || '').toLowerCase().trim();
// "Telma 40" and "Telma 80" are the same medicine in another strength
const withoutNumbers = (name) => name.replace(/[\d.]+\s*(mg|mcg|ml|g)?/gi, '').trim();
// "1-0-1, 5 days" and "1-0-1 x 10 days" are the same dose, just not for as long
const withoutLength = (dosage) => (dosage || '').replace(/[,x]?\s*(for\s+)?\d+\s*(days?|d|weeks?|wks?|months?)\b/i, '').trim();
// a medicine we don't know can only be compared by its name
const contents = (med) => (med.ingredients?.length > 0 ? med.ingredients : [med.name.toLowerCase().trim()]);

const KINDS = {
    dose: { label: 'Dose changed', style: 'bg-blue text-white' },
    length: { label: 'Other length', style: 'border border-ink/40' },
    added: { label: 'Added', style: 'bg-blue text-white' },
    gone: { label: 'Not on the newer one', style: 'border border-ink/40' },
    renamed: { label: 'Same, other name', style: 'bg-ok text-white' },
    same: { label: 'Same', style: 'bg-ok text-white' },
};

// one row per ingredient: the medicines it was in before, and the ones it's in now
const compare = (before, now) => {
    const inside = [...new Set([...before, ...now].flatMap(contents))];
    return inside.map(ingredient => {
        const from = before.filter(med => contents(med).includes(ingredient));
        const to = now.filter(med => contents(med).includes(ingredient));
        let kind = 'renamed';
        if (from.length === 0) kind = 'added';
        else if (to.length === 0) kind = 'gone';
        else if (from.length === to.length && from.every(a => to.some(b => same(a.name, b.name) && same(a.dosage, b.dosage)))) kind = 'same';
        else if (from.some(a => to.some(b => same(a.name, b.name) && same(withoutLength(a.dosage), withoutLength(b.dosage))))) kind = 'length';
        else if (from.some(a => to.some(b => same(withoutNumbers(a.name), withoutNumbers(b.name))))) kind = 'dose';
        return { ingredient, from, to, kind };
    });
};

// one doctor's page. what is different on the other page is highlighted
const DoctorSheet = ({ record, medicines, isChanged, tilt }) => (
    <motion.div
        initial={{ opacity: 0, y: 40, rotate: 0 }}
        whileInView={{ opacity: 1, y: 0, rotate: tilt }}
        whileHover={{ rotate: 0, y: -6 }}
        viewport={{ once: true, amount: 0.4 }}
        transition={{ type: 'spring', stiffness: 170, damping: 20 }}
        className="bg-white border border-line shadow-[0_24px_44px_-28px_rgba(15,30,43,0.5)] px-5 py-5 w-full sm:w-[250px] min-h-[190px]"
    >
        <div className="flex items-baseline justify-between gap-3 border-b border-ink pb-2.5">
            <p className="font-display font-semibold text-[17px] leading-tight">{formatDoctorName(record.doctor_name)}</p>
            <p className="text-sm text-soft whitespace-nowrap">{formatDate(record.date)}</p>
        </div>
        <ul className="mt-3 space-y-2">
            {medicines.map((med, i) => (
                <li key={i}>
                    <span className={`font-medium ${isChanged(med) ? 'marked !whitespace-normal' : ''}`}>{med.name}</span>
                    {med.dosage && <span className="block text-[15px] text-soft">{med.dosage}</span>}
                </li>
            ))}
        </ul>
    </motion.div>
);

const Side = ({ medicines }) => (
    medicines.length > 0
        ? medicines.map((med, i) => <span key={i}>{i > 0 && 'and '}{med.name}{med.dosage && <span className="text-soft"> {med.dosage}</span>}</span>)
        : <span className="text-soft">nothing</span>
);

// only problems that two or more doctors treated. comparing a skin doctor with
// a heart doctor makes no sense, they treat different things
const DoctorComparison = ({ records }) => {
    // problem -> the newest prescription of every doctor for it. records come newest first
    const problems = {};
    records.forEach(record => {
        const doctor = doctorKey(record.doctor_name);
        if (!doctor) return;
        (record.medicines || []).forEach(med => {
            if (!med.reason) return;
            const key = problemKey(med.reason);
            if (!problems[key]) problems[key] = { name: med.reason, doctors: {} };
            if (!problems[key].doctors[doctor]) problems[key].doctors[doctor] = { record, medicines: [] };
            const entry = problems[key].doctors[doctor];
            if (entry.record.id === record.id) entry.medicines.push(med);
        });
    });

    const shared = Object.values(problems).filter(problem => Object.keys(problem.doctors).length > 1).map(({ name, doctors }) => {
        const [now, before] = Object.values(doctors); // the two newest ones
        const rows = compare(before.medicines, now.medicines);
        return { name, sheets: [before, now], rows, isSame: rows.every(row => row.kind === 'same') };
    });
    // the ones where something changed are more interesting
    shared.sort((a, b) => a.isSame - b.isSame);

    return (
        <section aria-labelledby="doctors-title" id="doctors">
            <h2 id="doctors-title" className="text-[30px]">What changed between doctors</h2>
            <p className="text-soft mt-2 mb-6 max-w-[72ch]">When two doctors treat you for the same thing, the newer prescription is compared with the one before. By what's inside, so the same medicine under another name isn't mistaken for a new one.</p>

            {shared.length === 0 && (
                <div className="border border-dashed border-[#A9B7C1] rounded-lg px-6 py-8 flex gap-4">
                    <GitCompareArrows size={24} strokeWidth={1.5} className="text-soft flex-none mt-0.5" aria-hidden="true" />
                    <p className="max-w-[62ch]">
                        Nothing to compare yet.
                        <span className="text-soft"> So far no two doctors gave you a medicine for the same problem. When that happens, you see here what stayed, what was added and what is missing.</span>
                    </p>
                </div>
            )}

            <div className="divide-y divide-line border-y border-line empty:hidden">
                {shared.map(({ name, sheets, rows, isSame }) => {
                    const isChanged = (med) => rows.some(row => row.kind !== 'same' && [...row.from, ...row.to].includes(med));
                    return (
                        <div key={name} className="grid lg:grid-cols-[minmax(0,1fr)_auto] gap-x-12 gap-y-7 py-9">
                            <div>
                                <h3 className="text-[25px]">{name}</h3>
                                {isSame ? (
                                    <p className="mt-2.5 flex items-center gap-2"><Check size={19} className="text-ok flex-none" aria-hidden="true" />Nothing changed, both prescribed the same.</p>
                                ) : (
                                    <ul className="mt-4 border-t border-line">
                                        {rows.map(({ ingredient, from, to, kind }) => (
                                            <li key={ingredient} className="border-b border-line py-3">
                                                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                                                    <span className="font-medium first-letter:uppercase">{ingredient}</span>
                                                    <span className={`rounded-full px-2.5 py-0.5 text-sm font-medium ${KINDS[kind].style}`}>{KINDS[kind].label}</span>
                                                </div>
                                                <p className="mt-1 flex flex-wrap items-center gap-x-2">
                                                    <Side medicines={from} /><ArrowRight size={16} className="text-soft flex-none" aria-label="then" /><Side medicines={to} />
                                                </p>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {rows.some(row => row.kind === 'gone') && <p className="mt-3 text-[15px] text-soft">Missing on the newer prescription doesn't mean you should stop it. Ask your doctor.</p>}
                            </div>
                            <div className="flex flex-wrap gap-x-5 gap-y-6 lg:justify-end">
                                {sheets.map(({ record, medicines }, i) => (
                                    <DoctorSheet key={record.id} record={record} medicines={medicines} isChanged={isChanged} tilt={i === 0 ? -2.2 : 1.6} />
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
        </section>
    );
};

export default DoctorComparison;
