// one example of everything people get from a clinic, all made up.
// used by the formats section, and as the loose papers in the features section
import { motion } from 'motion/react';
import Handwriting from '../components/Handwriting';

// heights of the bars in the voice note, just a wave that looks like speech
const WAVE = Array.from({ length: 48 }, (_, i) => 12 + Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.23)) * 78);

// hindi letters come from a font. the filter makes the edges shaky, so it looks like the same pen
export const HindiPrescription = () => (
    <div className="bg-white px-6 pt-4 pb-6 text-[#1B3F8B] shadow-[0_24px_40px_-26px_rgba(15,30,43,0.6)]">
        <svg width="0" height="0" className="absolute" aria-hidden="true">
            <filter id="shaky"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="4" /><feDisplacementMap in="SourceGraphic" scale="4.5" /></filter>
        </svg>
        <p className="flex justify-between text-ink text-[15px] border-b border-ink pb-2">डॉ. सना कुरैशी <span className="text-soft">20/10/2026</span></p>
        <p className="font-[Kalam] text-[25px] leading-tight mt-3 ml-1 -rotate-2 -skew-x-6 origin-left [filter:url(#shaky)]">बुखार, खांसी - 3 दिन</p>
        <Handwriting text="Dolo 650   1-1-1" seed={33} className="h-[52px] mt-1 ml-3" />
        <Handwriting text="Ascoril LS  10 ml TDS" seed={18} className="h-[52px]" />
    </div>
);

export const LabReport = () => (
    <table className="bg-white w-full text-[15px] border-b-[14px] border-white shadow-[0_24px_40px_-26px_rgba(15,30,43,0.6)]">
        <thead><tr className="text-left text-soft border-b border-ink"><th className="font-normal py-3 px-4">Test</th><th className="font-normal py-3 px-2">Result</th><th className="font-normal py-3 px-4">Range</th></tr></thead>
        <tbody className="tabular-nums whitespace-nowrap">
            {[['HbA1c', '7.4 %', '4.0 - 5.6'], ['Glucose', '146 mg/dL', '70 - 100'], ['Creatinine', '0.9 mg/dL', '0.7 - 1.3']].map(row => (
                <tr key={row[0]} className="border-b border-line last:border-0">{row.map(cell => <td key={cell} className="py-3 px-4 [&:nth-child(2)]:px-2">{cell}</td>)}</tr>
            ))}
        </tbody>
    </table>
);

export const VoiceNote = () => (
    <div className="bg-white px-6 py-5 rounded-[22px_22px_22px_4px] shadow-[0_24px_40px_-26px_rgba(15,30,43,0.6)]">
        <div className="flex items-center gap-[3px] h-20">
            {WAVE.map((height, i) => (
                <motion.span
                    key={i}
                    className="flex-1 bg-blue rounded-full"
                    style={{ height: `${height}%` }}
                    initial={{ scaleY: 0.08 }}
                    whileInView={{ scaleY: 1 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.5, delay: 0.3 + i * 0.014, ease: [0.22, 1, 0.36, 1] }}
                />
            ))}
        </div>
        <p className="text-soft mt-4">"Take azithromycin five hundred, once a day, for three days."</p>
    </div>
);

export const VisitVideo = () => (
    <div className="bg-ink text-white aspect-[16/9] flex flex-col justify-end p-5 relative overflow-hidden shadow-[0_24px_40px_-26px_rgba(15,30,43,0.6)]">
        {/* two simple figures at a desk */}
        <svg viewBox="0 -8 460 280" className="absolute inset-0 w-full h-full" aria-hidden="true">
            <g fill="none" stroke="#6F8798" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="150" cy="84" r="25" /><path d="M104 178c2-42 18-62 46-62s44 20 46 62M136 118l14 22 14-22" />
                <circle cx="318" cy="92" r="24" /><path d="M272 178c2-38 18-56 46-56s44 18 46 56" />
                <path d="M60 178h344" />
            </g>
        </svg>
        <span className="absolute top-4 left-5 text-sm text-white/75 tabular-nums">04:12</span>
        <p className="relative text-center text-[15px] leading-snug">Your pressure is 126 over 82.</p>
    </div>
);

export const Spreadsheet = () => (
    <div className="bg-white text-[15px] tabular-nums grid grid-cols-[34px_1.3fr_1fr_1fr] shadow-[0_24px_40px_-26px_rgba(15,30,43,0.6)]">
        {[['', 'A', 'B', 'C'], ['1', 'Date', 'BP', 'Pulse'], ['2', '01/10/2026', '142/90', '84'], ['3', '15/10/2026', '136/86', '80'], ['4', '02/11/2026', '129/83', '76'], ['5', '\u00A0', '', '']].flatMap((row, r) => row.map((cell, c) => (
            <span key={`${r}-${c}`} className={`px-3 py-2.5 border-b border-r border-line ${r === 0 || c === 0 ? 'bg-paper text-soft text-center px-1' : ''}`}>{cell}</span>
        )))}
    </div>
);

// hl7, that's what lab computers send each other
export const HospitalExport = () => (
    <pre className="bg-white p-5 text-[13px] leading-[1.9] text-soft overflow-hidden font-mono shadow-[0_24px_40px_-26px_rgba(15,30,43,0.6)]">
        {'MSH|^~\\&|LAB|CITY HOSPITAL\nPID|1||00417||M^AARAV\nOBR|1|||58410-2^CBC\n'}
        <span className="text-ink">{'OBX|1|NM|HGB||13.9|g/dL|13-17'}</span>
        {'\nOBX|2|NM|WBC||7200|/uL|4000-'}
    </pre>
);

const RIBS = [0, 1, 2, 3, 4, 5, 6, 7];

export const ChestXray = () => (
    <svg viewBox="0 0 300 216" className="block w-full shadow-[0_24px_40px_-26px_rgba(15,30,43,0.6)]" aria-hidden="true">
        <defs>
            <filter id="xray-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9" /></filter>
            <filter id="xray-bone"><feGaussianBlur stdDeviation="0.9" /></filter>
        </defs>
        <rect width="300" height="216" fill="#0A141D" />
        <g filter="url(#xray-soft)">
            <path d="M44 216C48 120 60 54 118 36h64c58 18 70 84 74 180Z" fill="#7F9DB2" />
            <path d="M20 96C40 52 80 40 118 40l-34 44-40 60ZM280 96c-20-44-60-56-98-56l34 44 40 60Z" fill="#8FACC0" />
            <path d="M132 58c-34 4-56 60-56 116 20 10 44 4 56-8ZM170 58c34 4 56 60 56 116-20 10-34 4-42-14Z" fill="#0A141D" />
            <path d="M132 98c24-12 54 18 68 62-14 26-52 26-66 16Z" fill="#C3D6E3" />
            <path d="M54 216c4-32 40-44 78-40 40-6 104 0 112 40Z" fill="#A5BFD0" />
        </g>
        <g filter="url(#xray-bone)" fill="none" stroke="#D5E4EE" strokeLinecap="round">
            {RIBS.map(i => (
                <path
                    key={i}
                    strokeWidth="4.5"
                    opacity={0.46 - i * 0.03}
                    d={`M144 ${54 + i * 15}C${112 - i} ${38 + i * 16} ${76 - i * 3} ${54 + i * 17} ${70 - i * 2.4} ${86 + i * 16}M156 ${54 + i * 15}C${188 + i} ${38 + i * 16} ${224 + i * 3} ${54 + i * 17} ${230 + i * 2.4} ${86 + i * 16}`}
                />
            ))}
            <path d="M143 50C120 44 92 44 56 32M157 50c23-6 51-6 87-18" strokeWidth="7" opacity="0.7" />
            {RIBS.map(i => <path key={i} d={`M145 ${26 + i * 23}h10`} strokeWidth="15" opacity={0.42 - i * 0.02} />)}
        </g>
        <g fill="#DCE8F0" fontSize="10.5">
            <text x="16" y="30" fontSize="20" fontWeight="600">R</text>
            <text x="16" y="202">CHEST PA</text>
            <text x="284" y="202" textAnchor="end">14/10/2026</text>
        </g>
    </svg>
);

// a spine from the side: [x, y, turn] of every bone
const BONES = [[62, 14, 10], [57, 40, 8], [53, 67, 3], [52, 95, -3], [55, 123, -10], [63, 150, -20]];

const SpineSlice = ({ x, light }) => (
    <g transform={`translate(${x} 0)`}>
        <rect width="136" height="180" fill="#0A141D" />
        <g filter="url(#xray-bone)" opacity={light}>
            <path d="M88-4C80 40 76 80 82 116c4 26 18 44 26 66" fill="none" stroke="#D9E6EE" strokeWidth="11" opacity="0.75" />
            <path d="M89-4C81 40 78 74 82 104" fill="none" stroke="#5F7889" strokeWidth="4.5" />
            <path d="M116-4c-6 60-8 120 14 184" fill="none" stroke="#8CA5B6" strokeWidth="13" opacity="0.6" />
            <path d="M14-4C4 60 8 130 34 184" fill="none" stroke="#6F8899" strokeWidth="9" opacity="0.35" />
            {BONES.map(([left, top, turn], i) => (
                <g key={i} transform={`translate(${left} ${top}) rotate(${turn})`}>
                    <rect x="-17" y="-10" width="34" height="20" rx="3.5" fill="#8FA8B8" />
                    {/* the disc under it. one of them is dark and sticks out a bit, that's the one in the report */}
                    {i < 5 && <rect x="-16" y="11.5" width={i === 3 ? 39 : 32} height="5" rx="2.5" fill={i === 3 ? '#3C5262' : '#DCE8F0'} />}
                </g>
            ))}
        </g>
    </g>
);

export const ScanReport = () => (
    <div className="relative pb-9">
        <svg viewBox="0 0 300 196" className="block w-full shadow-[0_24px_40px_-26px_rgba(15,30,43,0.6)]" aria-hidden="true">
            <rect width="300" height="196" fill="#16242F" />
            <g transform="translate(0 8)"><SpineSlice x={10} light={1} /><SpineSlice x={154} light={0.72} /></g>
        </svg>
        <div className="absolute right-3 bottom-0 w-[76%] bg-white px-4 py-3 text-[14px] leading-snug rotate-[2.5deg] shadow-[0_18px_30px_-16px_rgba(15,30,43,0.7)]">
            <p className="font-medium border-b border-ink pb-1.5 mb-1.5">MRI lumbar spine</p>
            Mild disc bulge at L4-L5. No pressure on the nerves.
        </div>
    </div>
);
