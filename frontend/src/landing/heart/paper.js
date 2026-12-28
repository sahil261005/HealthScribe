// what is on the prescription in the 3d scene, and where. x and y are in paper units, 0,0 is the middle
import { MEDICINES, NOTES } from '../../samplePrescription';
import { PAPER } from './constants';

const LEFT = -PAPER.w / 2 + 0.17;
const RIGHT = PAPER.w / 2 - 0.17;
const TOP = PAPER.h / 2;

// end = how far to the right the line goes. size = height of a small handwritten letter
export const LINES = [
    { hand: 'Aarav M', print: 'Aarav M', seed: 5, x: LEFT + 0.2, y: TOP - 0.52, end: 0.15, size: 0.05 },
    { hand: '12/12/2026', print: '12/12/2026', seed: 9, x: RIGHT - 0.46, y: TOP - 0.52, end: RIGHT + 0.1, size: 0.042 },
    ...NOTES.map((line, i) => ({ ...line, x: LEFT + line.shift, y: TOP - 0.76 - i * 0.2, end: RIGHT + 0.1, size: 0.057 })),
    ...MEDICINES.map((line, i) => ({ ...line, x: LEFT + line.shift, y: TOP - 1.62 - i * 0.21, end: RIGHT + 0.1, size: 0.057 })),
];

const FONT_SIZE = 0.074;

// everything that is printed goes into one picture. red = letterhead, always there.
// green = the typed version of the handwriting, blue = the highlighter behind it, both hidden at first
export const drawPrint = (width) => {
    const canvas = document.createElement('canvas');
    const height = Math.round((width * PAPER.h) / PAPER.w);
    canvas.width = width;
    canvas.height = height;
    const unit = width / PAPER.w;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000';
    g.fillRect(0, 0, width, height);
    g.globalCompositeOperation = 'lighter';

    const text = (value, x, y, size, color, font = '400', family = 'IBM Plex Sans', align = 'left') => {
        g.font = `${font} ${size * unit}px "${family}", sans-serif`;
        g.textAlign = align;
        g.fillStyle = color;
        g.fillText(value, (x + PAPER.w / 2) * unit, (TOP - y) * unit);
        return g.measureText(value).width / unit;
    };
    const box = (x, y, w, h, color) => {
        g.fillStyle = color;
        g.fillRect((x + PAPER.w / 2) * unit, (TOP - y) * unit, w * unit, h * unit);
    };

    text('Dr. Meera Iyer', LEFT, TOP - 0.22, 0.092, '#f00', '600', 'Familjen Grotesk');
    text('MD (General Medicine), Reg. 00000', LEFT, TOP - 0.29, 0.046, '#c00');
    text('Iyer Clinic, Pune', RIGHT, TOP - 0.21, 0.046, '#c00', '400', 'IBM Plex Sans', 'right');
    text('Mon to Sat, 6 to 9 pm', RIGHT, TOP - 0.28, 0.046, '#c00', '400', 'IBM Plex Sans', 'right');
    box(LEFT, TOP - 0.345, RIGHT - LEFT, 0.008, '#f00');
    text('Name:', LEFT, TOP - 0.52, 0.05, '#c00');
    text('Date:', RIGHT - 0.62, TOP - 0.52, 0.05, '#c00');
    text('Sample, not a real prescription', LEFT, -TOP + 0.13, 0.04, '#a00');

    LINES.forEach(line => {
        const size = line.size < 0.055 ? 0.058 : FONT_SIZE;
        const length = text(line.print, line.x, line.y, size, '#0f0', '500');
        box(line.x - 0.03, line.y + size * 1.02, length + 0.06, size * 1.42, '#00f');
    });
    return canvas;
};

// the green part as one number per pixel, for the worker
export const readPrint = (canvas) => {
    const { width, height } = canvas;
    const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
    const pixels = new Uint8Array(width * height);
    for (let i = 0; i < pixels.length; i++) pixels[i] = data[i * 4 + 1];
    return { width, height, pixels };
};
