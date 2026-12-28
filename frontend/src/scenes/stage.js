// what the smaller 3d scenes share: renderer, light, camera, and a loop that only runs while you can see it
import {
    DirectionalLight, Mesh, NeutralToneMapping, PCFShadowMap, PMREMGenerator, PerspectiveCamera, PlaneGeometry, Scene,
    ShadowMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// throws on computers without a real graphics card, the page then shows something simpler
export const createRenderer = () => {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:100%;height:100%';
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
    const gl = renderer.getContext();
    const gpuInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (gpuInfo && /swiftshader|llvmpipe|basic render/i.test(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL))) {
        renderer.dispose();
        renderer.forceContextLoss();
        throw new Error('no graphics card');
    }
    return renderer;
};

/*
 * fitWidth, fitHeight: this much of the scene is always visible, whatever the shape of the box
 * floor: height of the shadow under everything, leave it out for no shadow
 * still: no movement, for people who turned animations off
 * hasLight: false for scenes with their own shaders, they don't need the room and the sun
 * onFrame(time, seconds): called before every picture
 */
export function createStage(box, { fitWidth, fitHeight, floor, cameraHeight = 1, still = false, hasLight = true, onFrame }) {
    const renderer = createRenderer();
    const canvas = renderer.domElement;
    box.appendChild(canvas);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.toneMapping = NeutralToneMapping; // without it everything white turns into one flat spot
    renderer.toneMappingExposure = 0.82;

    const scene = new Scene();
    const camera = new PerspectiveCamera(26, 1, 0.1, 100);
    let environment = null;
    if (hasLight) {
        const pmrem = new PMREMGenerator(renderer);
        const room = new RoomEnvironment();
        environment = pmrem.fromScene(room, 0.04);
        room.dispose();
        pmrem.dispose();
        scene.environment = environment.texture;
        scene.environmentIntensity = 0.62;

        const sun = new DirectionalLight('#ffffff', 1.5);
        sun.position.set(-4, 9, 6);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.radius = 7;
        Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 });
        scene.add(sun);
    }

    if (floor !== undefined) {
        const ground = new Mesh(new PlaneGeometry(40, 20), new ShadowMaterial({ color: '#0F1E2B', opacity: 0.16 }));
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = floor;
        ground.receiveShadow = true;
        scene.add(ground);
    }

    const pointer = new Vector2(9, 9); // far away until the mouse is over the picture
    const lean = new Vector2();
    const helper = new Vector3();
    const size = { width: 1, height: 1 };
    let distance = 10;
    let frameId = 0;
    let isVisible = false;
    let isPaused = false;
    let lastTime = 0;
    let time = 0;

    const drawFrame = (now) => {
        frameId = 0;
        const seconds = Math.min((now - (lastTime || now)) / 1000, 0.05);
        lastTime = now;
        time += seconds;
        const isOver = Math.abs(pointer.x) <= 1 && Math.abs(pointer.y) <= 1;
        lean.x += ((isOver ? pointer.x : 0) - lean.x) * Math.min(1, seconds * 4);
        lean.y += ((isOver ? pointer.y : 0) - lean.y) * Math.min(1, seconds * 4);
        camera.position.set(lean.x * 0.9, cameraHeight + lean.y * 0.5, distance);
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
        onFrame(time, seconds);
        renderer.render(scene, camera);
        if (!still) draw();
    };
    const draw = () => {
        if (!frameId && isVisible && !isPaused) frameId = requestAnimationFrame(drawFrame);
    };

    const resizeObserver = new ResizeObserver(() => {
        size.width = box.clientWidth || 1;
        size.height = box.clientHeight || 1;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(size.width, size.height, false);
        camera.aspect = size.width / size.height;
        const half = Math.tan((camera.fov * Math.PI) / 360);
        distance = Math.max(fitHeight / 2 / half, fitWidth / 2 / half / camera.aspect);
        camera.updateProjectionMatrix();
        draw();
    });
    resizeObserver.observe(box);

    const visibility = new IntersectionObserver((entries) => {
        // after a quick jump there can be two at once (hidden, then visible), only the newest counts
        isVisible = entries.at(-1).isIntersecting;
        lastTime = 0;
        draw();
    }, { rootMargin: '80px' });
    visibility.observe(box);

    const handlePointer = (e) => {
        const rect = box.getBoundingClientRect();
        pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2);
    };
    if (!still) window.addEventListener('pointermove', handlePointer, { passive: true });

    return {
        scene,
        camera,
        pointer,
        lean, // the pointer, but slower. 0,0 when the mouse is somewhere else
        size,
        draw,
        // something is on top of the picture, so don't waste the battery
        setPaused(value) {
            isPaused = value;
            lastTime = 0;
            draw();
        },
        // where a point of the scene is on the page, for html labels
        toPixels(x, y, z) {
            helper.set(x, y, z).project(camera);
            return [(helper.x * 0.5 + 0.5) * size.width, (0.5 - helper.y * 0.5) * size.height];
        },
        dispose() {
            isVisible = false;
            cancelAnimationFrame(frameId);
            resizeObserver.disconnect();
            visibility.disconnect();
            window.removeEventListener('pointermove', handlePointer);
            // three doesn't free gpu memory by itself
            scene.traverse(thing => {
                thing.geometry?.dispose();
                thing.material?.bumpMap?.dispose();
                thing.material?.map?.dispose();
                thing.material?.dispose();
                if (thing.isInstancedMesh) thing.dispose();
            });
            environment?.dispose();
            renderer.dispose();
            renderer.forceContextLoss();
            canvas.remove();
        },
    };
}
