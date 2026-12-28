// the safety check on the dashboard. your allergies are in the middle, the medicines you take now
// stand around them, and every thread is one comparison. the ones that clash are red
import {
    Color, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, QuadraticBezierCurve3, Raycaster, SphereGeometry,
    TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { makeCapsule, makeMedicine } from './shapes';
import { createStage } from './stage';

const RADIUS = 2.6;
const FRONT = Math.PI / 2; // the angle that is closest to you
const BEADS = 5; // running along every red thread
const ALERT = new Color('#B92D17');
const BLUSH = new Color('#F0A593'); // medicines that clash. mixing red into the blue ones would make them purple
const QUIET = new Color('#9DB0BE');

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOut = (x) => 1 - (1 - clamp01(x)) ** 3;

/*
 * labels: function that gives the html elements, first the allergies and then the medicines
 * onSelect: called with the number of the medicine someone clicked on
 */
export function createWeb(box, { labels, still, onSelect }) {
    const stage = createStage(box, { fitWidth: 7, fitHeight: 6, floor: -1.3, cameraHeight: 10.5, still, onFrame: (...args) => frame(...args) });
    const { scene, camera, pointer } = stage;
    const table = new Group(); // turns with everything on it
    scene.add(table);

    let medicines = [];
    let threads = [];
    let center = null;
    let beads = null;
    let focus = null; // numbers of the medicines that should be in front
    let angle = 0;
    let speed = 0;
    let age = 0;
    let drag = null;
    const helper = new Object3D();
    const point = new Vector3();
    const raycaster = new Raycaster();

    const clear = () => {
        table.traverse(thing => {
            thing.geometry?.dispose();
            thing.material?.dispose();
            if (thing.isInstancedMesh) thing.dispose();
        });
        table.clear();
    };

    const addThread = (from, to, clash, pair) => {
        const middle = from.clone().add(to).multiplyScalar(0.5);
        middle.y -= clash ? -0.75 : 0.55 + from.distanceTo(to) * 0.06; // the red ones go over the others
        const curve = new QuadraticBezierCurve3(from, middle, to);
        const mesh = new Mesh(new TubeGeometry(curve, 36, clash ? 0.024 : 0.01, 8), new MeshBasicMaterial({ transparent: true, toneMapped: false }));
        table.add(mesh);
        threads.push({ mesh, curve, clash, pair, count: mesh.geometry.index.count });
    };

    // allergies: number of allergies, clashes: [[a, b]] with the numbers of two medicines
    const setData = ({ items, allergies, clashes }) => {
        clear();
        threads = [];
        age = still ? 99 : 0;

        center = new Group();
        const shown = Math.min(3, Math.max(1, allergies));
        for (let i = 0; i < shown && allergies > 0; i++) {
            const capsule = makeCapsule('#B92D17', '#FFFFFF', 0.24, 0.32);
            capsule.position.y = (i - (shown - 1) / 2) * 0.62;
            capsule.rotation.z = 0.5 + i * 0.7;
            center.add(capsule);
        }
        const ring = new Mesh(new TorusGeometry(shown > 1 ? 0.95 : 0.66, 0.026, 12, 72), new MeshBasicMaterial({ color: allergies ? '#B92D17' : '#9DB0BE', toneMapped: false }));
        center.add(ring);
        center.userData.ring = ring;
        table.add(center);

        medicines = items.map((item, i) => {
            const around = FRONT - (i / items.length) * Math.PI * 2;
            const group = makeMedicine(item.name, item.dosage);
            group.position.set(Math.cos(around) * RADIUS, 0, Math.sin(around) * RADIUS);
            const { material } = group.userData;
            group.userData = { ...group.userData, color: material?.color.clone(), around, number: i, hasClash: Boolean(item.allergy) || clashes.some(c => c.includes(i)) };
            table.add(group);
            return group;
        });
        medicines.forEach((medicine, i) => {
            if (allergies > 0) addThread(new Vector3(), medicine.position.clone(), Boolean(items[i].allergy), [i]);
            for (let k = i + 1; k < medicines.length; k++) {
                const isClash = clashes.some(c => c.includes(i) && c.includes(k));
                addThread(medicine.position.clone(), medicines[k].position.clone(), isClash, [i, k]);
            }
        });

        beads = new InstancedMesh(new SphereGeometry(0.055, 14, 10), new MeshBasicMaterial({ color: ALERT, toneMapped: false }), Math.max(1, threads.length * BEADS));
        beads.count = threads.length * BEADS; // without threads there would be one bead in the middle
        beads.frustumCulled = false;
        table.add(beads);
        stage.draw();
    };

    const frame = (time, seconds) => {
        if (!center) return;
        age += seconds;

        if (focus && medicines.length) {
            // turn the shorter way until the chosen ones are in front
            const x = focus.reduce((sum, i) => sum + Math.cos(medicines[i].userData.around), 0);
            const z = focus.reduce((sum, i) => sum + Math.sin(medicines[i].userData.around), 0);
            const goal = Math.atan2(z, x) - FRONT;
            const difference = Math.atan2(Math.sin(goal - angle), Math.cos(goal - angle));
            angle += still ? difference : difference * (1 - Math.exp(-seconds * 4));
        } else if (!drag) {
            speed += ((still ? 0 : 0.1) - speed) * (1 - Math.exp(-seconds * 1.5));
            angle += speed * seconds;
        }
        table.rotation.y = angle;

        medicines.forEach((group, i) => {
            const { around, hasClash, material, color } = group.userData;
            const landed = easeOut((age - 0.15 - i * 0.12) / 0.8);
            const isInFocus = !focus || focus.includes(i);
            const alarm = hasClash ? clamp01((age - 1.9) / 0.4) : 0;
            const shake = alarm * Math.sin(time * 40) * 0.05 * (1 - clamp01((age - 2.3) / 0.7));
            group.position.set(Math.cos(around) * RADIUS + shake, (1 - landed) * 4 + Math.sin(time * 1.1 + i * 1.9) * 0.06, Math.sin(around) * RADIUS);
            group.rotation.set(-0.7, -angle + Math.sin(time * 0.7 + i * 2) * 0.2, 0, 'YXZ');
            const size = (isInFocus ? 0.94 : 0.72) * (1 + alarm * 0.06);
            group.scale.setScalar(group.scale.x + (size - group.scale.x) * (still ? 1 : 1 - Math.exp(-seconds * 8)));
            if (material) material.color.lerpColors(color, BLUSH, alarm * (0.85 + Math.sin(time * 3) * 0.15));
        });
        center.position.y = Math.sin(time * 0.9) * 0.05;
        center.rotation.set(-0.7, -angle, 0, 'YXZ');
        center.userData.ring.rotation.z = time * 0.3;

        let bead = 0;
        threads.forEach(({ mesh, curve, clash, pair, count }, n) => {
            const drawn = easeOut((age - 0.9 - n * 0.03) / 0.7);
            const isAlarm = clash && age > 1.7;
            const isInFocus = !focus || pair.every(i => focus.includes(i)) || (focus.length === 1 && pair.includes(focus[0]));
            mesh.geometry.setDrawRange(0, Math.floor((count / 6) * drawn) * 6);
            mesh.visible = drawn > 0;
            mesh.material.color.copy(isAlarm ? ALERT : QUIET);
            mesh.material.opacity = isAlarm ? (isInFocus ? 1 : 0.25) : (isInFocus ? 0.75 : 0.15);
            for (let k = 0; k < BEADS; k++) {
                const isShown = drawn === 1 && isAlarm && isInFocus;
                if (!isShown || still) helper.scale.setScalar(0);
                else {
                    const at = (time * 0.28 + k / BEADS + n * 0.37) % 1;
                    curve.getPoint(at, helper.position);
                    helper.scale.setScalar(Math.sin(at * Math.PI) ** 0.5);
                }
                helper.updateMatrix();
                beads.setMatrixAt(bead++, helper.matrix);
            }
        });
        beads.instanceMatrix.needsUpdate = true;

        // html names under the 3d things. the ones in the back are paler and behind the others
        const elements = labels();
        const [allergyLabel, ...names] = elements;
        if (allergyLabel) {
            const [x, y] = stage.toPixels(0, -0.35, 0.72);
            allergyLabel.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateX(-50%)`;
        }
        medicines.forEach((group, i) => {
            if (!names[i]) return;
            const worldAngle = group.userData.around - angle;
            const depth = (Math.sin(worldAngle) + 1) / 2;
            point.set(Math.cos(worldAngle) * RADIUS, -0.35, Math.sin(worldAngle) * RADIUS + 0.62);
            const [x, y] = stage.toPixels(point.x, point.y, point.z);
            const isInFocus = !focus || focus.includes(i);
            names[i].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateX(-50%)`;
            names[i].style.opacity = easeOut((age - 0.5 - i * 0.12) / 0.5) * (isInFocus ? 0.62 + depth * 0.38 : 0.35);
            names[i].style.zIndex = 1 + Math.round(depth * 10);
        });
    };

    // drag to turn it, click on a medicine to choose it
    const handleDown = (e) => {
        drag = { x: e.clientX, moved: 0 };
        speed = 0;
    };
    const handleMove = (e) => {
        if (!drag) return;
        const distance = e.clientX - drag.x;
        drag.x = e.clientX;
        drag.moved += Math.abs(distance);
        if (drag.moved < 5) return;
        if (focus) onSelect(null);
        angle -= distance * 0.007;
        speed = -distance * 0.25;
        stage.draw();
    };
    const handleUp = (e) => {
        if (!drag) return;
        const wasClick = drag.moved < 5;
        drag = null;
        if (!wasClick || !box.contains(e.target)) return;
        const rect = box.getBoundingClientRect();
        raycaster.setFromCamera(new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2), camera);
        const [hit] = raycaster.intersectObjects(medicines, true);
        let thing = hit?.object;
        while (thing && thing.userData.number === undefined) thing = thing.parent;
        onSelect(thing ? thing.userData.number : null);
    };
    box.addEventListener('pointerdown', handleDown);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);

    return {
        setData,
        setFocus(numbers) {
            focus = numbers;
            stage.draw();
        },
        setPaused: stage.setPaused,
        pointer,
        dispose() {
            box.removeEventListener('pointerdown', handleDown);
            window.removeEventListener('pointermove', handleMove);
            window.removeEventListener('pointerup', handleUp);
            window.removeEventListener('pointercancel', handleUp);
            stage.dispose();
        },
    };
}
