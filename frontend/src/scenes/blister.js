// a blister pack with one tablet per test question. the wrong ones are pushed out, so you see an empty hole
import {
    CanvasTexture, Color, CylinderGeometry, ExtrudeGeometry, Group, InstancedMesh, Mesh, MeshPhysicalMaterial,
    MeshStandardMaterial, Object3D, RepeatWrapping, Shape, SphereGeometry,
} from 'three';
import { glossy, tabletGeometry } from './shapes';
import { createStage } from './stage';

const MOST = 61;
const GAP = 0.98;

const roundedPlate = (width, height, radius) => {
    const shape = new Shape();
    const x = width / 2;
    const y = height / 2;
    shape.moveTo(-x + radius, -y);
    shape.lineTo(x - radius, -y).quadraticCurveTo(x, -y, x, -y + radius);
    shape.lineTo(x, y - radius).quadraticCurveTo(x, y, x - radius, y);
    shape.lineTo(-x + radius, y).quadraticCurveTo(-x, y, -x, y - radius);
    shape.lineTo(-x, -y + radius).quadraticCurveTo(-x, -y, -x + radius, -y);
    return new ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 });
};

// the small pressed squares you see on real foil
const foilPattern = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const g = canvas.getContext('2d');
    const shade = g.createRadialGradient(32, 32, 4, 32, 32, 40);
    shade.addColorStop(0, '#fff');
    shade.addColorStop(1, '#000');
    g.fillStyle = shade;
    g.fillRect(0, 0, 64, 64);
    const texture = new CanvasTexture(canvas);
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(8, 8);
    texture.anisotropy = 8;
    return texture;
};

export function createBlister(box, { still }) {
    const stage = createStage(box, { fitWidth: 8.8, fitHeight: 8.4, cameraHeight: 0.4, still, onFrame: (...args) => frame(...args) });
    const pack = new Group();
    stage.scene.add(pack);

    const foil = new MeshStandardMaterial({ color: '#EDF1F4', metalness: 0.9, roughness: 0.3, bumpMap: foilPattern(), bumpScale: 0.6 });
    let plate = null;

    const tablets = new InstancedMesh(tabletGeometry(0.32, 0.24, 32), glossy('#FFFFFF'), MOST);
    const domes = new InstancedMesh(new SphereGeometry(0.4, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), new MeshPhysicalMaterial({
        color: '#FFFFFF', transparent: true, opacity: 0.26, roughness: 0.04, clearcoat: 1, depthWrite: false,
    }), MOST);
    const holes = new InstancedMesh(new CylinderGeometry(0.3, 0.3, 0.02, 9), new MeshStandardMaterial({ color: '#0F1E2B', roughness: 1 }), MOST);
    [tablets, domes, holes].forEach(mesh => {
        mesh.frustumCulled = false;
        pack.add(mesh);
    });
    tablets.castShadow = true;

    const helper = new Object3D();
    const white = new Color('#F6F9FB');
    const alert = new Color('#B92D17');
    let shown = null;
    let clock = 0;

    // spread the wrong ones over the pack, always at the same places
    const pickWrong = (total, wrong) => {
        const picked = new Set();
        for (let i = 0; picked.size < wrong; i++) picked.add((i * 23 + 11) % total);
        return picked;
    };

    const show = ({ total, right, columns }) => {
        const rows = Math.ceil(total / columns);
        shown = { total, columns, rows, wrong: pickWrong(total, total - right) };
        clock = still ? 9 : 0;
        const size = Math.min(1, 8.4 / (columns * GAP + 0.5), 7.4 / (rows * GAP + 0.5));
        pack.scale.setScalar(Math.min(size, 1.25));
        plate?.geometry.dispose();
        if (plate) pack.remove(plate);
        plate = new Mesh(roundedPlate(columns * GAP + 0.35, rows * GAP + 0.35, 0.28), foil);
        plate.position.z = -0.08;
        plate.castShadow = true;
        plate.receiveShadow = true;
        pack.add(plate);
        [tablets, domes, holes].forEach(mesh => { mesh.count = total; });
        for (let i = 0; i < total; i++) tablets.setColorAt(i, shown.wrong.has(i) ? alert : white);
        tablets.instanceColor.needsUpdate = true;
        stage.draw();
    };

    const frame = (time, seconds) => {
        if (!shown) return;
        clock += seconds;
        const { total, columns, rows, wrong } = shown;
        pack.rotation.set(-0.42 + Math.sin(time * 0.5) * 0.03 - stage.lean.y * 0.18, 0.42 + Math.sin(time * 0.4) * 0.05 + stage.lean.x * 0.35, 0.1);

        for (let i = 0; i < total; i++) {
            const x = ((i % columns) - (columns - 1) / 2) * GAP;
            const y = ((rows - 1) / 2 - Math.floor(i / columns)) * GAP;
            const come = Math.min(1, Math.max(0, (clock - 0.1 - i * 0.012) / 0.45));
            const arrived = 1 - (1 - come) ** 3;
            // first they are all there, then the wrong ones pop out and fall
            const out = wrong.has(i) ? Math.max(0, clock - 1.5 - (i % 7) * 0.12) : 0;

            helper.rotation.set(Math.PI / 2 + out * 5, 0, out * 3);
            helper.position.set(x + out * 0.4, y + out * 1.6 - out * out * 4.6, 0.16 + (1 - arrived) * 1.6 + out * 2.2);
            helper.scale.setScalar(out > 2 ? 0 : arrived);
            helper.updateMatrix();
            tablets.setMatrixAt(i, helper.matrix);

            helper.rotation.set(Math.PI / 2, 0, 0);
            helper.position.set(x, y, 0.02);
            helper.scale.set(1, out > 0 ? 0 : 0.85, 1);
            helper.updateMatrix();
            domes.setMatrixAt(i, helper.matrix);

            helper.position.z = 0.012;
            helper.scale.setScalar(out > 0 ? 1 : 0);
            helper.updateMatrix();
            holes.setMatrixAt(i, helper.matrix);
        }
        [tablets, domes, holes].forEach(mesh => { mesh.instanceMatrix.needsUpdate = true; });
    };

    return { show, dispose: stage.dispose };
}
