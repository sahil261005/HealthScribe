import { useEffect, useRef, useState } from 'react';
import NumberFlow from '@number-flow/react';
import { useReducedMotion } from 'motion/react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Minus, Pause, Play } from 'lucide-react';
import { doseText, formatDate, formatDoctorName, getVitals } from '../utils';
import { PressureTimeline, SmallTrend, Sparkline } from './VitalsCharts';

const PLAY_SPEED = 1300; // ms per visit

// where the lines to the numbers start on the 3d heart: the big artery and the big chamber
const PINS = [[-0.02, 1.3, 0.12], [0.62, -0.35, 0.42]];

const pressureNote = ({ systolic, diastolic }) => {
    if (systolic > 130 || diastolic > 85) return { text: 'Above normal, which is up to 120/80', isHigh: true };
    if (systolic > 120 || diastolic > 80) return { text: 'Slightly above normal, which is up to 120/80' };
    if (systolic < 90 || diastolic < 60) return { text: 'Below normal, which starts at 90/60', isHigh: true };
    return { text: 'In the normal range' };
};
const pulseNote = (value, hasHeart) => {
    if (value > 100) return { text: 'Faster than normal, which is 60 to 100', isHigh: true };
    if (value < 60) return { text: 'Slower than normal, which is 60 to 100' };
    return { text: hasHeart ? 'Normal, the heart here beats at this speed' : 'Normal' };
};
const temperatureNote = (value) => {
    if (value >= 100.4) return { text: 'Fever', isHigh: true };
    if (value > 99.5) return { text: 'Slightly raised' };
    return { text: 'Normal' };
};

// the newest value up to this visit, not every doctor measures everything
const lastMeasured = (visits, index, key) => {
    for (let i = index; i >= 0; i--) if (visits[i][key]) return visits[i];
    return null;
};

const Reading = ({ title, visit, isFromThisVisit, note, children, innerRef, missing }) => (
    <div>
        <h3 ref={innerRef} className="font-sans text-[15px] font-medium tracking-normal">{title}</h3>
        {visit ? (
            <>
                {children}
                <p className={`text-[15px] ${note.isHigh ? 'text-alert' : 'text-soft'}`}>{note.text}</p>
                {!isFromThisVisit && <p className="text-[15px] text-soft">Measured on {formatDate(visit.date)}</p>}
            </>
        ) : <p className="text-soft mt-1">{missing || 'Not in your records yet'}</p>}
    </div>
);

// how the patient was at one visit: the 3d heart, the numbers, and a timeline to pick the visit
const HealthNow = ({ records, selectedId, onSelect, onOpenVisit, isPaused }) => {
    const areaRef = useRef(null);
    const boxRef = useRef(null);
    const linesRef = useRef([]);
    const labelsRef = useRef([]);
    const upperRef = useRef(null);
    const lowerRef = useRef(null);
    const heartRef = useRef(null);
    const reduceMotion = useReducedMotion();
    const [heartStatus, setHeartStatus] = useState('loading'); // loading, ready or failed
    const hasHeart = heartStatus === 'ready';
    const noHeart = heartStatus === 'failed';
    const [isPlaying, setIsPlaying] = useState(false);

    const visits = [...records].reverse().map(record => ({ ...record, ...getVitals(record) }));
    const index = Math.max(0, visits.findIndex(v => v.id === selectedId));
    const visit = visits[index];
    const pressure = lastMeasured(visits, index, 'systolic');
    const pulse = lastMeasured(visits, index, 'pulse');
    const temperature = lastMeasured(visits, index, 'temperature');
    const beatsPerMinute = pulse?.pulse;

    const trend = (key) => visits.filter(v => v[key]).map(v => ({ id: v.id, date: v.date, value: v[key] }));
    const pulseTrend = trend('pulse');
    const temperatureTrend = trend('temperature');
    const hasPressure = visits.some(v => v.systolic);
    const half = lastMeasured(visits, index, 'halfPressure');

    // the small charts under the heart. a line needs two visits
    const smallCharts = [
        !hasPressure && { key: 'halfPressure', title: 'Blood pressure, one number', unit: 'mmHg', points: trend('halfPressure') },
        { key: 'pulse', title: 'Pulse', unit: 'per minute', points: pulseTrend },
        { key: 'temperature', title: 'Temperature', unit: '°F', points: temperatureTrend },
    ].filter(chart => chart && chart.points.length > 1);

    useEffect(() => {
        let isGone = false;
        // from the middle of the heart to the number. measured only when the size changes, that's slow
        let ends = [];
        const measure = () => {
            const area = areaRef.current.getBoundingClientRect();
            const box = boxRef.current.getBoundingClientRect();
            ends = labelsRef.current.map(label => {
                const rect = label.getBoundingClientRect();
                return [rect.left - area.left - 14, rect.top - area.top + rect.height / 2, box.left - area.left, box.top - area.top];
            });
        };
        const observer = new ResizeObserver(measure);
        observer.observe(areaRef.current);

        const handleFrame = (toPixels, squeeze) => {
            PINS.forEach((pin, i) => {
                const [x, y] = toPixels(pin);
                const [endX, endY, left, top] = ends[i];
                const [line, dot] = linesRef.current[i].children;
                line.setAttribute('d', `M${x + left} ${y + top}L${endX - 40} ${endY}H${endX}`);
                dot.setAttribute('transform', `translate(${x + left} ${y + top})`);
            });
            // the upper number is the pressure while the heart squeezes, the lower one while it rests
            if (upperRef.current) upperRef.current.style.transform = `scale(${1 + squeeze * 0.06})`;
            if (lowerRef.current) lowerRef.current.style.transform = `scale(${1.04 - squeeze * 0.06})`;
        };

        import('../scenes/pulse').then(({ createPulse }) => {
            if (isGone) return;
            measure();
            const isWeak = window.matchMedia('(pointer: coarse), (max-width: 1023px)').matches || (navigator.hardwareConcurrency || 8) <= 4;
            heartRef.current = createPulse(boxRef.current, { still: reduceMotion, lite: isWeak, onReady: () => setHeartStatus('ready'), onFrame: handleFrame });
        }).catch(() => { if (!isGone) setHeartStatus('failed'); }); // no graphics card, the numbers are enough

        return () => {
            isGone = true;
            observer.disconnect();
            heartRef.current?.dispose();
            heartRef.current = null;
            setHeartStatus('loading');
        };
    }, [reduceMotion]);

    useEffect(() => {
        heartRef.current?.setPulse(beatsPerMinute);
    }, [beatsPerMinute, hasHeart]);

    useEffect(() => {
        heartRef.current?.setPaused(isPaused);
    }, [isPaused, hasHeart]);

    const nextId = visits[index + 1]?.id;
    useEffect(() => {
        if (!isPlaying) return;
        const timer = setTimeout(() => {
            if (nextId) onSelect(nextId);
            else setIsPlaying(false);
        }, PLAY_SPEED);
        return () => clearTimeout(timer);
    }, [isPlaying, nextId, onSelect]);

    const handlePlay = () => {
        if (!isPlaying && !nextId) onSelect(visits[0].id);
        setIsPlaying(!isPlaying);
    };
    const handleSelect = (id) => {
        setIsPlaying(false);
        onSelect(id);
    };

    // what changed since the visit before, only when both visits measured it
    const before = pressure && lastMeasured(visits, visits.indexOf(pressure) - 1, 'systolic');
    const changes = [
        ['Upper blood pressure', pressure === visit && before && visit.systolic - before.systolic],
        ['Lower blood pressure', pressure === visit && before && visit.diastolic - before.diastolic],
        ['Pulse', visit.pulse && lastMeasured(visits, index - 1, 'pulse') && visit.pulse - lastMeasured(visits, index - 1, 'pulse').pulse],
    ].filter(([, change]) => typeof change === 'number');

    const flagged = (visit.lab_results || []).filter(lab => lab.flag);

    return (
        <section aria-labelledby="now-title" className="bg-white rounded-lg overflow-hidden">
            <div ref={areaRef} className={`relative grid gap-x-6 px-5 sm:px-8 pt-7 ${noHeart ? 'lg:grid-cols-[320px_1fr] lg:gap-x-16' : 'lg:grid-cols-[270px_1fr_290px] lg:min-h-[605px]'}`}>
                <svg className={`hidden lg:block absolute inset-0 w-full h-full pointer-events-none transition-opacity duration-700 delay-700 ${hasHeart ? '' : 'opacity-0'}`} aria-hidden="true">
                    {PINS.map((pin, i) => (
                        <g key={i} ref={(el) => { linesRef.current[i] = el; }}>
                            <path fill="none" stroke="#0F1E2B" />
                            <circle r="3.5" fill="#0F1E2B" />
                        </g>
                    ))}
                </svg>

                <div className="relative">
                    <p className="text-soft">{index === visits.length - 1 ? 'Your last visit' : `Visit ${index + 1} of ${visits.length}`}</p>
                    <h2 id="now-title" className="text-[30px] mt-1">{new Date(visit.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</h2>
                    <p className="mt-3">{visit.symptoms?.length > 0 ? visit.symptoms.join(', ') : visit.category}</p>
                    {visit.doctor_name && <p className="text-soft">{formatDoctorName(visit.doctor_name)}</p>}

                    {visit.medicines?.length > 0 && (
                        <ul className="mt-5 border-t border-line" aria-label="Medicines from this visit">
                            {visit.medicines.slice(0, 4).map((med, i) => (
                                <li key={i} className="border-b border-line py-2 flex justify-between gap-4">
                                    <span className="font-medium">{med.name}</span>
                                    <span className="text-soft text-right">
                                        {med.dosage}
                                        {doseText(med.dosage) && <span className="block text-sm">{doseText(med.dosage)}</span>}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                    {visit.lab_results?.length > 0 && (
                        <p className="mt-5 border-t border-line pt-3">
                            {visit.lab_results.length} test results{flagged.length > 0 && <span className="text-alert">, {flagged.length} outside the normal range</span>}
                        </p>
                    )}
                    <button type="button" onClick={() => onOpenVisit(visit.id)} className="link mt-4 text-[15px]">Open this visit</button>

                    {changes.length > 0 && (
                        <div className="mt-9 max-lg:hidden">
                            <p className="text-soft text-[15px]">Since {formatDate(before?.date || visits[index - 1].date)}</p>
                            <ul className="mt-1.5">
                                {changes.map(([label, change]) => (
                                    <li key={label} className="flex items-center gap-2.5 py-1">
                                        {change === 0 ? <Minus size={17} className="text-soft" aria-hidden="true" /> : change < 0 ? <ArrowDown size={17} className="text-blue" aria-hidden="true" /> : <ArrowUp size={17} className="text-blue" aria-hidden="true" />}
                                        {label} {change === 0 ? 'stayed the same' : `${change < 0 ? 'down' : 'up'} ${Math.abs(change)}`}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>

                <div ref={boxRef} aria-hidden="true" className={`h-[300px] lg:h-[470px] lg:-mx-6 max-lg:mt-4 transition-opacity duration-300 ${hasHeart ? '' : 'opacity-0 max-lg:hidden'} ${noHeart ? 'hidden' : ''}`} />

                <div className={`relative grid grid-cols-2 content-start gap-x-6 gap-y-6 max-lg:mt-6 ${noHeart ? '' : 'lg:grid-cols-1'}`}>
                    <div className={`col-span-2 ${noHeart ? '' : 'lg:col-span-1'}`}>
                        <Reading
                            title="Blood pressure"
                            innerRef={(el) => { labelsRef.current[0] = el; }}
                            visit={pressure}
                            isFromThisVisit={pressure === visit}
                            note={pressure && pressureNote(pressure)}
                            missing={half && `Only ${half.halfPressure} was saved. It needs two numbers, like 120/80.`}
                        >
                            <p className="font-display text-[clamp(60px,7vw,84px)] leading-none tracking-tight tabular-nums -my-1 whitespace-nowrap">
                                <span ref={upperRef} className="inline-block origin-bottom-left"><NumberFlow value={pressure?.systolic || 0} /></span>/<span ref={lowerRef} className="inline-block origin-bottom-left"><NumberFlow value={pressure?.diastolic || 0} /></span>
                            </p>
                        </Reading>
                        {pressure && <p className="text-[15px] text-soft mt-1.5">{pressure.systolic} is while your heart squeezes, {pressure.diastolic} while it rests.</p>}
                    </div>
                    <Reading title="Pulse" innerRef={(el) => { labelsRef.current[1] = el; }} visit={pulse} isFromThisVisit={pulse === visit} note={pulse && pulseNote(pulse.pulse, hasHeart)}>
                        <div className="flex items-end gap-4">
                            <p className="font-display text-[40px] leading-none tracking-tight tabular-nums my-1.5 whitespace-nowrap"><NumberFlow value={pulse?.pulse || 0} /><span className="font-sans text-[15px] tracking-normal text-soft"> per min</span></p>
                            <div className="flex-1 max-sm:hidden"><Sparkline points={pulseTrend} shown={pulseTrend.findIndex(p => p.id === pulse?.id)} label="Pulse" height={44} /></div>
                        </div>
                    </Reading>
                    <Reading title="Temperature" visit={temperature} isFromThisVisit={temperature === visit} note={temperature && temperatureNote(temperature.temperature)}>
                        <div className="flex items-end gap-4">
                            <p className="font-display text-[40px] leading-none tracking-tight tabular-nums my-1.5 whitespace-nowrap"><NumberFlow value={temperature?.temperature || 0} /><span className="font-sans text-[15px] tracking-normal text-soft"> °F</span></p>
                            <div className="flex-1 max-sm:hidden"><Sparkline points={temperatureTrend} shown={temperatureTrend.findIndex(p => p.id === temperature?.id)} label="Temperature" height={44} /></div>
                        </div>
                    </Reading>
                </div>
            </div>

            {hasPressure ? (
                <div className="px-3 sm:px-8 pt-8 pb-5">
                    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 mb-2 max-sm:px-2">
                        <div>
                            <h3 className="text-[22px]">Your blood pressure over time</h3>
                            <p className="text-soft text-[15px] mt-1">
                                {visits.length > 1 ? 'Drag along the chart to go back to any visit. The less red you see, the better.' : 'After your next visit you see here if it goes up or down.'}
                            </p>
                        </div>
                        {visits.length > 1 && (
                            <div className="flex gap-1">
                                <button type="button" onClick={handlePlay} className="btn btn-line btn-small">
                                    {isPlaying ? <Pause size={15} /> : <Play size={15} />}{isPlaying ? 'Stop' : 'Play my history'}
                                </button>
                                <button type="button" onClick={() => handleSelect(visits[index - 1].id)} disabled={index === 0} className="icon-btn disabled:opacity-30" aria-label="Visit before"><ChevronLeft size={20} /></button>
                                <button type="button" onClick={() => handleSelect(nextId)} disabled={!nextId} className="icon-btn disabled:opacity-30" aria-label="Next visit"><ChevronRight size={20} /></button>
                            </div>
                        )}
                    </div>
                    <PressureTimeline visits={visits} selectedId={visit.id} onSelect={handleSelect} />
                </div>
            ) : (
                <div className="px-5 sm:px-8 pt-8 pb-5">
                    <h3 className="text-[22px]">Your readings over time</h3>
                    <p className="text-soft text-[15px] mt-1 max-w-[72ch]">
                        {smallCharts.length > 0 ? 'Click on a line to go to that visit. ' : 'After two visits with a pulse or temperature you see here if they go up or down. '}
                        The big blood pressure chart shows up as soon as a visit has both numbers, like 120/80.
                    </p>
                </div>
            )}

            {/* next to the heart there is no room for these lines on a phone */}
            {smallCharts.length > 0 && (
                <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-8 px-5 sm:px-8 pt-2 pb-8 ${hasPressure ? 'sm:hidden' : ''}`}>
                    {smallCharts.map(({ key, title, unit, points }) => (
                        <SmallTrend key={key} title={title} unit={unit} points={points} selectedId={(lastMeasured(visits, index, key) || points[0]).id} onSelect={handleSelect} />
                    ))}
                </div>
            )}
        </section>
    );
};

export default HealthNow;
