// parts of the heart that the landing page and the dashboard both need
import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, InstancedBufferGeometry } from 'three';

const smooth = (from, to, x) => {
    const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
    return t * t * (3 - 2 * t);
};
const bump = (x, middle, width) => Math.exp(-(((x - middle) / width) ** 2));

// one heartbeat, phase goes from 0 to 1. the small chambers squeeze first, then the big ones, then everything relaxes
export const heartbeat = (phase, out) => {
    const bigChambers = smooth(0.13, 0.23, phase) * (1 - smooth(0.33, 0.52, phase)) - 0.16 * bump(phase, 0.6, 0.06);
    return out.set(bigChambers, bump(phase, 0.07, 0.06), bump(phase, 0.33, 0.1));
};

export const heartGeometry = (heart) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(heart.position, 3));
    geometry.setAttribute('normal', new BufferAttribute(heart.normal, 3));
    geometry.setAttribute('info', new BufferAttribute(heart.info, 4));
    geometry.setIndex(new BufferAttribute(heart.index, 1));
    return geometry;
};

// one small rectangle, drawn once for every stroke. the shader puts it in the right place
export const strokeGeometry = (count) => {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.instanceCount = count;
    return geometry;
};

export const HEART_COLORS = {
    uSpan: { value: 1.75 }, uGloss: { value: 0.5 }, uTint: { value: 0.42 },
    uBase: { value: new Color('#FBFCFD') }, uShade: { value: new Color('#A3B2BE') }, uRim: { value: new Color('#FFFFFF') },
    uArtery: { value: new Color('#E58D80') }, uVein: { value: new Color('#93B9CB') }, uCoronary: { value: new Color('#C2371F') },
};
