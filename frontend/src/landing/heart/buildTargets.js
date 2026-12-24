// Builds every shape the ink can take. Each shape is the same number of short strokes, so a
// vertex shader can fly stroke i from one shape to the next. Pure JS: runs in a worker.
import { PARTS, TONE, coronaries, gradient, heart, occlusion } from './heartSdf';
import { surfaceNets } from './surfaceNets';
import { write, writeRx, writeSignature } from '../../handwriting';
import { COLOR, PAPER, SHAPE, TEXTURE_WIDTH } from './constants';
import { LINES } from './paper';
import { CAPSULE, NORMAL, READINGS, heightOf, placeOf } from './readings';
import { RECORD } from './record';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => {
    const l = Math.hypot(...a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
};

function rng(seed) {
    let s = seed;
    return () => {
        s = (s * 48271) % 2147483647;
        return s / 2147483647;
    };
}

// a stroke: two endpoints, a normal, cavity shading, colour id, fixed width (0 = width follows the light)
const stroke = (a, b, n, ao, color, width = 0) => ({ a, b, n, ao, color, width });

function frame(axis) {
    const up = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const u = norm(cross(up, axis));
    return [u, cross(axis, u)];
}

// where does the spine of a part cross this plane?
function inside(p, plane, dir) {
    if (p.kind === 'ell') return p.f(...plane) < -0.002 ? plane : null;
    const h = dot(plane, dir);
    let best = null;
    let bestD = -0.002;
    for (let i = 0; i < p.balls.length - 1; i++) {
        const a = p.balls[i],
            b = p.balls[i + 1];
        for (let t = -0.6; t <= 1.6; t += 0.05) {
            let q = add(a, sub(b, a), t);
            q = add(q, dir, h - dot(q, dir));
            const d = p.f(...q);
            if (d < bestD) {
                bestD = d;
                best = q;
            }
        }
    }
    return best;
}

// cross-contour lines, the way an engraver describes a round form
function hatchHeart(gap, seg) {
    const out = [];
    const hit = { part: 0 };
    const ring = (partIndex, tone, center, u, v, start) => {
        const f = PARTS[partIndex].f;
        const pts = [];
        const n = Math.max(10, Math.round((Math.PI * 2 * start) / seg));
        for (let i = 0; i <= n; i++) {
            const t = ((i % n) / n) * Math.PI * 2;
            const dir = add([u[0] * Math.cos(t), u[1] * Math.cos(t), u[2] * Math.cos(t)], v, Math.sin(t));
            const c = center;
            // walk out along the ray to the surface of this part
            let r = 0;
            let ok = false;
            for (let s = 0; s < 40; s++) {
                const p = add(c, dir, r);
                const d = f(...p);
                if (d > -0.0008) {
                    ok = r > 0.002;
                    break;
                }
                r += Math.max(0.0012, -d * 0.95);
            }
            if (!ok) {
                pts.push(null);
                continue;
            }
            let p = add(c, dir, r);
            let d = heart(...p, hit);
            // a little overlap where two parts blend, so hatching crosses in the grooves instead of leaving a gap
            if ((hit.part !== partIndex && f(...p) > PARTS[hit.part].f(...p) + 0.02) || d < -0.06) {
                pts.push(null);
                continue;
            }
            // settle on the blended surface so lines follow the fillets
            for (let s = 0; s < 5 && Math.abs(d) > 0.0006; s++) {
                const g = gradient(...p);
                p = add(p, g, -d);
                d = heart(...p);
            }
            const g = gradient(...p);
            pts.push({ p, n: g, ao: occlusion(p, g) });
        }
        for (let i = 0; i < n; i++) {
            const a = pts[i],
                b = pts[i + 1];
            if (!a || !b || Math.hypot(...sub(a.p, b.p)) > seg * 4) continue;
            // the heart only ever turns about 30 degrees, so the far side is never seen
            if (a.n[2] < -0.62) continue;
            out.push(stroke(a.p, b.p, a.n, a.ao, tone));
        }
    };

    PARTS.forEach((p, i) => {
        if (p.kind === 'tube') {
            const path = p.path;
            let carry = 0;
            for (let s = 0; s < path.length - 1; s++) {
                const a = path[s],
                    b = path[s + 1];
                const ax = sub(b, a);
                const L = Math.hypot(...ax);
                const dir = norm(ax);
                const [u, v] = frame(dir);
                for (let q = carry; q < L; q += gap * 0.9) {
                    const t = q / L;
                    ring(i, p.tone, add(a, ax, t), u, v, a[3] + (b[3] - a[3]) * t);
                }
                carry = Math.ceil((L - carry) / (gap * 0.9)) * gap * 0.9 + carry - L;
            }
            return;
        }
        const dir = p.kind === 'belly' ? p.hatch : p.axis;
        const [u, v] = frame(dir);
        for (let q = -p.R; q < p.R; q += gap) {
            // start each ring from a point known to be inside the part
            const plane = add(p.c, dir, q);
            const start = inside(p, plane, dir);
            if (start) ring(i, p.tone, start, u, v, Math.sqrt(Math.max(0.01, p.R * p.R - q * q)) * 0.8);
        }
    });
    return out;
}

function hatchCoronaries() {
    const out = [];
    for (const path of coronaries) {
        for (let i = 0; i < path.length - 1; i++) {
            const a = path[i],
                b = path[i + 1];
            const g = gradient(a[0], a[1], a[2]);
            const mid = add(a, sub(b, a), 0.5);
            const lift = a[3] * 0.9;
            out.push(stroke(add(a, g, lift), add(mid, g, lift), g, 1, COLOR.ARTERY, a[3] * 42));
            out.push(stroke(add(mid, g, lift), add(b, g, lift), g, 1, COLOR.ARTERY, a[3] * 42));
        }
    }
    return out;
}

function heartMesh(cell) {
    const { pos, idx } = surfaceNets((x, y, z) => heart(x, y, z), [-1.25, -1.3, -0.95], [1.2, 1.98, 0.8], cell);
    const n = pos.length / 3;
    const extra = coronaries.map(path => ({ ...tubeMesh(path, 7), info: [1, 1.5, 0, 0] }));
    for (const p of PARTS) if (p.open) extra.push(...cuff(p));
    const total = n + extra.reduce((s, e) => s + e.pos.length / 3, 0);
    const position = new Float32Array(total * 3);
    const normal = new Float32Array(total * 3);
    const info = new Float32Array(total * 4); // ao, artery, vein, inside-of-a-vessel
    const hit = { part: 0 };
    for (let i = 0; i < n; i++) {
        let p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
        const g = gradient(...p);
        const d = heart(...p, hit);
        p = add(p, g, -d);
        position.set(p, i * 3);
        normal.set(g, i * 3);
        const part = PARTS[hit.part];
        info.set([occlusion(p, g), part.tone === TONE.ARTERY ? 1 : 0, part.tone === TONE.VEIN ? 1 : 0, 0], i * 4);
    }
    let o = n;
    const index = idx.slice();
    for (const e of extra) {
        position.set(e.pos, o * 3);
        normal.set(e.nor, o * 3);
        for (let i = 0; i < e.pos.length / 3; i++) info.set(e.info, (o + i) * 4);
        for (const k of e.idx) index.push(k + o);
        o += e.pos.length / 3;
    }
    return { position, normal, info, index: new Uint32Array(index) };
}

// rolled lip and dark opening for a cut vessel, turned around its axis
function cuff(part) {
    const e = part.path[part.path.length - 1],
        s = part.path[part.path.length - 2];
    const dir = norm(sub(e, s));
    const [u, v] = frame(dir);
    const r = e[3];
    const turn = (profile, info) => {
        const sides = 36;
        const pos = [],
            nor = [],
            idx = [];
        profile.forEach(([rad, h, nr, nh], i) => {
            for (let k = 0; k < sides; k++) {
                const t = (k / sides) * Math.PI * 2;
                const d = add([u[0] * Math.cos(t), u[1] * Math.cos(t), u[2] * Math.cos(t)], v, Math.sin(t));
                pos.push(...add(add(e, d, rad), dir, h));
                nor.push(...norm(add([d[0] * nr, d[1] * nr, d[2] * nr], dir, nh)));
                if (i < profile.length - 1) {
                    const q = i * sides + k,
                        w = i * sides + ((k + 1) % sides);
                    idx.push(q, w, q + sides, w, w + sides, q + sides);
                }
            }
        });
        return { pos, nor, idx, info };
    };
    const tone = [part.tone === TONE.ARTERY ? 1 : 0, part.tone === TONE.VEIN ? 1 : 0];
    return [
        turn(
            [
                [r * 0.99, -0.03, 1, 0],
                [r * 1.05, 0, 1, 0.2],
                [r * 1.06, 0.018, 0.8, 0.6],
                [r * 0.97, 0.034, 0, 1],
                [r * 0.82, 0.026, -0.7, 0.7],
                [r * 0.78, 0.01, -1, 0.3],
            ],
            [1, ...tone, 0],
        ),
        turn(
            [[r * 0.8, 0.012, 0, 1], [0.0001, 0.012, 0, 1]],
            [0.6, ...tone, 1],
        ),
    ];
}

function tubeMesh(path, sides) {
    const pos = [],
        nor = [],
        idx = [];
    for (let i = 0; i < path.length; i++) {
        const a = path[Math.max(0, i - 1)],
            b = path[Math.min(path.length - 1, i + 1)];
        const [u, v] = frame(norm(sub(b, a)));
        for (let s = 0; s < sides; s++) {
            const t = (s / sides) * Math.PI * 2;
            const d = add([u[0] * Math.cos(t), u[1] * Math.cos(t), u[2] * Math.cos(t)], v, Math.sin(t));
            pos.push(...add(path[i], d, path[i][3]));
            nor.push(...d);
            if (i < path.length - 1) {
                const q = i * sides + s,
                    w = i * sides + ((s + 1) % sides);
                idx.push(q, w, q + sides, w, w + sides, q + sides);
            }
        }
    }
    return { pos, nor, idx };
}

// ---------- prescription sheet, in flat paper coordinates (the shader bends it) ----------
// only what the doctor wrote. the printed part of the sheet is a texture, see paper.js
function paperInk() {
    const out = [];
    const pen = (strokes, thickness, lineId = -1) => {
        for (const path of strokes) {
            for (let i = 0; i < path.length - 1; i++) {
                const [x0, y0, press] = path[i];
                const [x1, y1] = path[i + 1];
                const length = Math.hypot(x1 - x0, y1 - y0);
                const parts = Math.max(1, Math.round(length / 0.007));
                for (let k = 0; k < parts; k++) {
                    const at = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0];
                    // the paper needs no normal, so the shader finds the number of the line there
                    out.push(stroke(at(k / parts), at((k + 1) / parts), [lineId, 0, 1], 1, COLOR.PEN, thickness * press));
                }
            }
        }
    };
    LINES.forEach((line, i) => pen(write(line.hand, line.x, line.y, line.size, line.seed), line.size * 23, i));
    const left = -PAPER.w / 2 + 0.17;
    pen(writeRx(left + 0.05, -0.23, 0.12, 0.085), 2);
    pen(writeSignature(PAPER.w / 2 - 0.85, -PAPER.h / 2 + 0.22, 0.14, 0.08), 1.4);
    return out;
}

// the typed version of every line, made of short horizontal strokes. print = pixels of the text
// that paper.js drew with the real font, so the ink lands exactly on the letters
function printedInk({ width, height, pixels }) {
    const out = [];
    const toX = (x) => (x / width - 0.5) * PAPER.w;
    const toY = (y) => (0.5 - y / height) * PAPER.h;
    for (let y = 0; y < height; y += 2) {
        let start = -1;
        for (let x = 0; x <= width; x++) {
            const isInk = x < width && pixels[y * width + x] > 110;
            if (isInk && start < 0) start = x;
            if (!isInk && start >= 0) {
                const middle = toX((start + x) / 2);
                const line = LINES.findIndex(l => Math.abs(l.y + 0.02 - toY(y)) < 0.09 && middle > l.x - 0.03 && middle < l.end);
                out.push(stroke([toX(start), toY(y), 0], [toX(x), toY(y), 0], [line, 0, 1], 1, COLOR.INK, 1));
                start = -1;
            }
        }
    }
    return out;
}

// every handwritten stroke gets a place in the typed version of the same line, about as far to the right
function matchLines(written, printed) {
    const target = written.map(s => ({ ...s, ao: -1 }));
    LINES.forEach((_, line) => {
        const from = written.map((s, i) => [s, i]).filter(([s]) => s.n[0] === line).sort((a, b) => a[0].a[0] - b[0].a[0]);
        const to = printed.filter(s => s.n[0] === line).sort((a, b) => a.a[0] - b.a[0]);
        if (!to.length) return;
        from.forEach(([, i], k) => {
            target[i] = to[Math.floor((k / from.length) * to.length)];
        });
    });
    return target;
}

// ---------- one capsule per visit, the last number of a stroke says how far up in the capsule it is ----------
function visits(gap, seg) {
    const out = [];
    const { radius } = CAPSULE;
    READINGS.forEach((reading, i) => {
        const bottom = heightOf(reading.low);
        const top = heightOf(reading.high);
        const rings = Math.round((top - bottom) / gap);
        for (let k = 1; k < rings; k++) {
            const y = bottom + (k / rings) * (top - bottom);
            // the ends are round
            const fromEnd = Math.min(y - bottom, top - y);
            const up = fromEnd < radius ? ((k < rings / 2 ? -1 : 1) * (radius - fromEnd)) / radius : 0;
            const flat = Math.sqrt(1 - up * up);
            const sides = Math.max(8, Math.round((Math.PI * 2 * radius * flat) / seg));
            const point = (j) => {
                const t = (j / sides) * Math.PI * 2;
                return [placeOf(i) + Math.cos(t) * radius * flat, y, Math.sin(t) * radius * flat];
            };
            for (let j = 0; j < sides; j++) {
                const t = ((j + 0.5) / sides) * Math.PI * 2;
                if (Math.sin(t) * flat < -0.45) continue; // the back is never seen
                out.push(stroke(point(j), point(j + 1), [Math.cos(t) * flat, up, Math.sin(t) * flat], k / rings, reading.low + (k / rings) * (reading.high - reading.low) > NORMAL.high ? COLOR.ARTERY : COLOR.ACCENT));
            }
        }
    });
    // where normal begins and ends
    const side = placeOf(READINGS.length - 1) + 0.3;
    [NORMAL.high, NORMAL.low].forEach(value => {
        for (let x = -side; x < side; x += 0.05) out.push(stroke([x, heightOf(value), -0.4], [x + 0.035, heightOf(value), -0.4], [0, 0, 1], 1, COLOR.INK, 1.4));
    });
    return out;
}

// ---------- the readable page, pixels come from readRecord ----------
function record(pixels) {
    const out = [];
    const unit = (PAPER.w * 1.12) / RECORD.w;
    const toX = (x) => (x - RECORD.w / 2) * unit;
    const toY = (y) => (RECORD.h / 2 - y) * unit;
    for (let y = 0; y < RECORD.h; y += 2) {
        let start = 0;
        for (let x = 1; x <= RECORD.w; x++) {
            const color = pixels[y * RECORD.w + start];
            if (x < RECORD.w && pixels[y * RECORD.w + x] === color && x - start < 22) continue;
            if (color) out.push(stroke([toX(start), toY(y), 0], [toX(x), toY(y), 0], [0, 0, 1], 1, color - 1, 1));
            start = x;
        }
    }
    return out;
}

// ---------- pack ----------
// Same number of strokes for every shape, in the same reading order (rows top to bottom, then left
// to right), so stroke i has a short trip between any two shapes. Spares carry ao = -1: they only
// show up in flight.
function pack(strokes, count, keyOf, rand) {
    let list = strokes;
    if (list.length > count) {
        list = list
            .map(s => [rand(), s])
            .sort((a, b) => a[0] - b[0])
            .slice(0, count)
            .map(s => s[1]);
    } else {
        list = list.slice();
        while (list.length < count) list.push({ ...strokes[Math.floor(rand() * strokes.length)], ao: -1 });
    }
    const keyed = list.map(s => [keyOf(s) + (rand() - 0.5) * 0.12, s]);
    keyed.sort((a, b) => b[0] - a[0]);
    const band = Math.ceil(count / 42);
    const out = [];
    for (let i = 0; i < count; i += band) {
        out.push(
            ...keyed
                .slice(i, i + band)
                .map(k => [k[1].a[0] + (rand() - 0.5) * 0.25, k[1]])
                .sort((a, b) => a[0] - b[0])
                .map(k => k[1]),
        );
    }
    return out;
}

export function build({ gap, seg, cell, print, page }) {
    const rand = rng(4242);
    const heartStrokes = [...hatchHeart(gap, seg), ...hatchCoronaries()];
    const count = heartStrokes.length;
    const paper = paperInk();
    const written = pack(paper, count, s => s.a[1], rand);
    const shapes = [
        written,
        pack(heartStrokes, count, s => s.a[1] * 0.75, rand),
        pack(visits(gap, seg), count, s => s.a[1], rand),
        pack(record(page), count, s => s.a[1], rand),
        matchLines(written, printedInk(print)),
    ];
    return { count, ...toTexture(shapes, count), heart: heartMesh(cell) };
}

// only the heart, for the dashboard. it stays at its own number, so the same shader can be used
export function buildHeart({ gap, seg, cell }) {
    const strokes = [...hatchHeart(gap, seg), ...hatchCoronaries()];
    const count = strokes.length;
    const shapes = [];
    shapes[SHAPE.HEART] = pack(strokes, count, s => s.a[1] * 0.75, rng(4242));
    return { count, ...toTexture(shapes, count), heart: heartMesh(cell) };
}

// all strokes of all shapes in one big list of numbers
function toTexture(shapes, count) {
    const rows = Math.ceil(count / TEXTURE_WIDTH);
    const data = new Float32Array(TEXTURE_WIDTH * rows * shapes.length * 3 * 4);
    shapes.forEach((list, st) => {
        for (let i = 0; i < count; i++) {
            const s = list[i];
            const x = i % TEXTURE_WIDTH;
            const y = Math.floor(i / TEXTURE_WIDTH);
            const at = k => (x + TEXTURE_WIDTH * (y + rows * (st * 3 + k))) * 4;
            data.set([...s.a, s.ao], at(0));
            data.set([...s.b, s.color], at(1));
            data.set([...s.n, s.width], at(2));
        }
    });
    return { rows, data };
}
