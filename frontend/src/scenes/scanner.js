// the scene on the "add a record" page. first a few things you can add float around. the file you
// choose comes in as a real page, and while the AI reads it a light goes over it and lifts the ink off
import {
    BufferGeometry, CanvasTexture, CapsuleGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Mesh,
    Object3D, PlaneGeometry, Points, SRGBColorSpace, ShaderMaterial, Vector2,
} from 'three';
import { drawFile, drawSamples, getLoudness } from './pages';
import { glossy } from './shapes';
import { createStage } from './stage';

const SCAN_SECONDS = 3.4;
const MAX_GRAINS = 5000;
const FILE_WIDTH = 3.5;
const FILE_HEIGHT = 4.5;
const BLUE = new Color('#0B62C4');
const YELLOW = new Color('#FFD93B');

const BEND = /* glsl */ `
uniform float uTime;
uniform float uBend;
uniform vec2 uSize;
float bend(vec2 p) {
  vec2 corner = p - vec2(uSize.x, -uSize.y) * 0.5;
  float lift = max(0.0, 1.0 - length(corner) / (uSize.y * 0.45));
  return uBend * (0.13 * sin(p.y * 1.4 + 0.6 + uTime * 0.7) + 0.04 * sin(p.x * 2.2 + uTime * 0.9) + lift * lift * 0.25);
}
`;
const pageVertex = /* glsl */ `
varying vec2 vUv2;
varying vec3 vN;
varying vec3 vWorld;
${BEND}
void main() {
  vUv2 = uv;
  vec3 p = position;
  p.z += bend(p.xy);
  float e = 0.02;
  vec3 n = normalize(vec3(p.z - bend(position.xy + vec2(e, 0.0)), p.z - bend(position.xy + vec2(0.0, e)), e));
  vN = normalize(mat3(modelMatrix) * n);
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;
const pageFragment = /* glsl */ `
uniform sampler2D uMap;
uniform float uScan;   // 0 = top, 1 = bottom, below 0 = no light
uniform vec3 uMarker;
varying vec2 vUv2;
varying vec3 vN;
varying vec3 vWorld;
void main() {
  vec3 n = normalize(vN);
  bool isBack = dot(n, normalize(cameraPosition - vWorld)) < 0.0;
  if (isBack) n = -n;
  float light = smoothstep(0.35, 0.95, dot(n, normalize(vec3(-0.45, 0.7, 0.85))) * 0.5 + 0.5);
  vec3 color = (isBack ? vec3(0.9) : texture2D(uMap, vUv2).rgb) * mix(0.8, 1.0, light);
  if (uScan >= 0.0) {
    float d = (1.0 - vUv2.y) - uScan;
    float glow = exp(-abs(d) * (d > 0.0 ? 26.0 : 9.0));
    color = mix(color, color * uMarker, glow * 0.9);
    color = mix(color, vec3(1.0, 0.97, 0.8), smoothstep(0.006, 0.0, abs(d)) * 0.9);
  }
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;
// soft shadow right behind a page, so white paper on white paper still has an edge
const shadowVertex = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const shadowFragment = /* glsl */ `
uniform vec2 uSize;
varying vec2 vP;
void main() {
  vec2 d = abs(vP) - uSize * 0.5 + 0.25;
  float outside = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.25;
  float fade = 1.0 - smoothstep(-0.35, 0.42, outside);
  gl_FragColor = vec4(0.03, 0.08, 0.13, fade * fade * 0.4);
}
`;
// ink that comes off the page when the light passes
const grainVertex = /* glsl */ `
attribute float seed;
uniform float uScan;
uniform float uPixel;
varying float vAlpha;
${BEND}
void main() {
  float passed = uScan - (0.5 - position.y / uSize.y);
  float life = clamp(passed * (1.5 + seed), 0.0, 1.0);
  float go = life * life * (3.0 - 2.0 * life);
  vec3 p = position;
  p.z += bend(p.xy) + 0.02;
  p += vec3(go * (0.5 + seed * 1.5) + sin(go * 5.0 + seed * 20.0) * 0.12, go * (0.35 + seed * 0.6), sin(go * 3.14) * (0.5 + seed * 0.9));
  vAlpha = passed <= 0.0 ? 0.0 : (1.0 - life) * smoothstep(0.0, 0.08, life);
  vec4 view = viewMatrix * modelMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = uPixel * (0.6 + seed * 0.8) / -view.z;
}
`;
const grainFragment = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5 || vAlpha < 0.02) discard;
  gl_FragColor = vec4(uColor, vAlpha);
  #include <colorspace_fragment>
}
`;

// where the ink is: the dark spots of the page
const findInk = (canvas, width, height) => {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const step = Math.max(2, Math.round(canvas.width / 260));
    const spots = [];
    for (let y = 0; y < canvas.height; y += step) {
        for (let x = 0; x < canvas.width; x += step) {
            const i = (y * canvas.width + x) * 4;
            if (data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1 < 125) spots.push([(x / canvas.width - 0.5) * width, (0.5 - y / canvas.height) * height]);
        }
    }
    // take some from everywhere, not only from the top
    const every = Math.max(1, spots.length / MAX_GRAINS);
    return Array.from({ length: Math.min(MAX_GRAINS, spots.length) }, (_, i) => spots[Math.floor(i * every)]);
};

// place of every sample: position, turn around x, y, z
const SAMPLES = [
    { at: [-0.75, 0.15, 0.7], turn: [-0.12, 0.3, 0.07], height: 3 },
    { at: [1.45, 0.75, -0.7], turn: [-0.05, -0.32, -0.09], height: 2.6 },
    { at: [-2.1, 1, -1.3], turn: [0, 0.42, 0.12], height: 2.3 },
    { at: [1.35, -1.35, 1], turn: [-0.1, -0.3, 0.03], height: 1.2 },
];
const WAVE = 3;

export function createScanner(box, { still }) {
    const stage = createStage(box, { fitWidth: 6.7, fitHeight: 5.3, cameraHeight: 0.7, still, onFrame: (...args) => frame(...args) });
    const { scene } = stage;
    const shared = { uTime: { value: 0 } };
    let samples = [];
    let sampleHeights = [];
    let current = null; // the chosen file
    let leaving = [];
    let isReading = false;
    let isDragging = false;
    let isRecording = false;
    let pointedAt = null;
    let scan = 0;
    let isGone = false;
    let hasFile = false;
    let request = 0;

    const makePage = (canvas, height, maxWidth = Infinity) => {
        const width = Math.min(maxWidth, (canvas.width / canvas.height) * height);
        const realHeight = (canvas.height / canvas.width) * width;
        const map = new CanvasTexture(canvas);
        map.colorSpace = SRGBColorSpace;
        map.anisotropy = 8;
        const size = new Vector2(width, realHeight);
        const uniforms = { ...shared, uMap: { value: map }, uSize: { value: size }, uBend: { value: 1 }, uScan: { value: -1 }, uMarker: { value: new Color('#FFD93B') } };
        const page = new Mesh(new PlaneGeometry(width, realHeight, 24, 32), new ShaderMaterial({ vertexShader: pageVertex, fragmentShader: pageFragment, uniforms, side: DoubleSide }));
        const shadow = new Mesh(new PlaneGeometry(width + 1, realHeight + 1), new ShaderMaterial({
            vertexShader: shadowVertex, fragmentShader: shadowFragment, uniforms: { uSize: uniforms.uSize }, transparent: true, depthWrite: false,
        }));
        shadow.position.set(0.06, -0.16, -0.22);
        const group = new Group();
        group.add(shadow, page);
        group.userData = { page, map, uniforms, width, height: realHeight };
        return group;
    };

    // a sound wave made of rounded bars
    const makeWave = (heights, width, height) => {
        const gap = width / heights.length;
        const bars = new InstancedMesh(new CapsuleGeometry(gap * 0.3, 1, 6, 12), glossy('#FFFFFF'), heights.length);
        heights.forEach((_, i) => bars.setColorAt(i, BLUE));
        const group = new Group();
        group.add(bars);
        group.userData = { bars, count: heights.length, gap, height };
        setHeights(group, heights);
        return group;
    };
    const helper = new Object3D();
    const setHeights = (group, heights) => {
        const { bars, gap, height } = group.userData;
        heights.forEach((h, i) => {
            helper.position.set((i - (heights.length - 1) / 2) * gap, 0, 0);
            helper.scale.set(1, h * height, 1);
            helper.updateMatrix();
            bars.setMatrixAt(i, helper.matrix);
        });
        bars.instanceMatrix.needsUpdate = true;
        group.userData.heights = heights;
    };

    const addGrains = (group, canvas) => {
        const spots = findInk(canvas, group.userData.width, group.userData.height);
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new Float32BufferAttribute(spots.flatMap(([x, y]) => [x, y, 0]), 3));
        geometry.setAttribute('seed', new Float32BufferAttribute(spots.map(() => Math.random()), 1));
        const { uSize, uBend } = group.userData.uniforms;
        const material = new ShaderMaterial({
            vertexShader: grainVertex, fragmentShader: grainFragment, transparent: true, depthWrite: false,
            uniforms: { ...shared, uSize, uBend, uScan: { value: -1 }, uPixel: { value: 1 }, uColor: { value: new Color('#0B62C4') } },
        });
        const grains = new Points(geometry, material);
        grains.frustumCulled = false;
        group.add(grains);
        group.userData.grains = grains;
    };

    const remove = (group) => {
        group.traverse(thing => {
            thing.geometry?.dispose();
            thing.material?.dispose();
            if (thing.isInstancedMesh) thing.dispose();
        });
        group.userData.map?.dispose();
        scene.remove(group);
    };

    // things move to their place like on a spring, whatever the place is right now
    const moveTo = (group, [x, y, z], [rx, ry, rz], seconds, speed = 4.5) => {
        const k = still ? 1 : 1 - Math.exp(-seconds * speed);
        group.position.x += (x - group.position.x) * k;
        group.position.y += (y - group.position.y) * k;
        group.position.z += (z - group.position.z) * k;
        group.rotation.x += (rx - group.rotation.x) * k;
        group.rotation.y += (ry - group.rotation.y) * k;
        group.rotation.z += (rz - group.rotation.z) * k;
    };

    const frame = (time, seconds) => {
        shared.uTime.value = time;
        samples.forEach((group, i) => {
            const { at, turn } = SAMPLES[i];
            const bob = still ? 0 : Math.sin(time * 0.8 + i * 1.7) * 0.07;
            const isPointedAt = pointedAt === i;
            if (hasFile || (isRecording && i !== WAVE)) {
                // out of the way for the real file, or for the wave while recording
                moveTo(group, [at[0] * 2.6 + Math.sign(at[0]) * 7, at[1] + 3, at[2] - 2], [0.4, turn[1] * 2, turn[2] * 5], seconds, 3);
                group.visible = !still && Math.abs(group.position.x) < 6.5;
                return;
            }
            group.visible = true;
            if (isRecording) {
                moveTo(group, [0, 0.1, 1.6], [-0.05, 0.12, 0], seconds);
                group.scale.setScalar(group.scale.x + (1.7 - group.scale.x) * (still ? 1 : 1 - Math.exp(-seconds * 5)));
                return;
            }
            group.scale.setScalar(1);
            const aside = isDragging ? Math.sign(at[0]) * (i === 0 ? 1.7 : 1.15) : 0; // room in the middle for the new one
            const dim = pointedAt !== null && !isPointedAt ? -0.7 : 0;
            moveTo(group, [at[0] + aside, at[1] + bob + (isPointedAt ? 0.12 : 0), at[2] + (isPointedAt ? 0.9 : dim) - (isDragging ? 2.5 : 0)], isPointedAt ? [-0.05, turn[1] * 0.3, 0] : turn, seconds);
        });

        leaving = leaving.filter(group => {
            moveTo(group, [0.5, 6.5, -1], [0.6, 0.3, 0.4], seconds, 3.5);
            if (group.position.y < 5 && !still) return true;
            remove(group);
            return false;
        });

        if (!current) return;
        scan = isReading ? (scan + seconds / SCAN_SECONDS) % 1 : 0;
        const light = isReading && !still ? scan * 1.55 - 0.05 : -1; // a bit further than the page, so the ink has time to fly
        const bob = still ? 0 : Math.sin(time * 0.9) * 0.05;
        moveTo(current, [0, 0.1 + bob, 0.3], isReading ? [-0.06, 0.16 + stage.lean.x * 0.1, 0.01] : [-0.1, 0.24 + stage.lean.x * 0.16, 0.035], seconds, 4);
        const { uniforms, grains, bars, count } = current.userData;
        if (uniforms) {
            uniforms.uScan.value = light;
            uniforms.uBend.value += ((isReading ? 0.45 : 1) - uniforms.uBend.value) * (1 - Math.exp(-seconds * 4));
        }
        if (grains) {
            grains.visible = light >= 0;
            grains.material.uniforms.uScan.value = light;
            grains.material.uniforms.uPixel.value = stage.size.height * Math.min(window.devicePixelRatio || 1, 2) * 0.075;
        }
        if (bars) {
            // the bars that were already listened to turn yellow
            for (let i = 0; i < count; i++) bars.setColorAt(i, isReading && !still && i / count < scan * 1.1 ? YELLOW : BLUE);
            bars.instanceColor.needsUpdate = true;
        }
    };

    Promise.all(['600 20px "Familjen Grotesk"', '400 20px "IBM Plex Sans"', '500 20px "IBM Plex Sans"', '600 20px "IBM Plex Sans"'].map(font => document.fonts.load(font)))
        .catch(() => {})
        .then(() => getLoudness(null))
        .then(heights => {
            if (isGone) return;
            sampleHeights = heights;
            samples = [...drawSamples().map((canvas, i) => makePage(canvas, SAMPLES[i].height)), makeWave(heights, 2.5, 0.95)];
            samples.forEach((group, i) => {
                group.position.set(SAMPLES[i].at[0] * 1.5, SAMPLES[i].at[1] - 4 - i, SAMPLES[i].at[2]);
                group.rotation.set(-0.8, 0, SAMPLES[i].turn[2] * 4);
                scene.add(group);
            });
            stage.draw();
        });

    return {
        async setFile(file, kind) {
            const number = ++request;
            hasFile = Boolean(file);
            if (current) leaving.push(current);
            current = null;
            if (!file) return stage.draw();
            let group;
            if (kind === 'audio') group = makeWave(await getLoudness(file), 5, 2);
            else {
                const canvas = await drawFile(file, kind);
                group = makePage(canvas, FILE_HEIGHT, FILE_WIDTH);
                addGrains(group, canvas);
            }
            // another file was chosen in the meantime, or the page was closed
            if (isGone || number !== request) return remove(group);
            group.position.set(0.4, 6, 0.5);
            group.rotation.set(-1, 0.5, -0.3);
            current = group;
            scene.add(group);
            stage.draw();
        },
        setReading(value) {
            isReading = value;
            scan = 0;
            stage.draw();
        },
        setDragging(value) {
            isDragging = value;
            stage.draw();
        },
        setRecording(value) {
            isRecording = value;
            const wave = samples[WAVE];
            if (wave) setHeights(wave, value ? wave.userData.heights.map(() => 0.06) : sampleHeights);
            stage.draw();
        },
        // the newest sound comes in on the right and pushes the others to the left
        addLoudness(value) {
            const wave = samples[WAVE];
            if (!isRecording || !wave) return;
            setHeights(wave, [...wave.userData.heights.slice(1), 0.06 + value * 0.94]);
            stage.draw();
        },
        pointAt(number) {
            pointedAt = number;
            stage.draw();
        },
        dispose() {
            isGone = true;
            [...samples, ...leaving, current].filter(Boolean).forEach(remove);
            stage.dispose();
        },
    };
}
