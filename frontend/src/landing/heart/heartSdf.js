// Anatomical heart as a signed distance field, seen from the front.
// x = viewer's right, y = up, z = towards the viewer. No model files.

export const TONE = { MUSCLE: 0, ARTERY: 1, VEIN: 2 };

const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

// polynomial smooth min
function smin(a, b, k) {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
}

// Catmull-Rom through [x, y, z, r] control points
export function spline(pts, n) {
    const out = [];
    const segs = pts.length - 1;
    for (let i = 0; i <= n; i++) {
        const f = (i / n) * segs;
        const s = Math.min(Math.floor(f), segs - 1);
        const t = f - s;
        const p0 = pts[Math.max(s - 1, 0)];
        const p1 = pts[s];
        const p2 = pts[s + 1];
        const p3 = pts[Math.min(s + 2, segs)];
        out.push(p1.map((_, c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t)));
    }
    return out;
}

// exact round cone (Inigo Quilez, MIT)
function roundCone(a, r1, b, r2) {
    const ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l2 = ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2;
    const rr = r1 - r2;
    const a2 = l2 - rr * rr;
    const il2 = 1 / l2;
    return (x, y, z) => {
        const px = x - a[0],
            py = y - a[1],
            pz = z - a[2];
        const yy = px * ba[0] + py * ba[1] + pz * ba[2];
        const zz = yy - l2;
        const cx = px * l2 - ba[0] * yy,
            cy = py * l2 - ba[1] * yy,
            cz = pz * l2 - ba[2] * yy;
        const x2 = cx * cx + cy * cy + cz * cz;
        const y2 = yy * yy * l2;
        const z2 = zz * zz * l2;
        const k = Math.sign(rr) * rr * rr * x2;
        if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
        if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
        return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
    };
}

function ellipsoid(c, r) {
    return (x, y, z) => {
        const px = x - c[0],
            py = y - c[1],
            pz = z - c[2];
        const k0 = len(px / r[0], py / r[1], pz / r[2]);
        const k1 = len(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
        return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
    };
}

const unit = v => {
    const l = len(...v) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
};

// tube along a spline; ends listed in `open` are cut flat like a real vessel
function tube(path, open) {
    const n = path.length;
    const y = path[n - 2],
        z = path[n - 1];
    const d0 = unit([z[0] - y[0], z[1] - y[1], z[2] - y[2]]);
    return (px, py, pz) => {
        let d = 1e9;
        for (let i = 0; i < n - 1; i++) {
            const s = path[i],
                e = path[i + 1];
            const ax = e[0] - s[0],
                ay = e[1] - s[1],
                az = e[2] - s[2];
            const qx = px - s[0],
                qy = py - s[1],
                qz = pz - s[2];
            const t = Math.min(1, Math.max(0, (qx * ax + qy * ay + qz * az) / (ax * ax + ay * ay + az * az)));
            const r = s[3] + (e[3] - s[3]) * t;
            const l = len(qx - ax * t, qy - ay * t, qz - az * t);
            if (l - r < d) d = l - r;
        }
        if (open) {
            const h = (px - z[0]) * d0[0] + (py - z[1]) * d0[1] + (pz - z[2]) * d0[2];
            if (len(px - z[0], py - z[1], pz - z[2]) < z[3] * 2.5) d = Math.max(d, h);
        }
        return d;
    };
}

const { MUSCLE, ARTERY, VEIN } = TONE;

// a chain of round cones blended into one belly. `hatch` is the axis the engraved lines wrap around.
function belly(id, balls, soft, k, hatch, tone = MUSCLE) {
    const cones = balls.slice(1).map((b, i) => roundCone(balls[i], balls[i][3], b, b[3]));
    const c = [0, 1, 2].map(i => balls.reduce((s, b) => s + b[i], 0) / balls.length);
    const R = Math.max(...balls.map(b => len(b[0] - c[0], b[1] - c[1], b[2] - c[2]) + b[3]));
    const a = balls[0],
        b = balls[balls.length - 1];
    const f = (x, y, z) => cones.reduce((d, g) => smin(d, g(x, y, z), soft), 1e3);
    return { id, kind: 'belly', balls, k, tone, hatch: unit(hatch || [b[0] - a[0], b[1] - a[1], b[2] - a[2]]), f, c, R };
}
function ell(id, c, r, k, axis = [0, 1, 0], tone = MUSCLE) {
    return { id, kind: 'ell', c, r, k, tone, axis: unit(axis), f: ellipsoid(c, r), R: Math.max(...r) };
}
function vessel(id, pts, k, tone, open = false) {
    const path = spline(pts, Math.max(10, (pts.length - 1) * 7));
    const c = [0, 1, 2].map(i => (Math.min(...path.map(p => p[i])) + Math.max(...path.map(p => p[i]))) / 2);
    const R = Math.max(...path.map(p => len(p[0] - c[0], p[1] - c[1], p[2] - c[2]) + p[3]));
    return { id, kind: 'tube', path, k, tone, open, f: tube(path, open), c, R };
}

// heart muscle fibres run obliquely, so the ventricles are hatched along one shared tilted axis
const MYO = [0.62, -1, 0.12];

export const PARTS = [
    // ventricles: the right one wraps the front, the left one makes the apex
    belly(
        'lv',
        [[0.24, 0.12, -0.14, 0.62], [0.48, -0.36, -0.02, 0.5], [0.62, -0.86, 0.08, 0.25]],
        0.12,
        0.1,
        MYO,
    ),
    belly(
        'rv',
        [[-0.2, 0.06, 0.12, 0.54], [0.02, -0.34, 0.17, 0.485], [0.42, -0.76, 0.18, 0.24]],
        0.12,
        0.07,
        MYO,
    ),
    belly(
        'rvot',
        [[-0.04, 0.1, 0.34, 0.32], [0.14, 0.46, 0.35, 0.2]],
        0.1,
        0.16,
        MYO,
    ),
    // atria and their ear-shaped appendages
    ell('ra', [-0.66, 0.36, -0.04], [0.38, 0.48, 0.4], 0.07, [0.1, 1, 0]),
    belly(
        'raa',
        [[-0.6, 0.56, 0.2, 0.2], [-0.42, 0.66, 0.32, 0.15], [-0.28, 0.62, 0.38, 0.085]],
        0.08,
        0.06,
        [0.2, 1, 0.1],
    ),
    ell('la', [0.22, 0.56, -0.5], [0.6, 0.36, 0.34], 0.08, [1, 0, 0]),
    belly(
        'laa',
        [[0.68, 0.64, -0.1, 0.16], [0.62, 0.56, 0.1, 0.13], [0.5, 0.5, 0.26, 0.07]],
        0.06,
        0.05,
        [0.2, 1, 0.2],
    ),
    // great vessels
    vessel(
        'aorta',
        [[-0.06, 0.34, 0.06, 0.2], [-0.16, 0.78, 0.12, 0.215], [-0.13, 1.12, 0.06, 0.2], [0.09, 1.34, -0.08, 0.19], [0.33, 1.26, -0.28, 0.175], [0.42, 0.95, -0.44, 0.165], [0.43, 0.5, -0.56, 0.16]],
        0.05,
        ARTERY,
    ),
    vessel(
        'brachio',
        [[-0.07, 1.2, 0.02, 0.09], [-0.17, 1.5, 0.03, 0.082], [-0.27, 1.78, 0.05, 0.08]],
        0.05,
        ARTERY,
        true,
    ),
    vessel(
        'carotid',
        [[0.08, 1.34, -0.07, 0.07], [0.07, 1.6, -0.08, 0.06], [0.06, 1.86, -0.07, 0.058]],
        0.05,
        ARTERY,
        true,
    ),
    vessel(
        'subclavian',
        [[0.24, 1.28, -0.18, 0.075], [0.3, 1.52, -0.2, 0.068], [0.4, 1.76, -0.2, 0.066]],
        0.05,
        ARTERY,
        true,
    ),
    vessel(
        'pulmonary',
        [[0.12, 0.4, 0.36, 0.2], [0.2, 0.68, 0.33, 0.185], [0.3, 0.9, 0.14, 0.175], [0.5, 1.0, -0.12, 0.15], [0.84, 1.0, -0.26, 0.12], [1.06, 0.98, -0.3, 0.115]],
        0.05,
        VEIN,
        true,
    ),
    vessel(
        'pulmonaryR',
        [[0.3, 0.86, 0.02, 0.14], [0.0, 0.86, -0.18, 0.13], [-0.5, 0.88, -0.24, 0.125], [-1.02, 0.94, -0.24, 0.115]],
        0.05,
        VEIN,
        true,
    ),
    vessel(
        'svc',
        [[-0.56, 0.5, 0.02, 0.17], [-0.55, 0.9, 0.04, 0.155], [-0.52, 1.25, 0.05, 0.15], [-0.54, 1.62, 0.04, 0.15]],
        0.06,
        VEIN,
        true,
    ),
    vessel(
        'ivc',
        [[-0.62, 0.05, -0.16, 0.18], [-0.6, -0.3, -0.18, 0.165], [-0.6, -0.62, -0.16, 0.165]],
        0.06,
        VEIN,
        true,
    ),
    vessel(
        'pvL1',
        [[0.6, 0.7, -0.5, 0.1], [0.86, 0.72, -0.5, 0.085], [1.08, 0.74, -0.48, 0.082]],
        0.05,
        ARTERY,
        true,
    ),
    vessel(
        'pvL2',
        [[0.6, 0.5, -0.5, 0.1], [0.86, 0.46, -0.48, 0.085], [1.04, 0.44, -0.46, 0.082]],
        0.05,
        ARTERY,
        true,
    ),
    vessel(
        'pvR1',
        [[-0.4, 0.6, -0.5, 0.1], [-0.9, 0.62, -0.46, 0.085], [-1.12, 0.64, -0.44, 0.082]],
        0.05,
        ARTERY,
        true,
    ),
    vessel(
        'pvR2',
        [[-0.4, 0.42, -0.5, 0.1], [-0.94, 0.36, -0.44, 0.085], [-1.12, 0.34, -0.42, 0.082]],
        0.05,
        ARTERY,
        true,
    ),
];

// union of everything. `out.part` receives the index of the closest part.
export function heart(x, y, z, out) {
    let d = 1e9;
    let best = 1e9;
    for (let i = 0; i < PARTS.length; i++) {
        const p = PARTS[i];
        // bounding sphere early-out keeps this cheap enough to mesh in a worker
        if (len(x - p.c[0], y - p.c[1], z - p.c[2]) - p.R > d + p.k) continue;
        const v = p.f(x, y, z);
        if (v < best) {
            best = v;
            if (out) out.part = i;
        }
        d = d > 1e8 ? v : smin(d, v, p.k);
    }
    return d;
}

const E = 0.004;
export function gradient(x, y, z) {
    const gx = heart(x + E, y, z) - heart(x - E, y, z);
    const gy = heart(x, y + E, z) - heart(x, y - E, z);
    const gz = heart(x, y, z + E) - heart(x, y, z - E);
    return unit([gx, gy, gz]);
}

// cheap cavity shading: how open is the space along the normal
export function occlusion(p, n) {
    let ao = 0;
    let w = 1;
    let sum = 0;
    for (const h of [0.05, 0.13, 0.28]) {
        const d = heart(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h);
        ao += w * Math.min(1, Math.max(0, d / h));
        sum += w;
        w *= 0.7;
    }
    return ao / sum;
}

export function project(p, steps = 4) {
    let [x, y, z] = p;
    for (let i = 0; i < steps; i++) {
        const d = heart(x, y, z);
        if (Math.abs(d) < 0.0006) break;
        const g = gradient(x, y, z);
        x -= g[0] * d;
        y -= g[1] * d;
        z -= g[2] * d;
    }
    return [x, y, z];
}

// coronary arteries: rough paths, snapped onto the muscle surface
const CORONARIES = [
    // left anterior descending, down the groove between the ventricles
    {
        r: [0.034, 0.012],
        pts: [[0.34, 0.5, 0.45], [0.36, 0.2, 0.56], [0.36, -0.15, 0.56], [0.42, -0.5, 0.5], [0.54, -0.85, 0.42], [0.66, -1.12, 0.24]],
    },
    {
        r: [0.022, 0.007],
        pts: [[0.36, 0.18, 0.56], [0.55, 0.0, 0.45], [0.7, -0.28, 0.32], [0.78, -0.6, 0.2]],
    },
    {
        r: [0.02, 0.006],
        pts: [[0.36, -0.1, 0.56], [0.52, -0.3, 0.45], [0.66, -0.58, 0.34], [0.72, -0.8, 0.25]],
    },
    {
        r: [0.016, 0.005],
        pts: [[0.36, -0.02, 0.56], [0.2, -0.2, 0.65], [0.1, -0.42, 0.62], [0.12, -0.6, 0.5]],
    },
    {
        r: [0.014, 0.005],
        pts: [[0.4, -0.42, 0.52], [0.3, -0.56, 0.5], [0.28, -0.74, 0.42]],
    },
    // right coronary, round the groove between atrium and ventricle
    {
        r: [0.034, 0.014],
        pts: [[-0.16, 0.46, 0.5], [-0.32, 0.32, 0.6], [-0.46, 0.08, 0.55], [-0.54, -0.2, 0.4], [-0.46, -0.44, 0.25]],
    },
    {
        r: [0.02, 0.006],
        pts: [[-0.36, 0.24, 0.6], [-0.18, 0.05, 0.68], [-0.06, -0.2, 0.68], [-0.02, -0.42, 0.55]],
    },
    {
        r: [0.02, 0.006],
        pts: [[-0.5, -0.06, 0.5], [-0.3, -0.24, 0.58], [-0.12, -0.46, 0.5], [0.06, -0.66, 0.42]],
    },
    // circumflex
    {
        r: [0.026, 0.01],
        pts: [[0.35, 0.46, 0.46], [0.56, 0.36, 0.38], [0.76, 0.24, 0.2], [0.86, 0.06, 0.0]],
    },
    {
        r: [0.018, 0.006],
        pts: [[0.74, 0.26, 0.24], [0.8, 0.0, 0.16], [0.84, -0.28, 0.06], [0.8, -0.55, 0.0]],
    },
];

export const coronaries = CORONARIES.map(({ r, pts }) => {
    const n = 40;
    const raw = spline(pts, n);
    const path = raw.map((p, i) => {
        const t = i / n;
        const wig = Math.sin(t * 17 + pts[0][0] * 20) * 0.012 * Math.min(1, t * 5);
        const s = project([p[0] + wig, p[1], p[2] + 0.06], 6);
        const rad = r[0] + (r[1] - r[0]) * t;
        const g = gradient(...s);
        return [s[0] + g[0] * rad * 0.35, s[1] + g[1] * rad * 0.35, s[2] + g[2] * rad * 0.35, rad];
    });
    return path;
});
