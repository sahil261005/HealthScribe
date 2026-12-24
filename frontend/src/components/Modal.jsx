import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

// popup based on the browser's own <dialog>. showModal() already keeps the keyboard focus
// inside and closes on Escape.
// isPage makes it as big as the screen, aside is extra content for the header
const Modal = ({ open, onClose, title, children, className = 'w-[520px]', isPage = false, aside }) => {
    const dialogRef = useRef(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!open || !dialog) return;

        const opener = document.activeElement;
        dialog.showModal();
        dialog.focus(); // otherwise the close button gets the focus ring right away
        // the page behind should not scroll while the popup is open
        const before = document.body.style.overflow; // there can be another popup under this one
        document.body.style.overflow = 'hidden';
        return () => {
            dialog.close();
            document.body.style.overflow = before;
            // react already removed the dialog here, so the browser can't do this by itself
            opener?.focus({ preventScroll: true });
        };
    }, [open]);

    if (!open) return null;

    return (
        <dialog
            ref={dialogRef}
            tabIndex={-1}
            className={`outline-none ${isPage ? 'popup-page' : `popup ${className}`}`}
            aria-label={title}
            onCancel={(e) => {
                // let react close it, otherwise the state and the dialog don't match anymore
                e.preventDefault();
                onClose();
            }}
            onMouseDown={(e) => {
                if (!isPage && e.target === dialogRef.current) onClose();
            }}
        >
            {isPage ? (
                <div className="min-h-full flex flex-col">
                    <div className="sticky top-0 z-20 bg-paper border-b border-line">
                        <div className="max-w-page mx-auto h-[67px] px-4 sm:px-8 flex items-center justify-between gap-4">
                            <h2 className="text-xl sm:text-2xl">{title}</h2>
                            {aside}
                            <button type="button" onClick={onClose} className="icon-btn -mr-2" aria-label="Close"><X size={22} /></button>
                        </div>
                    </div>
                    {children}
                </div>
            ) : (
                <>
                    <div className="flex items-center justify-between gap-4 pl-6 pr-3 pt-3 pb-1">
                        <h2 className="text-2xl">{title}</h2>
                        <button type="button" onClick={onClose} className="icon-btn" aria-label="Close"><X size={20} /></button>
                    </div>
                    {children}
                </>
            )}
        </dialog>
    );
};

export default Modal;
