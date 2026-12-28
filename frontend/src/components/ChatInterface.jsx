import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUp, FileText, X } from 'lucide-react';
import { aiService } from '../api';

const SUGGESTIONS = [
    'Is my blood pressure getting better?',
    'When did I last take an antibiotic?',
    'Do any of my medicines clash?',
];

// the model writes [visit 12] behind a fact, sometimes (from visit 12). we show it as a small button that opens this visit
const WithSources = ({ text, onOpenVisit }) => (
    text.split(/\s*([[(](?:from )?visits? \d[^\])]*[\])])/g).map((part, i) => {
        if (i % 2 === 0) return part;
        return (part.match(/\d+/g) || []).map(id => (
            <button key={`${i}-${id}`} type="button" onClick={() => onOpenVisit(Number(id))} title="Open this visit" aria-label="Open this visit" className="inline-grid place-items-center w-6 h-6 -my-1 rounded text-blue align-middle hover:bg-paper">
                <FileText size={15} aria-hidden="true" />
            </button>
        ));
    })
);

// the model answers with a bit of markdown. we only handle **bold** and lists,
// and build normal react elements (no innerHTML), so an answer can never run code
const FormattedText = ({ text, onOpenVisit }) => (
    // while the answer is still being written, the last [visit 12] can be cut in half
    text.replace(/\[[^\]]*$/, '').split('\n').filter(line => line.trim()).map((line, i) => {
        const isListItem = /^\s*([-*•]|\d+\.)\s+/.test(line);
        const parts = line.replace(/^\s*[-*•]\s+/, '').replace(/^#+\s*/, '').split(/\*\*(.+?)\*\*/g);
        return (
            <p key={i} className={isListItem ? 'pl-4 relative before:content-[""] before:absolute before:left-0 before:top-[0.68em] before:w-1.5 before:h-px before:bg-soft' : ''}>
                {parts.map((part, j) => (j % 2 ? <strong key={j} className="font-semibold">{part}</strong> : <WithSources key={j} text={part} onOpenVisit={onOpenVisit} />))}
            </p>
        );
    })
);

const ChatInterface = ({ open, onClose, onOpenVisit }) => {
    const [chatMessages, setChatMessages] = useState([]);
    const [userInput, setUserInput] = useState('');
    const [isWaiting, setIsWaiting] = useState(false); // nothing of the answer is here yet
    const [step, setStep] = useState(''); // what the server is doing right now
    const [isAnswering, setIsAnswering] = useState(false); // true until the whole answer is here
    const [announcement, setAnnouncement] = useState('');
    const listRef = useRef(null);
    const inputRef = useRef(null);

    // follow the answer while it's being written, but not if the user scrolled up to read something
    useEffect(() => {
        const list = listRef.current;
        if (!list) return;
        const distance = list.scrollHeight - list.scrollTop - list.clientHeight;
        if (distance < 160) list.scrollTop = list.scrollHeight;
    }, [chatMessages, isWaiting]);

    useEffect(() => {
        if (open) inputRef.current?.focus();
    }, [open]);

    const handleSendMessage = async (question) => {
        const text = (question || userInput).trim();
        // a second question now would mix up the two answers
        if (!text || isAnswering) return;

        setChatMessages(prev => [...prev, { sender: 'user', text }]);
        setUserInput('');
        setIsWaiting(true);
        setStep('Looking through your records');
        setIsAnswering(true);

        let answer = '';
        // the first piece adds a new message, after that the same message gets longer
        const addToAnswer = (piece) => {
            const isFirst = answer === '';
            answer += piece;
            setIsWaiting(false);
            setChatMessages(prev => [...(isFirst ? prev : prev.slice(0, -1)), { sender: 'bot', text: answer }]);
        };

        try {
            // the server knows who we are from the login token
            const response = await aiService.post('/chat/stream', { query: text }, { adapter: 'fetch', responseType: 'stream' });

            const reader = response.data.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                // a line can arrive in two halves, so the last one waits for the rest
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop();
                for (const line of lines) {
                    const data = line.replace(/^data:/, '').trim();
                    if (!data || data === '[DONE]') continue;
                    const { chunk, step: newStep } = JSON.parse(data);
                    if (newStep) setStep(newStep);
                    if (chunk) addToAnswer(chunk);
                }
            }
            if (!answer) addToAnswer('No answer came back. Please try again.');
        } catch (error) {
            console.error('Chat failed:', error);
            addToAnswer(answer ? '\n\n[Connection lost]' : (error.friendlyMessage || 'The assistant is not available right now. Please try again in a minute.'));
        } finally {
            setIsWaiting(false);
            setIsAnswering(false);
            // screen readers get the finished answer once, not every little piece of it
            setAnnouncement(answer.replace(/\s*\[visit[^\]]*\]/g, ''));
        }
    };

    const handleClearChat = async () => {
        try {
            await aiService.post('/chat/clear');
            setChatMessages([]);
        } catch (error) {
            setChatMessages(prev => [...prev, { sender: 'bot', text: error.friendlyMessage || 'Could not clear the chat. Please try again.' }]);
        }
    };

    const handleKeyDown = (e) => {
        // isComposing: with a hindi or marathi keyboard, enter also picks a word
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            handleSendMessage();
        }
    };

    return (
        <AnimatePresence>
            {open && (
                <motion.aside
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                    className="fixed z-40 inset-y-0 right-0 w-full sm:w-[420px] bg-white border-l border-line flex flex-col"
                    aria-label="Ask your records"
                    onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
                >
                    <div className="h-[68px] shrink-0 flex items-center justify-between pl-5 pr-3 border-b border-line">
                        <h2 className="text-xl">Ask your records</h2>
                        <div className="flex items-center gap-1">
                            {chatMessages.length > 0 && <button type="button" onClick={handleClearChat} disabled={isAnswering} className="btn btn-small text-soft hover:text-ink">Clear</button>}
                            <button type="button" onClick={onClose} className="icon-btn" aria-label="Close"><X size={20} /></button>
                        </div>
                    </div>

                    <div ref={listRef} className="flex-1 overflow-y-auto overscroll-contain px-5 py-6 space-y-5">
                        {chatMessages.length === 0 && (
                            <div>
                                <p className="text-soft mb-4">Answers come only from the records you saved. If something isn't in there, it says so.</p>
                                <ul className="border-t border-line">
                                    {SUGGESTIONS.map(question => (
                                        <li key={question} className="border-b border-line">
                                            <button type="button" onClick={() => handleSendMessage(question)} className="w-full text-left py-3.5 hover:text-blue transition-colors">{question}</button>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {chatMessages.map((msg, idx) => (
                            <motion.div
                                key={idx}
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.18 }}
                                className={msg.sender === 'user' ? 'ml-auto w-fit max-w-[85%] bg-blue text-white rounded-lg rounded-br-sm px-4 py-2.5' : 'space-y-2 max-w-[95%]'}
                            >
                                {msg.sender === 'user' ? msg.text : <FormattedText text={msg.text} onOpenVisit={onOpenVisit} />}
                            </motion.div>
                        ))}

                        {isWaiting && (
                            <p className="text-soft flex items-center gap-2">
                                {step}
                                <span className="flex gap-1" aria-hidden="true">
                                    {[0, 0.15, 0.3].map(delay => <span key={delay} className="w-1.5 h-1.5 rounded-full bg-soft" style={{ animation: `typing 1.1s ${delay}s infinite` }} />)}
                                </span>
                            </p>
                        )}
                    </div>
                    <p className="sr-only" role="status">{announcement}</p>

                    <div className="p-4 border-t border-line">
                        <div className="flex gap-2">
                            <input
                                ref={inputRef}
                                className="field"
                                placeholder="Ask about a medicine, visit or reading"
                                aria-label="Your question"
                                maxLength={2000}
                                value={userInput}
                                onChange={e => setUserInput(e.target.value)}
                                onKeyDown={handleKeyDown}
                            />
                            <button type="button" onClick={() => handleSendMessage()} disabled={isAnswering || !userInput.trim()} className="btn btn-primary px-3" aria-label="Send"><ArrowUp size={20} /></button>
                        </div>
                        <p className="text-sm text-soft mt-2.5">It can make mistakes and is not a doctor.</p>
                    </div>
                </motion.aside>
            )}
        </AnimatePresence>
    );
};

export default ChatInterface;
