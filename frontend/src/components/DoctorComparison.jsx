import { motion } from 'motion/react';
import { ArrowRight, GitCompareArrows, Share2 } from 'lucide-react';
import { findChanges } from '../safety';
import { formatDate, formatDoctorName, joinWords } from '../utils';

const STYLES = { twice: 'bg-alert text-white', both: 'bg-blue text-white', changed: 'border border-ink/40' };

// a small prescription with the medicines this is about
const DoctorSheet = ({ medicines, tilt, onOpenVisit }) => (
    <motion.div
        initial={{ opacity: 0, y: 40, rotate: 0 }}
        whileInView={{ opacity: 1, y: 0, rotate: tilt }}
        whileHover={{ rotate: 0, y: -6 }}
        viewport={{ once: true, amount: 0.4 }}
        transition={{ type: 'spring', stiffness: 170, damping: 20 }}
        className="bg-white border border-line shadow-[0_24px_44px_-28px_rgba(15,30,43,0.5)] px-5 py-5 w-full sm:w-[230px] min-h-[150px]"
    >
        <div className="border-b border-ink pb-2.5">
            <p className="font-display font-semibold text-[17px] leading-tight">{formatDoctorName(medicines[0].doctor_name)}</p>
            <button type="button" onClick={() => onOpenVisit(medicines[0].record_id)} className="text-sm text-soft underline underline-offset-4 decoration-line hover:text-ink">{formatDate(medicines[0].date)}</button>
        </div>
        <ul className="mt-3 space-y-2">
            {medicines.map(med => (
                <li key={med.id}>
                    <span className="font-medium marked !whitespace-normal">{med.name}</span>
                    {med.dosage && <span className="block text-[15px] text-soft">{med.dosage}</span>}
                </li>
            ))}
        </ul>
    </motion.div>
);

const Change = ({ change, onTaking, onOpenVisit }) => {
    const { kind, label, text, now, before } = change;
    // one sheet for every prescription
    const visits = [...new Set(before.map(med => med.record_id))];
    const sheets = visits.map(id => before.filter(med => med.record_id === id));

    return (
        <li className="grid lg:grid-cols-[minmax(0,1fr)_auto] gap-x-12 gap-y-7 py-9">
            <div>
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-medium ${STYLES[kind]}`}>{label}</span>
                <h3 className="text-[25px] mt-3">{joinWords([...new Set([...before, now].map(med => med.name))])}</h3>
                <p className="mt-2 max-w-[56ch]">{text}</p>
                {kind !== 'changed' && (
                    <>
                        <p className="mt-3 max-w-[56ch]">{formatDoctorName(now.doctor_name)} may not know about the older prescription. Ask if you should take {before.length > 1 ? 'all of them' : 'both'}, then tell us what you stopped:</p>
                        <div className="mt-4 flex flex-wrap gap-2">
                            {[...before, now].map(med => (
                                <button key={med.id} type="button" onClick={() => onTaking(med.id, false)} className="btn btn-line btn-small">I stopped {med.name}</button>
                            ))}
                        </div>
                    </>
                )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-6 lg:justify-end">
                {sheets.map((medicines, i) => <DoctorSheet key={visits[i]} medicines={medicines} tilt={-2} onOpenVisit={onOpenVisit} />)}
                <ArrowRight size={20} className="text-soft max-sm:hidden" aria-label="then" />
                <DoctorSheet medicines={[now]} tilt={1.6} onOpenVisit={onOpenVisit} />
            </div>
        </li>
    );
};

// medicines from different doctors that have something to do with each other. the backend finds them
const DoctorComparison = ({ check, onTaking, onOpenVisit, onShare }) => {
    const changes = findChanges(check);
    if (!check) return null; // the safety section already says that the check failed

    return (
        <section aria-labelledby="doctors-title" id="doctors">
            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 mb-6">
                <div>
                    <h2 id="doctors-title" className="text-[30px]">Do your doctors know about each other?</h2>
                    <p className="text-soft mt-2 max-w-[66ch]">They don't see each other's prescriptions. So we compare what you take now with what your other doctors gave you.</p>
                </div>
                <button type="button" onClick={onShare} className="btn btn-line"><Share2 size={17} />One page for your doctor</button>
            </div>

            {changes.length === 0 ? (
                <div className="border border-dashed border-[#A9B7C1] rounded-lg px-6 py-8 flex gap-4">
                    <GitCompareArrows size={24} strokeWidth={1.5} className="text-soft flex-none mt-0.5" aria-hidden="true" />
                    <p className="max-w-[62ch]">
                        Nothing overlaps.
                        <span className="text-soft"> As soon as two doctors give you the same thing, two medicines for one problem or another dose, you see it here.</span>
                    </p>
                </div>
            ) : (
                <ul className="divide-y divide-line border-y border-line">
                    {changes.map(change => <Change key={change.key} change={change} onTaking={onTaking} onOpenVisit={onOpenVisit} />)}
                </ul>
            )}
        </section>
    );
};

export default DoctorComparison;
