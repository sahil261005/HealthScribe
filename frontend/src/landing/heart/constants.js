// used by the page and by the worker
export const PAPER = { w: 1.72, h: 2.36 };
export const TEXTURE_WIDTH = 1024;

// the ink goes through the first four in this order while you scroll.
// PRINT is the same paper with typed text, a line changes to it when you move over it
export const SHAPE = { PAPER: 0, HEART: 1, VISITS: 2, RECORD: 3, PRINT: 4 };
export const SHAPE_COUNT = 5;

export const COLOR = { INK: 0, ARTERY: 1, VEIN: 2, PEN: 3, ACCENT: 4, SOFT: 5 };
// same order as COLOR. the first list is for the shapes in the air, the second for the paper
export const INK_COLORS = ['#0F1E2B', '#C2371F', '#2B6480', '#0F1E2B', '#0B62C4', '#8596A2'];
export const PAPER_COLORS = ['#0F1E2B', '#C2371F', '#2B6480', '#1B3F8B', '#0F1E2B', '#93A2AD'];
