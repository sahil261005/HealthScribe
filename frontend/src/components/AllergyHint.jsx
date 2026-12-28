import { useEffect, useState } from 'react';
import api from '../api';

// an allergy with a typo is never found in a medicine, so we ask "Did you mean ...?".
// it's only a question, the user decides. if the check fails we show nothing
const AllergyHint = ({ name, onReplace, onlySuggestions = false }) => {
    const [answer, setAnswer] = useState(null);
    const search = (name || '').trim();

    useEffect(() => {
        if (search.length < 3) return;
        const controller = new AbortController();
        const timer = setTimeout(() => {
            api.get('allergies/check/', { params: { name: search }, signal: controller.signal })
                .then(response => setAnswer({ ...response.data, search }))
                .catch(() => {});
        }, 400);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [search]);

    if (answer?.search !== search || answer.known) return null;
    if (answer.suggestion) {
        return (
            <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[15px] mt-1.5 mb-2">
                <span>We don't know "{search}". Did you mean <strong className="font-semibold">{answer.suggestion}</strong>?</span>
                <button type="button" onClick={() => onReplace(answer.suggestion)} className="btn btn-line btn-small">Use {answer.suggestion}</button>
            </div>
        );
    }
    if (onlySuggestions) return null;
    return <p role="status" className="text-sm text-soft mt-1.5 mb-2">We can't check this one against your medicines. Is it spelled right? Your doctor will still see it.</p>;
};

export default AllergyHint;
