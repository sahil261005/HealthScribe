import { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import api from '../api';
import Logo from '../components/Logo';
import SampleButton from '../components/SampleButton';
import { useAuth } from '../context/AuthContext';
import Accuracy from './Accuracy';
import AskDemo from './AskDemo';
import CompareDoctors from './CompareDoctors';
import Features from './Features';
import Formats from './Formats';
import Hero from './Hero';
import HowItReads from './HowItReads';
import OverTime from './OverTime';
import SafetyCheck from './SafetyCheck';
import ShareSection from './ShareSection';

const Landing = () => {
    const { isAuthenticated } = useAuth();

    // the free server sleeps when nobody uses it. this wakes it up while the visitor is still reading
    useEffect(() => {
        api.get('health/').catch(() => {});
    }, []);

    return (
        <MotionConfig reducedMotion="user">
            <header className="absolute inset-x-0 top-0 z-20">
                <div className="max-w-page mx-auto px-5 sm:px-8 h-20 flex items-center justify-between">
                    <Logo />
                    <nav className="flex items-center gap-2" aria-label="Account">
                        {isAuthenticated ? (
                            <a href="#records" className="btn btn-primary">Open your records</a>
                        ) : (
                            <>
                                <a href="#login" className="btn hover:bg-ink/5">Log in</a>
                                <a href="#signup" className="btn btn-line max-sm:hidden">Create account</a>
                            </>
                        )}
                    </nav>
                </div>
            </header>

            <main>
                <Hero>
                    <h1 className="text-[clamp(36px,min(5.3vw,9.4svh),78px)] leading-[0.98] max-w-[12ch]">Your doctor scribbles. HealthScribe reads it.</h1>
                    <p className="text-base sm:text-lg text-[#3E505D] mt-5 sm:mt-6 max-w-[44ch]">
                        An AI medical record for everything your doctors hand you. Add a prescription, a lab report or a recording of the visit, and it becomes text you can read.
                        <span className="max-sm:hidden"> It warns you when a medicine doesn't go with your allergies or your other medicines, and answers questions from your whole history.</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-3 mt-6 sm:mt-8 pointer-events-auto">
                        <a href={isAuthenticated ? '#records' : '#signup'} className="btn btn-primary h-12 px-6 text-base">
                            {isAuthenticated ? 'Open your records' : 'Add your first prescription'}
                        </a>
                        {!isAuthenticated && <SampleButton className="btn btn-line h-12 px-6 text-base" />}
                    </div>
                </Hero>
                <Features />
                <AskDemo />
                <HowItReads />
                <Formats />
                <SafetyCheck />
                <CompareDoctors />
                <OverTime />
                <Accuracy />
                <ShareSection />

                <section className="bg-blue text-white">
                    <div className="max-w-page mx-auto px-5 sm:px-8 py-24 sm:py-32 flex flex-wrap items-end justify-between gap-10">
                        <h2 className="text-[clamp(40px,7vw,96px)] leading-[0.98] max-w-[11ch]">Start with the one in your bag</h2>
                        <div className="flex flex-wrap gap-3">
                            <a href={isAuthenticated ? '#records' : '#signup'} className="btn bg-white text-ink h-14 px-8 text-lg hover:bg-paper">
                                {isAuthenticated ? 'Open your records' : 'Create your account'}
                            </a>
                            {!isAuthenticated && <SampleButton className="btn border border-white/60 text-white h-14 px-8 text-lg hover:bg-white/10" />}
                        </div>
                    </div>
                </section>
            </main>

            <footer className="max-w-page mx-auto px-5 sm:px-8 py-10 flex flex-wrap items-center justify-between gap-6 text-soft">
                <Logo />
                <p className="max-w-[56ch]">HealthScribe organises your records. It doesn't replace a doctor, and it can misread things, so check what it finds.</p>
            </footer>
        </MotionConfig>
    );
};

export default Landing;
