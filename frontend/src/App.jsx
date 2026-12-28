import { Suspense, lazy, useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './context/AuthContext';
import AuthPage from './components/AuthPage';
import Logo from './components/Logo';

// loaded only when needed, so someone who opens a share link doesn't download the 3D stuff
const Landing = lazy(() => import('./landing/Landing'));
const RecordsApp = lazy(() => import('./components/RecordsApp'));
const SharedReport = lazy(() => import('./components/SharedReport'));

// very small router: the page is the part after # in the url, so the back button works
const readPage = () => window.location.hash.replace('#', '');

const LoadingScreen = () => (
    <div className="min-h-dvh grid place-items-center" role="status">
        <div className="animate-pulse"><Logo /></div>
        <span className="sr-only">Loading</span>
    </div>
);

function Pages() {
    const { isAuthenticated, isLoading, user } = useAuth();
    const [page, setPage] = useState(readPage);

    useEffect(() => {
        const handleChange = () => {
            setPage(readPage());
            window.scrollTo(0, 0);
        };
        window.addEventListener('hashchange', handleChange);
        return () => window.removeEventListener('hashchange', handleChange);
    }, []);

    if (isLoading) return <LoadingScreen />;

    // logged in people go straight to their records, #home still shows the landing page
    if (isAuthenticated && page !== 'home') return <RecordsApp key={user.username} />; // key = start fresh for another user
    if (!isAuthenticated && ['login', 'signup', 'records'].includes(page)) {
        return <AuthPage key={page} startWithSignup={page === 'signup'} />;
    }
    return <Landing />;
}

function App() {
    // check if someone is visiting via a share link
    const token = new URLSearchParams(window.location.search).get('token');

    return (
        <Suspense fallback={<LoadingScreen />}>
            {token ? (
                <SharedReport token={token} />
            ) : (
                <AuthProvider>
                    <Pages />
                </AuthProvider>
            )}
            <Toaster
                position="bottom-left"
                toastOptions={{ style: { background: '#0F1E2B', color: '#fff', border: 'none', borderRadius: '8px', fontFamily: 'inherit', fontSize: '15px' }, actionButtonStyle: { background: '#fff', color: '#0F1E2B' } }}
            />
        </Suspense>
    );
}

export default App;
