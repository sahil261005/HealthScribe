import { Suspense, lazy, useEffect, useRef } from 'react';
import { Pointer } from 'lucide-react';
import PrescriptionSheet from '../components/PrescriptionSheet';

const HeartScene = lazy(() => import('./heart/HeartScene'));

const STEPS = 3;
const REST = 0.42; // part of the scroll where the shape stands still, so you can read the text

// points on the heart, chosen so they make sense: cholesterol at the coronary artery,
// the pulse where the heartbeat starts, and so on. line = where the label sits, in px
const PINS = [
    { title: 'Telma AM', source: 'prescription, 12 Dec 2026', point: [0.3, 1.36, -0.1], line: [130, -46] },
    { title: 'BP 126/82', source: 'prescription, 12 Dec 2026', point: [0.86, -0.1, 0.2], line: [84, -30] },
    { title: 'Cholesterol 212', source: 'lab report, 4 Nov 2026', point: [0.5, -0.62, 0.42], line: [140, 70] },
    { title: 'Pulse 74', source: 'so it beats 74 times a minute', point: [-0.84, 0.46, 0.2], line: [-70, -196] },
];

const Fallback = () => (
    <div className="absolute inset-x-0 top-6 lg:top-1/2 lg:left-[32%] lg:-translate-y-1/2 flex justify-center">
        <PrescriptionSheet canRead className="pointer-events-auto w-[min(58vw,34svh)] lg:w-[420px] text-[clamp(6px,0.9svh,8px)] lg:text-[13px] rotate-[5deg] shadow-[0_40px_70px_-40px_rgba(15,30,43,0.5)]" />
    </div>
);

const Step = ({ title, children }) => (
    <div className="min-h-[100svh] mt-[20svh] max-w-page mx-auto px-5 sm:px-8 flex flex-col justify-end lg:justify-center pt-[calc(var(--band)+12px)] pb-10 lg:py-0">
        <h2 className="text-[clamp(32px,4.6vw,60px)] max-w-[11ch]">{title}</h2>
        <p className="text-base sm:text-lg text-[#3E505D] mt-5 max-w-[38ch]">{children}</p>
    </div>
);

const Hero = ({ children }) => {
    const trackRef = useRef(null);
    const progress = useRef(0);

    // scroll position -> 0 (paper), 1 (heart), 2 (all visits), 3 (record)
    useEffect(() => {
        const handleScroll = () => {
            if (!trackRef.current) return; // the page was just left
            const box = trackRef.current.getBoundingClientRect();
            const scrolled = Math.min(1, Math.max(0, -box.top / (box.height - window.innerHeight))) * STEPS;
            const step = Math.min(Math.floor(scrolled), STEPS - 1);
            const part = (scrolled - step - REST / 2) / (1 - REST);
            progress.current = step + Math.min(1, Math.max(0, part));
            trackRef.current.style.setProperty('--hint', scrolled < 0.1 ? 1 : 0);
        };
        handleScroll();
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    return (
        <section ref={trackRef} className="relative [--band:max(230px,calc(100svh-385px))] sm:[--band:max(230px,calc(100svh-520px))] lg:[--band:0px]">
            {/* on phones the picture gets the top part of the screen and the text slides away under it */}
            <div className="absolute inset-0 pointer-events-none">
                <div className="sticky top-0 z-10 h-[var(--band)] max-lg:bg-paper lg:z-0 lg:h-[100svh] overflow-hidden">
                    <div className="absolute inset-x-0 bottom-0 top-12 lg:top-0">
                        <Suspense fallback={<Fallback />}>
                            <HeartScene progress={progress} pins={PINS} fallback={<Fallback />} />
                        </Suspense>
                    </div>
                    <p className="absolute max-lg:inset-x-0 bottom-0 lg:right-[6%] lg:bottom-8 lg:w-[44%] flex justify-center transition-opacity duration-300" style={{ opacity: 'var(--hint, 1)' }}>
                        <span className="inline-flex items-center gap-2 lg:gap-2.5 rounded-full bg-marker text-ink font-medium text-[15px] lg:text-[19px] pl-3 pr-4 py-1.5 lg:pl-4 lg:pr-5 lg:py-2.5 shadow-[0_14px_26px_-14px_rgba(15,30,43,0.55)]">
                            <Pointer className="w-[18px] h-[18px] lg:w-[23px] lg:h-[23px] animate-[point_2.4s_ease-in-out_infinite]" aria-hidden="true" />
                            <span className="touch:hidden">Move over the handwriting to read it</span>
                            <span className="hidden touch:inline">Tap a line to read it</span>
                        </span>
                    </p>
                </div>
            </div>

            <div className="relative pointer-events-none">
                <div className="relative min-h-[100svh] max-w-page mx-auto px-5 sm:px-8 flex flex-col justify-end lg:justify-center pt-[calc(var(--band)+12px)] pb-8 lg:pt-14 lg:pb-0">
                    {children}
                </div>
                <Step title="Now it says something about you">
                    Medicines, doses, readings and allergies come off the page and go into one record. Each one stays with the visit, the doctor and the reason it was given for.
                </Step>
                <Step title="See what changed since last time">
                    Here every visit is a capsule, as tall as your blood pressure that day. Red is the part above normal, and from visit to visit there is less of it. Point at one to go back to that day.
                </Step>
                <Step title="And you can simply read it">
                    "1-0-0" becomes one in the morning, with what it's for and for how long. What the doctor wrote stays with it, so you can always check.
                </Step>
            </div>
        </section>
    );
};

export default Hero;
