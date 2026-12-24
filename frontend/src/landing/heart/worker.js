import { build, buildHeart } from './buildTargets';

self.onmessage = (e) => {
    const shapes = e.data.onlyHeart ? buildHeart(e.data) : build(e.data);
    const { position, normal, info, index } = shapes.heart;
    self.postMessage(shapes, [shapes.data.buffer, position.buffer, normal.buffer, info.buffer, index.buffer]);
};
