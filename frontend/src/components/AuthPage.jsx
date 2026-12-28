import { useState } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import Logo from './Logo';
import PrescriptionSheet from './PrescriptionSheet';
import SampleButton from './SampleButton';

function AuthPage({ startWithSignup = false }) {
    const isLoginMode = !startWithSignup;
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState('');
    const { login, register } = useAuth();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError('');
        setIsSubmitting(true);
        try {
            const result = isLoginMode
                ? await login(username.trim(), password)
                : await register(username.trim(), email.trim(), password);
            if (!result.success) {
                setFormError(result.error);
            } else {
                window.location.hash = 'records';
            }
        } catch {
            setFormError('Something went wrong. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-dvh grid lg:grid-cols-[1fr_1.1fr]">
            <div className="flex flex-col px-6 sm:px-12 py-8 bg-white">
                <a href="#home" aria-label="HealthScribe home" className="self-start"><Logo /></a>

                <div className="w-full max-w-[400px] m-auto py-12">
                    <h1 className="text-[44px]">{isLoginMode ? 'Welcome back' : 'Start your record'}</h1>
                    <p className="text-soft mt-3 mb-8">
                        {isLoginMode
                            ? 'Your prescriptions, reports and recordings are where you left them.'
                            : 'One place for every prescription, report and doctor visit.'}
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div>
                            {/* login works with email OR username (the backend checks both),
                                so this can't be type="email" or the browser blocks usernames */}
                            <label htmlFor="username" className="field-label">{isLoginMode ? 'Email or username' : 'Username'}</label>
                            <input
                                id="username"
                                type="text"
                                autoComplete="username"
                                autoCapitalize="none"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                required
                                className="field"
                            />
                        </div>

                        {!isLoginMode && (
                            <div>
                                <label htmlFor="email" className="field-label">Email</label>
                                <input
                                    id="email"
                                    type="email"
                                    autoComplete="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                    className="field"
                                />
                            </div>
                        )}

                        <div>
                            <label htmlFor="password" className="field-label">Password</label>
                            <input
                                id="password"
                                type="password"
                                autoComplete={isLoginMode ? 'current-password' : 'new-password'}
                                minLength={isLoginMode ? undefined : 8}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                className="field"
                                aria-describedby={isLoginMode ? undefined : 'password-help'}
                            />
                            {!isLoginMode && <p id="password-help" className="text-sm text-soft mt-1.5">At least 8 characters, and not a common one.</p>}
                        </div>

                        {formError && <p role="alert" className="rounded bg-alert-wash text-alert px-3 py-2.5 text-[15px]">{formError}</p>}

                        <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
                            {isSubmitting ? 'One moment...' : (isLoginMode ? 'Log in' : 'Create account')}
                        </button>
                    </form>

                    <p className="mt-6 text-[15px] text-soft">
                        {isLoginMode ? 'New here? ' : 'Already have an account? '}
                        <a href={isLoginMode ? '#signup' : '#login'} className="link">{isLoginMode ? 'Create an account' : 'Log in'}</a>
                    </p>

                    <div className="mt-8 border-t border-line pt-6">
                        <p className="text-[15px] text-soft mb-3">Only looking? No account needed.</p>
                        <SampleButton className="btn btn-line w-full" />
                    </div>
                </div>
            </div>

            <div className="hidden lg:grid place-items-center overflow-hidden relative" aria-hidden="true">
                <motion.div
                    initial={{ opacity: 0, y: 60, rotate: -9 }}
                    animate={{ opacity: 1, y: 0, rotate: -3 }}
                    transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                    className="w-[min(480px,74%)] shadow-[0_40px_80px_-30px_rgba(15,30,43,0.4)]"
                >
                    <PrescriptionSheet isWriting canRead className="text-[clamp(11px,1.12vw,15.5px)]" />
                </motion.div>
                <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.6, delay: 5.8 }}
                    className="absolute bottom-[4%] text-soft"
                >
                    Move over a line and HealthScribe reads it.
                </motion.p>
            </div>
        </div>
    );
}

export default AuthPage;
