import { useMemo } from 'react';
import { inkPaths, write } from '../handwriting';

const SIZE = 10; // height of a small letter in svg units

// text written with a pen, or finished strokes. height is set with css (a small letter is a quarter of it).
// writeFrom: start writing after this many seconds, leave it out to show it right away
const Handwriting = ({ text, strokes, seed = 1, thickness = 1.15, writeFrom, className = '' }) => {
    const { paths, width } = useMemo(() => {
        const lines = strokes || write(text, 2, 0, SIZE, seed);
        return {
            paths: lines.flatMap(line => inkPaths(line, thickness, writeFrom !== undefined)),
            width: Math.max(...lines.flat().map(point => point[0])) + 4,
        };
    }, [text, strokes, seed, thickness, writeFrom]);

    return (
        <svg viewBox={`0 -26 ${width.toFixed(1)} 40`} className={`overflow-visible flex-none ${className}`} fill="currentColor" aria-hidden="true">
            {paths.map((d, i) => (
                <path key={i} d={d} style={writeFrom === undefined ? undefined : { animation: `ink 1ms ${(writeFrom + i * 0.006).toFixed(3)}s backwards` }} />
            ))}
        </svg>
    );
};

export default Handwriting;
