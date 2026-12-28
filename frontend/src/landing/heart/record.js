// "you can simply read it": the page the ink turns into at the end. the big texts are listed here because
// two things need them: the 3d scene (the ink flies to these letters) and the html page that takes over
import { COLOR } from './constants';

export const RECORD = { w: 900, h: 1120 };

// y is the line the letters stand on
export const RECORD_TEXTS = [
    { text: '12 December 2026', x: 50, y: 96, size: 48, weight: 600, color: COLOR.INK },
    { text: 'Dr. Meera Iyer', x: 50, y: 136, size: 28, weight: 500, color: COLOR.SOFT },
    { text: 'Allergic to penicillin', x: 128, y: 232, size: 31, weight: 600, color: COLOR.ARTERY },
    { text: 'Telma AM', x: 170, y: 354, size: 60, weight: 600, color: COLOR.INK },
    { text: 'for high blood pressure', x: 170, y: 394, size: 28, weight: 500, color: COLOR.SOFT },
    { text: 'Azithral 500', x: 170, y: 584, size: 60, weight: 600, color: COLOR.INK },
    { text: 'for a sore throat, 3 days', x: 170, y: 624, size: 28, weight: 500, color: COLOR.SOFT },
    { text: '126/82', x: 50, y: 850, size: 84, weight: 600, color: COLOR.ACCENT },
    { text: 'Blood pressure', x: 50, y: 892, size: 28, weight: 500, color: COLOR.SOFT },
    { text: '74', x: 420, y: 850, size: 84, weight: 600, color: COLOR.ACCENT },
    { text: 'Pulse', x: 420, y: 892, size: 28, weight: 500, color: COLOR.SOFT },
];
export const RECORD_LINES = [166, 506, 740, 972];

const FONT = '"Familjen Grotesk", "Helvetica Neue", sans-serif';

// one number per pixel for the worker: 0 = nothing, otherwise the color + 1.
// drawn here and not in the worker, because our fonts are only loaded on the page
export const readRecord = () => {
    const canvas = document.createElement('canvas');
    canvas.width = RECORD.w;
    canvas.height = RECORD.h;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    RECORD_TEXTS.forEach(({ text, x, y, size, weight, color }) => {
        g.fillStyle = `rgb(${(color + 1) * 40}, 0, 0)`;
        g.font = `${weight} ${size}px ${FONT}`;
        g.letterSpacing = `${-0.025 * size}px`;
        g.fillText(text, x, y);
    });
    g.fillStyle = `rgb(${(COLOR.SOFT + 1) * 40}, 0, 0)`;
    RECORD_LINES.forEach(y => g.fillRect(50, y, RECORD.w - 100, 2));
    const { data } = g.getImageData(0, 0, RECORD.w, RECORD.h);
    const pixels = new Uint8Array(RECORD.w * RECORD.h);
    for (let i = 0; i < pixels.length; i++) pixels[i] = data[i * 4 + 3] > 110 ? Math.round(data[i * 4] / 40) : 0;
    return pixels;
};
