import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AudioLines, ChevronDown, FileText, FlaskConical, Pill, ScanLine, Search, Syringe } from 'lucide-react';
import { toast } from 'sonner';
import api from '../api';
import { doseText, formatDate, formatDoctorName, formatVital, joinWords } from '../utils';
import ConfirmDialog from './ConfirmDialog';
import { LabTable } from './LabResults';

const ICONS = {
    Prescription: Pill, Consultation: Pill, 'Lab Report': FlaskConical, 'Consultation Recording': AudioLines, 'Scan Report': ScanLine, 'Vaccination Record': Syringe,
};

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// marks the words someone searched for
const Marked = ({ text, words }) => {
    if (words.length === 0 || !text) return text;
    const parts = text.split(new RegExp(`(${words.map(escape).join('|')})`, 'gi'));
    return parts.map((part, i) => (i % 2 ? <mark key={i} className="bg-marker text-ink rounded-sm">{part}</mark> : part));
};

const VITAL_NAMES = { bp: 'BP', pulse: 'Pulse', temp: 'Temperature' };

const VisitDetails = ({ record, onDelete }) => {
    const [transcript, setTranscript] = useState('');
    const [transcriptError, setTranscriptError] = useState('');

    const loadTranscript = async () => {
        setTranscriptError('');
        try {
            const response = await api.get(`records/${record.id}/transcript/`);
            setTranscript(response.data.transcript);
        } catch {
            setTranscriptError('Could not load the transcript. Please try again.');
        }
    };

    const vitals = (record.vitals || []).filter(v => v.value);

    return (
        <div className="pb-7 space-y-6 max-w-[760px]">
            {record.summary && <p>{record.summary}</p>}

            {record.medicines?.length > 0 && (
                <div>
                    <h4 className="text-sm font-medium text-soft mb-1">Medicines</h4>
                    <ul>
                        {record.medicines.map((med, i) => (
                            <li key={i} className="grid sm:grid-cols-[1fr_1fr_1fr] gap-x-5 py-2 border-b border-line last:border-0">
                                <span className="font-medium">
                                    {med.name}
                                    {med.ingredients?.length > 0 && <span className="block text-sm font-normal text-soft">Contains {joinWords(med.ingredients)}</span>}
                                    {med.allergy && <span className="block text-sm text-alert">On your allergy list: {med.allergy}</span>}
                                </span>
                                <span>
                                    {med.dosage}
                                    {doseText(med.dosage) && <span className="block text-sm text-soft">{doseText(med.dosage)}</span>}
                                </span>
                                <span className="text-soft">{med.reason}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {vitals.length > 0 && (
                <dl className="flex flex-wrap gap-x-10 gap-y-3">
                    {vitals.map((v, i) => (
                        <div key={i}>
                            <dt className="text-sm text-soft">{VITAL_NAMES[v.name.toLowerCase()] || v.name}</dt>
                            <dd className="font-display text-2xl tabular-nums">{formatVital(v)}</dd>
                        </div>
                    ))}
                </dl>
            )}

            {record.lab_results?.length > 0 && (
                <div>
                    <h4 className="text-sm font-medium text-soft">Lab results</h4>
                    <LabTable results={record.lab_results} />
                </div>
            )}

            {record.allergies?.length > 0 && (
                <p><span className="text-alert font-medium">Allergy noted: </span>{record.allergies.join(', ')}</p>
            )}

            {transcript && <p className="whitespace-pre-line bg-paper rounded p-4 max-h-[320px] overflow-y-auto text-[15px]" tabIndex={0}>{transcript}</p>}
            {transcriptError && <p role="alert" className="text-alert">{transcriptError}</p>}

            <div className="flex gap-2">
                {record.has_transcript && !transcript && (
                    <button type="button" onClick={loadTranscript} className="btn btn-line btn-small">Read the transcript</button>
                )}
                <button type="button" onClick={onDelete} className="btn btn-small text-alert hover:bg-alert-wash">Delete record</button>
            </div>
        </div>
    );
};

const VisitList = ({ records, openId, onToggle, onDeleted }) => {
    const [search, setSearch] = useState('');
    const [recordToDelete, setRecordToDelete] = useState(null);
    const [category, setCategory] = useState('');

    const counts = {};
    records.forEach(r => { counts[r.category] = (counts[r.category] || 0) + 1; });

    // simple search in everything we know about the visit
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const visible = records.filter(record => {
        if (counts[category] && record.category !== category) return false;
        const text = JSON.stringify([
            record.category, record.doctor_name, record.symptoms, record.summary, formatDate(record.date), record.allergies,
            record.medicines?.map(m => [m.name, m.reason]), record.lab_results?.map(l => l.name),
        ]).toLowerCase();
        return words.every(word => text.includes(word));
    });

    const handleDelete = async () => {
        try {
            await api.delete(`save_record/?id=${recordToDelete.id}`);
            toast('Record deleted');
            setRecordToDelete(null);
            onDeleted();
        } catch {
            setRecordToDelete(null);
            toast.error('Could not delete the record. Please try again.');
        }
    };

    return (
        <section aria-labelledby="visits-title" id="visits">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
                <div>
                    <h2 id="visits-title" className="text-[30px]">All visits</h2>
                    <p className="text-soft mt-2">Select one to see everything that was read from it.</p>
                </div>
                <label className="relative w-full sm:w-[300px]">
                    <span className="sr-only">Search visits</span>
                    <Search size={18} className="absolute left-3 top-[13px] text-soft" aria-hidden="true" />
                    <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Medicine, doctor or symptom" className="field pl-10" />
                </label>
            </div>

            {Object.keys(counts).length > 1 && (
                <div className="flex flex-wrap gap-2 mb-6" role="group" aria-label="Type of document">
                    {[['', 'All', records.length], ...Object.entries(counts).map(([name, count]) => [name, name, count])].map(([value, label, count]) => {
                        const isActive = value === (counts[category] ? category : '');
                        return (
                            <button key={label} type="button" aria-pressed={isActive} onClick={() => setCategory(value)} className={`btn btn-small ${isActive ? 'bg-ink text-white' : 'btn-line'}`}>
                                {label}<span className={`tabular-nums ${isActive ? 'text-white/70' : 'text-soft'}`}>{count}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            <ol className="border-t border-ink">
                {visible.map((record, i) => {
                    const isOpen = openId === record.id;
                    const medicines = record.medicines || [];
                    const Icon = ICONS[record.category] || FileText;
                    const year = new Date(record.date).getFullYear();
                    const isNewYear = i > 0 && year !== new Date(visible[i - 1].date).getFullYear();
                    return (
                        <li key={record.id} id={`visit-${record.id}`} className={`border-b border-line transition-colors duration-500 ${isOpen ? 'bg-white' : ''}`}>
                            {isNewYear && <p className="font-display text-xl px-3 sm:px-5 pt-9 pb-3 border-b border-ink bg-paper">{year}</p>}
                            <button
                                type="button"
                                onClick={() => onToggle(isOpen ? null : record.id)}
                                aria-expanded={isOpen}
                                className="group w-full text-left grid grid-cols-[1fr_auto] sm:grid-cols-[156px_1fr_1fr_auto] gap-x-6 gap-y-1 items-baseline px-3 sm:px-5 py-5 hover:bg-white transition-colors"
                            >
                                <span className="tabular-nums text-soft sm:text-ink col-span-2 sm:col-span-1 flex items-center gap-3">
                                    <Icon size={18} strokeWidth={1.6} aria-hidden="true" className="flex-none text-soft transition-[transform,color] duration-200 group-hover:text-blue group-hover:-rotate-12" />
                                    <span className={isOpen ? 'marked' : ''}>{formatDate(record.date)}</span>
                                </span>
                                <span>
                                    <span className="font-medium block"><Marked text={record.symptoms?.length > 0 ? record.symptoms.join(', ') : record.category} words={words} /></span>
                                    <span className="text-soft text-[15px]"><Marked text={[formatDoctorName(record.doctor_name), record.symptoms?.length > 0 && record.category].filter(Boolean).join(', ')} words={words} /></span>
                                    {medicines.some(m => m.allergy) && <span className="block text-[15px] text-alert">Has a medicine you are allergic to</span>}
                                </span>
                                <span className="hidden sm:block text-[15px] text-soft">
                                    {medicines.length > 0 ? <Marked text={medicines.map(m => m.name).join(', ')} words={words} /> : record.lab_results?.length > 0 ? `${record.lab_results.length} test results` : ''}
                                </span>
                                <ChevronDown size={20} aria-hidden="true" className={`self-center text-soft transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                            </button>
                            <AnimatePresence initial={false}>
                                {isOpen && (
                                    <motion.div
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: 'auto', opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                                        className="overflow-hidden [perspective:1100px]"
                                    >
                                        {/* folds open like a letter */}
                                        <motion.div
                                            initial={{ rotateX: -55 }}
                                            animate={{ rotateX: 0 }}
                                            exit={{ rotateX: -55 }}
                                            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                                            className="origin-top px-3 sm:pl-[202px] sm:pr-5"
                                        >
                                            <VisitDetails record={record} onDelete={() => setRecordToDelete(record)} />
                                        </motion.div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </li>
                    );
                })}
            </ol>
            {visible.length === 0 && <p className="text-soft py-8">Nothing matches "{search}".</p>}

            <ConfirmDialog
                open={Boolean(recordToDelete)}
                title="Delete this record?"
                text={recordToDelete ? `The visit from ${formatDate(recordToDelete.date)} will be removed from your history and from the assistant. This can't be undone.` : ''}
                confirmLabel="Delete record"
                onConfirm={handleDelete}
                onClose={() => setRecordToDelete(null)}
            />
        </section>
    );
};

export default VisitList;
