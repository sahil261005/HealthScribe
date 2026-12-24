import { useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';

// one click and you are in the app, with your own copy of a made up patient. no account needed
const SampleButton = ({ className = 'btn btn-line' }) => {
    const { openSample } = useAuth();
    const [isLoading, setIsLoading] = useState(false);
    const [isSlow, setIsSlow] = useState(false);

    const handleClick = async () => {
        setIsLoading(true);
        const timer = setTimeout(() => setIsSlow(true), 5000);
        const result = await openSample();
        clearTimeout(timer);
        if (result.success) {
            window.location.hash = 'records';
        } else {
            toast.error(result.error);
            setIsLoading(false);
            setIsSlow(false);
        }
    };

    let text = 'Try it with a sample patient';
    if (isSlow) text = 'Waking up the server, up to a minute...';
    else if (isLoading) text = 'Getting the records ready...';

    return <button type="button" onClick={handleClick} disabled={isLoading} aria-live="polite" className={className}>{text}</button>;
};

export default SampleButton;
