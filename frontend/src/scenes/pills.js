// the new medicine falls in at the top, opens, and what's inside spells its real name.
// then it's compared with everything on your record at the bottom, one after another
import {
    CapsuleGeometry, Color, CubicBezierCurve3, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial,
    Object3D, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { glossy, makeCapsule, makeTablet } from './shapes';
import { createStage } from './stage';

const WORD_Y = 1.35;
const ROW_Y = -1.32;
const FLOOR = -2.15;
const MAX_GRAINS = 1500;
const ALERT = new Color('#B92D17');
const GRAIN = new Color('#0B62C4');
const CHECK_START = 2.7; // seconds after the capsule came in
const CHECK_STEP = 0.65;
const END = CHECK_START + CHECK_STEP * 4 + 0.9;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);
const part = (time, start, length) => clamp01((time - start) / length);

// points on the letters of a word, that's where the grains go
const pointsOfWord = (word) => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 180;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.font = '700 130px "Familjen Grotesk", sans-serif';
    g.fillText(word, 10, 130);
    const width = g.measureText(word).width;
    const { data } = g.getImageData(0, 0, 900, 180);
    const unit = Math.min(5.4 / width, 0.0088);
    const step = 0.074 / unit; // distance between two grains
    const points = [];
    for (let row = 0, y = 0; y < 180; y += step * 0.87, row++) {
        for (let x = row % 2 ? step / 2 : 0; x < 900; x += step) {
            if (data[(Math.floor(y) * 900 + Math.floor(x)) * 4 + 3] > 130) points.push([(x - 10 - width / 2) * unit, (92 - y) * unit]);
        }
    }
    return { points: points.slice(0, MAX_GRAINS), width: width * unit };
};

/*
 * labels: html elements for the things in the row
 * title: html element for the name of the new medicine, reason: for the sign on the line that clashes
 * onCheck(count): that many things in the row are compared now
 */
export function createPills(box, { labels, title, reason, still, onCheck }) {
    const stage = createStage(box, { fitWidth: 9.6, fitHeight: 6.5, floor: FLOOR, cameraHeight: 0.9, still, onFrame: (...args) => frame(...args) });
    const { scene, camera, pointer } = stage;

    // what the app knows about you: one allergy (a "not this one" sign) and three medicines
    const allergy = new Group();
    const allergyCapsule = makeCapsule('#B92D17', '#FFFFFF', 0.3, 0.42);
    allergyCapsule.rotation.z = 0.7;
    const ring = new Mesh(new TorusGeometry(0.82, 0.045, 12, 64), new MeshBasicMaterial({ color: '#B92D17', toneMapped: false }));
    const bar = new Mesh(new CylinderGeometry(0.045, 0.045, 1.64, 12), ring.material);
    bar.rotation.z = -0.8;
    bar.position.z = 0.5;
    allergy.add(allergyCapsule, ring, bar);
    const caplet = new Group();
    const capletBody = new Mesh(new CapsuleGeometry(0.34, 0.78, 12, 32), glossy('#E9EEF2'));
    capletBody.rotation.z = Math.PI / 2 - 0.35;
    capletBody.scale.z = 0.62;
    capletBody.castShadow = true;
    caplet.add(capletBody);
    const row = [allergy, makeTablet('#9FC3EA'), makeTablet('#F0B9A3', 0.52), caplet].map((group, i) => {
        group.userData.x = -3.45 + i * 2.3;
        scene.add(group);
        return group;
    });

    const capsule = makeCapsule('#0B62C4', '#FFFFFF');
    scene.add(capsule);

    const grains = new InstancedMesh(new IcosahedronGeometry(0.041, 2), glossy('#0B62C4', { roughness: 0.4 }), MAX_GRAINS);
    grains.castShadow = true;
    grains.frustumCulled = false;
    scene.add(grains);

    // a thread from the word to every thing it's compared with
    const threads = row.map(({ userData }, i) => {
        const top = ROW_Y + (i === 0 ? 0.92 : 0.72);
        const half = (WORD_Y - 0.5 + top) / 2;
        const curve = new CubicBezierCurve3(
            new Vector3(userData.x * 0.6, WORD_Y - 0.5, 0), new Vector3(userData.x * 0.6, half, 0),
            new Vector3(userData.x, half, 0), new Vector3(userData.x, top, 0),
        );
        const thread = new Mesh(new TubeGeometry(curve, 40, 0.032, 8), new MeshBasicMaterial({ transparent: true, toneMapped: false }));
        thread.userData.count = thread.geometry.index.count;
        thread.userData.middle = curve.getPoint(0.5);
        scene.add(thread);
        return thread;
    });

    const helper = new Object3D();
    const mouse = new Vector3();
    let word = { points: [], width: 0 };
    let current = null;
    let next = null;
    let clock = 0;
    let checked = 0;
    const random = Array.from({ length: MAX_GRAINS }, () => [Math.random(), Math.random(), Math.random()]);

    const show = (medicine) => {
        current = medicine;
        word = pointsOfWord(medicine.inside);
        grains.count = word.points.length;
        title.textContent = medicine.name;
        clock = still ? END : 0;
        reason.textContent = medicine.reason || '';
        checked = 0;
        onCheck(0);
    };

    const placeGrains = (time, open, danger) => {
        // pointer in the plane of the word, the grains step aside for it
        mouse.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(camera.position);
        mouse.multiplyScalar(-camera.position.z / mouse.z).add(camera.position);
        word.points.forEach(([x, y], i) => {
            const [r1, r2, r3] = random[i];
            const go = part(clock, 1.05 + r1 * 0.35 + Math.abs(x) * 0.09, 0.85);
            const moved = 1 - (1 - go) ** 3;
            const insideX = (r1 - 0.5) * 1.3;
            const angle = r2 * Math.PI * 2;
            const insideY = Math.cos(angle) * 0.33 * r3;
            const arc = Math.sin(go * Math.PI);
            helper.position.set(
                insideX + (x - insideX) * moved + (r2 - 0.5) * arc * 0.9,
                capsule.position.y + insideY + (WORD_Y + y - capsule.position.y - insideY) * moved + arc * (0.35 + r3 * 0.9),
                Math.sin(angle) * 0.33 * r3 * (1 - moved) + arc * (r1 - 0.2) * 1.4 + Math.sin(time * 1.6 + x * 1.5) * 0.03 * moved,
            );
            if (go === 1 && !still) {
                const dx = helper.position.x - mouse.x;
                const dy = helper.position.y - mouse.y;
                const push = Math.exp(-(dx * dx + dy * dy) * 7) * 0.3;
                helper.position.x += dx * push * 2;
                helper.position.y += dy * push * 2;
                helper.position.z += push * (0.6 + r3);
            }
            helper.scale.setScalar(open > 0 ? 0.85 + r3 * 0.3 : 0);
            helper.updateMatrix();
            grains.setMatrixAt(i, helper.matrix);
        });
        grains.instanceMatrix.needsUpdate = true;
        grains.material.color.lerpColors(GRAIN, ALERT, danger);
    };

    const frame = (time, seconds) => {
        if (!current) return;
        // to change the medicine the film runs backwards quickly, then the new one starts
        if (next) {
            clock = still ? 0 : clock - seconds * 5;
            if (clock <= 0) {
                show(next);
                next = null;
            }
        } else clock = Math.min(END, clock + seconds);

        const fall = part(clock, 0, 0.75);
        const landed = 1 - (1 - fall) ** 3;
        const open = smooth(part(clock, 0.95, 0.75));
        capsule.position.y = 5.2 + (WORD_Y - 5.2) * landed;
        capsule.rotation.set(time * 0.25 * (1 - open), 0, (1 - landed) * 2.4 + Math.sin(clock * 38) * 0.05 * part(clock, 0.7, 0.05) * (1 - part(clock, 0.7, 0.3)));
        const { left, right, leftX, rightX } = capsule.userData;
        const apart = open * (word.width / 2 + 0.55);
        left.position.x = leftX - apart;
        right.position.x = rightX + apart;
        left.rotation.z = -Math.PI / 2 - open * 0.35;
        right.rotation.z = Math.PI / 2 - open * 0.3;

        let danger = 0;
        row.forEach((group, i) => {
            const start = CHECK_START + i * CHECK_STEP;
            const isHit = current.hits === i;
            const hit = isHit ? part(clock, start + 0.35, 0.3) : 0;
            const looked = Math.sin(part(clock, start + 0.25, 0.4) * Math.PI);
            danger = Math.max(danger, hit);
            const shake = isHit ? Math.sin(clock * 46) * 0.09 * hit * (1 - part(clock, start + 0.4, 0.7)) : 0;
            group.position.set(group.userData.x + shake, ROW_Y + Math.sin(time * 1.1 + i * 1.7) * 0.04 + looked * 0.1 + hit * 0.16, hit * 0.5);
            group.rotation.set(-0.25 + Math.sin(time * 0.8 + i) * 0.05, -group.userData.x * 0.07 + Math.sin(time * 0.6 + i * 2) * 0.12, i === 1 ? 0.4 : i === 2 ? -0.5 : 0);
            group.scale.setScalar(1 + hit * 0.12);
            if (group.userData.material) {
                group.userData.material.emissive.copy(ALERT);
                group.userData.material.emissiveIntensity = hit * 0.85;
            }

            const thread = threads[i];
            const drawn = part(clock, start, 0.35);
            thread.visible = drawn > 0;
            thread.geometry.setDrawRange(0, Math.floor((thread.userData.count / 6) * smooth(drawn)) * 6);
            thread.material.color.set(isHit && hit > 0 ? '#B92D17' : '#0F1E2B');
            thread.material.opacity = isHit ? 1 : 0.8 - 0.62 * part(clock, start + 0.45, 0.35);

            const [x, y] = stage.toPixels(group.userData.x, ROW_Y - 0.97, 0);
            labels[i].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateX(-50%)`;
        });
        placeGrains(time, open, danger);

        const [x, y] = stage.toPixels(0, WORD_Y + 0.98, 0);
        title.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        title.style.opacity = part(clock, 0.5, 0.3);

        // the sign sits on the red line
        const bad = threads[current.hits];
        if (bad) {
            const { x: midX, y: midY } = bad.userData.middle;
            const [left, top] = stage.toPixels(midX, midY, 0);
            const pop = part(clock, CHECK_START + current.hits * CHECK_STEP + 0.4, 0.25);
            reason.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -50%) scale(${0.7 + smooth(pop) * 0.3})`;
            reason.style.opacity = pop;
        } else reason.style.opacity = 0;

        const count = next ? 0 : row.filter((_, i) => clock >= CHECK_START + i * CHECK_STEP + 0.45).length;
        if (count !== checked) {
            checked = count;
            onCheck(count);
        }
    };

    return {
        choose(medicine) {
            if (!current) show(medicine);
            else next = medicine;
            stage.draw();
        },
        dispose: stage.dispose,
    };
}
