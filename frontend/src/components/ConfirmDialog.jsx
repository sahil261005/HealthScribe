import { useState } from 'react';
import Modal from './Modal';

// replaces window.confirm(). onConfirm can be async, the button waits for it
const ConfirmDialog = ({ open, title, text, confirmLabel, onConfirm, onClose }) => {
    const [isWorking, setIsWorking] = useState(false);

    const handleConfirm = async () => {
        setIsWorking(true);
        await onConfirm();
        setIsWorking(false);
    };

    return (
        <Modal open={open} onClose={onClose} title={title} className="w-[440px]">
            <div className="px-6 pb-6">
                <p className="text-soft mt-1 mb-6">{text}</p>
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onClose} className="btn btn-line">Keep it</button>
                    <button type="button" onClick={handleConfirm} disabled={isWorking} className="btn btn-danger">
                        {isWorking ? 'Working...' : confirmLabel}
                    </button>
                </div>
            </div>
        </Modal>
    );
};

export default ConfirmDialog;
