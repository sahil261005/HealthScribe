import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, TriangleAlert } from 'lucide-react';
import { firstNumber, formatDate, parseRange } from '../utils';

// low | normal | high with a dot where the result is. if there is an older result, the dot moves from there
const RangeBar = ({ value, range, before }) => {
    const number = firstNumber(value);
    const limits = parseRange(range);
    if (number === null || !limits) return <span className="hidden sm:block" />;

    const [low, high] = limits;
    const isOutside = number < low || number > high;
    const oldNumber = before ? firstNumber(before.value) : null;
    // the grey ends are as long as they need to be, so a result far outside still has a place
    const howFarOut = [number, oldNumber ?? number].map(n => Math.max(low - n, n - high) * 1.15);
    const extra = Math.max((high - low) * 0.6, ...howFarOut);
    const percent = (n) => ((n - (low - extra)) / (high - low + extra * 2)) * 100;

    return (
        <div className="relative h-5" aria-hidden="true">
            <div className="absolute inset-x-0 top-1/2 -mt-[3px] grid gap-[2px] h-1.5" style={{ gridTemplateColumns: `${extra}fr ${high - low}fr ${extra}fr` }}>
                <span className="bg-[#C6D1D9] rounded-l-full" />
                <span className="bg-[#8DB8E6]" />
                <span className="bg-[#C6D1D9] rounded-r-full" />
            </div>
            {oldNumber !== null && <span className="absolute top-1/2 w-3 h-3 -ml-1.5 -mt-1.5 rounded-full bg-white border-2 border-soft" style={{ left: `${percent(oldNumber)}%` }} />}
            <motion.span
                className={`absolute top-1/2 w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white ${isOutside ? 'bg-alert' : 'bg-blue'}`}
                // without an older result it has to be right from the start, the doctor may print the page without scrolling
                initial={{ left: `${percent(oldNumber ?? number)}%` }}
                whileInView={{ left: `${percent(number)}%` }}
                viewport={{ once: true }}
                transition={{ duration: 1, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            />
        </div>
    );
};

// "went down from 6.9 % on 2 Apr 2026"
const changeText = (lab) => {
    const [now, old] = [firstNumber(lab.value), firstNumber(lab.before.value)];
    const change = now === null || old === null ? 'was' : now === old ? 'the same as' : `went ${now < old ? 'down' : 'up'} from`;
    return `${change} ${lab.before.value} on ${formatDate(lab.before.date)}`;
};

export const LabFlag = ({ flag }) => {
    if (!flag) return null;
    const Icon = flag === 'High' ? ArrowUp : flag === 'Low' ? ArrowDown : TriangleAlert;
    return (
        <span className="inline-flex items-center gap-1 text-alert text-sm font-medium">
            <Icon size={14} aria-hidden="true" />{flag}
        </span>
    );
};

export const LabTable = ({ results, onOpenVisit }) => (
    <ul>
        {results.map((lab, i) => (
            <li key={i} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1.2fr_1fr_1.3fr_80px] gap-x-6 gap-y-1 items-center py-3.5 border-b border-line last:border-0">
                <div>
                    <p className="font-medium">{lab.name}</p>
                    {lab.date && onOpenVisit && (
                        <button type="button" onClick={() => onOpenVisit(lab.recordId)} className="text-sm text-soft hover:text-ink underline underline-offset-4 decoration-line">
                            {formatDate(lab.date)}
                        </button>
                    )}
                    {lab.date && !onOpenVisit && <p className="text-sm text-soft">{formatDate(lab.date)}</p>}
                </div>
                <div className="text-right sm:text-left">
                    <p className="font-display text-xl tabular-nums">{lab.value}</p>
                    {lab.ref_range && <p className="text-sm text-soft">normal {lab.ref_range}</p>}
                </div>
                <div className="max-sm:col-span-2">
                    <RangeBar value={lab.value} range={lab.ref_range} before={lab.before} />
                    {lab.before && <p className="text-sm text-soft">{changeText(lab)}</p>}
                </div>
                <div className="text-right max-sm:col-span-2"><LabFlag flag={lab.flag} /></div>
            </li>
        ))}
    </ul>
);

// the newest result of every test, from all the lab reports together. before = the one from the report before that
export const latestResults = (records) => {
    const latest = {};
    records.forEach(record => {
        (record.lab_results || []).forEach(lab => {
            const key = lab.name.toLowerCase().trim();
            // records come newest first, so the first one we see is the newest
            if (!latest[key]) latest[key] = { ...lab, date: record.date, recordId: record.id };
            else if (!latest[key].before) latest[key].before = { value: lab.value, date: record.date };
        });
    });
    // the ones that are off go first
    return Object.values(latest).sort((a, b) => Boolean(b.flag) - Boolean(a.flag));
};

const LabResults = ({ records, onOpenVisit }) => {
    const results = latestResults(records);
    if (results.length === 0) return null;

    return (
        <section aria-labelledby="labs-title" id="labs">
            <h2 id="labs-title" className="text-[30px]">Your lab results</h2>
            <p className="text-soft mt-2 mb-6 max-w-[72ch]">The newest value of every test. The blue part of the line is the normal range printed on your report, and the empty circle is where you were the time before.</p>
            <div className="bg-white rounded-lg px-5 sm:px-7 py-2">
                <LabTable results={results} onOpenVisit={onOpenVisit} />
            </div>
        </section>
    );
};

export default LabResults;
