import { useId, useState } from 'react';
import { motion } from 'motion/react';
import { formatDate } from '../utils';
import { useWidth } from './useWidth';

// puts the visits on a real time axis: a 5 month gap has to look longer than a 2 week gap
const makeTimeScale = (points, left, right) => {
    const times = points.map(p => new Date(p.date).getTime());
    const first = Math.min(...times);
    const last = Math.max(...times);
    if (first === last) return () => (left + right) / 2;
    return (date) => left + ((new Date(date).getTime() - first) / (last - first)) * (right - left);
};

const findNearest = (event, points, x) => {
    const mouseX = event.clientX - event.currentTarget.getBoundingClientRect().left;
    let nearest = 0;
    points.forEach((p, i) => {
        if (Math.abs(x(p.date) - mouseX) < Math.abs(x(points[nearest].date) - mouseX)) nearest = i;
    });
    return nearest;
};

// smooth line through all points. it never goes higher or lower than the points themselves,
// otherwise the chart would show a blood pressure nobody measured
const curve = (points) => {
    const slopes = points.slice(1).map((p, i) => {
        const distance = p[0] - points[i][0];
        return distance ? (p[1] - points[i][1]) / distance : 0;
    });
    const tangents = points.map((_, i) => {
        if (i === 0) return slopes[0];
        if (i === points.length - 1) return slopes[i - 1];
        const [a, b] = [slopes[i - 1], slopes[i]];
        return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    });
    return points.slice(1).map((p, i) => {
        const from = points[i];
        const third = (p[0] - from[0]) / 3;
        return `C${from[0] + third},${from[1] + tangents[i] * third} ${p[0] - third},${p[1] - tangents[i + 1] * third} ${p[0]},${p[1]}`;
    }).join('');
};

const MIN_HEIGHT = 270;
const TOP = 40;

// blood pressure of all visits as one band, from the lower to the upper number. what is above the
// normal range is red. you can drag along it to pick a visit (visits: oldest first).
// in a flex column it takes all the space that's left
export const PressureTimeline = ({ visits, selectedId, onSelect }) => {
    const [ref, width, boxHeight] = useWidth();
    const [hovered, setHovered] = useState(null);
    const [dragX, setDragX] = useState(null); // where the pointer is while you drag, otherwise null
    const clipId = useId();

    const points = visits.filter(v => v.systolic && v.diastolic);
    const max = Math.ceil(Math.max(140, ...points.map(p => p.systolic)) / 20) * 20;
    const min = Math.floor(Math.min(70, ...points.map(p => p.diastolic)) / 20) * 20;
    const height = Math.max(MIN_HEIGHT, boxHeight);
    const bottom = height - 62;
    const left = 48;
    const right = Math.max(width - 44, left + 20); // half a date has to fit next to the last visit
    const x = makeTimeScale(visits, left + 18, right);
    const y = (value) => bottom - ((value - min) / (max - min)) * (bottom - TOP);

    const selectedIndex = Math.max(0, visits.findIndex(v => v.id === selectedId));
    const selected = visits[selectedIndex];
    const preview = hovered !== null && hovered !== selectedIndex ? visits[hovered] : null;
    const handleX = dragX ?? x(selected.date);

    const upper = points.map(p => [x(p.date), y(p.systolic)]);
    const lower = points.map(p => [x(p.date), y(p.diastolic)]).reverse();
    const hasBand = points.length > 1 && width > 0;
    const upperLine = hasBand ? `M${upper[0]}${curve(upper)}` : '';
    const lowerLine = hasBand ? `M${lower[0]}${curve(lower)}` : '';
    const band = hasBand ? `${upperLine}L${lower[0]}${curve(lower)}Z` : '';

    const gridLines = [];
    for (let value = min; value <= max; value += 20) gridLines.push(value);

    // only write a month under the line if it doesn't touch the one before it
    const months = [];
    for (const visit of visits) {
        const previous = months[months.length - 1];
        if (!previous || x(visit.date) - x(previous.date) > 78) months.push(visit);
    }

    // the handle stays under the pointer and the numbers are from the visit next to it.
    // when you let go it moves onto that visit
    const drag = (e) => {
        const mouseX = e.clientX - e.currentTarget.getBoundingClientRect().left;
        setDragX(Math.min(x(visits[visits.length - 1].date), Math.max(x(visits[0].date), mouseX)));
        onSelect(visits[findNearest(e, visits, x)].id);
    };
    const handleDown = (e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setHovered(null);
        drag(e);
    };
    const handleMove = (e) => {
        if (dragX !== null) drag(e);
        else setHovered(findNearest(e, visits, x));
    };
    const handleUp = () => setDragX(null);

    const reading = (visit) => (visit.systolic && visit.diastolic ? `${visit.systolic}/${visit.diastolic}` : 'not measured');

    return (
        <div ref={ref} className="relative w-full flex-1 select-none" style={{ minHeight: MIN_HEIGHT }}>
            {/* the same thing for the keyboard and for screen readers */}
            <input
                type="range"
                min={0}
                max={visits.length - 1}
                value={selectedIndex}
                onChange={(e) => onSelect(visits[e.target.value].id)}
                aria-label="Visit"
                aria-valuetext={`${formatDate(selected.date)}, blood pressure ${reading(selected)}`}
                className="peer sr-only"
            />
            {width > 0 && (
                <svg
                    width={width}
                    height={height}
                    aria-hidden="true"
                    className={`absolute inset-0 ${dragX === null ? 'cursor-grab' : 'cursor-grabbing'} touch-pan-y peer-focus-visible:[&_.ring]:opacity-100`}
                    onPointerDown={handleDown}
                    onPointerMove={handleMove}
                    onPointerUp={handleUp}
                    onPointerCancel={handleUp}
                    onPointerLeave={() => setHovered(null)}
                >
                    <defs>
                        {[['high', 0, y(120)], ['normal', y(120), height]].map(([name, from, to]) => (
                            <clipPath key={name} id={`${clipId}${name}`}>
                                <motion.rect
                                    x={0}
                                    y={from}
                                    height={to - from}
                                    initial={{ width: 0 }}
                                    whileInView={{ width }}
                                    viewport={{ once: true }}
                                    transition={{ duration: 1.3, ease: [0.65, 0, 0.35, 1] }}
                                />
                            </clipPath>
                        ))}
                    </defs>

                    <rect x={left} y={y(120)} width={width - left} height={y(80) - y(120)} fill="#E4EEF9" />
                    {gridLines.map(value => (
                        <g key={value}>
                            <line x1={left} x2={width} y1={y(value)} y2={y(value)} stroke={value === 80 || value === 120 ? '#A9C4E2' : '#E5EBEF'} />
                            <text x={left - 10} y={y(value) + 4} textAnchor="end" fontSize="13" fill="#52636F">{value}</text>
                        </g>
                    ))}

                    {[['high', '#B92D17', 0.16], ['normal', '#0B62C4', 0.2]].map(([name, color, opacity]) => (
                        <g key={name} clipPath={`url(#${clipId}${name})`}>
                            <path d={band} fill={color} opacity={opacity} />
                            <path d={upperLine} fill="none" stroke={color} strokeWidth="2.5" />
                            <path d={lowerLine} fill="none" stroke={color} strokeWidth="2.5" />
                        </g>
                    ))}

                    {points.map(p => {
                        const isSelected = p.id === selected.id;
                        return (
                            <g key={p.id} stroke="#fff" strokeWidth="1.5" className="transition-opacity duration-200" opacity={isSelected ? 1 : 0.9}>
                                <circle cx={x(p.date)} cy={y(p.systolic)} r={isSelected ? 6.5 : 4} fill={p.systolic > 120 ? '#B92D17' : '#0B62C4'} style={{ transition: 'r 200ms' }} />
                                <circle cx={x(p.date)} cy={y(p.diastolic)} r={isSelected ? 6.5 : 4} fill="#0B62C4" style={{ transition: 'r 200ms' }} />
                            </g>
                        );
                    })}

                    {/* one mark for every visit, also the ones without a blood pressure */}
                    <line x1={left} x2={width} y1={bottom + 14} y2={bottom + 14} stroke="#0F1E2B" />
                    {visits.map(v => <circle key={v.id} cx={x(v.date)} cy={bottom + 14} r="3.5" fill="#fff" stroke="#0F1E2B" strokeWidth="1.5" />)}
                    {/* the handle has its own date, so leave out the months it would touch */}
                    {months.map(v => (
                        <text key={v.id} x={x(v.date)} y={height - 12} textAnchor="middle" fontSize="13" fill="#52636F" className="transition-opacity duration-150" opacity={Math.abs(x(v.date) - handleX) < 74 ? 0 : 1}>
                            {new Date(v.date).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }).replace(' ', " '")}
                        </text>
                    ))}

                    {preview && (
                        <g>
                            <line x1={x(preview.date)} x2={x(preview.date)} y1={TOP - 12} y2={bottom + 14} stroke="#0F1E2B" strokeDasharray="2 4" opacity="0.5" />
                            {/* no space for it next to the handle, that one has a number too */}
                            {Math.abs(x(preview.date) - handleX) > 62 && <text x={x(preview.date)} y={TOP - 20} textAnchor="middle" fontSize="13" fill="#52636F">{reading(preview)}</text>}
                        </g>
                    )}

                    <motion.g initial={false} animate={{ x: handleX }} transition={dragX === null ? { type: 'spring', stiffness: 380, damping: 34 } : { duration: 0 }}>
                        <line x1="0" x2="0" y1={TOP - 12} y2={bottom + 14} stroke="#0F1E2B" strokeWidth="1.5" />
                        <text y={height - 12} textAnchor="middle" fontSize="13" fontWeight="600" fill="#0F1E2B">{formatDate(selected.date)}</text>
                        <text y={TOP - 19} textAnchor="middle" fontSize="16" fontWeight="600" fill="#0F1E2B" stroke="#fff" strokeWidth="6" paintOrder="stroke">{reading(selected)}</text>
                        <circle className="ring opacity-0" cy={bottom + 14} r="17" fill="none" stroke="#0B62C4" strokeWidth="2" />
                        <circle cy={bottom + 14} r="12" fill="#0F1E2B" />
                        <path d={`M-3.5 ${bottom + 10.5}l-3 3.5 3 3.5M3.5 ${bottom + 10.5}l3 3.5-3 3.5`} fill="none" stroke="#fff" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
                    </motion.g>
                    <text x={left + 8} y={y(80) + 18} fontSize="13" fill="#3E566B" stroke="#fff" strokeWidth="5" paintOrder="stroke">Blue area: normal, 80 to 120</text>
                </svg>
            )}
        </div>
    );
};

// small line for one vital. shown = number of the point with the dot. date = where the thin line goes
export const Sparkline = ({ points, shown, onSelect, label, height = 72, date }) => {
    const [ref, width] = useWidth();
    const values = points.map(p => p.value);
    const spread = Math.max(...values) - Math.min(...values) || 1;
    const x = makeTimeScale(points, 7, Math.max(width - 7, 14));
    const y = (value) => height - 8 - ((value - Math.min(...values)) / spread) * (height - 16);

    return (
        <div ref={ref} style={{ height }}>
            {width > 0 && points.length > 1 && (
                <svg
                    width={width}
                    height={height}
                    role="img"
                    aria-label={`${label}: ${points.map(p => `${p.value} on ${formatDate(p.date)}`).join(', ')}`}
                    className={onSelect && 'cursor-pointer touch-pan-y'}
                    onPointerDown={onSelect && ((e) => onSelect(points[findNearest(e, points, x)].id))}
                    onPointerMove={onSelect && ((e) => { if (e.buttons) onSelect(points[findNearest(e, points, x)].id); })}
                >
                    {date && <motion.line initial={false} animate={{ x: x(date) }} transition={{ type: 'spring', stiffness: 380, damping: 34 }} y2={height} stroke="#0F1E2B" opacity="0.35" />}
                    <motion.path
                        d={`M${x(points[0].date)},${y(points[0].value)}${curve(points.map(p => [x(p.date), y(p.value)]))}`}
                        fill="none"
                        stroke="#0B62C4"
                        strokeWidth="2"
                        strokeLinecap="round"
                        initial={{ pathLength: 0 }}
                        whileInView={{ pathLength: 1 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.8, ease: 'easeOut' }}
                    />
                    {points[shown] && (
                        <motion.circle
                            initial={false}
                            animate={{ cx: x(points[shown].date), cy: y(points[shown].value) }}
                            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                            r="5.5"
                            fill="#0B62C4"
                            stroke="#fff"
                            strokeWidth="2"
                        />
                    )}
                </svg>
            )}
        </div>
    );
};

// shows the visit that is chosen in the big chart, and you can choose one here too
export const SmallTrend = ({ title, unit, points, selectedId, onSelect }) => {
    const shown = points.findIndex(p => p.id === selectedId);

    return (
        <div>
            <div className="flex items-baseline justify-between">
                <h3 className="font-sans text-[15px] font-medium tracking-normal">{title}</h3>
                <p className="text-sm text-soft">{formatDate(points[shown].date)}</p>
            </div>
            <p className="font-display text-[32px] leading-none mt-2 mb-3 tabular-nums">
                {points[shown].value} <span className="font-sans text-sm text-soft">{unit}</span>
            </p>
            <Sparkline points={points} shown={shown} onSelect={onSelect} label={title} date={points[shown].date} />
        </div>
    );
};
