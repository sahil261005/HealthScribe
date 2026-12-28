import { doctorKey } from '../utils';

// a made up patient, the same one as on the prescription at the top. newest visit first, like in the app
export const VISITS = [
    { id: 10, date: '2026-12-12', doctor: 'Dr. Meera Iyer', bp: '126/82', hand: ['BP 126/82', 'Telma AM  1-0-0', 'Azithral 500 x 3d'], medicines: [['Telma AM', '1-0-0', 'High blood pressure'], ['Azithral 500', '1-0-0, 3 days', 'Sore throat']] },
    { id: 9, date: '2026-11-28', doctor: 'Dr. Rohan Deshmukh', bp: '132/86', hand: ['Telma AM  1-0-0', 'Zerodol P  1-0-1'], medicines: [['Telma AM', '1-0-0', 'High blood pressure'], ['Zerodol P', '1-0-1, 5 days', 'Knee pain']] },
    { id: 8, date: '2026-11-04', doctor: 'Lab report', hand: ['Cholesterol  212', 'Glucose  104'], medicines: [] },
    { id: 7, date: '2026-09-15', doctor: 'Dr. Meera Iyer', bp: '128/82', hand: ['Telma AM  1-0-0', 'Pan 40  1-0-0'], medicines: [['Telma AM', '1-0-0', 'High blood pressure'], ['Pan 40', '1-0-0, before food', 'Acidity']] },
    { id: 6, date: '2026-07-30', doctor: 'Dr. Sana Qureshi', bp: '131/84', hand: ['Cetirizine  0-0-1', 'Candid B cream'], medicines: [['Cetirizine 10', '0-0-1', 'Itching'], ['Candid B cream', 'twice a day', 'Skin rash']] },
    { id: 5, date: '2026-05-21', doctor: 'Dr. Rohan Deshmukh', bp: '134/86', hand: ['BP 134/86', 'Telma AM  1-0-0'], medicines: [['Telma AM', '1-0-0', 'High blood pressure']] },
    { id: 4, date: '2026-03-18', doctor: 'Dr. Meera Iyer', bp: '138/88', hand: ['Telma 40  1-0-0', 'Amlong 5  0-0-1'], medicines: [['Telma 40', '1-0-0', 'High blood pressure'], ['Amlong 5', '0-0-1', 'High blood pressure']] },
    { id: 3, date: '2026-02-02', doctor: 'Dr. Rohan Deshmukh', bp: '144/92', hand: ['Azithral 500 x 3d', 'Dolo 650  1-1-1'], medicines: [['Azithral 500', '1-0-0, 3 days', 'Fever'], ['Dolo 650', '1-1-1', 'Fever']] },
    { id: 2, date: '2025-12-09', doctor: 'Dr. Meera Iyer', bp: '149/94', hand: ['Telma 40  1-0-0', 'Amlong 5  0-0-1'], medicines: [['Telma 40', '1-0-0', 'High blood pressure'], ['Amlong 5', '0-0-1', 'High blood pressure']] },
    { id: 1, date: '2025-11-04', doctor: 'Dr. Meera Iyer', bp: '158/98', hand: ['BP 158/98', 'Telma 40  1-0-0'], medicines: [['Telma 40', '1-0-0', 'High blood pressure']] },
];

// every doctor has their own handwriting
export const handOf = (doctor) => doctorKey(doctor).length * 13;
