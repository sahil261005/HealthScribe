// the heart on the dashboard. same mesh and pen strokes as on the landing page, but it beats
// as fast as the pulse of the visit you are looking at
import { Color, DataTexture, DoubleSide, FloatType, Matrix4, Mesh, PlaneGeometry, RGBAFormat, ShaderMaterial, Vector2, Vector3 } from 'three';
import { INK_COLORS, PAPER_COLORS, SHAPE, SHAPE_COUNT, TEXTURE_WIDTH } from '../landing/heart/constants';
import { HEART_COLORS, heartGeometry, heartbeat, strokeGeometry } from '../landing/heart/heartParts';
import { LINES } from '../landing/heart/paper';
import * as shaders from '../landing/heart/shaders';
import { createStage } from './stage';

const FULL = { gap: 0.022, seg: 0.024, cell: 0.036 };
const LITE = { gap: 0.034, seg: 0.034, cell: 0.048 };

// onFrame(toPixels, squeeze): called for every picture. squeeze is 1 when the heart is smallest
export function createPulse(box, { still, lite, onReady, onFrame }) {
    const stage = createStage(box, { fitWidth: 3, fitHeight: 3.75, cameraHeight: 0.15, still, hasLight: false, onFrame: (...args) => frame(...args) });
    const { scene, pointer, size } = stage;
    const poses = Array.from({ length: SHAPE_COUNT }, () => new Matrix4());
    const pose = poses[SHAPE.HEART];
    const beat = new Vector3();
    const point = new Vector3();
    const shared = {
        uTime: { value: 0 }, uBeat: { value: beat }, uPointer: { value: new Vector2() }, uScan: { value: 0 },
        uLines: { value: LINES.map(() => new Vector2()) }, // only the paper needs it, but it's in the same shader
    };
    let body = null;
    let ink = null;
    let shadow = null;
    let strokeCount = 0;
    let pulse = 72;
    let phase = 0;
    let age = 0; // seconds since the heart is there
    let stir = 0;
    let isGone = false;

    const add = (geometry, vertexShader, fragmentShader, uniforms, options) => {
        const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, ...uniforms }, transparent: true, ...options });
        const mesh = new Mesh(geometry, material);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        scene.add(mesh);
        return mesh;
    };

    let texture = null;
    const build = (shapes) => {
        texture = new DataTexture(shapes.data, TEXTURE_WIDTH, shapes.rows * (SHAPE.HEART + 1) * 3, RGBAFormat, FloatType);
        texture.needsUpdate = true;
        strokeCount = shapes.count;
        shadow = add(new PlaneGeometry(2.6, 0.62), shaders.uvVertex, shaders.shadowFragment, { uColor: { value: new Color('#22384A') }, uAlpha: { value: 0 } }, { depthWrite: false });
        shadow.renderOrder = -1;
        shadow.matrix.makeTranslation(0.1, -1.72, -0.4);
        body = add(heartGeometry(shapes.heart), shaders.bodyVertex, shaders.bodyFragment, { ...HEART_COLORS, uShow: { value: 0 }, uHide: { value: 0 } });
        ink = add(strokeGeometry(0), shaders.inkVertex, shaders.inkFragment, {
            uTex: { value: texture }, uRows: { value: shapes.rows }, uCount: { value: shapes.count }, uM: { value: poses },
            uFrom: { value: SHAPE.HEART }, uTo: { value: SHAPE.HEART }, uMix: { value: 0 }, uRes: { value: new Vector2(1, 1) },
            uUnit: { value: 0.0052 }, uMinPx: { value: 1 }, uMouse: { value: new Vector2(9, 9) }, uStir: { value: 0 },
            uCol: { value: INK_COLORS.map(hex => new Color(hex)) }, uPage: { value: PAPER_COLORS.map(hex => new Color(hex)) },
        }, { depthWrite: false, side: DoubleSide });
        ink.renderOrder = 1;
        stage.draw();
        onReady?.();
    };

    const toPixels = (p) => {
        point.set(...p).applyMatrix4(pose);
        return stage.toPixels(point.x, point.y, point.z);
    };

    const frame = (time, seconds) => {
        if (!body) return;
        age = still ? 9 : age + seconds;
        shared.uTime.value = time;
        // the phase goes on from where it is, otherwise the heart jumps when the pulse changes
        phase = (phase + (seconds * pulse) / 60) % 1;
        if (!still) heartbeat(phase, beat);

        const turn = 0.05 + stage.lean.x * 0.32 + Math.sin(time * 0.35) * 0.09;
        pose.makeRotationY(turn).setPosition(0, -0.3, 0);
        body.matrix.copy(pose);
        body.matrixWorldNeedsUpdate = true;

        // drawn from top to bottom, like someone sketches it
        const drawn = Math.min(1, age / 1.7);
        ink.geometry.instanceCount = Math.floor(strokeCount * drawn);
        body.material.uniforms.uShow.value = Math.min(1, Math.max(0, (age - 0.35) / 1.5));
        shadow.material.uniforms.uAlpha.value = 0.16 * drawn * (1 - beat.x * 0.25);

        const uniforms = ink.material.uniforms;
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        uniforms.uRes.value.set(size.width * pixelRatio, size.height * pixelRatio);
        uniforms.uMinPx.value = 0.95 * Math.max(1, pixelRatio * 0.75);
        stir *= Math.exp(-seconds * 3);
        const isOver = Math.abs(pointer.x) < 1 && Math.abs(pointer.y) < 1;
        uniforms.uMouse.value.set(isOver ? pointer.x : 0, isOver ? pointer.y : 0);
        uniforms.uStir.value = stir;

        onFrame?.(toPixels, beat.x);
    };

    const handleMove = () => { stir = Math.min(0.5, stir + 0.03); };
    if (!still) box.addEventListener('pointermove', handleMove);

    const worker = new Worker(new URL('../landing/heart/worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
        worker.terminate();
        if (!isGone) build(e.data);
    };
    worker.postMessage({ onlyHeart: true, ...(lite ? LITE : FULL) });

    return {
        setPulse(value) {
            if (value) pulse = value;
            stage.draw();
        },
        setPaused: stage.setPaused,
        dispose() {
            isGone = true;
            worker.terminate();
            box.removeEventListener('pointermove', handleMove);
            texture?.dispose();
            stage.dispose();
        },
    };
}
