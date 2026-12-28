import { useEffect, useState } from 'react';
import { writeRx, writeSignature } from '../handwriting';
import { MEDICINES, NOTES } from '../samplePrescription';
import Handwriting from './Handwriting';

const signature = writeSignature(4, 0, 15, 10);
const rx = writeRx(4, 0, 15, 11);

const WRITING_TIME = 6.5; // seconds

// the sample prescription on the landing and login page. move over a line and it turns into print,
// and back into handwriting when you leave it (the css delay is only for the way back).
// marked = id of a line to highlight, isWriting = the doctor writes it while you watch
const PrescriptionSheet = ({ marked, isWriting = false, canRead = false, className = '' }) => {
    const [isWritten, setIsWritten] = useState(!isWriting);
    const start = (seconds) => (isWritten ? undefined : seconds);

    useEffect(() => {
        if (!isWriting) return;
        const timer = setTimeout(() => setIsWritten(true), WRITING_TIME * 1000);
        return () => clearTimeout(timer);
    }, [isWriting]);

    const row = (line, i) => (
        <div key={line.id} data-line={line.id} style={{ marginLeft: `${line.shift * 16}em` }} className={`relative h-[4.1em] flex items-center ${canRead ? 'group/line' : ''}`}>
            <span className="relative transition-[opacity,filter] duration-300 delay-300 group-hover/line:delay-0 group-hover/line:opacity-0 group-hover/line:blur-[3px]">
                <span
                    className="absolute -inset-x-[0.6em] inset-y-[0.3em] bg-marker origin-left rounded-[0.2em_0.5em_0.25em_0.6em] transition-transform duration-500 ease-out"
                    style={{ transform: `rotate(-1deg) scaleX(${marked === line.id ? 1 : 0})` }}
                />
                <Handwriting text={line.hand} seed={line.seed} writeFrom={start(0.9 + i * 0.75)} className="relative h-[3.9em]" />
            </span>
            <span
                className="absolute -left-[0.4em] px-[0.4em] py-[0.25em] whitespace-nowrap text-[1.12em] font-medium text-ink bg-marker transition-[clip-path] duration-500 ease-out delay-200 [clip-path:inset(0_100%_0_0)] group-hover/line:delay-0 group-hover/line:[clip-path:inset(0_0_0_0)]"
            >
                {line.print}
            </span>
        </div>
    );

    return (
        <div className={`relative bg-white text-[#1B3F8B] aspect-[3/4] flex flex-col p-[2em] ${className}`} aria-hidden="true">
            <div className="flex justify-between border-b-2 border-ink pb-[0.8em] text-ink">
                <div>
                    <p className="font-display font-semibold text-[1.35em] leading-tight">Dr. Meera Iyer</p>
                    <p className="text-[0.72em] text-soft">MD (General Medicine), Reg. 00000</p>
                </div>
                <div className="text-right text-[0.72em] text-soft">
                    <p>Iyer Clinic, Pune</p>
                    <p>Mon to Sat, 6 to 9 pm</p>
                </div>
            </div>

            <div className="flex justify-between text-[0.8em] text-soft mt-[0.9em]">
                <span className="flex items-end gap-[0.6em]">Name:
                    <Handwriting text="Aarav M" seed={5} writeFrom={start(0.3)} className="h-[3.6em] -mb-[0.95em] text-[#1B3F8B]" />
                </span>
                <span className="flex items-end gap-[0.6em]">Date:
                    <Handwriting text="12/12/2026" seed={9} writeFrom={start(0.6)} className="h-[3.4em] -mb-[0.9em] text-[#1B3F8B]" />
                </span>
            </div>

            <div className="mt-[1em]">{NOTES.map(row)}</div>
            <Handwriting strokes={rx} thickness={1.7} writeFrom={start(3.1)} className="h-[4em] self-start mt-[0.7em] mb-[0.1em]" />
            <div>{MEDICINES.map((line, i) => row(line, i + 3.4))}</div>

            <div className="mt-auto flex justify-between items-end">
                <span className="text-[0.62em] text-soft border border-line rounded px-[0.6em] py-[0.2em]">Sample, not a real prescription</span>
                <Handwriting strokes={signature} thickness={1.1} writeFrom={start(5.2)} className="h-[4.4em] -mb-[0.4em]" />
            </div>
        </div>
    );
};

export default PrescriptionSheet;
