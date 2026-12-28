import { motion } from 'motion/react';
import { ChestXray, HindiPrescription, HospitalExport, LabReport, ScanReport, Spreadsheet, VisitVideo, VoiceNote } from './samples';

// result = what the app gets out of it. turn = nothing lies perfectly straight on a table
const ITEMS = [
    { title: 'A photo of a prescription', view: <HindiPrescription />, result: 'Dolo 650, 1-1-1 for fever', note: 'English, Hindi and ten more languages', turn: -2 },
    { title: 'A lab report', view: <LabReport />, result: 'HbA1c 7.4 %, too high', note: 'PDF, photo, Word or Excel', turn: 1.2 },
    { title: 'An X-ray', view: <ChestXray />, result: 'Chest X-ray, 14 October 2026', note: 'DICOM file, or a photo of the film', turn: -1 },
    { title: 'A scan and its report', view: <ScanReport />, result: 'Mild disc bulge at L4-L5', note: 'MRI, CT, ultrasound. PDF or photo', turn: 1 },
    { title: 'A voice note', view: <VoiceNote />, result: 'Azithromycin 500, 3 days', note: 'Record it in the app, or upload one', turn: -0.8 },
    { title: 'A video of the visit', view: <VisitVideo />, result: 'BP 126/82 and a transcript', note: 'MP4, MOV and WebM, up to 50 MB', turn: 1 },
    { title: 'Your own spreadsheet', view: <Spreadsheet />, result: 'Latest reading, BP 129/83', note: 'Excel, CSV and plain text', turn: -1.2 },
    { title: 'An export from the hospital', view: <HospitalExport />, result: 'Hemoglobin 13.9 g/dL, normal', note: 'HL7, XML and JSON files', turn: 1.6 },
];

const Formats = () => (
    <section id="formats" className="bg-[#DDE6ED] overflow-hidden">
        <div className="max-w-page mx-auto px-5 sm:px-8 py-24 sm:py-28">
            <div className="grid lg:grid-cols-[1.1fr_1fr] gap-x-20 gap-y-6 items-end">
                <h2 className="text-[clamp(36px,4.6vw,56px)] max-w-[17ch]">Hand it whatever the clinic gave you</h2>
                <p className="text-lg text-[#3E505D] max-w-[48ch]">
                    You don't have to type anything or pick a category. Add the file as it is, and HealthScribe finds what matters in it. The yellow part is what it takes from each one.
                </p>
            </div>

            <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10 mt-10">
                {ITEMS.map(({ title, view, result, note, turn }, i) => (
                    <motion.li
                        key={title}
                        className="group flex flex-col"
                        initial="away"
                        whileInView="here"
                        viewport={{ once: true, amount: 0.4 }}
                    >
                        <h3 className="text-[21px]">{title}</h3>
                        <p className="text-[#3E505D] text-[15px] mt-1">{note}</p>
                        <motion.div
                            className="mt-4 flex-1 flex flex-col justify-center"
                            variants={{ away: { opacity: 0, y: -46, rotate: turn * 5 }, here: { opacity: 1, y: 0, rotate: turn } }}
                            transition={{ duration: 0.7, delay: (i % 4) * 0.1, ease: [0.22, 1, 0.36, 1] }}
                        >
                            <div className="transition-transform duration-300 ease-out group-hover:-translate-y-1.5" aria-hidden="true">{view}</div>
                        </motion.div>
                        <motion.p
                            className="relative self-start bg-marker px-3 py-1.5 -mt-3 ml-3 font-medium text-base"
                            variants={{ away: { clipPath: 'inset(0 100% 0 0)' }, here: { clipPath: 'inset(0 0% 0 0)' } }}
                            transition={{ duration: 0.45, delay: 0.55 + (i % 4) * 0.1, ease: [0.65, 0, 0.35, 1] }}
                        >
                            {result}
                        </motion.p>
                    </motion.li>
                ))}
            </ul>
            <p className="mt-12 max-w-[70ch] text-[#3E505D]">
                On X-rays and scans it reads the labels and the written report. It never guesses what the picture itself shows, that's for your doctor.
            </p>
        </div>
    </section>
);

export default Formats;
