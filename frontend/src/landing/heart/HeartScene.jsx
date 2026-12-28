import { useEffect, useRef, useState } from 'react';
import { createHeart } from './engine';
import FlatScene from './FlatScene';
import RecordPage from './RecordPage';
import VisitNotes from './VisitNotes';
import { RECORD } from './record';

const matches = (query) => window.matchMedia(query).matches;

// fallback is shown while the 3d part loads
const HeartScene = ({ progress, pins, fallback }) => {
    const boxRef = useRef(null);
    const recordRef = useRef(null);
    const paperRef = useRef(null);
    const visitsRef = useRef(null);
    const [visit, setVisit] = useState(0);
    const [isReady, setIsReady] = useState(false);
    const [has3d, setHas3d] = useState(true);

    useEffect(() => {
        const box = boxRef.current;
        const isPhone = matches('(max-width: 1023px)');
        const isWeak = matches('(pointer: coarse)') || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
        let heart;
        try {
            heart = createHeart(box, {
                progress,
                pins: pins.map((pin, i) => ({ point: pin.point, element: box.parentElement.querySelectorAll('[data-pin]')[i] })),
                visits: {
                    note: visitsRef.current.querySelector('[data-note]'),
                    change: visitsRef.current.querySelector('[data-change]'),
                    normal: visitsRef.current.querySelector('[data-normal]'),
                    months: [...visitsRef.current.querySelectorAll('[data-month]')],
                },
                onVisit: setVisit,
                record: recordRef.current,
                recordPaper: paperRef.current,
                shift: isPhone ? 0 : 0.16,
                lite: isPhone || isWeak,
                still: matches('(prefers-reduced-motion: reduce)'),
                onReady: () => setIsReady(true),
                onLost: () => setIsReady(false),
            });
        } catch {
            box.replaceChildren();
            setTimeout(() => setHas3d(false)); // not in the middle of the effect
            return;
        }

        let isOnScreen = true;
        const updateActive = () => heart.setActive(isOnScreen && document.visibilityState === 'visible');
        const observer = new IntersectionObserver((entries) => {
            isOnScreen = entries.at(-1).isIntersecting; // there can be two at once, only the newest counts
            updateActive();
        }, { rootMargin: '100px' });
        observer.observe(box);
        document.addEventListener('visibilitychange', updateActive);

        return () => {
            observer.disconnect();
            document.removeEventListener('visibilitychange', updateActive);
            heart.dispose();
            setIsReady(false);
        };
    }, [progress, pins]);

    if (!has3d) return <FlatScene progress={progress}>{fallback}</FlatScene>;

    return (
        <div className="absolute inset-0">
            {!isReady && fallback}
            <div ref={paperRef} className="absolute left-0 top-0 origin-top-left bg-white rounded-[18px] opacity-0" style={{ width: RECORD.w, height: RECORD.h }} aria-hidden="true" />
            <div ref={boxRef} aria-hidden="true" className={`absolute inset-0 transition-opacity duration-500 ${isReady ? 'opacity-100' : 'opacity-0'}`} />

            {/* labels like in an old anatomy book. the 3d code moves them, --show fades them in */}
            <ul className="hidden xl:block" style={{ visibility: isReady ? 'visible' : 'hidden' }}>
                {pins.map(pin => (
                    <li key={pin.title} data-pin className="absolute left-0 top-0 pointer-events-none" style={{ '--show': 0 }}>
                        <svg className="absolute overflow-visible w-px h-px" aria-hidden="true">
                            <circle r="3.5" fill="#0F1E2B" style={{ opacity: 'var(--show)' }} />
                            <path
                                d={`M0 0L${pin.line[0]} ${pin.line[1]}`}
                                pathLength="1"
                                stroke="#0F1E2B"
                                strokeWidth="1"
                                strokeDasharray="1"
                                style={{ strokeDashoffset: 'calc(1 - var(--show))' }}
                            />
                        </svg>
                        <div
                            className={`absolute w-[180px] ${pin.line[0] < 0 ? 'text-right -translate-x-full pr-3' : 'pl-3'} -translate-y-1/2`}
                            style={{ left: pin.line[0], top: pin.line[1], opacity: 'calc(var(--show) * 2 - 1)' }}
                        >
                            <p className="font-display font-semibold text-[19px] leading-tight">{pin.title}</p>
                            <p className="text-sm text-[#3E505D] leading-snug mt-0.5">{pin.source}</p>
                        </div>
                    </li>
                ))}
            </ul>

            <VisitNotes innerRef={visitsRef} chosen={visit} isReady={isReady} />
            <RecordPage innerRef={recordRef} />
        </div>
    );
};

export default HeartScene;
