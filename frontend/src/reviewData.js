// rows need an id that stays the same, with the index as key react mixes up the inputs
// when you delete a row in the middle
let nextId = 1;
export const withId = (item) => ({ ...item, id: nextId++ });

// turns the answer of the AI service into the state of the review form.
// "ai" keeps what the AI wrote, so we can show which fields nobody has changed yet
export const toFormData = (data) => ({
    ...data,
    medicines: (data.medicines || []).map(m => withId({ ...m, ai: m })),
    lab_results: (data.lab_results || []).map(l => withId({ ...l, ai: l })),
    symptoms: (data.symptoms || []).map(s => withId({ value: s, ai: { value: s } })),
    allergies: (data.allergies || []).map(a => withId({ value: a, ai: { value: a } })),
    vitals: { bp: '', pulse: '', temp: '', ...data.vitals },
    ai: data,
});

// and back to what django expects
export const toSaveData = ({ ai, ...form }) => {
    const clean = (rows) => rows.map(({ id, ai, ...rest }) => rest);
    return {
        ...form,
        medicines: clean(form.medicines),
        lab_results: clean(form.lab_results),
        symptoms: form.symptoms.map(s => s.value),
        allergies: form.allergies.map(a => a.value),
    };
};

// "2 medicines, 1 symptom and 3 vitals", or '' if there is nothing
export const describeFound = (form) => {
    const vitals = ['bp', 'pulse', 'temp'].filter(key => form.ai.vitals?.[key]).length;
    const parts = [
        [form.ai.medicines?.length, 'medicine', 'medicines'],
        [form.ai.lab_results?.length, 'lab result', 'lab results'],
        [form.ai.symptoms?.length, 'symptom', 'symptoms'],
        [vitals, 'vital', 'vitals'],
        [form.ai.allergies?.length, 'allergy', 'allergies'],
    ].filter(([count]) => count > 0).map(([count, one, many]) => `${count}\u00a0${count === 1 ? one : many}`);
    return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts.join('');
};
