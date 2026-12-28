// tablets and capsules, turned like on a lathe
import { BoxGeometry, CapsuleGeometry, Group, LatheGeometry, Mesh, MeshPhysicalMaterial, Vector2 } from 'three';

export const glossy = (color, options) => new MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.18, ...options });

const withShadow = (mesh) => {
    mesh.castShadow = true;
    return mesh;
};

// round tablet that lies flat, a bit thicker in the middle
export const tabletGeometry = (radius, thickness, sides = 48) => {
    const half = thickness / 2;
    const edge = half * 0.55;
    const points = [new Vector2(0.0001, -half)];
    for (let i = 0; i <= 8; i++) {
        const angle = -Math.PI / 2 + (i / 8) * Math.PI;
        points.push(new Vector2(radius - edge + Math.cos(angle) * edge, Math.sin(angle) * edge * 1.15));
    }
    points.push(new Vector2(0.0001, half));
    return new LatheGeometry(points, sides);
};

// facing the viewer, with a line in the middle to break it
export const makeTablet = (color, radius = 0.62) => {
    const group = new Group();
    const material = glossy(color);
    const body = withShadow(new Mesh(tabletGeometry(radius, 0.34), material));
    body.rotation.x = Math.PI / 2;
    const groove = new Mesh(new BoxGeometry(radius * 1.35, 0.035, 0.02), new MeshPhysicalMaterial({ color: '#8FA0AD', roughness: 0.9 }));
    groove.position.z = 0.158;
    group.add(body, groove);
    group.userData.material = material;
    return group;
};

// half a capsule along the x axis. it has an inside too, because we open it
const halfCapsule = (radius, length, color) => {
    const wall = 0.045;
    const points = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
        const angle = (i / steps) * (Math.PI / 2);
        points.push(new Vector2(Math.max(0.0001, Math.sin(angle) * radius), -Math.cos(angle) * radius));
    }
    points.push(new Vector2(radius, length), new Vector2(radius - wall, length));
    for (let i = steps; i >= 0; i--) {
        const angle = (i / steps) * (Math.PI / 2);
        points.push(new Vector2(Math.max(0.0001, Math.sin(angle) * (radius - wall)), -Math.cos(angle) * (radius - wall)));
    }
    return withShadow(new Mesh(new LatheGeometry(points, 48), glossy(color, { side: 2 })));
};

export const makeCapsule = (leftColor, rightColor, radius = 0.5, length = 0.75) => {
    const group = new Group();
    const left = halfCapsule(radius, length, leftColor);
    const right = halfCapsule(radius * 0.955, length + 0.12, rightColor);
    left.rotation.z = -Math.PI / 2;
    right.rotation.z = Math.PI / 2;
    left.position.x = -length + 0.12;
    right.position.x = length;
    group.add(left, right);
    group.userData = { left, right, leftX: left.position.x, rightX: right.position.x };
    return group;
};

const makeCaplet = (color) => {
    const group = new Group();
    const material = glossy(color);
    const body = withShadow(new Mesh(new CapsuleGeometry(0.32, 0.72, 12, 32), material));
    body.rotation.z = Math.PI / 2 - 0.35;
    body.scale.z = 0.62;
    group.add(body);
    group.userData.material = material;
    return group;
};

// for syrups and creams. profile: [radius, height] from the bottom to the top
const makeContainer = (profile, lidProfile, color) => {
    const group = new Group();
    const turn = (points, material) => withShadow(new Mesh(new LatheGeometry(points.map(p => new Vector2(...p)), 40), material));
    const material = glossy(color);
    group.add(turn(profile, material), turn(lidProfile, glossy('#0F1E2B', { roughness: 0.5 })));
    group.userData.material = material;
    return group;
};
const makeBottle = () => makeContainer(
    [[0.001, -0.62], [0.36, -0.62], [0.42, -0.56], [0.42, 0.1], [0.36, 0.26], [0.18, 0.36], [0.17, 0.46]],
    [[0.001, 0.44], [0.22, 0.44], [0.22, 0.68], [0.001, 0.68]], '#D98A5B',
);
const makeJar = () => makeContainer(
    [[0.001, -0.36], [0.46, -0.36], [0.5, -0.3], [0.5, 0.06], [0.46, 0.1]],
    [[0.001, 0.08], [0.53, 0.08], [0.53, 0.32], [0.49, 0.36], [0.001, 0.36]], '#E9EEF2',
);

// we don't know what the real one looks like, only if it's a syrup, a cream or something to swallow.
// the same name always gets the same shape, so you recognise it
export const makeMedicine = (name, dosage = '') => {
    const text = `${name} ${dosage}`;
    if (/syrup|susp|\bls\b|\d\s*ml\b/i.test(text)) return makeBottle();
    if (/cream|gel\b|ointment|lotion/i.test(text)) return makeJar();
    const number = [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7) % 5;
    if (number < 2) {
        const capsule = makeCapsule(number ? '#0B62C4' : '#0F1E2B', number ? '#FFFFFF' : '#9FC3EA', 0.3, 0.42);
        capsule.rotation.z = 0.5;
        const group = new Group();
        group.add(capsule);
        return group;
    }
    if (number === 2) return makeTablet('#9FC3EA', 0.48);
    if (number === 3) return makeCaplet('#F4F6F8');
    return makeTablet('#F4F6F8', 0.46);
};
