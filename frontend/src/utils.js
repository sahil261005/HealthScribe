// some doctor names already start with "Dr." (that's how they're written on the
// prescription) so only add it when it's missing, otherwise we show "Dr. Dr. Shah"
export const formatDoctorName = (name) => {
    if (!name) return '';
    const trimmed = name.trim();
    if (/^dr\b/i.test(trimmed)) return trimmed;
    return `Dr. ${trimmed}`;
};

// Only convert temperatures whose original unit is explicit; stored readings
// do not have a separate unit field, and a bare number could be C or F.
export const isTemperatureVital = (name) => /^(temp|temperature)$/i.test(String(name ?? '').trim());

export const formatVitalValue = (name, value) => {
    if (!isTemperatureVital(name) || value == null || value === '') return value;

    const raw = String(value).trim();
    const normalized = raw.replace(/℉/g, '°F').replace(/℃/g, '°C');
    const match = normalized.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(?:[°º]\s*|deg(?:rees?)?\.?\s*)?(fahrenheit|celsius|f|c)$/i);
    if (!match) {
        return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)
            ? raw + ' (unit not specified)'
            : raw;
    }

    const number = Number(match[1]);
    if (!Number.isFinite(number)) return raw;
    const unit = match[2].toLowerCase();
    if (unit === 'f' || unit === 'fahrenheit') {
        return ((number - 32) * 5 / 9).toFixed(1) + '°C';
    }
    return match[1] + '°C';
};
