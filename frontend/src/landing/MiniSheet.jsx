import Handwriting from '../components/Handwriting';
import { formatDate } from '../utils';
import { handOf } from './sampleVisits';

// small page with a date, a doctor and a few handwritten lines. marked = numbers of the lines to highlight
const MiniSheet = ({ visit, marked = [], className = '' }) => (
    <div className={`bg-white text-ink p-[1.4em] ${className}`} aria-hidden="true">
        <div className="flex justify-between items-baseline gap-[1em] border-b border-ink pb-[0.6em]">
            <span className="font-display font-semibold text-[1.15em] whitespace-nowrap">{visit.doctor}</span>
            <span className="text-soft text-[0.9em] whitespace-nowrap">{formatDate(visit.date)}</span>
        </div>
        <div className="mt-[0.8em] text-[#1B3F8B]">
            {visit.hand.map((line, i) => (
                <div key={line} className="relative w-fit h-[3.2em] flex items-center">
                    <span
                        className="absolute -inset-x-[0.6em] inset-y-[0.2em] bg-marker origin-left transition-transform duration-500 ease-out"
                        style={{ transform: `rotate(-1deg) scaleX(${marked.includes(i) ? 1 : 0})` }}
                    />
                    <Handwriting text={line} seed={handOf(visit.doctor) + visit.id + i} className="relative h-[3em]" />
                </div>
            ))}
        </div>
    </div>
);

export default MiniSheet;
