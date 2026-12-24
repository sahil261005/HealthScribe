// some doctor names already start with "Dr." (that's how they're written on the
// prescription) so only add it when it's missing, otherwise we show "Dr. Dr. Shah"
export const formatDoctorName = (name) => {
    if (!name) return '';
    const trimmed = name.trim();
    if (/^dr\b/i.test(trimmed)) return trimmed;
    return `Dr. ${trimmed}`;
};

// "Dr Shah", "Dr. Shah" and "shah" are the same doctor
export const doctorKey = (name) => (name || '').toLowerCase().replace(/^dr\b\.?/, '').replace(/[^\p{L}\p{M}]+/gu, ' ').trim();

export const formatDate = (value) => {
    if (!value) return '';
    return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const formatFileSize = (bytes) => {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

// "1,50,000" -> "150000", otherwise we would read it as 1
const removeCommas = (text) => String(text || '').replace(/(\d),(?=\d)/g, '$1');

// first number in a text like "72 bpm" or "7.4 %"
export const firstNumber = (text) => {
    const match = removeCommas(text).match(/-?\d+(\.\d+)?/);
    return match ? parseFloat(match[0]) : null;
};

// the vitals are saved as text the way they were written on the prescription,
// this turns them into numbers for the charts
export const getVitals = (record) => {
    const result = {};
    (record.vitals || []).forEach(({ name, value }) => {
        const key = (name || '').toLowerCase().trim();
        if (!value) return;

        if (key === 'bp' || key === 'blood pressure') {
            const match = value.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
            if (match) {
                result.systolic = Number(match[1]);
                result.diastolic = Number(match[2]);
            }
        } else if (key === 'pulse' || key === 'heart rate' || key === 'hr') {
            result.pulse = firstNumber(value);
        } else if (key === 'temp' || key === 'temperature') {
            const number = firstNumber(value);
            // nobody has a body temperature of 45 F, so a small number has to be celsius
            if (number) result.temperature = number < 45 ? Math.round((number * 1.8 + 32) * 10) / 10 : number;
        }
    });
    return result;
};

// "4.0 - 5.6" -> [4, 5.6], "< 200" -> [0, 200]. null if we can't read it
export const parseRange = (text) => {
    const numbers = (removeCommas(text).match(/\d+(\.\d+)?/g) || []).map(Number);
    if (numbers.length >= 2 && numbers[1] > numbers[0]) return [numbers[0], numbers[1]];
    if (numbers.length === 1 && /<|up to|below|less/i.test(text)) return [0, numbers[0]];
    return null;
};

// doctors write the same problem in different ways. only the common ones, everything else has to match exactly
const SAME_PROBLEM = [
    ['high blood pressure', 'hypertension', 'htn', 'high bp', 'raised blood pressure'],
    ['diabetes', 'type 2 diabetes', 'diabetes mellitus', 'high blood sugar', 'dm', 't2dm'],
    ['acidity', 'acid reflux', 'gerd', 'heartburn', 'gastritis'],
    ['sore throat', 'throat infection', 'pharyngitis', 'throat pain'],
];
export const problemKey = (text) => {
    const problem = (text || '').toLowerCase().replace(/^for\s+/, '').trim();
    return SAME_PROBLEM.find(names => names.includes(problem))?.[0] || problem;
};

// "1-0-1" -> "1 in the morning, 1 at night". empty if it's written in any other way
export const doseText = (dosage) => {
    const match = (dosage || '').match(/(?:^|[^\d./-])([0-3])\s?-\s?([0-3])\s?-\s?([0-3])(?!\s?[\d./-]|\d)/);
    if (!match) return '';
    return ['in the morning', 'at noon', 'at night']
        .map((when, i) => (match[i + 1] === '0' ? '' : `${match[i + 1]} ${when}`))
        .filter(Boolean).join(', ');
};

// "ask" = we are not sure if it's still taken. better to count it, a clash could be missed otherwise
export const isTaken = (med) => med.status === 'active' || med.status === 'ask';

// ["warfarin", "aceclofenac"] -> "warfarin and aceclofenac"
export const joinWords = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words.join(''));
