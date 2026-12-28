// Naive surface nets: turns a distance function into a smooth indexed mesh.
export function surfaceNets(f, min, max, cell) {
    const nx = Math.ceil((max[0] - min[0]) / cell) + 1;
    const ny = Math.ceil((max[1] - min[1]) / cell) + 1;
    const nz = Math.ceil((max[2] - min[2]) / cell) + 1;
    const D = new Float32Array(nx * ny * nz);
    const id = (i, j, k) => i + nx * (j + ny * k);
    const B = 4;
    // skip whole blocks that are far from the surface
    for (let k = 0; k < nz; k += B)
        for (let j = 0; j < ny; j += B)
            for (let i = 0; i < nx; i += B) {
                const c = f(min[0] + (i + 1.5) * cell, min[1] + (j + 1.5) * cell, min[2] + (k + 1.5) * cell);
                const far = Math.abs(c) > cell * B * 1.1;
                for (let c2 = k; c2 < Math.min(k + B, nz); c2++)
                    for (let b = j; b < Math.min(j + B, ny); b++)
                        for (let a = i; a < Math.min(i + B, nx); a++) {
                            D[id(a, b, c2)] = far ? c : f(min[0] + a * cell, min[1] + b * cell, min[2] + c2 * cell);
                        }
            }
    const pos = [];
    const vid = new Int32Array(nx * ny * nz).fill(-1);
    const corner = [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
        [1, 1, 0],
        [0, 0, 1],
        [1, 0, 1],
        [0, 1, 1],
        [1, 1, 1],
    ];
    const edges = [
        [0, 1],
        [2, 3],
        [4, 5],
        [6, 7],
        [0, 2],
        [1, 3],
        [4, 6],
        [5, 7],
        [0, 4],
        [1, 5],
        [2, 6],
        [3, 7],
    ];
    for (let k = 0; k < nz - 1; k++)
        for (let j = 0; j < ny - 1; j++)
            for (let i = 0; i < nx - 1; i++) {
                let mask = 0;
                const v = corner.map((c, q) => {
                    const d = D[id(i + c[0], j + c[1], k + c[2])];
                    if (d < 0) mask |= 1 << q;
                    return d;
                });
                if (mask === 0 || mask === 255) continue;
                let x = 0,
                    y = 0,
                    z = 0,
                    n = 0;
                for (const [a, b] of edges) {
                    if (v[a] < 0 === v[b] < 0) continue;
                    const t = v[a] / (v[a] - v[b]);
                    x += corner[a][0] + (corner[b][0] - corner[a][0]) * t;
                    y += corner[a][1] + (corner[b][1] - corner[a][1]) * t;
                    z += corner[a][2] + (corner[b][2] - corner[a][2]) * t;
                    n++;
                }
                vid[id(i, j, k)] = pos.length / 3;
                pos.push(min[0] + (i + x / n) * cell, min[1] + (j + y / n) * cell, min[2] + (k + z / n) * cell);
            }
    const idx = [];
    const quad = (a, b, c, d, flip) => {
        if (a < 0 || b < 0 || c < 0 || d < 0) return;
        if (flip) idx.push(a, c, b, a, d, c);
        else idx.push(a, b, c, a, c, d);
    };
    for (let k = 1; k < nz - 1; k++)
        for (let j = 1; j < ny - 1; j++)
            for (let i = 1; i < nx - 1; i++) {
                const s = D[id(i, j, k)] < 0;
                if (s !== D[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !s);
                if (s !== D[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !s);
                if (s !== D[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !s);
            }
    return { pos, idx };
}
