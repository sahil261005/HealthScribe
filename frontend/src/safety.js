import { formatDate, formatDoctorName, isTaken, joinWords } from './utils';

// puts the answer of the backend's safety check into sentences.
// check = GET /api/safety/, the dashboard and the doctor's summary use the same one

export const takenNow = (check) => (check?.medicines || []).filter(isTaken);
const findByName = (medicines, names) => names.map(name => medicines.find(med => med.name === name)).filter(Boolean);

export const prescribedBy = (med) => [formatDoctorName(med.doctor_name), formatDate(med.date)].filter(Boolean).join(', ');

export const fromClash = (clash, medicines) => ({
    key: `clash-${clash.id}-${clash.medicines.join()}`,
    title: joinWords(clash.medicines),
    text: `${clash.level === 'Major' ? 'Known serious clash' : 'Known clash'} between ${clash.ingredients.map((inside, i) => `${inside} (in ${clash.medicines[i]})`).join(' and ')}.`,
    medicines: findByName(medicines, clash.medicines),
    clash,
});

// everything that needs a question to the doctor: allergies, serious clashes, and the same thing twice
export const findProblems = (check) => {
    if (!check) return [];
    const medicines = takenNow(check);
    return [
        ...medicines.filter(med => med.allergy).map(med => ({
            key: `allergy-${med.id}`,
            title: med.name,
            text: `Allergic to ${med.allergy.toLowerCase()}${med.ingredients.length > 0 ? `, and this medicine contains ${joinWords(med.ingredients)}` : ''}.`,
            medicines: [med],
        })),
        ...check.clashes.filter(clash => clash.level === 'Major').map(clash => fromClash(clash, medicines)),
        ...check.duplicates.map(double => ({
            key: `double-${double.ingredient}`,
            title: joinWords(double.medicines),
            text: `${double.medicines.length === 2 ? 'Both' : 'All of them'} contain ${double.ingredient}, so it may be taken twice.`,
            medicines: findByName(medicines, double.medicines),
        })),
    ];
};

const LABELS = { twice: 'Same thing twice', both: 'Two for one problem', changed: 'Changed' };

// what two doctors did differently. the backend only sends the ids, here we add the medicines and a sentence
export const findChanges = (check) => (check?.changes || []).map(change => {
    const now = check.medicines.find(med => med.id === change.now);
    const before = change.before.map(id => check.medicines.find(med => med.id === id));
    const oldNames = joinWords(before.map(med => med.name));

    let text = `${now.name} took the place of ${oldNames}.`;
    if (change.kind === 'twice') text = `${now.name} also contains ${joinWords(change.ingredients)}, like ${oldNames}.`;
    if (change.kind === 'both') text = `${oldNames} and ${now.name} are for the same problem. That can be on purpose.`;
    // "replaced" = the same medicine was prescribed again, so only the dose is new
    if (change.kind === 'changed' && before[0].status === 'replaced') text = `The dose of ${now.name} went from ${before[0].dosage || 'nothing written'} to ${now.dosage || 'nothing written'}.`;

    return { key: `${change.kind}-${now.id}`, kind: change.kind, label: LABELS[change.kind], text, now, before };
});
