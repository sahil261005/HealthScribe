// the 3d scene on the landing page: a prescription whose ink turns into a beating heart.
// plain three.js, no model files. everything is made of ~40k short pen strokes that fly between shapes
import {
    CanvasTexture, CapsuleGeometry, Color, DataTexture, DoubleSide, Euler, FloatType,
    Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, Quaternion, RGBAFormat, Scene,
    ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { INK_COLORS, PAPER, PAPER_COLORS, SHAPE, SHAPE_COUNT, TEXTURE_WIDTH } from './constants';
import { HEART_COLORS, heartGeometry, heartbeat, strokeGeometry } from './heartParts';
import { LINES, drawPrint, readPrint } from './paper';
import { CAPSULE, NORMAL, READINGS, heightOf, placeOf } from './readings';
import { RECORD, readRecord } from './record';
import * as shaders from './shaders';

// phones get fewer strokes
const FULL = { gap: 0.019, seg: 0.022, cell: 0.034 };
const LITE = { gap: 0.032, seg: 0.032, cell: 0.046 };
const LAST_STEP = SHAPE.RECORD; // where the scroll ends

const FIELD_OF_VIEW = 30;
const HIGHLIGHTER = '#FFD21F';
const PULSE = 74; // same pulse as on the prescription

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (from, to, x) => {
    const t = clamp01((x - from) / (to - from));
    return t * t * (3 - 2 * t);
};

const capsuleGeometry = () => mergeGeometries(READINGS.map(({ low, high }, i) => {
    const height = heightOf(high) - heightOf(low);
    return new CapsuleGeometry(CAPSULE.radius, height - CAPSULE.radius * 2, 14, 36, 24).translate(placeOf(i), heightOf(low) + height / 2, 0);
}));

/*
 * box: the element to draw in
 * progress: ref with a number from 0 (paper) to 3 (record), we read it on every frame
 * pins: [{ point: [x, y, z], element }], html labels that stick to a point on the heart
 * visits: { note, change, normal, months }, html elements for the capsules. onVisit(i): someone looks at visit i now
 * record: html version of the last shape, it replaces the strokes because real text is sharper.
 *         recordPaper: the white page under it
 * shift: move the picture to the right to make room for the text (part of the width)
 * still: no movement at all, for people who turned animations off
 */
export function createHeart(box, { progress, pins = [], visits, onVisit, record, recordPaper, shift = 0, lite = false, still = false, onReady, onLost }) {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:100%;height:100%';
    box.appendChild(canvas);

    // on computers without a real graphics card this throws, and the page shows a picture instead
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
    const gl = renderer.getContext();
    const gpuInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (gpuInfo && /swiftshader|llvmpipe|basic render/i.test(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL))) {
        renderer.dispose();
        renderer.forceContextLoss();
        throw new Error('no graphics card');
    }

    const scene = new Scene();
    const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 50);
    const cleanup = []; // three doesn't free gpu memory by itself
    const keep = (thing) => {
        cleanup.push(thing);
        return thing;
    };

    // values that every material needs
    const shared = {
        uTime: { value: 0 }, uBeat: { value: new Vector3() }, uPointer: { value: new Vector2() }, uScan: { value: 0 }, uVisit: { value: 0 },
        uLines: { value: LINES.map(() => new Vector2()) },
    };
    const makeMaterial = (vertexShader, fragmentShader, uniforms, options) =>
        keep(new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, ...uniforms }, transparent: true, ...options }));
    const makeMesh = (geometry, material, order) => {
        const mesh = new Mesh(keep(geometry), material);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.renderOrder = order;
        mesh.visible = false;
        scene.add(mesh);
        return mesh;
    };

    let parts = null;
    let frameId = 0;
    let isActive = true;
    let isGone = false;
    let lastTime = 0;
    let shownProgress = progress.current;
    let maxPixelRatio = lite ? 1.5 : 2;
    const size = { width: 1, height: 1 };
    const pointer = new Vector2();
    const eased = { x: 0, y: 0, lastX: 0, lastY: 0, stir: 0 };
    const poses = Array.from({ length: SHAPE_COUNT }, () => new Matrix4());
    const euler = new Euler();
    const quaternion = new Quaternion();
    const position = new Vector3();
    const scale = new Vector3();
    const inverse = new Matrix4();
    const readUntil = LINES.map(() => 0);
    let hasPointer = false;
    let isTap = false;
    let nextDemo = 1.4;
    let demoLine = 0;
    let chosenVisit = 0;
    let nextVisit = 0;

    const buildScene = (shapes, printCanvas) => {
        const print = keep(new CanvasTexture(printCanvas));
        print.anisotropy = renderer.capabilities.getMaxAnisotropy();
        // all strokes of all shapes are stored in one texture, the shader reads them from there
        const texture = keep(new DataTexture(shapes.data, TEXTURE_WIDTH, shapes.rows * SHAPE_COUNT * 3, RGBAFormat, FloatType));
        texture.needsUpdate = true;

        parts = {
            shadow: makeMesh(new PlaneGeometry(3.1, 1.7), makeMaterial(shaders.uvVertex, shaders.shadowFragment, {
                uColor: { value: new Color('#22384A') }, uAlpha: { value: 0 },
            }, { depthWrite: false }), -2),
            paper: makeMesh(new PlaneGeometry(PAPER.w, PAPER.h, 48, 72), makeMaterial(shaders.paperVertex, shaders.paperFragment, {
                uPaper: { value: new Color('#FFFFFF') }, uPaperShade: { value: new Color('#B4C0CA') }, uAccent: { value: new Color(HIGHLIGHTER) },
                uInk: { value: new Color('#0F1E2B') }, uMarker: { value: new Color('#FFE45C') }, uPrint: { value: print },
                uBoxes: { value: LINES.map(line => new Vector4(line.x - 0.05, line.end, line.y + 0.02, 0.1)) },
            }, { side: DoubleSide }), -1),
            heart: makeMesh(heartGeometry(shapes.heart), makeMaterial(shaders.bodyVertex, shaders.bodyFragment, {
                ...HEART_COLORS, uShow: { value: 0 }, uHide: { value: 0 },
            }), 0),
            band: makeMesh(new PlaneGeometry(placeOf(READINGS.length - 1) * 2 + 0.6, heightOf(NORMAL.high) - heightOf(NORMAL.low)).translate(0, heightOf(100), -0.42), makeMaterial(shaders.uvVertex, shaders.bandFragment, {
                uColor: { value: new Color('#0B62C4') }, uAlpha: { value: 0 },
            }, { depthWrite: false }), -1),
            capsules: makeMesh(capsuleGeometry(), makeMaterial(shaders.capsuleVertex, shaders.capsuleFragment, {
                uHigh: { value: new Color('#D0402A') }, uNormal: { value: new Color('#2F7FD6') }, uShow: { value: 0 }, uHide: { value: 0 },
            }), 0),
            ink: makeMesh(strokeGeometry(shapes.count), makeMaterial(shaders.inkVertex, shaders.inkFragment, {
                uTex: { value: texture }, uRows: { value: shapes.rows }, uCount: { value: shapes.count }, uM: { value: poses },
                uFrom: { value: 0 }, uTo: { value: 1 }, uMix: { value: 0 }, uRes: { value: new Vector2(1, 1) },
                uUnit: { value: 0.0046 }, uMinPx: { value: 1 }, uMouse: { value: new Vector2(9, 9) }, uStir: { value: 0 },
                uCol: { value: INK_COLORS.map(hex => new Color(hex)) }, uPage: { value: PAPER_COLORS.map(hex => new Color(hex)) },
            }, { depthWrite: false, side: DoubleSide }), 2),
            beam: makeMesh(new PlaneGeometry(2, 2, 48, 1), makeMaterial(shaders.beamVertex, shaders.beamFragment, {
                uAccent: { value: new Color(HIGHLIGHTER) }, uAlpha: { value: 0 },
            }, { depthWrite: false, side: DoubleSide }), 3),
        };
        parts.shadow.visible = true;
        parts.ink.visible = true;
        resize();
        onReady?.();
    };

    const resize = () => {
        size.width = box.clientWidth || 1;
        size.height = box.clientHeight || 1;
        const pixelRatio = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(size.width, size.height, false);

        // go further back on tall screens so the heart still fits
        camera.aspect = size.width / size.height;
        camera.position.z = Math.max(7.4, 2.9 / (2 * Math.tan((FIELD_OF_VIEW * Math.PI) / 360) * camera.aspect));
        camera.setViewOffset(size.width, size.height, -shift * size.width, 0, size.width, size.height);
        camera.updateProjectionMatrix();
        if (parts) {
            parts.ink.material.uniforms.uRes.value.set(size.width * pixelRatio, size.height * pixelRatio);
            parts.ink.material.uniforms.uMinPx.value = 0.95 * Math.max(1, pixelRatio * 0.75);
        }
        draw();
    };

    const setPose = (shape, x, y, z, rx, ry, rz, size3d) => {
        poses[shape].compose(position.set(x, y, z), quaternion.setFromEuler(euler.set(rx, ry, rz)), scale.setScalar(size3d));
    };

    const place = (mesh, shape, isVisible) => {
        mesh.visible = isVisible;
        mesh.matrix.copy(poses[shape]);
        mesh.matrixWorldNeedsUpdate = true;
    };

    // keep the html labels on top of their point on the heart
    const movePins = (visibility) => {
        pins.forEach(({ point, element }) => {
            position.set(...point).applyMatrix4(poses[SHAPE.HEART]).project(camera);
            const x = (position.x * 0.5 + 0.5) * size.width;
            const y = (0.5 - position.y * 0.5) * size.height;
            element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
            element.style.setProperty('--show', visibility.toFixed(3));
        });
    };

    const toPixels = (shape, x, y, z) => {
        position.set(x, y, z).applyMatrix4(poses[shape]).project(camera);
        return [(position.x * 0.5 + 0.5) * size.width, (0.5 - position.y * 0.5) * size.height];
    };

    // which visit are we looking at? the one under the pointer. without a pointer it goes through all
    // of them from the first to the last, waits a bit and starts again
    const updateVisit = (seconds, time, now) => {
        const last = READINGS.length - 1;
        if (Math.abs(now - SHAPE.VISITS) > 0.5) {
            chosenVisit = still ? last : 0;
            nextVisit = time + 1.6;
            shared.uVisit.value = chosenVisit;
            return;
        }
        let isOver = false;
        if (hasPointer) {
            const x = (pointer.x * 0.5 + 0.5) * size.width;
            const y = (0.5 - pointer.y * 0.5) * size.height;
            const places = READINGS.map((_, i) => toPixels(SHAPE.VISITS, placeOf(i), heightOf(110), 0)[0]);
            const reach = (places[last] - places[0]) / last;
            const nearest = places.reduce((best, place, i) => (Math.abs(place - x) < Math.abs(places[best] - x) ? i : best), 0);
            isOver = Math.abs(places[nearest] - x) < reach && y > toPixels(SHAPE.VISITS, 0, heightOf(180), 0)[1] && y < toPixels(SHAPE.VISITS, 0, heightOf(50), 0)[1];
            if (isOver) {
                chosenVisit = nearest;
                nextVisit = time + 5;
            }
        }
        if (!still && time > nextVisit) {
            chosenVisit = chosenVisit === last ? 0 : chosenVisit + 1;
            nextVisit = time + (chosenVisit === last ? 5 : 0.85);
        }
        const shown = shared.uVisit.value;
        shared.uVisit.value = still ? chosenVisit : shown + (chosenVisit - shown) * (1 - Math.exp(-seconds * 11));
        onVisit?.(chosenVisit);
    };

    // the html note over the capsule, and an arrow from the height of the visit before to this one
    const moveVisitNote = (visibility) => {
        const shown = shared.uVisit.value;
        const from = Math.floor(shown);
        const part = shown - from;
        const topOf = (i, z) => toPixels(SHAPE.VISITS, placeOf(i), heightOf(READINGS[Math.min(i, READINGS.length - 1)].high), z);
        const [x1, y1] = topOf(from, 0.32);
        const [x2, y2] = topOf(from + 1, 0.32);
        const x = x1 + (part && x2 - x1) * part;
        const y = y1 + (part && y2 - y1) * part;
        const [beforeX, beforeY] = topOf(Math.max(0, chosenVisit - 1), 0.32);
        const edge = visits.note.offsetWidth / 2 + 12;
        visits.note.style.transform = `translate(${Math.min(size.width - edge, x).toFixed(1)}px, ${(Math.min(y, beforeY) - 16).toFixed(1)}px) translate(-50%, -100%)`;
        visits.note.style.opacity = visibility;
        const isSettled = Math.abs(shown - chosenVisit) < 0.05 && chosenVisit > 0;
        const down = y > beforeY ? 1 : -1;
        visits.change.style.opacity = isSettled ? visibility : 0;
        visits.change.setAttribute('d', `M${beforeX.toFixed(1)} ${beforeY.toFixed(1)}H${x.toFixed(1)}V${y.toFixed(1)}m-5 ${-6 * down}l5 ${6 * down}l5 ${-6 * down}`);
        visits.months.forEach((element, i) => {
            const [left, top] = toPixels(SHAPE.VISITS, placeOf(i), heightOf(56), 0);
            element.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translateX(-50%)`;
            element.style.opacity = visibility * (i === chosenVisit ? 1 : 0.7);
        });
        const [left, top] = toPixels(SHAPE.VISITS, placeOf(0) - 0.3, heightOf(NORMAL.low), -0.4);
        visits.normal.style.transform = `translate(${left.toFixed(1)}px, ${(top + 5).toFixed(1)}px)`;
        visits.normal.style.opacity = visibility;
    };

    // the html page is exactly as big as the canvas the letters were drawn on
    const moveRecord = (paper, visibility) => {
        const half = (PAPER.w * 1.12) / 2;
        const top = half * (RECORD.h / RECORD.w);
        position.set(-half, top, 0).applyMatrix4(poses[SHAPE.RECORD]).project(camera);
        const x = (position.x * 0.5 + 0.5) * size.width;
        const y = (0.5 - position.y * 0.5) * size.height;
        position.set(half, top, 0).applyMatrix4(poses[SHAPE.RECORD]).project(camera);
        const width = (position.x * 0.5 + 0.5) * size.width - x;
        const transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(width / RECORD.w).toFixed(4)})`;
        record.style.transform = transform;
        record.style.opacity = visibility;
        record.style.setProperty('--lean-x', (eased.x * visibility).toFixed(3));
        record.style.setProperty('--lean-y', (eased.y * visibility).toFixed(3));
        record.dataset.shown = visibility > 0.5;
        recordPaper.style.transform = transform;
        recordPaper.style.opacity = visibility === 1 ? 0 : paper;
        canvas.style.opacity = 1 - visibility;
    };

    // where on the paper is the pointer? the sheet isn't flat, so guess its height, look, and guess again
    const findOnPaper = () => {
        const toPaper = inverse.copy(poses[SHAPE.PAPER]).invert();
        const from = position.copy(camera.position).applyMatrix4(toPaper);
        const to = scale.set(pointer.x, pointer.y, 0.5).unproject(camera).applyMatrix4(toPaper);
        const direction = to.sub(from);
        let x = 0;
        let y = 0;
        for (let i = 0; i < 3; i++) {
            const height = 0.16 * Math.sin(y * 1.5 + 0.7) + 0.085 * Math.abs(y + 0.06);
            const t = (height - from.z) / direction.z;
            x = from.x + direction.x * t;
            y = from.y + direction.y * t;
        }
        return { x, y };
    };

    const readLine = (i, x, until) => {
        if (shared.uLines.value[i].x < 0.02) shared.uLines.value[i].y = x;
        readUntil[i] = Math.max(readUntil[i], until);
    };

    // the line you point at is print, and it goes back right after you leave it. a small pause is
    // needed, otherwise it flickers at the edge of a line. a tapped line stays longer, a finger can't hover.
    // until someone points at the paper it reads itself, line by line, so everyone sees that it can
    const updateLines = (seconds, time, now) => {
        const isAtTop = now < 0.03;
        let i = -1;
        if (isAtTop && hasPointer) {
            const { x, y } = findOnPaper();
            i = LINES.findIndex(line => Math.abs(line.y + 0.02 - y) < 0.105 && x > line.x - 0.1 && x < line.end + 0.05);
            const isOnPaper = Math.abs(x) < PAPER.w / 2 && Math.abs(y) < PAPER.h / 2;
            if (isOnPaper && nextDemo !== Infinity) {
                readUntil.fill(0);
                nextDemo = Infinity;
            }
            if (i >= 0 && !still) {
                if (isTap) readUntil.fill(0); // the line tapped before
                readLine(i, x, time + (isTap ? 4 : 0.25));
                if (isTap) hasPointer = false;
            }
        }
        // animations off: no flying ink, the line just changes
        if (still) {
            shared.uLines.value.forEach((line, k) => { line.x = k === i ? 1 : 0; });
            return;
        }
        if (isAtTop && time > nextDemo) {
            readLine(demoLine, LINES[demoLine].x, time + 1.8);
            demoLine = (demoLine + 1) % LINES.length;
            nextDemo = time + (demoLine === 0 ? 5 : 0.6);
        }
        shared.uLines.value.forEach((line, k) => {
            const goal = isAtTop && time < readUntil[k] ? 1 : 0;
            const step = seconds / (goal ? 0.8 : isAtTop ? 0.6 : 0.3);
            line.x = goal ? Math.min(1, line.x + step) : Math.max(0, line.x - step);
        });
    };

    const update = (seconds) => {
        if (!still) shared.uTime.value += seconds;
        const time = shared.uTime.value;

        // follow the scroll a little late, a mouse wheel moves in steps and this makes it smooth
        const target = Math.min(LAST_STEP, Math.max(0, progress.current));
        shownProgress = still ? Math.round(target) : shownProgress + (target - shownProgress) * (1 - Math.exp(-seconds * 9));
        const now = shownProgress;
        const from = Math.min(Math.floor(now), LAST_STEP - 1);

        const follow = still ? 0 : 1 - Math.exp(-seconds * 5);
        eased.x += (pointer.x - eased.x) * follow;
        eased.y += (pointer.y - eased.y) * follow;
        const speed = Math.hypot(pointer.x - eased.lastX, pointer.y - eased.lastY) / Math.max(seconds, 0.004);
        eased.lastX = pointer.x;
        eased.lastY = pointer.y;
        const stir = still ? 0 : Math.min(1, speed * 0.6);
        eased.stir += (stir - eased.stir) * (1 - Math.exp(-seconds * (stir > eased.stir ? 14 : 2.2)));

        shared.uPointer.value.set(eased.x, eased.y);
        if (!still) heartbeat(((time * PULSE) / 60) % 1, shared.uBeat.value);
        shared.uScan.value = clamp01(now / 0.78);

        setPose(SHAPE.PAPER, 0, 0.06, 0, -0.27 - eased.y * 0.08, 0.27 + eased.x * 0.12, 0.07, 1.24);
        setPose(SHAPE.HEART, -0.02, -0.2, 0, 0.04 - eased.y * 0.12, -0.08 + eased.x * 0.34 + Math.sin(time * 0.35) * 0.07, 0, 0.98);
        setPose(SHAPE.VISITS, shift ? 0.06 : 0, shift ? -0.98 : -0.86, 0, 0.1 - eased.y * 0.05, -0.3 + eased.x * 0.1, 0, shift ? 1 : 0.8);
        setPose(SHAPE.RECORD, shift ? -0.12 : 0, 0, 0, 0, 0, 0, shift ? 1.27 : 1.4);

        poses[SHAPE.PRINT].copy(poses[SHAPE.PAPER]);
        updateLines(seconds, time, now);
        updateVisit(seconds, time, now);

        const ink = parts.ink.material.uniforms;
        ink.uMouse.value.copy(pointer);
        ink.uStir.value = eased.stir * smooth(0.1, 0.5, now); // not on the paper, you want to read that
        ink.uFrom.value = from;
        ink.uTo.value = from + 1;
        ink.uMix.value = now - from;

        // how much of the solid shape has arrived, and how much has left again
        const arrived = (shape) => clamp01((now - shape + 0.58) / 0.55);
        const left = (shape) => clamp01((now - shape - 0.02) / 0.55);

        place(parts.paper, SHAPE.PAPER, now < 0.999);
        place(parts.beam, SHAPE.PAPER, now > 0.02 && now < 0.8);
        place(parts.heart, SHAPE.HEART, arrived(SHAPE.HEART) > 0 && left(SHAPE.HEART) < 1);
        place(parts.capsules, SHAPE.VISITS, arrived(SHAPE.VISITS) > 0 && left(SHAPE.VISITS) < 1);
        place(parts.band, SHAPE.VISITS, parts.capsules.visible);
        parts.beam.material.uniforms.uAlpha.value = smooth(0.02, 0.1, now) * (1 - smooth(0.68, 0.76, now));
        parts.heart.material.uniforms.uShow.value = arrived(SHAPE.HEART);
        parts.heart.material.uniforms.uHide.value = left(SHAPE.HEART);
        parts.capsules.material.uniforms.uShow.value = arrived(SHAPE.VISITS);
        parts.capsules.material.uniforms.uHide.value = left(SHAPE.VISITS);
        parts.band.material.uniforms.uAlpha.value = 0.09 * smooth(0.6, 1, arrived(SHAPE.VISITS)) * (1 - smooth(0, 0.4, left(SHAPE.VISITS)));
        parts.shadow.material.uniforms.uAlpha.value = 0.2 * (1 - smooth(0.2, 0.8, left(SHAPE.VISITS)));
        parts.shadow.matrix.compose(position.set(0.05, -1.7, -0.3), quaternion.setFromEuler(euler.set(-1.32, 0, 0)), scale.set(1 + 0.45 * arrived(SHAPE.VISITS), 1, 1));
        parts.shadow.matrixWorldNeedsUpdate = true;

        movePins(smooth(0.86, 1, now) * (1 - smooth(1.02, 1.12, now)));
        moveVisitNote(smooth(1.88, 1.98, now) * (1 - smooth(2.02, 2.1, now)));
        moveRecord(smooth(2.5, 2.85, now), smooth(2.95, 2.995, now));
    };

    // if the device can't keep up, draw with fewer pixels
    let slowFrames = 0;
    const checkSpeed = (ms) => {
        slowFrames = ms > 22 ? slowFrames + (ms > 60 ? 3 : 1) : Math.max(0, slowFrames - 2);
        if (slowFrames > 45 && maxPixelRatio > 1) {
            maxPixelRatio = Math.max(1, Math.min(maxPixelRatio, window.devicePixelRatio || 1) - 0.25);
            slowFrames = 0;
            resize();
        }
    };

    const drawFrame = (now) => {
        frameId = 0;
        if (isGone || !isActive) return;
        const ms = lastTime ? now - lastTime : 16;
        lastTime = now;
        if (parts) {
            update(Math.min(ms / 1000, 0.05));
            renderer.render(scene, camera);
            if (!still) checkSpeed(ms);
        }
        if (!still) draw(); // not requestAnimationFrame, resize() can already have planned the next one
    };
    const draw = () => {
        if (!frameId && !isGone && isActive) frameId = requestAnimationFrame(drawFrame);
    };

    const handlePointer = (e) => {
        // a finger that scrolls shouldn't turn the heart, but a tap on the paper may read a line
        if (e.pointerType === 'touch' && e.type !== 'pointerdown') return;
        const rect = box.getBoundingClientRect();
        pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2);
        hasPointer = true;
        isTap = e.pointerType === 'touch';
        if (still) draw();
    };
    // the mouse left the window, there is no pointermove for that
    const handleLeave = () => {
        if (isTap) return;
        hasPointer = false;
        if (still) draw();
    };
    const handleLost = (e) => {
        e.preventDefault();
        onLost?.();
    };
    const handleRestored = () => {
        onReady?.();
        draw();
    };
    canvas.addEventListener('webglcontextlost', handleLost);
    canvas.addEventListener('webglcontextrestored', handleRestored);
    if (still) window.addEventListener('scroll', draw, { passive: true });
    window.addEventListener('pointermove', handlePointer, { passive: true });
    window.addEventListener('pointerdown', handlePointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', handleLeave);
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(box);

    // building the shapes takes about a second, so it runs in a worker and the page stays responsive
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onerror = () => onLost?.();
    // the text on the paper is drawn with our own fonts, so they have to be there first
    Promise.all(['600 20px "Familjen Grotesk"', '400 20px "IBM Plex Sans"', '500 20px "IBM Plex Sans"'].map(font => document.fonts.load(font))).catch(() => {}).then(() => {
        if (isGone) return;
        const print = readPrint(drawPrint(900));
        const page = readRecord();
        worker.onmessage = (e) => {
            worker.terminate();
            if (!isGone) buildScene(e.data, drawPrint(lite ? 1024 : 2048));
        };
        worker.postMessage({ ...(lite ? LITE : FULL), print, page }, [print.pixels.buffer, page.buffer]);
    });

    return {
        // stop drawing when nobody can see it
        setActive(value) {
            if (value === isActive) return;
            isActive = value;
            lastTime = 0;
            if (value) draw();
            else {
                cancelAnimationFrame(frameId);
                frameId = 0;
            }
        },
        dispose() {
            isGone = true;
            cancelAnimationFrame(frameId);
            worker.terminate();
            resizeObserver.disconnect();
            window.removeEventListener('pointermove', handlePointer);
            window.removeEventListener('pointerdown', handlePointer);
            document.documentElement.removeEventListener('pointerleave', handleLeave);
            window.removeEventListener('scroll', draw);
            canvas.removeEventListener('webglcontextlost', handleLost);
            canvas.removeEventListener('webglcontextrestored', handleRestored);
            cleanup.forEach(thing => thing.dispose());
            renderer.dispose();
            renderer.forceContextLoss(); // browsers only allow about 16 of these at the same time
            canvas.remove();
        },
    };
}
