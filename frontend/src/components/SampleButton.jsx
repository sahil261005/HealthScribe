import { useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';

// one click and you are in the app, with your own copy of a made up patient. no account needed,
// and if you have one, your own records stay as they are
const SampleButton = ({ className = 'btn btn-line', label = 'Try it with a sample patient' }) => {
    const { openSample, user } = useAuth();
    const [isLoading, setIsLoading] = useState(false);
    const [isSlow, setIsSlow] = useState(false);

    const handleClick = async () => {
        setIsLoading(true);
        const timer = setTimeout(() => setIsSlow(true), 5000);
        const result = await openSample();
        clearTimeout(timer);
        if (result.success) {
            window.location.hash = 'records';
            window.scrollTo(0, 0);
        } else {
            toast.error(result.error);
            setIsLoading(false);
            setIsSlow(false);
        }
    };

    if (user?.is_sample) return null; // already there

    let text = label;
    if (isSlow) text = 'Waking up the server, up to a minute...';
    else if (isLoading) text = 'Getting the records ready...';

    return <button type="button" onClick={handleClick} disabled={isLoading} aria-live="polite" className={className}>{text}</button>;
};

export default SampleButton;
