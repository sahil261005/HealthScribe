import { QRCodeSVG } from 'qrcode.react';

const ShareSection = () => (
    <section id="share" className="bg-white">
        <div className="max-w-page mx-auto px-5 sm:px-8 py-28 sm:py-36 grid md:grid-cols-[1fr_auto] gap-x-24 gap-y-14 items-center">
            <div>
                <h2 className="text-[clamp(36px,5vw,60px)] max-w-[14ch]">Show the next doctor everything with one code</h2>
                <p className="text-lg text-soft mt-6 max-w-[48ch]">
                    They scan the code and see your allergies, medicines and past visits on their own phone, without an account. The link stops working after 7 days, or as soon as you turn it off.
                </p>
            </div>
            {/* only a picture, the code opens this page */}
            <div className="border border-ink p-7 w-fit max-md:mx-auto">
                <QRCodeSVG value={window.location.origin} size={220} fgColor="#0F1E2B" bgColor="transparent" title="Sample code, opens this website" />
                <p className="font-display font-medium text-lg mt-5">Aarav M</p>
                <p className="text-soft">Works until 19 December 2026</p>
            </div>
        </div>
    </section>
);

export default ShareSection;
