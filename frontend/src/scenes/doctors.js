// two doctors, one problem. every doctor brings half a capsule for each medicine they gave. if it's the
// same inside, the halves click together. if only one of them gave it, the other half stays empty
import { IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, TorusGeometry } from 'three';
import { glossy, makeCapsule } from './shapes';
import { createStage } from './stage';

export const DOCTOR_COLORS = ['#0B62C4', '#F2B199'];
const MAX_ROWS = 2;
const GRAINS = 46;
const ROW_DELAY = 0.5; // seconds between the first and the second capsule

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const part = (time, start, length) => clamp01((time - start) / length);
const smooth = (x) => x * x * (3 - 2 * x);

/*
 * labels: per row { left, right, name }, html elements for the names of the medicines and what's inside
 * onDone: the capsules have met, or not
 * onPoint(row): the pointer is on this capsule, null when it's on none
 */
export function createDoctors(box, { labels, still, onDone, onPoint }) {
    const stage = createStage(box, { fitWidth: 3.9, fitHeight: 4.9, cameraHeight: 0.25, still, onFrame: (...args) => frame(...args) });
    const { scene, pointer, size } = stage;
    const helper = new Object3D();

    const rows = Array.from({ length: MAX_ROWS }, (_, i) => {
        const capsule = makeCapsule(...DOCTOR_COLORS);
        const { left, right } = capsule.userData;
        const colors = [left.material, right.material];
        const ghost = new MeshBasicMaterial({ color: '#B9C6D0', transparent: true, opacity: 0.2, depthWrite: false });
        const ring = new Mesh(new TorusGeometry(1, 0.018, 8, 80), new MeshBasicMaterial({ color: '#0B7A5E', transparent: true, toneMapped: false }));
        const grains = new InstancedMesh(new IcosahedronGeometry(0.06, 2), glossy('#0B7A5E', { roughness: 0.4 }), GRAINS);
        grains.frustumCulled = false;
        scene.add(capsule, ring, grains);
        const random = Array.from({ length: GRAINS }, () => [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]);
        return { i, capsule, left, right, colors, ghost, ring, grains, random, open: 0 };
    });

    let problem = null;
    let clock = 0;
    let isDone = false;
    let pointed = null;

    const show = (next) => {
        problem = next;
        clock = still ? 9 : 0;
        isDone = false;
        rows.forEach(({ capsule, ring, grains, left, right, colors, ghost, i }) => {
            const row = next.rows[i];
            [capsule, ring, grains].forEach(thing => { thing.visible = Boolean(row); });
            if (!row) return;
            // the empty half is only a shadow of a capsule
            left.material = row.left ? colors[0] : ghost;
            right.material = row.right ? colors[1] : ghost;
            left.castShadow = Boolean(row.left);
            right.castShadow = Boolean(row.right);
        });
    };

    const frame = (time, seconds) => {
        if (!problem) return;
        clock += seconds;
        const count = problem.rows.length;
        const isWide = size.width > 700;

        // which capsule is under the pointer?
        const px = (pointer.x * 0.5 + 0.5) * size.width;
        const py = (0.5 - pointer.y * 0.5) * size.height;
        let now = null;

        rows.slice(0, count).forEach((r) => {
            const { i, capsule, left, right, ring, grains, random } = r;
            const { left: leftName, right: rightName } = problem.rows[i];
            const isSame = Boolean(leftName && rightName);
            const y = count === 1 ? 0 : 1.12 - i * 2.35;
            const [middleX, middleY] = stage.toPixels(0, y, 0);
            const [edgeX, edgeY] = stage.toPixels(1.35, y + 0.75, 0);
            if (Math.abs(px - middleX) < edgeX - middleX && Math.abs(py - middleY) < middleY - edgeY) now = i;

            const start = 0.25 + i * ROW_DELAY;
            const flight = 1 - (1 - part(clock, start, 1)) ** 3;
            const snap = isSame ? smooth(part(clock, start + 1.05, 0.22)) : 0;
            const settled = part(clock, start + 1.27, 0.5);
            r.open += ((now === i && settled === 1 ? 1 : 0) - r.open) * Math.min(1, seconds * 7);

            // they come from the two pages: from the sides, or from above on a phone
            const fromX = isWide ? 4.6 : 0.9;
            const fromY = isWide ? y * 0.4 : 3.6;
            const gap = (isSame ? 0.55 : 0.2) * (1 - snap) + r.open * 0.62;
            const bounce = Math.sin(settled * Math.PI) * 0.07 * (isSame ? 1 : 0);
            [[left, -1, capsule.userData.leftX, leftName], [right, 1, capsule.userData.rightX, rightName]].forEach(([half, side, home, name]) => {
                const far = name ? 1 - flight : 0;
                half.position.set(home + side * (gap + far * (fromX - 0.6)), far * (fromY - y) + Math.sin(flight * Math.PI) * 0.35 * (name ? 1 : 0), Math.sin(flight * Math.PI) * 0.9);
                half.rotation.x = far * side * 5;
                half.scale.setScalar(name ? 0.35 + 0.65 * flight : smooth(part(clock, start + 0.6, 0.5)));
            });
            capsule.position.set(0, y + Math.sin(time * 1.1 + i * 2) * 0.035, 0);
            capsule.rotation.set(0.12, stage.lean.x * 0.3, Math.sin(time * 0.7 + i) * 0.03 - 0.05);
            capsule.scale.setScalar(1 + bounce);

            const pulse = isSame ? part(clock, start + 1.2, 0.8) : 0;
            ring.position.set(0, y, -0.2);
            ring.scale.set(1.15 + pulse * 0.9, 0.55 + pulse * 0.75, 1);
            ring.material.opacity = pulse > 0 && pulse < 1 ? 1 - pulse : 0;

            // open it, and what's inside floats between the two halves
            grains.visible = r.open > 0.02;
            const side = leftName ? -1 : 1;
            random.forEach(([a, b, c], k) => {
                // if only one half has it, the grains stay on that side
                helper.position.set((isSame ? a : side * Math.abs(a) * 0.8) * (0.5 + r.open * 1.9), y + b * 0.72 + Math.sin(time * 1.4 + k) * 0.05, c * 0.72);
                helper.scale.setScalar(r.open * (0.8 + a * 0.5));
                helper.updateMatrix();
                grains.setMatrixAt(k, helper.matrix);
            });
            grains.instanceMatrix.needsUpdate = true;
            grains.material.color.set(isSame ? '#0B7A5E' : DOCTOR_COLORS[leftName ? 0 : 1]);

            const spread = 0.72 + gap * 0.9;
            const place = (element, x, top, below) => {
                const [left2, top2] = stage.toPixels(x, top, 0);
                element.style.transform = `translate(${left2.toFixed(1)}px, ${top2.toFixed(1)}px) translate(-50%, ${below ? 0 : -100}%)`;
                element.style.opacity = part(clock, start + (below ? 1.3 : 0.8), 0.3);
            };
            place(labels[i].left, -spread, y + 0.62);
            place(labels[i].right, spread, y + 0.62);
            place(labels[i].name, 0, y - 0.6, true);
        });

        if (now !== pointed) {
            pointed = now;
            onPoint(now);
        }
        if (!isDone && clock > 0.25 + (count - 1) * ROW_DELAY + 1.5) {
            isDone = true;
            onDone();
        }
    };

    return {
        choose(next) {
            show(next);
            stage.draw();
        },
        dispose: stage.dispose,
    };
}
