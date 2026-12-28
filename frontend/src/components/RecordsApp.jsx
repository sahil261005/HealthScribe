import { useState } from 'react';
import { LogOut, MessageSquareText, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import AddRecord from './AddRecord';
import ChatInterface from './ChatInterface';
import Dashboard from './Dashboard';
import Logo from './Logo';

// everything you see after logging in. it's removed from the page on logout, so nothing
// (like medicine warnings) is left over for the next person who logs in
const RecordsApp = () => {
    const { logout, user, closeSample, hasOwnLogin } = useAuth();
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [droppedFile, setDroppedFile] = useState(null); // dropped on the empty dashboard
    const [isChatOpen, setIsChatOpen] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const [visitToOpen, setVisitToOpen] = useState(null); // chosen in the chat, like { id: 12 }

    // the warnings stay until the user closes them, also after a reload
    const safetyKey = `safety_${user?.username}`;
    const [safety, setSafety] = useState(() => JSON.parse(sessionStorage.getItem(safetyKey) || 'null'));

    const changeSafety = (value) => {
        setSafety(value);
        if (value) sessionStorage.setItem(safetyKey, JSON.stringify(value));
        else sessionStorage.removeItem(safetyKey);
    };

    const openAdd = (file = null) => {
        setDroppedFile(file);
        setIsAddOpen(true);
    };

    const handleSaved = ({ warnings, notChecked }) => {
        setIsAddOpen(false);
        // add to the old warnings, the user may not have read them yet
        changeSafety({
            warnings: [...new Set([...(safety?.warnings || []), ...warnings])],
            notChecked: [...new Set([...(safety?.notChecked || []), ...notChecked])],
        });
        setRefreshKey(key => key + 1);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        toast('Record saved');
    };

    const handleOpenVisit = (id) => {
        // on smaller screens the chat covers the visits
        if (window.innerWidth < 1280) setIsChatOpen(false);
        setVisitToOpen({ id });
    };

    const handleSignup = () => {
        logout();
        window.location.hash = 'signup';
    };

    const handleBack = () => {
        window.scrollTo(0, 0);
        closeSample();
    };

    return (
        <div className={`min-h-dvh transition-[padding] duration-300 ${isChatOpen ? 'xl:pr-[420px]' : ''}`}>
            {user?.is_sample && (
                <div className="bg-ink text-white">
                    <div className="max-w-page mx-auto px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[15px]">
                        <p>{user.first_name} is a made-up patient. This copy is only yours, so try everything. It gets deleted later.</p>
                        <button type="button" onClick={hasOwnLogin ? handleBack : handleSignup} className="underline underline-offset-4 decoration-white/50 hover:decoration-white">{hasOwnLogin ? 'Back to my records' : 'Create your own account'}</button>
                    </div>
                </div>
            )}
            <header className="sticky top-0 z-30 bg-paper border-b border-line">
                <div className="max-w-page mx-auto px-4 sm:px-8 h-[68px] flex items-center justify-between gap-3">
                    <a href="#home" aria-label="HealthScribe home"><Logo /></a>
                    <div className="flex items-center gap-1.5 sm:gap-2">
                        <button type="button" onClick={() => setIsChatOpen(!isChatOpen)} aria-expanded={isChatOpen} aria-label="Ask your records" className="btn btn-line px-3 sm:px-4">
                            <MessageSquareText size={18} /><span className="hidden md:inline">Ask your records</span>
                        </button>
                        <button type="button" onClick={() => openAdd()} aria-label="Add a record" className="btn btn-primary px-3 sm:px-4">
                            <Plus size={18} /><span className="hidden sm:inline">Add a record</span>
                        </button>
                        <button type="button" onClick={logout} className="icon-btn" aria-label="Log out" title="Log out"><LogOut size={18} /></button>
                    </div>
                </div>
            </header>

            <main className="max-w-page mx-auto px-4 sm:px-8">
                <Dashboard
                    refreshKey={refreshKey}
                    onAdd={openAdd}
                    safety={safety}
                    onDismissSafety={() => changeSafety(null)}
                    visitToOpen={visitToOpen}
                    isCovered={isAddOpen}
                />
            </main>

            <AddRecord open={isAddOpen} firstFile={droppedFile} onClose={() => setIsAddOpen(false)} onSaved={handleSaved} />
            <ChatInterface open={isChatOpen} onClose={() => setIsChatOpen(false)} onOpenVisit={handleOpenVisit} />
        </div>
    );
};

export default RecordsApp;
