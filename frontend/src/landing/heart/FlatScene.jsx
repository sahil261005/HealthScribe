import { useEffect, useState } from 'react';
import { formatDate } from '../../utils';
import { NORMAL, READINGS } from './readings';
import { RECORD } from './record';
import RecordPage from './RecordPage';

const y = (value) => 440 - (value - 70) * 3.4;

const Capsules = () => {
    const [chosen, setChosen] = useState(READINGS.length - 1);
    const now = READINGS[chosen];
    return (
        <svg viewBox="0 0 660 490" className="w-[min(92vw,56svh)] lg:w-[640px] pointer-events-auto" aria-hidden="true">
            <text x="330" y="52" textAnchor="middle" fontSize="52" fontWeight="600" fill="#0F1E2B" className="font-display tracking-tight">{now.high}/{now.low}</text>
            <text x="330" y="84" textAnchor="middle" fontSize="19" fill="#3E505D">{formatDate(now.date)}, {now.doctor}</text>
            {READINGS.map(({ date, high, low }, i) => (
                <g key={date} onPointerEnter={() => setChosen(i)} opacity={i === chosen ? 1 : 0.35} className="transition-opacity duration-200">
                    <clipPath id={`capsule${i}`}><rect x={22 + i * 70} y={y(high)} width="50" height={y(low) - y(high)} rx="25" /></clipPath>
                    <g clipPath={`url(#capsule${i})`}>
                        <rect x={22 + i * 70} y={y(high)} width="50" height={y(NORMAL.high) - y(high) + 1} fill="#B92D17" />
                        <rect x={22 + i * 70} y={y(NORMAL.high)} width="50" height="400" fill="#0B62C4" />
                    </g>
                    <text x={47 + i * 70} y="474" textAnchor="middle" fontSize="18" fill="#0F1E2B">{new Date(date).toLocaleDateString('en-GB', { month: 'short' })}</text>
                </g>
            ))}
        </svg>
    );
};

// the 3d code normally puts the page where it belongs, here it just has to be visible
const showPage = (element) => {
    if (!element) return;
    element.style.opacity = 1;
    element.dataset.shown = 'true';
};

// the same story without 3d, for devices that can't do webgl. children = the paper it starts with
const FlatScene = ({ progress, children }) => {
    const [step, setStep] = useState(0);

    useEffect(() => {
        const handleScroll = () => setStep(Math.round(progress.current));
        handleScroll();
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, [progress]);

    if (step < 2) return children;
    return (
        <div key={step} className="absolute inset-x-0 top-0 lg:top-1/2 lg:left-[32%] lg:-translate-y-1/2 flex justify-center animate-[fade-in_400ms]">
            {step === 2 ? <Capsules /> : (
                <div className="relative [zoom:0.34] lg:[zoom:0.58]" style={{ width: RECORD.w, height: RECORD.h }}><RecordPage innerRef={showPage} /></div>
            )}
        </div>
    );
};

export default FlatScene;
