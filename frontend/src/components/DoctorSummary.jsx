import { findChanges, findProblems, fromClash, prescribedBy, takenNow } from '../safety';
import { formatDate, formatDoctorName, getVitals, joinWords } from '../utils';
import { LabTable, latestResults } from './LabResults';

const Part = ({ title, children }) => (
    <section className="mt-9 print:mt-6 break-inside-avoid">
        <h2 className="text-[22px] mb-2">{title}</h2>
        {children}
    </section>
);

const isLessThanAYearAgo = (date) => Date.now() - new Date(date) < 365 * 24 * 60 * 60 * 1000;

// everything a doctor has to know before writing the next prescription, on one page.
// records come newest first
const DoctorSummary = ({ records, check }) => {
    const medicines = takenNow(check);
    const problems = findProblems(check);
    const inTrouble = problems.flatMap(problem => problem.medicines);
    const moderate = check.clashes.filter(clash => clash.level !== 'Major').map(clash => fromClash(clash, medicines));
    // "the same thing twice" is already one of the problems
    const changes = findChanges(check).filter(change => change.kind !== 'twice');
    const stopped = check.medicines.filter(med => med.status === 'stopped' && isLessThanAYearAgo(med.date));
    const flagged = latestResults(records).filter(lab => lab.flag);
    const pressure = records.map(record => ({ date: record.date, ...getVitals(record) })).filter(v => v.systolic).slice(0, 3);

    return (
        <>
            {problems.length > 0 && (
                <Part title="Check this first">
                    <ul className="border-t border-line">
                        {problems.map(problem => (
                            <li key={problem.key} className="border-b border-line py-3">
                                <p><b className="font-medium text-alert">{problem.title}.</b> {problem.text}</p>
                                <p className="text-[15px] text-soft">{problem.medicines.map(med => `${med.name}: ${prescribedBy(med)}`).join('; ')}</p>
                            </li>
                        ))}
                    </ul>
                </Part>
            )}

            <Part title="Takes now">
                {medicines.length === 0 && <p>No medicines at the moment.</p>}
                <ul className="border-t border-line empty:hidden">
                    {medicines.map(med => (
                        <li key={med.id} className="border-b border-line py-2.5 print:py-1.5 grid sm:grid-cols-[1.1fr_1fr_1.8fr] gap-x-6">
                            <p><span className={`font-medium ${inTrouble.includes(med) ? 'text-alert' : ''}`}>{med.name}</span> {med.dosage}</p>
                            <p>{med.ingredients.length > 0 ? joinWords(med.ingredients) : <span className="text-soft">Ingredients not known</span>}</p>
                            <p className="text-[15px] text-soft">
                                {med.reason && `${med.reason}. `}{prescribedBy(med)}
                                {med.status === 'ask' && <span className="block text-ink">Not confirmed that it's still taken</span>}
                            </p>
                        </li>
                    ))}
                </ul>
                {problems.length === 0 && medicines.length > 0 && <p className="mt-3">No allergy problem, serious clash or double ingredient found.</p>}
                {check.not_checked.length > 0 && <p className="mt-3">Could not be fully checked: {joinWords(check.not_checked)}.</p>}
                {moderate.length > 0 && (
                    <details className="mt-3">
                        <summary className="cursor-pointer">{moderate.length} moderate {moderate.length === 1 ? 'interaction' : 'interactions'}</summary>
                        <p className="mt-1 text-soft">{moderate.map(clash => clash.title).join('; ')}</p>
                    </details>
                )}
            </Part>

            {changes.length > 0 && (
                <Part title="What other doctors changed">
                    <ul className="border-t border-line">
                        {changes.map(({ key, text, now, before }) => (
                            <li key={key} className="border-b border-line py-3">
                                <p>{text}</p>
                                <p className="text-[15px] text-soft">{[...before, now].map(med => `${med.name} ${med.dosage}, ${prescribedBy(med)}`).join('; ')}</p>
                            </li>
                        ))}
                    </ul>
                </Part>
            )}

            {stopped.length > 0 && (
                <Part title="Not taken anymore, says the patient">
                    <p>{stopped.map(med => `${med.name}${med.doctor_name ? ` from ${formatDoctorName(med.doctor_name)}` : ''} (since ${formatDate(med.until)})`).join(', ')}</p>
                </Part>
            )}

            {pressure.length > 0 && (
                <Part title="Blood pressure">
                    <p className="tabular-nums">{pressure.map(({ date, systolic, diastolic }, i) => <span key={i}>{i > 0 && ', before that '}<b className="font-medium">{systolic}/{diastolic}</b> on {formatDate(date)}</span>)}</p>
                </Part>
            )}

            {flagged.length > 0 && (
                <Part title="Lab results outside the normal range">
                    <LabTable results={flagged} />
                </Part>
            )}
        </>
    );
};

export default DoctorSummary;
