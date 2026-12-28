// our own handwriting. every letter is a few points the pen goes through, and the pen strokes are
// built from that, so no two letters look the same (with a font they always do).
// used by the prescription on the landing and login page, and by the 3d scenes

// letter: [width, stroke, stroke...]. the line is at 0, small letters are 1 high, tall ones about 2.3
const LETTERS = {
    A: [1.15, [[-0.25, 0.1], [0.05, 0.1], [0.5, 1.5], [0.72, 2.3], [0.78, 1.2], [0.86, 0.05]], [[0.95, 0.95], [0.45, 0.62], [0.2, 0.75], [0.5, 0.92], [1.25, 0.75]]],
    P: [0.95, [[0.3, 2], [0.2, 1], [0.05, -0.15]], [[-0.2, 1.6], [0.25, 2.25], [0.95, 2.1], [0.85, 1.3], [0.2, 0.95]]],
    m: [1.25, [[0, 0.3], [0.2, 1], [0.2, 0.05], [0.33, 0.7], [0.54, 0.95], [0.58, 0.1], [0.7, 0.65], [0.9, 0.9], [0.97, 0.3], [1.06, 0], [1.28, 0.25]]],
    o: [0.72, [[0.5, 0.95], [0.18, 0.9], [0.05, 0.4], [0.25, 0], [0.55, 0.3], [0.5, 0.95], [0.4, 0.75], [0.8, 0.8]]],
    x: [0.85, [[0, 0.85], [0.25, 0.95], [0.45, 0.2], [0.9, 0.1]], [[0.85, 1.1], [0.4, 0.45], [-0.05, -0.1]]],
    i: [0.45, [[0, 0.25], [0.2, 0.95], [0.16, 0.2], [0.28, 0], [0.52, 0.25]], [[0.3, 1.5], [0.44, 1.64]]],
    c: [0.62, [[0.55, 0.85], [0.35, 1], [0.08, 0.6], [0.12, 0.1], [0.38, 0], [0.66, 0.25]]],
    l: [0.42, [[0, 0.25], [0.36, 1.5], [0.38, 2.35], [0.18, 2.1], [0.12, 0.6], [0.22, 0], [0.48, 0.25]]],
    n: [0.85, [[0, 0.3], [0.18, 1], [0.18, 0.05], [0.32, 0.7], [0.54, 0.95], [0.58, 0.25], [0.68, 0], [0.88, 0.25]]],
    g: [0.85, [[0.62, 0.85], [0.3, 1], [0.05, 0.5], [0.25, 0.05], [0.55, 0.4], [0.64, 0.95], [0.6, -0.1], [0.4, -1.3], [0.05, -1.35], [0.1, -0.8], [0.88, 0.15]]],
    d: [0.85, [[0.6, 0.8], [0.3, 1], [0.05, 0.45], [0.25, 0], [0.58, 0.5], [0.74, 2.3], [0.62, 0.4], [0.72, 0], [0.92, 0.25]]],
    a: [0.88, [[0.6, 0.85], [0.3, 1], [0.05, 0.45], [0.22, 0], [0.52, 0.4], [0.64, 0.95], [0.6, 0.2], [0.7, 0], [0.92, 0.25]]],
    y: [0.85, [[0, 0.5], [0.14, 1], [0.14, 0.25], [0.35, 0.05], [0.58, 0.5], [0.66, 1], [0.58, -0.1], [0.35, -1.3], [0.02, -1.25], [0.15, -0.6], [0.9, 0.2]]],
    s: [0.62, [[0, 0.2], [0.35, 1.15], [0.45, 0.5], [0.35, 0], [0.05, 0.1], [0.35, 0.1], [0.68, 0.25]]],
    r: [0.6, [[0, 0.25], [0.15, 1.1], [0.3, 0.85], [0.5, 0.9], [0.42, 0.2], [0.5, 0], [0.7, 0.2]]],
    e: [0.62, [[0, 0.2], [0.35, 0.55], [0.42, 0.95], [0.2, 0.95], [0.1, 0.4], [0.25, 0], [0.66, 0.25]]],
    t: [0.5, [[0, 0.25], [0.28, 1.8], [0.18, 0.4], [0.28, 0], [0.55, 0.25]], [[-0.25, 1.2], [0.3, 1.3], [0.85, 1.5]]],
    u: [0.85, [[0, 0.3], [0.16, 1], [0.14, 0.25], [0.32, 0], [0.56, 0.45], [0.64, 1], [0.6, 0.2], [0.7, 0], [0.9, 0.25]]],
    p: [0.82, [[0, 0.3], [0.2, 1.1], [0.12, 0], [0, -1.25], [0.16, 0.3], [0.4, 0.95], [0.64, 0.6], [0.45, 0.02], [0.2, 0.12], [0.86, 0.25]]],
    f: [0.55, [[0, 0.25], [0.42, 1.7], [0.38, 2.35], [0.2, 1.7], [0.08, 0], [0, -1.1], [0.22, -0.6], [0.18, 0.15], [0.58, 0.3]]],
    M: [1.45, [[-0.15, 0], [0.15, 1.2], [0.35, 2.2], [0.5, 1], [0.6, 0.35], [0.9, 1.4], [1.15, 2.15], [1.18, 1], [1.3, 0]]],
    5: [0.8, [[0.35, 1.75], [0.15, 1], [0.5, 1.05], [0.62, 0.5], [0.35, 0], [-0.05, 0.12]], [[0.3, 1.75], [0.6, 1.78], [1, 1.9]]],
    0: [0.78, [[0.5, 1.7], [0.12, 1.3], [0.05, 0.4], [0.35, 0], [0.65, 0.6], [0.6, 1.4], [0.3, 1.8]]],
    1: [0.48, [[0.3, 1.8], [0.24, 0.9], [0.15, -0.05]]],
    6: [0.75, [[0.62, 1.8], [0.22, 1.1], [0.08, 0.35], [0.32, 0], [0.58, 0.35], [0.42, 0.75], [0.1, 0.4]]],
    3: [0.75, [[0.05, 1.55], [0.35, 1.8], [0.55, 1.4], [0.2, 0.95], [0.58, 0.55], [0.32, -0.05], [-0.1, 0.15]]],
    T: [0.85, [[0.55, 2.1], [0.48, 1], [0.3, 0.05], [0.1, 0.15]], [[-0.25, 1.85], [0.1, 2.1], [0.6, 2.1], [1.35, 2.25]]],
    B: [1, [[0.2, 2], [0.12, 1], [0.02, -0.05]], [[-0.15, 1.7], [0.4, 2.25], [0.85, 1.75], [0.4, 1.1], [0.2, 1.05], [0.8, 0.8], [0.75, 0.15], [0.3, -0.05], [-0.15, 0.1]]],
    h: [0.85, [[0, 0.25], [0.36, 1.6], [0.36, 2.35], [0.18, 1.9], [0.1, 0], [0.24, 0.6], [0.46, 0.95], [0.56, 0.3], [0.66, 0], [0.88, 0.25]]],
    z: [0.75, [[0, 0.6], [0.22, 1.05], [0.6, 0.95], [0.1, 0.1], [0.42, 0.25], [0.42, -0.6], [0.15, -1.1], [0.1, -0.6], [0.82, 0.2]]],
    v: [0.72, [[0, 0.5], [0.14, 1], [0.22, 0.4], [0.32, 0], [0.52, 0.6], [0.55, 1], [0.78, 0.85]]],
    b: [0.75, [[0, 0.25], [0.34, 1.6], [0.34, 2.35], [0.16, 1.8], [0.12, 0.3], [0.32, 0], [0.55, 0.45], [0.4, 0.9], [0.45, 0.7], [0.8, 0.75]]],
    ',': [0.35, [[0.14, 0.12], [0.12, -0.1], [-0.05, -0.5]]],
    '/': [0.5, [[0.7, 2.1], [0.25, 0.8], [-0.2, -0.5]]],
    2: [0.8, [[0.05, 1.4], [0.35, 1.8], [0.55, 1.35], [0.25, 0.5], [0, 0], [0.2, 0.2], [0.85, 0]]],
    4: [0.8, [[0.4, 1.8], [0.15, 1], [0.1, 0.6], [0.45, 0.6], [0.9, 0.7]], [[0.65, 1.4], [0.5, 0.5], [0.4, -0.3]]],
    7: [0.72, [[-0.05, 1.6], [0.3, 1.72], [0.65, 1.75], [0.4, 0.85], [0.15, -0.15]]],
    8: [0.78, [[0.6, 1.5], [0.35, 1.8], [0.12, 1.4], [0.4, 0.9], [0.58, 0.4], [0.3, 0], [0.08, 0.35], [0.35, 0.9], [0.65, 1.65]]],
    '-': [0.7, [[0, 0.72], [0.3, 0.8], [0.65, 0.85]]],
    9: [0.75, [[0.55, 1.4], [0.3, 1.75], [0.08, 1.3], [0.28, 0.95], [0.58, 1.4], [0.48, 0.6], [0.25, -0.1]]],
    C: [1, [[0.9, 1.7], [0.6, 2.2], [0.12, 1.4], [0.1, 0.4], [0.45, 0], [1, 0.3]]],
    D: [1.1, [[0.25, 2], [0.15, 1], [0.08, 0.05]], [[-0.15, 1.7], [0.5, 2.2], [1.05, 1.4], [0.85, 0.35], [0.35, -0.05], [-0.1, 0.1]]],
    F: [0.9, [[0.3, 2.05], [0.2, 1], [0.05, -0.1]], [[-0.15, 1.85], [0.3, 2.1], [0.7, 2.1], [1.2, 2.25]], [[0, 1.1], [0.4, 1.15], [0.85, 1.3]]],
    G: [1, [[0.9, 1.7], [0.6, 2.2], [0.12, 1.4], [0.12, 0.4], [0.45, 0], [0.85, 0.4], [0.88, 0.9], [0.5, 0.8], [1.1, 0.9]]],
    L: [0.85, [[0.15, 1.6], [0.45, 2.2], [0.3, 1.2], [0.1, 0.1], [0.25, 0], [0.95, 0.1]]],
    S: [0.9, [[0.85, 1.75], [0.55, 2.2], [0.2, 1.6], [0.5, 1], [0.65, 0.4], [0.3, -0.05], [-0.1, 0.25]]],
    Z: [0.95, [[0.05, 1.7], [0.5, 1.95], [0.9, 1.9], [0.4, 0.9], [0, 0.05], [0.45, 0.12], [1.05, 0.05]]],
    '%': [0.95, [[0.9, 2], [0.45, 0.9], [0, -0.1]], [[0.3, 1.75], [0.08, 1.5], [0.28, 1.25], [0.4, 1.55], [0.28, 1.76]], [[0.75, 0.55], [0.55, 0.3], [0.72, 0.03], [0.9, 0.3], [0.76, 0.55]]],
    k: [0.8, [[0, 0.25], [0.34, 1.6], [0.34, 2.35], [0.16, 1.8], [0.08, 0], [0.2, 0.6], [0.48, 0.95], [0.45, 0.6], [0.22, 0.5], [0.5, 0], [0.85, 0.25]]],
    w: [1.1, [[0, 0.5], [0.14, 1], [0.18, 0.2], [0.35, 0], [0.55, 0.85], [0.58, 0.2], [0.75, 0], [0.95, 0.95], [1.15, 0.85]]],
    ':': [0.5, [[0.2, 0.8], [0.32, 0.95]], [[0.1, 0.05], [0.24, 0.16]]],
    '.': [0.35, [[0.1, 0], [0.24, 0.1]]],
    '!': [0.38, [[0.36, 2.2], [0.22, 1.3], [0.12, 0.6]], [[0, 0], [0.14, 0.1]]],
};

const isCapital = (letter) => /[A-Z0-9]/.test(letter);

// same seed = same writing every time, so the page doesn't change on every render
const makeRandom = (seed) => {
    let n = seed * 97 + 1;
    return () => {
        n = (n * 16807) % 2147483647;
        return n / 2147483647 - 0.5;
    };
};

// slowly goes up and down between -1 and 1, like a hand that is never quite steady
const makeDrift = (random) => {
    const a = random() * 6;
    const b = random() * 6;
    return (at) => Math.sin(at * 0.55 + a) * 0.6 + Math.sin(at * 1.37 + b) * 0.4;
};

// smooth line through the points
const smoothLine = (points, perPoint) => {
    const line = [];
    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[Math.max(i - 1, 0)];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[Math.min(i + 2, points.length - 1)];
        for (let k = 0; k < perPoint; k++) {
            const t = k / perPoint;
            line.push([0, 1].map(c => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t
                + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t
                + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t)));
        }
    }
    line.push(points[points.length - 1]);
    return line;
};

// a point every "step" along the line, always the same distance
const spread = (line, step) => {
    const out = [line[0]];
    let left = step;
    for (let i = 1; i < line.length; i++) {
        let [x, y] = line[i - 1];
        const [toX, toY] = line[i];
        let length = Math.hypot(toX - x, toY - y);
        while (length >= left) {
            x += ((toX - x) * left) / length;
            y += ((toY - y) * left) / length;
            length -= left;
            left = step;
            out.push([x, y]);
        }
        left -= length;
    }
    out.push(line[line.length - 1]);
    return out;
};

// turns a few points into what the pen really does: a hand can't stop and turn on the spot, so the
// corners get cut, more and more towards the end. every point is [x, y, how hard the pen presses]
export const penLine = (points, size, random = makeRandom(1), hurry = 1) => {
    const line = spread(smoothLine(points, 8), size * 0.09);
    const last = line.length - 1;
    const press = makeDrift(random);
    const rounded = line.map((point, i) => {
        const reach = Math.min(i, last - i, Math.round((1 + (i / last) * 1.5) * hurry));
        let [x, y] = [0, 0];
        for (let k = -reach; k <= reach; k++) {
            x += line[i + k][0];
            y += line[i + k][1];
        }
        return [x / (reach * 2 + 1), y / (reach * 2 + 1)];
    });
    return rounded.map(([x, y], i) => {
        const a = rounded[Math.max(0, i - 2)];
        const b = rounded[Math.min(last, i + 2)];
        // 1 = straight on, 0 = turning back. in a turn the pen is slow and leaves more ink
        const straight = Math.min(1, Math.hypot(b[0] - a[0], b[1] - a[1]) / (size * 0.36));
        const start = Math.min(1, 0.7 + i * 0.1);
        const end = last < 6 ? 1 : Math.min(1, 0.25 + (last - i) * 0.09); // it leaves the paper while still moving
        const down = b[1] < a[1] ? 1.12 : 0.86;
        return [x, y, (1.45 - straight * 0.5) * down * start * end * (1 + press(i * 0.12) * 0.16)];
    });
};

// returns the pen strokes in the order they are written: arrays of [x, y, press], y goes up.
// size = height of a small letter. _word_ gets a line under it, ~word~ is scratched out
export function write(text, x, y, size, seed = 1) {
    const random = makeRandom(seed);
    const drift = makeDrift(random);
    const lean = makeDrift(random);
    const slope = 0.012 + ((seed * 37) % 10) * 0.003; // nobody writes level without ruled lines
    const strokes = [];
    let penX = x;

    text.split(' ').forEach(raw => {
        const word = raw.replace(/[_~]/g, '');
        const wordX = penX;
        const later = []; // dots and crossbars come after the word is finished
        const slant = 0.42 + random() * 0.16;
        let joined = null;

        [...word].forEach((letter, i) => {
            if (!LETTERS[letter]) return; // we never drew this one
            const [width, main, ...extra] = LETTERS[letter];
            const at = penX / size;
            // starts big and clear, then gets flat and wide because the pen is already at the next word
            const hurry = word.length > 3 ? i / word.length : 0;
            const tall = (i ? 0.95 : 1.08) * (1 - hurry * 0.3) * (1 + random() * 0.3);
            const wide = 0.95 + hurry * 0.35 + random() * 0.35;
            const lift = drift(at) * 0.14 + random() * 0.08;
            const place = ([gx, gy]) => {
                const up = (gy * tall + lift + random() * 0.08) * size;
                const across = penX + (gx * wide + random() * 0.08) * size + up * (slant + lean(at) * 0.08);
                return [across, y + up + (across - x) * slope];
            };

            // o, v, w and b end at the top, so the next letter doesn't have to come from the line first
            const endsHigh = joined && /[bovw]/.test(word[i - 1]);
            const stroke = (endsHigh && letter !== 'e' && main[0][1] < 0.6 ? main.slice(1) : main).map(place);
            if (joined && /[a-z]/.test(letter)) joined.push(...stroke);
            else {
                joined = stroke;
                strokes.push(stroke);
            }
            if (isCapital(letter)) strokes.push(...extra.map(s => s.map(place)));
            else later.push(...extra.map(s => s.map(place)));
            if (!/[a-z]/.test(letter)) joined = null;
            penX += width * size * wide;
        });

        if (joined) { // the last letter runs out
            const [endX, endY] = joined[joined.length - 1];
            joined.push([endX + size * (0.35 + random() * 0.4), endY + size * (random() * 0.5)]);
        }
        strokes.push(...later);
        const line = (from, to, up) => [from, (from + to) / 2, to].map(px => [px, y + (up + random() * 0.25) * size + (px - x) * slope]);
        if (raw.startsWith('_')) strokes.push(line(wordX - size * 0.2, penX + size * 0.5, -0.65), line(wordX + size * 0.6, penX + size * 0.2, -1));
        if (raw.startsWith('~')) {
            const zigzag = [];
            for (let k = 0; k < 11; k++) zigzag.push([wordX + ((penX - wordX) * k) / 8 + size * 0.1, y + (k % 2 ? 1.8 + random() * 0.6 : 0.1 + random() * 0.6) * size]);
            strokes.push(zigzag, line(wordX - size * 0.1, penX + size * 0.7, 0.9));
        }
        penX += size * (0.7 + random() * 0.4);
    });
    return strokes.map(stroke => penLine(stroke, size, random));
}

// a pen line isn't equally thick everywhere. returns svg paths (y goes down there).
// with pieces = true it's cut into short bits, so we can show them one after another and it looks
// like someone is writing
export function inkPaths(line, thickness, pieces = false) {
    const last = line.length - 1;
    const left = [];
    const right = [];
    line.forEach(([x, y, press], i) => {
        const before = line[Math.max(0, i - 1)];
        const after = line[Math.min(last, i + 1)];
        const dx = after[0] - before[0];
        const dy = after[1] - before[1];
        const length = Math.hypot(dx, dy) || 0.001;
        const half = thickness * 0.5 * press;
        left.push([x - (dy / length) * half, -(y + (dx / length) * half)]);
        right.push([x + (dy / length) * half, -(y - (dx / length) * half)]);
    });

    const step = pieces ? 6 : last;
    const paths = [];
    for (let start = 0; start < last; start += step) {
        const end = Math.min(last, start + step);
        const outline = [...left.slice(start, end + 1), ...right.slice(start, end + 1).reverse()];
        paths.push(`M${outline.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`);
    }
    return paths;
}

// the big Rx
const RX = [[[0.3, 2.1], [0.18, 1], [0, -0.1]], [[-0.25, 1.6], [0.3, 2.25], [0.9, 2], [0.75, 1.3], [0.3, 1], [0.15, 1.05], [0.55, 0.6], [1.35, -0.6]], [[1.45, 0.45], [0.9, 0], [0.35, -0.7]]];

const SIGNATURE = [[[0, 0.1], [0.35, 1.6], [0.62, 2.2], [0.5, 0.6], [0.2, -0.7], [0, -0.3], [0.7, 0.75], [0.9, 0.3], [1.1, 0.8], [1.25, 0.2], [1.45, 0.7], [1.65, 0.2], [2, 0.45], [2.5, 1.9], [2.4, 0.3], [2.7, 0.15], [3.2, 0.5], [3.5, 0.25], [4.6, 0.6]], [[4.4, -0.1], [2.2, -0.45], [0.1, -0.75], [0.7, -0.85], [3.9, -0.55]]];

// both can be made any size
const place = (strokes, x, y, w, h) => strokes.map(stroke => penLine(stroke.map(([px, py]) => [x + px * w, y + py * h]), h));
export const writeRx = (x, y, w, h) => place(RX, x, y, w, h);
export const writeSignature = (x, y, w, h) => place(SIGNATURE, x, y, w, h);
