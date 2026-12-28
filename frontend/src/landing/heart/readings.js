// "see what changed": the blood pressure of every visit, oldest first. each visit is one capsule,
// the top is the upper number and the bottom is the lower one
import { VISITS } from '../sampleVisits';

export const READINGS = VISITS.filter(visit => visit.bp).reverse().map(({ date, doctor, bp }) => {
    const [high, low] = bp.split('/').map(Number);
    return { date, doctor, high, low };
});

export const NORMAL = { high: 120, low: 80 };
export const CAPSULE = { gap: 0.43, radius: 0.155 };

export const heightOf = (value) => (value - 70) * 0.0205;
export const placeOf = (i) => (i - (READINGS.length - 1) / 2) * CAPSULE.gap;
