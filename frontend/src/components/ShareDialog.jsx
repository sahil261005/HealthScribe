import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import api from '../api';
import { formatDate } from '../utils';
import Modal from './Modal';

const ShareDialog = ({ open, onClose }) => {
    const [link, setLink] = useState(null);
    const [message, setMessage] = useState('');

    useEffect(() => {
        if (!open) return;
        const createLink = async () => {
            setMessage('');
            try {
                const response = await api.post('share/generate/');
                setLink({
                    url: `${window.location.origin}/?token=${response.data.token}`,
                    expiresAt: response.data.expires_at,
                });
            } catch {
                setMessage('Could not create a link. Please close this and try again.');
            }
        };
        createLink();
    }, [open]);

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(link.url);
            setMessage('Link copied');
        } catch {
            setMessage('Your browser blocked copying. Select the link and copy it yourself.');
        }
    };

    // turns off the share link, anyone who has the old link can't open it anymore
    const handleDisable = async () => {
        try {
            await api.delete('share/generate/');
            setLink(null);
            setMessage('The link is off. Nobody can open it anymore.');
        } catch {
            setMessage('Could not turn off the link. Please try again.');
        }
    };

    return (
        <Modal open={open} onClose={onClose} title="Show it to your doctor" className="w-[640px]">
            <div className="px-6 pb-6">
                <p className="text-soft mt-1 mb-6 max-w-[52ch]">
                    They see one page first: what you take now, your allergies, what clashes and what other doctors changed. All your visits are below it.
                    Anyone with this link can read this, without an account. Transcripts of recordings are not included.
                </p>
                {link && (
                    <div className="grid sm:grid-cols-[200px_1fr] gap-6 items-center">
                        {/* QR code is made in the browser - before we sent the link to a
                            third party QR website, which leaked the private link to them */}
                        <QRCodeSVG value={link.url} size={200} fgColor="#0F1E2B" title="QR code for your records" className="mx-auto" />
                        <div>
                            <label htmlFor="share-link" className="field-label">Private link</label>
                            <input id="share-link" value={link.url} readOnly onFocus={(e) => e.target.select()} className="field" />
                            <p className="text-sm text-soft mt-2">Works until {formatDate(link.expiresAt)}.</p>
                            <div className="flex flex-wrap gap-2 mt-5">
                                <button type="button" onClick={handleCopy} className="btn btn-primary">Copy link</button>
                                <a href={link.url} target="_blank" rel="noreferrer" className="btn btn-line">See what they see</a>
                                <button type="button" onClick={handleDisable} className="btn text-alert hover:bg-alert-wash">Turn off link</button>
                            </div>
                        </div>
                    </div>
                )}
                {!link && !message && <p className="text-soft">Creating your link...</p>}
                <p role="status" className="mt-4 min-h-[24px]">{message}</p>
            </div>
        </Modal>
    );
};

export default ShareDialog;
