import React, { createContext, useContext, useState, useEffect } from 'react';
import djangoBackendApi from '../api';

// context for managing login state across the app
// stores JWT tokens in localStorage so users stay logged in on refresh

const AuthContext = createContext(null);

// while you look at the sample patient your own login waits here, so you can go back to it
const OWN_LOGIN = 'own_login';

const keepOwnLogin = () => {
    localStorage.setItem(OWN_LOGIN, JSON.stringify({
        access_token: localStorage.getItem('access_token'),
        refresh_token: localStorage.getItem('refresh_token'),
        username: localStorage.getItem('username'),
    }));
};

const restoreOwnLogin = () => {
    const own = JSON.parse(localStorage.getItem(OWN_LOGIN) || 'null');
    if (own) Object.entries(own).forEach(([key, value]) => localStorage.setItem(key, value));
    localStorage.removeItem(OWN_LOGIN);
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    // on mount, check if we have a saved token and if it's still valid
    useEffect(() => {
        const checkExistingAuth = async () => {
            // the sample patient was deleted in the meantime, so go back to the own account
            if (!localStorage.getItem('access_token')) restoreOwnLogin();
            const savedToken = localStorage.getItem('access_token');

            if (savedToken) {
                try {
                    const response = await djangoBackendApi.get('auth/profile/', {
                        headers: {
                            Authorization: `Bearer ${savedToken}`
                        }
                    });

                    setUser(response.data);
                    localStorage.setItem('username', response.data.username);
                } catch (error) {
                    // only log out if the server said the token is bad. if the backend is just
                    // slow (render free tier waking up) the token is still fine, keep it
                    if (error.response?.status === 401) {
                        localStorage.removeItem('access_token');
                        localStorage.removeItem('refresh_token');
                    } else {
                        setUser({ username: localStorage.getItem('username') || 'you' });
                    }
                }
            }

            setIsLoading(false);
        };

        checkExistingAuth();
    }, []);

    // sign up and the sample patient both get the tokens and the user in one answer
    const saveLogin = ({ tokens, user: userData }) => {
        localStorage.setItem('access_token', tokens.access);
        localStorage.setItem('refresh_token', tokens.refresh);
        localStorage.setItem('username', userData.username);
        setUser(userData);
    };

    const openSample = async () => {
        try {
            // the free server can need a minute to wake up
            const response = await djangoBackendApi.post('auth/sample/', {}, { timeout: 90000 });
            if (user && !user.is_sample) keepOwnLogin();
            saveLogin(response.data);
            return { success: true };
        } catch (error) {
            const isLimit = error.response?.status === 429;
            return { success: false, error: isLimit ? 'Too many sample patients from here. Please try again later.' : 'The sample patient could not be opened. Please try again in a minute.' };
        }
    };

    const closeSample = async () => {
        restoreOwnLogin();
        try {
            const response = await djangoBackendApi.get('auth/profile/');
            setUser(response.data);
        } catch {
            setUser({ username: localStorage.getItem('username') || 'you' });
        }
    };

    const register = async (username, email, password) => {
        setError(null);

        try {
            const response = await djangoBackendApi.post('auth/register/', {
                username,
                email,
                password
            });

            saveLogin(response.data);
            return { success: true };

        } catch (error) {
            const errorMessage = error.response?.data?.username?.[0]
                || error.response?.data?.email?.[0]
                || error.response?.data?.password?.[0]
                || (error.response?.status === 429 && 'Too many new accounts from here. Please try again later.')
                || (!error.response && 'Cannot reach the server. It may be waking up, please try again in a minute.')
                || 'Registration failed. Please try again.';
            setError(errorMessage);
            return { success: false, error: errorMessage };
        }
    };

    const login = async (username, password) => {
        setError(null);

        try {
            const tokenResponse = await djangoBackendApi.post('auth/login/', {
                username,
                password
            });

            const { access, refresh } = tokenResponse.data;

            localStorage.setItem('access_token', access);
            localStorage.setItem('refresh_token', refresh);

            // grab the user's profile now that we're authenticated
            const profileResponse = await djangoBackendApi.get('auth/profile/', {
                headers: {
                    Authorization: `Bearer ${access}`
                }
            });

            setUser(profileResponse.data);
            localStorage.setItem('username', profileResponse.data.username);

            return { success: true };

        } catch (error) {
            let errorMessage = 'Wrong username or password.';
            if (!error.response) {
                errorMessage = 'Cannot reach the server. It may be waking up, please try again in a minute.';
            } else if (error.response.status === 429) {
                errorMessage = 'Too many tries. Please wait a minute and try again.';
            } else if (error.response.status >= 500) {
                errorMessage = 'The server had a problem. Please try again.';
            }
            setError(errorMessage);
            return { success: false, error: errorMessage };
        }
    };

    const logout = () => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('username');
        localStorage.removeItem(OWN_LOGIN);
        sessionStorage.clear(); // medicine warnings, see RecordsApp
        window.location.hash = '';
        setUser(null);
        setError(null);
    };

    const authContextValue = {
        user,
        isLoading,
        error,
        isAuthenticated: !!user,
        register,
        openSample,
        closeSample,
        hasOwnLogin: Boolean(localStorage.getItem(OWN_LOGIN)),
        login,
        logout
    };

    return (
        <AuthContext.Provider value={authContextValue}>
            {children}
        </AuthContext.Provider>
    );
};

export default AuthContext;
