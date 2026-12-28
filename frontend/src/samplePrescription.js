// the prescription you see on the landing page (also in the 3d scene) and on the login page.
// it's made up. hand = what the doctor wrote (_underlined_, ~crossed out~), print = what the app
// makes of it. shift = the lines don't start at exactly the same place
export const NOTES = [
    { id: 'symptom', hand: 'c/o high BP, sore throat x 3d', print: 'High blood pressure, sore throat (3 days)', seed: 3, shift: 0.02 },
    { id: 'bp', hand: 'BP 126/82   P 74', print: 'BP 126/82, pulse 74', seed: 7, shift: 0.05 },
    { id: 'allergy', hand: 'Allergy: _penicillin_ !!', print: 'Allergy: penicillin', seed: 6, shift: 0 },
];
export const MEDICINES = [
    { id: 'med1', hand: 'Tab Telma ~40~ AM   1 - 0 - 0', print: 'Telma AM, 1-0-0', seed: 11, shift: 0.04 },
    { id: 'med2', hand: 'Tab Azithral 500   1-0-0 x 3d', print: 'Azithral 500, 1-0-0, for 3 days', seed: 12, shift: 0.01 },
];
