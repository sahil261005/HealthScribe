import { useEffect, useState } from 'react';
import axios from 'axios';
import { Printer } from 'lucide-react';
import { formatDate, formatDoctorName, formatVital } from '../utils';
import DoctorSummary from './DoctorSummary';
import { LabTable } from './LabResults';
import Logo from './Logo';

const VITAL_NAMES = { bp: 'BP', pulse: 'Pulse', temp: 'Temp' };

// what a doctor sees when they open the link: first one page with the most important things, made to be read
// in a minute and to print well. every single visit is behind a button
const SharedReport = ({ token }) => {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [showVisits, setShowVisits] = useState(false);

    useEffect(() => {
        const fetchReport = async () => {
            try {
                const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/';
                const response = await axios.get(`${apiUrl}share/${encodeURIComponent(token)}/`, { timeout: 90000 });
                setData(response.data);
            } catch (err) {
                if (err.response?.status === 404) setError('This link has expired or was turned off. Ask the patient for a new one.');
                else setError('The report could not be loaded. The server may be waking up, please reload the page in a minute.');
            }
        };
        fetchReport();
    }, [token]);

    if (error) {
        return (
            <main className="min-h-dvh grid place-items-center px-6">
                <div className="max-w-[480px]">
                    <Logo />
                    <h1 className="text-[40px] mt-10">Nothing to show</h1>
                    <p role="alert" className="text-soft text-lg mt-4">{error}</p>
                </div>
            </main>
        );
    }

    if (!data) {
        return (
            <main className="min-h-dvh grid place-items-center">
                <p role="status" className="text-soft">Loading the report. This can take up to a minute.</p>
            </main>
        );
    }

    // sort newest first ourselves so the top one really is the latest visit
    const records = [...data.records].sort((a, b) => new Date(b.date) - new Date(a.date));
    const allergies = data.known_allergies || [];
    // allergies from a document that are not on the patient's list (removed, or saved by an older version).
    // the doctor should still see them. the Map removes the same name in different upper / lower case
    const onList = allergies.map(a => a.toLowerCase());
    const otherAllergies = [...new Map(records.flatMap(r => r.allergies).map(a => [a.toLowerCase().trim(), a])).entries()]
        .filter(([key]) => !onList.includes(key))
        .map(([, name]) => name);

    return (
        <main className="bg-white min-h-dvh">
            <div className="max-w-[920px] mx-auto px-5 sm:px-8 py-8">
                <div className="flex items-center justify-between no-print">
                    <Logo />
                    <button type="button" onClick={() => window.print()} className="btn btn-line"><Printer size={17} />Print</button>
                </div>

                <h1 className="text-[clamp(36px,6vw,56px)] mt-10 print:mt-0 capitalize">{data.patient_name}</h1>
                <p className="text-soft mt-3">
                    {records.length} {records.length === 1 ? 'visit' : 'visits'}
                    {records.length > 0 && `, ${formatDate(records[records.length - 1].date)} to ${formatDate(records[0].date)}`}. Opened on {formatDate(new Date())}. Read from the patient's own documents and checked by them, not by a doctor.
                </p>

                <div className="border-y-2 border-alert py-4 print:py-2 mt-8 print:mt-5">
                    <p className="text-sm text-soft">Known allergies</p>
                    <p className="font-display text-[26px] leading-tight text-alert">{allergies.length > 0 ? allergies.join(', ') : 'None recorded'}</p>
                    {otherAllergies.length > 0 && (
                        <p className="mt-2">Also written in a document, but not on the patient's own list: <b className="font-medium">{otherAllergies.join(', ')}</b></p>
                    )}
                </div>

                {data.safety && <DoctorSummary records={records} check={data.safety} />}

                <button type="button" onClick={() => setShowVisits(!showVisits)} aria-expanded={showVisits} className="btn btn-line mt-10 no-print">
                    {showVisits ? 'Hide the visits' : `Show ${records.length === 1 ? 'the visit' : `all ${records.length} visits`}`}
                </button>

                {showVisits && <ol className="mt-4">
                    {records.map(record => {
                        const vitals = record.vitals.filter(v => v.value);
                        return (
                            <li key={record.id} className="grid sm:grid-cols-[130px_1fr] gap-x-8 gap-y-2 py-7 border-b border-line break-inside-avoid">
                                <p className="font-medium tabular-nums">{formatDate(record.date)}</p>
                                <div>
                                    <p className="font-medium">{record.symptoms.length > 0 ? record.symptoms.join(', ') : record.category}</p>
                                    <p className="text-soft">{formatDoctorName(record.doctor_name)}</p>
                                    {record.summary && <p className="mt-3 max-w-[68ch]">{record.summary}</p>}
                                    {/* medicines of every visit, not only the last one. a doctor has to see
                                        the blood thinner from last month too */}
                                    {record.medicines.length > 0 && (
                                        <ul className="mt-3">
                                            {record.medicines.map((med, i) => (
                                                <li key={i}><span className="font-medium">{med.name}</span> <span className="text-soft">{[med.dosage, med.reason].filter(Boolean).join(', ')}</span>{med.allergy && <span className="text-alert">, patient is allergic to {med.allergy}</span>}</li>
                                            ))}
                                        </ul>
                                    )}
                                    {vitals.length > 0 && <p className="mt-3 tabular-nums">{vitals.map(v => `${VITAL_NAMES[v.name.toLowerCase()] || v.name} ${formatVital(v)}`).join(', ')}</p>}
                                    {record.lab_results?.length > 0 && <div className="mt-2"><LabTable results={record.lab_results} /></div>}
                                </div>
                            </li>
                        );
                    })}
                </ol>}
            </div>
        </main>
    );
};

export default SharedReport;
