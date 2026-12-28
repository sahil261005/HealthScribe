import { useState } from 'react';
import { motion } from 'motion/react';
import { formatDate, formatDoctorName, isTaken } from '../utils';
import { useWidth } from './useWidth';

const MAX_GROUPS = 4;

const time = (date) => new Date(date).getTime();

const statusText = ({ status, until }) => ({
    active: until ? `Until ${formatDate(until)}` : 'You take this now',
    ask: 'Not sure if you still take it',
    finished: until ? `Finished on ${formatDate(until)}` : 'Finished',
    replaced: 'Replaced by a newer one',
    stopped: 'You stopped it',
}[status]);

// one row per medicine, sorted by what it's for. so you can see when it was started, replaced or stopped.
// medicines = the same list as in the safety check, it knows the status of each one
const MedicineHistory = ({ records, medicines: checked = [], onTaking, onOpenVisit, selectedId }) => {
    const [ref, width] = useWidth();
    const [showAll, setShowAll] = useState(false);

    const groups = {};
    records.forEach(record => {
        (record.medicines || []).forEach(med => {
            const key = med.problem || med.reason || 'other'; // the made up patient on the landing page has no problem
            if (!groups[key]) groups[key] = { name: med.reason || 'Other', medicines: {} };
            const name = med.name.toLowerCase().trim();
            if (!groups[key].medicines[name]) groups[key].medicines[name] = { name: med.name, visits: [] };
            groups[key].medicines[name].visits.push({ record, dosage: med.dosage });
        });
    });
    if (Object.keys(groups).length === 0) return null;

    // the line ends today, on the landing page (made up patient) at the last visit
    const first = Math.min(...records.map(r => time(r.date)));
    const newest = Math.max(...records.map(r => time(r.date)));
    const last = onOpenVisit ? Math.max(newest, Date.now()) : newest;
    const position = (value) => (first === last ? 0 : ((value - first) / (last - first)) * 100);

    const list = Object.values(groups).map(group => {
        // records come newest first, so visits[0] is the last time it was prescribed
        const medicines = Object.values(group.medicines).map(med => {
            const lastTime = time(med.visits[0].record.date);
            const find = (visit) => checked.find(c => c.record_id === visit.record.id && c.name === med.name) || {};
            const { id, status, until } = find(med.visits[0]);
            // every visit has its own piece of the line: until the course ended, or until it was prescribed again
            const visits = med.visits.map((visit, i) => {
                const { status: visitStatus, until: visitUntil } = find(visit);
                const next = med.visits[i - 1];
                const end = visitUntil ? time(visitUntil) : time((next || visit).record.date);
                return { ...visit, end: Math.min(last, end), isCurrent: isTaken({ status }) && visitStatus !== 'finished' };
            });
            return { ...med, visits, start: time(med.visits[med.visits.length - 1].record.date), lastTime, id, status, until, isCurrent: isTaken({ status }) };
        });
        medicines.sort((a, b) => a.start - b.start);
        return { ...group, medicines, lastTime: Math.max(...medicines.map(m => m.lastTime)) };
    }).sort((a, b) => b.lastTime - a.lastTime);
    const visible = showAll ? list : list.slice(0, MAX_GROUPS);

    // the first day of every month, but only as many as there is space for
    const months = [];
    const month = new Date(first);
    month.setDate(1);
    for (month.setMonth(month.getMonth() + 1); month.getTime() < last; month.setMonth(month.getMonth() + 1)) months.push(new Date(month));
    const step = Math.max(1, Math.ceil(months.length / Math.max(2, Math.floor(width / 74))));
    const selected = records.find(r => r.id === selectedId);
    const Dot = onOpenVisit ? 'button' : 'span'; // on the landing page there is no visit to open

    return (
        <section aria-labelledby="medicines-title" id="medicines">
            <h2 id="medicines-title" className="text-[30px]">Your medicines over time</h2>
            <p className="text-soft mt-2 mb-6">
                Sorted by what they are for. Each dot is a visit where it was prescribed{onOpenVisit && ', select it to open that visit'}. Blue is what you take now.
            </p>

            <div className="relative isolate bg-white rounded-lg px-5 sm:px-7 pt-5 pb-6">
                {/* month lines behind everything, and the visit that is chosen further up */}
                <div className="absolute -z-10 top-11 bottom-5 left-5 right-8 sm:left-[290px] sm:right-10" aria-hidden="true">
                    {months.map((date, i) => i % step === 0 && <span key={i} className="absolute inset-y-0 w-px bg-line/80" style={{ left: `${position(date.getTime())}%` }} />)}
                    {selected && <span className="absolute inset-y-0 w-px bg-ink transition-[left] duration-300" style={{ left: `${position(time(selected.date))}%` }} />}
                </div>
                <div className="grid sm:grid-cols-[230px_1fr] gap-x-8 text-sm text-soft">
                    <span className="max-sm:hidden" />
                    <div ref={ref} className="relative h-6 mr-3">
                        {months.map((date, i) => i % step === 0 && (!onOpenVisit || position(date.getTime()) < 93) && (
                            <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${position(date.getTime())}%` }}>
                                {date.toLocaleDateString('en-GB', date.getMonth() === 0 || months.length > 24 ? { month: 'short', year: 'numeric' } : { month: 'short' })}
                            </span>
                        ))}
                        {onOpenVisit && <span className="absolute left-full -translate-x-1/2 text-ink font-medium">Today</span>}
                    </div>
                </div>

                {visible.map(group => (
                    <div key={group.name} className="border-t border-line pt-4 pb-3">
                        <h3 className="text-[19px] mb-1">{group.name}</h3>
                        {group.medicines.map((med, row) => (
                            <div key={med.name} className="group/row grid sm:grid-cols-[230px_1fr] gap-x-8 items-center py-1.5 -mx-3 px-3 rounded hover:bg-ink/[0.045] transition-colors duration-150">
                                <p className="leading-snug">
                                    <span className="font-medium">{med.name}</span> <span className="text-[15px] text-soft">{med.visits[0].dosage}</span>
                                    {med.status && <span className={`block text-sm ${med.isCurrent ? 'text-blue' : 'text-soft'}`}>{statusText(med)}{['stopped', 'finished'].includes(med.status) && onTaking && <>. <button type="button" onClick={() => onTaking(med.id, true)} aria-label={`I still take ${med.name}`} className="underline underline-offset-4 decoration-line hover:text-ink">I still take it</button></>}</span>}
                                </p>
                                <div className="relative h-9 mr-3">
                                    {med.visits.map(({ record, end, isCurrent }) => (
                                        <motion.span
                                            key={record.id}
                                            className={`absolute top-1/2 h-2.5 -mt-[5px] rounded-full origin-left ${isCurrent ? 'bg-blue' : 'bg-[#A3B4C1]'}`}
                                            style={{ left: `${position(time(record.date))}%`, width: `${position(end) - position(time(record.date))}%` }}
                                            initial={{ scaleX: 0 }}
                                            whileInView={{ scaleX: 1 }}
                                            viewport={{ once: true }}
                                            transition={{ duration: 0.8, delay: row * 0.08, ease: [0.22, 1, 0.36, 1] }}
                                        />
                                    ))}
                                    {/* nobody said when to stop, so it goes on until today */}
                                    {med.isCurrent && !med.until && <span className="absolute top-1/2 border-t-2 border-dashed border-blue/50 right-0 -mt-px" style={{ left: `${position(med.lastTime)}%` }} />}
                                    {med.visits.map(({ record, dosage, isCurrent }) => (
                                        <Dot
                                            key={record.id}
                                            type={onOpenVisit && 'button'}
                                            onClick={onOpenVisit && (() => onOpenVisit(record.id))}
                                            aria-label={onOpenVisit && `${med.name} ${dosage}, ${formatDate(record.date)}. Open visit`}
                                            className="absolute top-1/2 w-7 h-7 -ml-3.5 -mt-3.5 grid place-items-center group hover:z-10 focus-visible:z-10"
                                            style={{ left: `${position(time(record.date))}%` }}
                                        >
                                            <span className={`w-4 h-4 rounded-full bg-white border-[3.5px] transition-transform duration-150 group-hover:scale-125 ${isCurrent ? 'border-blue' : 'border-[#A3B4C1]'}`} />
                                            <span className={`absolute bottom-full mb-1 px-2.5 py-1.5 rounded bg-ink text-white text-sm text-left whitespace-nowrap opacity-0 pointer-events-none transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 ${position(time(record.date)) > 70 ? 'right-0' : position(time(record.date)) < 20 ? 'left-0' : 'left-1/2 -translate-x-1/2'}`}>
                                                {formatDate(record.date)}{dosage && `, ${dosage}`}
                                                {record.doctor_name && <span className="block text-white/70">{formatDoctorName(record.doctor_name)}</span>}
                                            </span>
                                        </Dot>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                ))}
            </div>

            {list.length > MAX_GROUPS && (
                <button type="button" onClick={() => setShowAll(!showAll)} className="link mt-4 text-[15px]">
                    {showAll ? 'Show less' : `Show ${list.length - MAX_GROUPS} more ${list.length - MAX_GROUPS === 1 ? 'problem' : 'problems'}`}
                </button>
            )}
        </section>
    );
};

export default MedicineHistory;
