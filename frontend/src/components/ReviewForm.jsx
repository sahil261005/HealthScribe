import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plus, TriangleAlert, X } from 'lucide-react';
import api from '../api';
import { withId } from '../reviewData';
import { joinWords } from '../utils';
import AllergyHint from './AllergyHint';

const DOCUMENT_TYPES = ['Prescription', 'Lab Report', 'Consultation Recording', 'Discharge Summary', 'Scan Report', 'Vaccination Record', 'Other'];

// yellow = still exactly what the AI read from the document. it turns white once you change it
const Field = ({ label, value, aiValue, onChange, hideLabel = false, multiline = false, ...rest }) => {
    const isFromDocument = Boolean(value) && value === aiValue;
    const Input = multiline ? 'textarea' : 'input';
    return (
        <label className="block">
            <span className={hideLabel ? 'sr-only' : 'block text-sm text-soft mb-1'}>{label}</span>
            <Input
                value={value || ''}
                onChange={(e) => onChange(e.target.value)}
                title={value || undefined} // long ones don't fit, hover shows the rest
                placeholder={hideLabel ? label : undefined}
                className={`field ${multiline ? 'h-auto py-2.5 leading-normal' : ''} ${isFromDocument ? 'from-document' : ''}`}
                {...rest}
            />
        </label>
    );
};

const Section = ({ title, onAdd, addLabel, children }) => (
    <fieldset className="border-t border-line pt-5">
        <div className="flex items-center justify-between mb-3">
            <legend className="font-display text-xl float-left">{title}</legend>
            {onAdd && <button type="button" onClick={onAdd} className="btn btn-small text-blue hover:bg-blue-wash"><Plus size={16} />{addLabel}</button>}
        </div>
        {children}
    </fieldset>
);

// what's in the medicine, looked up while you type. it's only a help, so if it fails we show nothing
const MedicineInfo = ({ name }) => {
    const [found, setFound] = useState(null);
    const search = (name || '').trim();

    useEffect(() => {
        if (search.length < 3) return;
        const controller = new AbortController();
        const timer = setTimeout(() => {
            api.get('medicines/lookup/', { params: { name: search }, signal: controller.signal })
                .then(response => setFound({ ...response.data, search }))
                .catch(() => {});
        }, 500);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [search]);

    if (found?.search !== search) return null; // the answer is for an older name
    return (
        <div className="text-sm mt-1.5 mb-2" aria-live="polite">
            <p className="text-soft">{found.ingredients.length > 0 ? `Contains ${joinWords(found.ingredients)}` : 'Not in our medicine list, so it can\'t be checked. Is it spelled right?'}</p>
            {found.allergy && <p className="text-alert font-medium flex items-center gap-1.5 mt-0.5"><TriangleAlert size={16} className="flex-none" aria-hidden="true" />You are allergic to {found.allergy.toLowerCase()}</p>}
        </div>
    );
};

const Row = ({ children, columns, onRemove, removeLabel, note }) => (
    <motion.div
        layout="position"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, x: -12 }}
        transition={{ duration: 0.2 }}
        className="flex items-start gap-1 mb-5 sm:mb-2"
    >
        <div className="flex-1 min-w-0">
            <div className={`grid gap-2 ${columns}`}>{children}</div>
            {note}
        </div>
        <button type="button" onClick={onRemove} className="icon-btn mt-0.5" aria-label={removeLabel}><X size={18} /></button>
    </motion.div>
);

const ReviewForm = ({ form, setForm }) => {
    // today in YYYY-MM-DD, the visit date can't be in the future
    const today = new Date().toLocaleDateString('en-CA');

    const setValue = (name, value) => setForm({ ...form, [name]: value });
    const addRow = (list, row) => setValue(list, [...form[list], withId(row)]);
    const removeRow = (list, id) => setValue(list, form[list].filter(row => row.id !== id));
    const changeRow = (list, id, field, value) => setValue(list, form[list].map(row => (row.id === id ? { ...row, [field]: value } : row)));

    const wordList = (list, title, addLabel, placeholder) => (
        <Section title={title} addLabel={addLabel} onAdd={() => addRow(list, { value: '' })}>
            <AnimatePresence initial={false}>
                {form[list].map(row => (
                    <Row key={row.id} onRemove={() => removeRow(list, row.id)} removeLabel={`Remove ${row.value || 'row'}`} note={list === 'allergies' && <AllergyHint name={row.value} onReplace={(right) => changeRow(list, row.id, 'value', right)} />}>
                        <Field hideLabel label={placeholder} value={row.value} aiValue={row.ai?.value} onChange={(v) => changeRow(list, row.id, 'value', v)} />
                    </Row>
                ))}
            </AnimatePresence>
            {form[list].length === 0 && <p className="text-soft text-[15px]">None found.</p>}
        </Section>
    );

    return (
        <div className="space-y-7">
            <div className="grid sm:grid-cols-2 gap-4">
                <label className="block">
                    <span className="block text-sm text-soft mb-1">Type of document</span>
                    <select value={form.document_type || 'Other'} onChange={(e) => setValue('document_type', e.target.value)} className="form-select field py-0 pr-9">
                        {DOCUMENT_TYPES.map(type => <option key={type}>{type}</option>)}
                    </select>
                </label>
                <div>
                    <Field label="Date of the visit" type="date" max={today} value={form.visit_date} aiValue={form.ai.visit_date} onChange={(v) => setValue('visit_date', v)} />
                    {!form.visit_date && <p className="text-sm text-alert mt-1.5">No date found. If you leave it empty, today's date is used.</p>}
                </div>
                <div className="sm:col-span-2">
                    <Field label="Doctor" value={form.doctor_name} aiValue={form.ai.doctor_name} onChange={(v) => setValue('doctor_name', v)} />
                </div>
                <div className="sm:col-span-2">
                    <Field label="Summary" multiline rows={3} value={form.summary} aiValue={form.ai.summary} onChange={(v) => setValue('summary', v)} />
                </div>
            </div>

            <Section title="Medicines" addLabel="Add medicine" onAdd={() => addRow('medicines', { name: '', dosage: '', reason: '' })}>
                <AnimatePresence initial={false}>
                    {form.medicines.map(med => (
                        <Row key={med.id} columns="sm:grid-cols-[1fr_1.2fr_1fr]" onRemove={() => removeRow('medicines', med.id)} removeLabel={`Remove ${med.name || 'medicine'}`} note={<MedicineInfo name={med.name} />}>
                            <Field hideLabel label="Name" value={med.name} aiValue={med.ai?.name} onChange={(v) => changeRow('medicines', med.id, 'name', v)} />
                            <Field hideLabel label="Dose" value={med.dosage} aiValue={med.ai?.dosage} onChange={(v) => changeRow('medicines', med.id, 'dosage', v)} />
                            <Field hideLabel label="What it is for" value={med.reason} aiValue={med.ai?.reason} onChange={(v) => changeRow('medicines', med.id, 'reason', v)} />
                        </Row>
                    ))}
                </AnimatePresence>
                {form.medicines.length === 0 && <p className="text-soft text-[15px]">None found.</p>}
            </Section>

            {wordList('symptoms', 'Symptoms', 'Add symptom', 'Symptom')}

            <Section title="Vitals">
                <div className="grid grid-cols-3 gap-2">
                    {[['bp', 'Blood pressure'], ['pulse', 'Pulse'], ['temp', 'Temperature']].map(([key, label]) => (
                        <Field key={key} label={label} value={form.vitals[key]} aiValue={form.ai.vitals?.[key]} onChange={(v) => setValue('vitals', { ...form.vitals, [key]: v })} />
                    ))}
                </div>
                {/* a blood pressure with one number can't be put in the chart */}
                {/^\s*\d+\s*(mm ?hg)?\s*$/i.test(form.vitals.bp || '') && <p role="status" className="text-sm text-soft mt-1.5">Blood pressure needs two numbers, like 120/80. If the paper has only one, leave it like this.</p>}
            </Section>

            <Section title="Lab results" addLabel="Add result" onAdd={() => addRow('lab_results', { name: '', value: '', ref_range: '', flag: '' })}>
                <AnimatePresence initial={false}>
                    {form.lab_results.map(lab => (
                        <Row key={lab.id} columns="grid-cols-2 sm:grid-cols-[1.3fr_1fr_1fr_0.9fr]" onRemove={() => removeRow('lab_results', lab.id)} removeLabel={`Remove ${lab.name || 'result'}`}>
                            <Field hideLabel label="Test" value={lab.name} aiValue={lab.ai?.name} onChange={(v) => changeRow('lab_results', lab.id, 'name', v)} />
                            <Field hideLabel label="Result" value={lab.value} aiValue={lab.ai?.value} onChange={(v) => changeRow('lab_results', lab.id, 'value', v)} />
                            <Field hideLabel label="Normal range" value={lab.ref_range} aiValue={lab.ai?.ref_range} onChange={(v) => changeRow('lab_results', lab.id, 'ref_range', v)} />
                            <label>
                                <span className="sr-only">Flag</span>
                                <select value={lab.flag || ''} onChange={(e) => changeRow('lab_results', lab.id, 'flag', e.target.value)} className="form-select field py-0 pr-9">
                                    <option value="">No flag</option>
                                    <option>High</option>
                                    <option>Low</option>
                                    <option>Abnormal</option>
                                </select>
                            </label>
                        </Row>
                    ))}
                </AnimatePresence>
                {form.lab_results.length === 0 && <p className="text-soft text-[15px]">None found.</p>}
            </Section>

            {wordList('allergies', 'Allergies', 'Add allergy', 'Allergy')}

            {form.transcript && (
                <Section title="Transcript">
                    <p className="whitespace-pre-line bg-paper rounded p-4 max-h-[260px] overflow-y-auto text-[15px]" tabIndex={0}>{form.transcript}</p>
                </Section>
            )}
        </div>
    );
};

export default ReviewForm;
