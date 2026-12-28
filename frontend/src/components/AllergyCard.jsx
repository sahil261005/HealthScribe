import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import api from '../api';
import AllergyHint from './AllergyHint';
import Modal from './Modal';

// new medicines are checked against this list, so the user has to be able to fix it
const AllergyCard = ({ allergies, onChange }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [draft, setDraft] = useState([]);
    const [newAllergy, setNewAllergy] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState('');

    const startEditing = () => {
        setDraft(allergies);
        setNewAllergy('');
        setError('');
        setIsEditing(true);
    };

    const addAllergy = () => {
        const name = newAllergy.trim();
        if (name && !draft.some(a => a.toLowerCase() === name.toLowerCase())) setDraft([...draft, name]);
        setNewAllergy('');
    };

    // puts the right spelling in the place of the wrong one, but not twice in the list
    const replace = (list, wrong, right) => [...new Set(list.map(a => (a === wrong ? right : a)))];

    const save = async (list) => {
        setIsSaving(true);
        try {
            const response = await api.patch('auth/profile/', { known_allergies: list });
            onChange(response.data.known_allergies.split(',').filter(Boolean));
            setIsEditing(false);
            toast('Allergies updated');
        } catch {
            setError('Could not save the list. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    // someone may type a name and press save without pressing add first
    const handleSave = () => save(newAllergy.trim() ? [...draft, newAllergy.trim()] : draft);

    return (
        <div>
            <div className="flex items-center justify-between">
                <h3 className="font-sans text-[15px] font-medium tracking-normal">Allergies</h3>
                <button type="button" onClick={startEditing} className="link text-[15px]">Edit</button>
            </div>
            {allergies.length > 0 ? (
                <p className="font-display text-[26px] leading-tight mt-2 text-alert">{allergies.join(', ')}</p>
            ) : (
                <p className="text-soft mt-2">None on file. Add yours so new medicines can be checked against them.</p>
            )}
            {!isEditing && allergies.map(allergy => (
                <AllergyHint key={allergy} name={allergy} onlySuggestions onReplace={(right) => save(replace(allergies, allergy, right))} />
            ))}
            {!isEditing && error && <p role="alert" className="text-alert mt-2">{error}</p>}

            <Modal open={isEditing} onClose={() => setIsEditing(false)} title="Your allergies">
                <div className="px-6 pb-6">
                    <p className="text-soft mt-1 mb-5">Every new medicine is checked against your medicine allergies. Food and other allergies are saved for your doctor, but we can't check those.</p>
                    <ul className="mb-4">
                        {draft.map(allergy => (
                            <li key={allergy} className="border-b border-line py-1">
                                <div className="flex items-center justify-between">
                                    {allergy}
                                    <button type="button" onClick={() => setDraft(draft.filter(a => a !== allergy))} className="icon-btn" aria-label={`Remove ${allergy}`}><X size={18} /></button>
                                </div>
                                <AllergyHint name={allergy} onReplace={(right) => setDraft(replace(draft, allergy, right))} />
                            </li>
                        ))}
                    </ul>
                    <div className="flex gap-2">
                        <input
                            value={newAllergy}
                            onChange={(e) => setNewAllergy(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') addAllergy(); }}
                            placeholder="For example, penicillin"
                            aria-label="New allergy"
                            className="field"
                        />
                        <button type="button" onClick={addAllergy} className="btn btn-line"><Plus size={18} />Add</button>
                    </div>
                    {error && <p role="alert" className="text-alert mt-3">{error}</p>}
                    <div className="flex justify-end gap-2 mt-6">
                        <button type="button" onClick={() => setIsEditing(false)} className="btn btn-line">Cancel</button>
                        <button type="button" onClick={handleSave} disabled={isSaving} className="btn btn-primary">{isSaving ? 'Saving...' : 'Save list'}</button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default AllergyCard;
