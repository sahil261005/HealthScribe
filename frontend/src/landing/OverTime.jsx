import { useState } from 'react';
import { LabTable } from '../components/LabResults';
import MedicineHistory from '../components/MedicineHistory';
import { PressureTimeline, SmallTrend } from '../components/VitalsCharts';
import { VISITS } from './sampleVisits';

const RECORDS = VISITS.map(visit => ({
    id: visit.id,
    date: visit.date,
    doctor_name: visit.doctor,
    medicines: visit.medicines.map(([name, dosage, reason]) => ({ name, dosage, reason })),
}));

// in the app the server works this out
const STATUS = { 'Telma AM': 'active', 'Pan 40': 'ask', 'Azithral 500': 'finished', 'Zerodol P': 'finished', 'Telma 40': 'replaced', 'Amlong 5': 'replaced' };
const UNTIL = { 'Azithral 500': '2026-12-15', 'Zerodol P': '2026-12-03' };
const MEDICINES = RECORDS.flatMap(record => record.medicines.map(({ name }) => ({ record_id: record.id, name, status: STATUS[name] || 'stopped', until: UNTIL[name] })));

// the charts want the oldest visit first
const PRESSURE = VISITS.filter(visit => visit.bp).reverse().map(visit => {
    const [systolic, diastolic] = visit.bp.split('/').map(Number);
    return { id: visit.id, date: visit.date, doctor_name: visit.doctor, systolic, diastolic };
});
const PULSE = PRESSURE.map((point, i) => ({ ...point, value: [92, 88, 96, 82, 79, 77, 74, 72, 74][i] }));
const TEMPERATURE = PRESSURE.map((point, i) => ({ ...point, value: [98.4, 98.6, 101.2, 98.6, 98.3, 98.5, 98.4, 98.6, 98.8][i] }));

const LABS = [
    { name: 'Cholesterol', value: '212 mg/dL', ref_range: '< 200', flag: 'High' },
    { name: 'Fasting glucose', value: '104 mg/dL', ref_range: '70 - 100', flag: 'High' },
    { name: 'Hemoglobin', value: '14.1 g/dL', ref_range: '13.0 - 17.0', flag: '' },
    { name: 'Creatinine', value: '0.9 mg/dL', ref_range: '0.7 - 1.3', flag: '' },
];

// these are the real parts of the app, only the patient is made up
const OverTime = () => {
    const [visitId, setVisitId] = useState(PRESSURE[PRESSURE.length - 1].id);
    const selected = PRESSURE.find(visit => visit.id === visitId);
    const lower = PRESSURE[0].systolic - selected.systolic;

    return (
        <section id="over-time" className="max-w-page mx-auto px-5 sm:px-8 py-28 sm:py-36">
            <div className="grid lg:grid-cols-[1.1fr_1fr] gap-x-20 gap-y-6 items-end">
                <h2 className="text-[clamp(36px,5vw,60px)] max-w-[13ch]">Loose pages turn into a history</h2>
                <p className="text-lg text-soft max-w-[48ch]">
                    One reading says little. After a few visits you see if the tablets are working, which results are out of range, and when a medicine was started or replaced. This is the real dashboard, with a made-up patient.
                </p>
            </div>

            <div className="grid lg:grid-cols-[1.35fr_1fr] gap-5 mt-16">
                <div className="bg-white rounded-lg px-5 sm:px-7 py-6 flex flex-col">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <h3 className="text-[23px]">Blood pressure</h3>
                        <p className="tabular-nums">
                            {selected.doctor_name}
                            <span className={`ml-2.5 rounded-full px-2.5 py-0.5 font-medium text-[15px] ${lower ? 'bg-ok text-white' : 'border border-ink/30'}`}>{lower ? `${lower} lower than at first` : 'first visit'}</span>
                        </p>
                    </div>
                    <p className="text-soft mt-1 mb-5">Drag the handle to go back to any visit. The other charts move with it.</p>
                    <PressureTimeline visits={PRESSURE} selectedId={visitId} onSelect={setVisitId} />
                </div>
                <div className="bg-white rounded-lg px-5 sm:px-7 py-6 flex flex-col justify-between gap-6">
                    <div>
                        <h3 className="text-[23px]">Pulse and temperature</h3>
                        <p className="text-soft mt-1">Read from the same prescriptions. You don't type in anything.</p>
                    </div>
                    <SmallTrend title="Pulse" unit="per minute" points={PULSE} selectedId={visitId} onSelect={setVisitId} />
                    <SmallTrend title="Temperature" unit="°F" points={TEMPERATURE} selectedId={visitId} onSelect={setVisitId} />
                </div>
            </div>

            <div className="bg-white rounded-lg px-5 sm:px-7 pt-6 pb-2 mt-5">
                <h3 className="text-[23px]">Lab results</h3>
                <p className="text-soft mt-1 mb-2">The ranges are the ones printed on your own report, and what is too high or too low comes first.</p>
                <LabTable results={LABS} />
            </div>

            <div className="mt-20">
                <MedicineHistory records={RECORDS} medicines={MEDICINES} selectedId={visitId} />
            </div>
        </section>
    );
};

export default OverTime;
