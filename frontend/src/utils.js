// some doctor names already start with "Dr." (that's how they're written on the
// prescription) so only add it when it's missing, otherwise we show "Dr. Dr. Shah"
export const formatDoctorName = (name) => {
    if (!name) return '';
    const trimmed = name.trim();
    if (/^dr\b/i.test(trimmed)) return trimmed;
    return `Dr. ${trimmed}`;
};

// "Dr Shah", "shah" and "Dr. Shah, MBBS, MD" are the same doctor
export const doctorKey = (name) => (name || '').toLowerCase().replace(/^dr\b\.?/, '').replace(/(\S)[\s,(]+(m\.?b\.?b\.?s|m\.?d|m\.?s|d\.?n\.?b)\b.*/, '$1').replace(/[^\p{L}\p{M}]+/gu, ' ').trim();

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

// nobody has a body temperature of 45 F, so a small number is already celsius
export const toCelsius = (number) => (number < 45 ? number : Math.round(((number - 32) / 1.8) * 10) / 10);

// "98.4 F" -> "36.9 °C", every other vital stays the way it was written
export const formatVital = ({ name, value }) => {
    const isTemperature = /^(temp|temperature)$/i.test((name || '').trim());
    const number = isTemperature && firstNumber(value);
    return number ? `${toCelsius(number)} °C` : value;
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
            } else {
                // only "120". we don't know the other number, so it can't go in the big chart
                result.halfPressure = firstNumber(value);
            }
        } else if (key === 'pulse' || key === 'heart rate' || key === 'hr') {
            result.pulse = firstNumber(value);
        } else if (key === 'temp' || key === 'temperature') {
            const number = firstNumber(value);
            if (number) result.temperature = toCelsius(number);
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
