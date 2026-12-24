// the pulse line drawn over a highlighter mark, same as the browser tab icon
const Logo = ({ light = false }) => (
    <span className={`inline-flex items-center gap-2.5 font-display text-[21px] font-semibold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
        <svg viewBox="0 0 32 24" className="w-8 h-6" aria-hidden="true">
            <rect x="2" y="9" width="28" height="11" rx="2.5" fill="#FFE45C" transform="rotate(-2 16 14)" />
            <path d="M1 14h7.5l3-11 5 17.5 3-9.5H31" fill="none" stroke={light ? '#0F1E2B' : 'currentColor'} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        HealthScribe
    </span>
);

export default Logo;
