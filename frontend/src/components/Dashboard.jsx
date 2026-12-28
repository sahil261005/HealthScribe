import { useEffect, useState } from 'react';
import { Share2, TriangleAlert, X } from 'lucide-react';
import { toast } from 'sonner';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { findProblems } from '../safety';
import { doctorKey, formatDate, getVitals, joinWords } from '../utils';
import DoctorComparison from './DoctorComparison';
import FirstRecord from './FirstRecord';
import HealthNow from './HealthNow';
import LabResults, { latestResults } from './LabResults';
import MedicineHistory from './MedicineHistory';
import SafetySection from './SafetySection';
import SampleButton from './SampleButton';
import ShareDialog from './ShareDialog';
import VisitList from './VisitList';

const SafetyAlert = ({ warnings, notChecked, onDismiss }) => (
    <div role="alert" className="bg-white border-l-4 border-alert rounded-r-lg px-5 py-5 flex gap-4 mb-10">
        <TriangleAlert className="text-alert shrink-0 mt-0.5" size={22} aria-hidden="true" />
        <div className="flex-1">
            {warnings.length > 0 && (
                <>
                    <p className="font-medium">Ask your doctor or pharmacist before you take this</p>
                    <ul className="mt-1.5 space-y-1">{warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul>
                </>
            )}
            {/* no warnings doesn't mean it's safe if the medicine is not in the database */}
            {notChecked.length > 0 && (
                <p className={warnings.length > 0 ? 'mt-3' : ''}>
                    We could not fully check {joinWords(notChecked)}. Please ask your doctor or pharmacist.
                </p>
            )}
        </div>
        <button type="button" onClick={onDismiss} className="icon-btn -mt-1.5 -mr-2" aria-label="Dismiss"><X size={18} /></button>
    </div>
);

const Jump = ({ to, isAlert, children }) => (
    <button
        type="button"
        onClick={() => document.getElementById(to)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        className={`text-left underline underline-offset-[5px] decoration-1 ${isAlert ? 'text-alert decoration-alert/40 hover:decoration-alert' : 'decoration-ink/30 hover:decoration-ink'}`}
    >
        {children}
    </button>
);

// the whole dashboard in a few sentences, every part of it jumps to the place with the details
const Overview = ({ records, doctorCount, problemCount }) => {
    const pressure = records.map(getVitals).filter(v => v.systolic && v.diastolic);
    const last = pressure[0];
    const first = pressure[pressure.length - 1];
    const change = pressure.length > 1 ? last.systolic - first.systolic : 0;
    const flagged = latestResults(records).filter(lab => lab.flag).length;

    return (
        <p className="font-display text-[clamp(20px,2.1vw,25px)] leading-[1.45] tracking-tight mt-4 max-w-[54ch]">
            <Jump to="visits">{records.length} {records.length === 1 ? 'visit' : 'visits'}</Jump>
            {doctorCount > 0 && ` with ${doctorCount} ${doctorCount === 1 ? 'doctor' : 'doctors'}`}, the last one on {formatDate(records[0].date)}.
            {change !== 0 && <> Your blood pressure went {change < 0 ? 'down' : 'up'} from {first.systolic}/{first.diastolic} to {last.systolic}/{last.diastolic}.</>}
            {problemCount > 0 && <> <Jump to="safety" isAlert>{problemCount} {problemCount === 1 ? 'thing' : 'things'} about your medicines</Jump> to ask your doctor.</>}
            {flagged > 0 && <> <Jump to="labs">{flagged} lab {flagged === 1 ? 'result' : 'results'}</Jump> {flagged === 1 ? 'is' : 'are'} outside the normal range.</>}
        </p>
    );
};

const Dashboard = ({ refreshKey, onAdd, safety, onDismissSafety, visitToOpen, isCovered }) => {
    const { user } = useAuth();
    const [records, setRecords] = useState([]);
    const [allergies, setAllergies] = useState([]);
    const [check, setCheck] = useState(null); // every medicine with its status, and what clashes
    const [status, setStatus] = useState('loading'); // loading, ready or error
    const [isShareOpen, setIsShareOpen] = useState(false);
    const [openVisitId, setOpenVisitId] = useState(null);
    const [selectedId, setSelectedId] = useState(null); // visit on the time line, null = the last one
    const [checkStatus, setCheckStatus] = useState('loading'); // loading, done or failed

    const loadRecords = async () => {
        try {
            const [recordsResponse, profileResponse] = await Promise.all([api.get('save_record/'), api.get('auth/profile/')]);
            // newest first, everything below depends on this order
            setRecords([...recordsResponse.data].sort((a, b) => new Date(b.date) - new Date(a.date)));
            setAllergies((profileResponse.data.known_allergies || '').split(',').map(a => a.trim()).filter(Boolean));
            setStatus('ready');
        } catch (error) {
            console.error('Failed to fetch records:', error);
            setStatus('error');
        }
    };

    const loadCheck = async () => {
        try {
            const response = await api.get('safety/');
            setCheck(response.data);
            setCheckStatus('done');
        } catch (error) {
            console.error('Failed to load the safety check:', error);
            setCheckStatus('failed');
        }
    };

    const load = () => {
        loadRecords();
        loadCheck();
    };

    useEffect(() => {
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- load is new on every render, only a new record matters
    }, [refreshKey]);

    // the server decides which medicines match an allergy, so ask it again
    const handleAllergies = (list) => {
        setAllergies(list);
        load();
    };

    // "still taking this?" the answer changes what is compared, so we get the whole check back
    const handleTaking = async (id, taking) => {
        try {
            const response = await api.post(`medicines/${id}/`, { taking });
            setCheck(response.data);
            const { name } = response.data.medicines.find(med => med.id === id);
            // easy to press by accident, and then it's not checked anymore
            if (!taking) toast(`${name} is marked as stopped`, { action: { label: 'Undo', onClick: () => handleTaking(id, true) } });
        } catch {
            toast.error('Could not save your answer. Please try again.');
        }
    };

    const openVisit = (id) => {
        setOpenVisitId(id);
        // wait until the visit is open before scrolling to it
        setTimeout(() => {
            document.getElementById(`visit-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
    };

    // somebody clicked on a source in the chat
    useEffect(() => {
        if (visitToOpen) openVisit(visitToOpen.id);
    }, [visitToOpen]);

    if (status === 'loading') {
        return (
            <div role="status" className="py-14 animate-pulse">
                <span className="sr-only">Loading your records</span>
                <div className="h-14 w-72 bg-ink/10 rounded" />
                <div className="h-[380px] bg-white rounded-lg mt-12" />
            </div>
        );
    }

    if (status === 'error') {
        return (
            <div role="alert" className="py-24">
                <h1 className="text-[44px]">We can't reach your records</h1>
                <p className="text-soft mt-4 mb-7 max-w-[52ch]">They are safe, the server just didn't answer. It can take a minute to wake up.</p>
                <button type="button" onClick={() => { setStatus('loading'); load(); }} className="btn btn-primary">Try again</button>
            </div>
        );
    }

    if (records.length === 0) return <FirstRecord onAdd={onAdd} allergies={allergies} onAllergiesChange={setAllergies} />;

    const doctorCount = new Set(records.map(r => doctorKey(r.doctor_name)).filter(Boolean)).size;
    const hasSafetyNote = safety && (safety.warnings.length > 0 || safety.notChecked?.length > 0);
    const username = user?.first_name || user?.username;
    const name = username ? username.charAt(0).toUpperCase() + username.slice(1) : 'Your';

    return (
        <div className="pt-10 pb-24">
            <header className="flex flex-wrap items-start justify-between gap-x-10 gap-y-6 mb-8">
                <div>
                    <h1 className="text-[clamp(40px,6vw,64px)] [overflow-wrap:anywhere]">{name}'s records</h1>
                    <Overview records={records} doctorCount={doctorCount} problemCount={findProblems(check).length} />
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                    <SampleButton label="See a sample patient" />
                    <button type="button" onClick={() => setIsShareOpen(true)} className="btn btn-line"><Share2 size={17} />Share with a doctor</button>
                </div>
            </header>

            {hasSafetyNote && <SafetyAlert warnings={safety.warnings} notChecked={safety.notChecked || []} onDismiss={onDismissSafety} />}

            <div className="space-y-20">
                <HealthNow records={records} selectedId={selectedId ?? records[0].id} onSelect={setSelectedId} onOpenVisit={openVisit} isPaused={isCovered} />
                <SafetySection
                    check={check}
                    status={checkStatus}
                    onRetry={loadCheck}
                    onTaking={handleTaking}
                    allergies={allergies}
                    onAllergiesChange={handleAllergies}
                    onOpenVisit={openVisit}
                    isPaused={isCovered}
                />
                <DoctorComparison check={check} onTaking={handleTaking} onOpenVisit={openVisit} onShare={() => setIsShareOpen(true)} />
                <MedicineHistory records={records} medicines={check?.medicines} onTaking={handleTaking} onOpenVisit={openVisit} selectedId={selectedId} />
                <LabResults records={records} onOpenVisit={openVisit} />
                <VisitList records={records} openId={openVisitId} onToggle={setOpenVisitId} onDeleted={load} />
            </div>

            <ShareDialog open={isShareOpen} onClose={() => setIsShareOpen(false)} />
        </div>
    );
};

export default Dashboard;
