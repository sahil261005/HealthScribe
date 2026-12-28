import { ArrowDown, ArrowUp } from 'lucide-react';
import { formatDate } from '../../utils';
import { READINGS } from './readings';

// what changed between this visit and the one before it
const Change = ({ now, before }) => {
    if (!before) return <span className="text-soft">Your first visit</span>;
    const change = now.high - before.high;
    const Icon = change < 0 ? ArrowDown : ArrowUp;
    return (
        <span className={`inline-flex items-center gap-1 rounded-full pl-1.5 pr-2.5 py-0.5 font-medium text-white ${change < 0 ? 'bg-ok' : 'bg-alert'}`}>
            <Icon size={16} strokeWidth={2.75} />{Math.abs(change)} {change < 0 ? 'lower' : 'higher'} than last time
        </span>
    );
};

// the texts around the capsules. the 3d code moves them and shows them
const VisitNotes = ({ innerRef, chosen, isReady }) => {
    const now = READINGS[chosen];
    return (
        <div ref={innerRef} className="absolute inset-0 pointer-events-none" style={{ visibility: isReady ? 'visible' : 'hidden' }} aria-hidden="true">
            <div data-note className="absolute left-0 top-0 text-center whitespace-nowrap opacity-0">
                <p className="font-display font-semibold text-[clamp(30px,3.6vw,54px)] leading-none tracking-tight tabular-nums">{now.high}/{now.low}</p>
                <p className="text-sm sm:text-base text-[#3E505D] mt-1.5">{formatDate(now.date)}, {now.doctor}</p>
                <p className="text-sm sm:text-base mt-1.5"><Change now={now} before={READINGS[chosen - 1]} /></p>
            </div>
            <svg className="absolute inset-0 w-full h-full overflow-visible"><path data-change fill="none" stroke="#0F1E2B" strokeWidth="2" strokeLinejoin="round" className="opacity-0" /></svg>
            <p data-normal className="absolute left-0 top-0 text-[13px] sm:text-[15px] text-[#0A4E9B] whitespace-nowrap opacity-0">Blue is normal, 80 to 120</p>
            {READINGS.map(({ date }, i) => (
                <span key={date} data-month className={`absolute left-0 top-0 text-[13px] sm:text-[15px] opacity-0 ${i === chosen ? 'font-semibold text-ink' : 'text-[#3E505D]'}`}>
                    {new Date(date).toLocaleDateString('en-GB', { month: 'short' })}
                </span>
            ))}
        </div>
    );
};

export default VisitNotes;
