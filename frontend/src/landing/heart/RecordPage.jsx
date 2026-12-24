import { useEffect, useState } from 'react';
import { ArrowUp, Moon, QrCode, Sun, Sunrise, TriangleAlert } from 'lucide-react';
import Handwriting from '../../components/Handwriting';
import { MEDICINES, NOTES } from '../../samplePrescription';
import { INK_COLORS } from './constants';
import { RECORD, RECORD_LINES, RECORD_TEXTS } from './record';

// what the doctor wrote, next to the part of the page it became. box = that part: [top, height]
const line = (id) => [...NOTES, ...MEDICINES].find(entry => entry.id === id);
const SCRAPS = [
    { ...line('allergy'), top: 172, turn: 2.5, box: [178, 86] },
    { ...line('med1'), top: 300, turn: -2, box: [284, 208] },
    { ...line('med2'), top: 532, turn: 1.6, box: [518, 208] },
    { ...line('bp'), top: 776, turn: -2.6, box: [752, 208] },
];

const Times = ({ top }) => (
    <div className="absolute left-[170px] flex gap-3" style={{ top }}>
        {[Sunrise, Sun, Moon].map((Icon, i) => (
            <span key={i} className={`h-[52px] rounded-full px-5 flex items-center gap-2.5 text-[24px] font-medium ${i === 0 ? 'bg-blue text-white' : 'border-2 border-line text-soft'}`}>
                <Icon size={26} strokeWidth={2.25} />{i === 0 ? '1 in the morning' : ''}
            </span>
        ))}
    </div>
);

// 900 x 1120, the 3d code puts it where the ink landed and makes it as big as the page there
const RecordPage = ({ innerRef }) => {
    const [active, setActive] = useState(1);
    const [isTouched, setIsTouched] = useState(false);

    // one scrap after another, until someone points at one
    useEffect(() => {
        if (isTouched) return;
        const timer = setInterval(() => setActive(i => (i + 1) % SCRAPS.length), 2200);
        return () => clearInterval(timer);
    }, [isTouched]);

    const select = (i) => {
        setActive(i);
        setIsTouched(true);
    };

    return (
        <div ref={innerRef} className="group/page absolute left-0 top-0 origin-top-left opacity-0 pointer-events-none data-[shown=true]:pointer-events-auto [perspective:2400px]" style={{ width: RECORD.w, height: RECORD.h }} aria-hidden="true">
            <div
                className="absolute inset-0 [transform-style:preserve-3d]"
                style={{ transform: 'rotateY(calc(var(--lean-x, 0) * 9deg)) rotateX(calc(var(--lean-y, 0) * -7deg))' }}
                onPointerLeave={() => setIsTouched(false)}
            >
                <div className="absolute inset-0 bg-white rounded-[18px] shadow-[0_70px_110px_-50px_rgba(15,30,43,0.55)]" />
                <div className="absolute left-[50px] right-[50px] top-[182px] h-[76px] rounded-[12px] bg-alert-wash" />
                {SCRAPS.map((scrap, i) => (
                    <div key={scrap.id} onPointerEnter={() => select(i)} className="absolute inset-x-0" style={{ top: scrap.box[0], height: scrap.box[1] }}>
                        <span className={`absolute left-0 inset-y-3 w-2.5 rounded-r-full bg-marker origin-top transition-transform duration-300 ease-out ${active === i ? '' : 'scale-y-0'}`} />
                    </div>
                ))}

                <TriangleAlert size={42} className="absolute left-[70px] top-[199px] text-alert" />
                {/* a tablet and a capsule */}
                <span className="absolute left-[50px] top-[300px] w-[88px] h-[88px] rounded-full bg-[radial-gradient(circle_at_35%_28%,#E9F2FB,#9FC3EA_60%,#7FA9D6)] shadow-[0_12px_18px_-8px_rgba(15,30,43,0.5)] flex items-center justify-center"><span className="w-[58px] h-[4px] rounded bg-[#6F93B8] rotate-[-28deg]" /></span>
                <span className="absolute left-[42px] top-[546px] w-[104px] h-[50px] rounded-full rotate-[-28deg] bg-[linear-gradient(90deg,#0B62C4_50%,#F1F4F7_50%)] shadow-[inset_0_10px_12px_-6px_rgba(255,255,255,0.75),inset_0_-12px_14px_-8px_rgba(15,30,43,0.35),0_14px_18px_-10px_rgba(15,30,43,0.6)]" />
                <Times top={424} />
                <Times top={654} />

                {/* the same letters in the same place as the ink */}
                <svg viewBox={`0 0 ${RECORD.w} ${RECORD.h}`} className="absolute inset-0 font-display pointer-events-none">
                    {RECORD_LINES.map(y => <rect key={y} x="50" y={y} width={RECORD.w - 100} height="2" fill={INK_COLORS[5]} opacity="0.55" />)}
                    {RECORD_TEXTS.map(({ text, x, y, size, weight, color }) => (
                        <text key={text} x={x} y={y} fontSize={size} fontWeight={weight} fill={color === 5 ? '#52636F' : color === 1 ? '#B92D17' : INK_COLORS[color]} letterSpacing={-0.025 * size}>{text}</text>
                    ))}
                    {/* where 126 is: green is normal, and it's a little over it */}
                    <g transform="translate(50 916)">
                        <rect width="160" height="12" rx="6" fill="#8DB8E6" /><rect x="166" width="60" height="12" fill="#F0B9A3" /><rect x="232" width="60" height="12" rx="6" fill="#D98A7B" />
                        <circle cx="180" cy="6" r="12" fill="#B92D17" stroke="white" strokeWidth="4" />
                    </g>
                    <path d="M532 832h26l9-12 10 26 12-62 13 56 8-8h48" fill="none" stroke="#0B62C4" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
                </svg>

                <div className="absolute left-[50px] right-[50px] top-[1002px] flex gap-4 text-[25px]">
                    <span className="flex-1 h-[72px] rounded-[12px] border-2 border-line flex items-center justify-between pl-6 pr-3 text-soft">Ask about this visit<span className="w-[50px] h-[50px] rounded-full bg-blue text-white flex items-center justify-center"><ArrowUp size={28} /></span></span>
                    <span className="h-[72px] rounded-[12px] bg-ink text-white font-medium flex items-center gap-3 px-6"><QrCode size={32} />Show your doctor</span>
                </div>

                {/* torn off the prescription. they slide out from behind when the page is there */}
                {SCRAPS.map((scrap, i) => (
                    <div
                        key={scrap.id}
                        onPointerEnter={() => select(i)}
                        className="max-lg:hidden absolute left-[690px] [filter:drop-shadow(0_12px_12px_rgba(15,30,43,0.28))] transition-[transform,opacity] duration-500 ease-out opacity-0 -translate-x-24 group-data-[shown=true]/page:opacity-100 group-data-[shown=true]/page:translate-x-0"
                        style={{ top: scrap.top, transitionDelay: `${120 + i * 110}ms`, transformStyle: 'preserve-3d' }}
                    >
                        <div
                            className={`px-7 py-3 text-[#1B3F8B] transition-[transform,background-color] duration-300 ease-out [clip-path:polygon(0_3%,6%_0,22%_4%,41%_1%,63%_4%,82%_0,100%_3%,99%_36%,100%_68%,98%_98%,76%_100%,58%_96%,37%_100%,17%_97%,0_100%,1%_61%)] ${active === i ? 'bg-marker' : 'bg-white'}`}
                            style={{ transform: active === i ? 'translateX(26px) scale(1.07)' : `rotate(${scrap.turn}deg)` }}
                        >
                            <Handwriting text={scrap.hand} seed={scrap.seed} className="h-[76px]" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default RecordPage;
