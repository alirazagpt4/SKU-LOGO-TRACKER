import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { configureApiClient } from '../api/client';

const TOKEN_KEY = 'sku_tracker_token';
const ACTOR_KEY = 'sku_tracker_actor';

const AuthContext = createContext(null);

function readStoredJson(key) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

export function AuthProvider({ children }) {
    const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
    const [actor, setActor] = useState(() => readStoredJson(ACTOR_KEY));

    const logout = useCallback(() => {
        setToken(null);
        setActor(null);
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(ACTOR_KEY);
    }, []);

    const setSession = useCallback(({ token: nextToken, actor: nextActor }) => {
        setToken(nextToken);
        setActor(nextActor);
        if (nextToken) {
            localStorage.setItem(TOKEN_KEY, nextToken);
        } else {
            localStorage.removeItem(TOKEN_KEY);
        }
        if (nextActor) {
            localStorage.setItem(ACTOR_KEY, JSON.stringify(nextActor));
        } else {
            localStorage.removeItem(ACTOR_KEY);
        }
    }, []);

    useEffect(() => {
        configureApiClient({
            tokenGetter: () => token,
            unauthorizedHandler: logout,
        });
    }, [token, logout]);

    const isAdmin = actor?.role === 'admin';
    const isAgencyScoped = !isAdmin && Boolean(actor?.agencyId);

    const value = useMemo(
        () => ({
            token,
            actor,
            isAuthenticated: Boolean(token && actor),
            isAdmin,
            isAgencyScoped,
            agencyId: actor?.agencyId ?? null,
            setSession,
            logout,
        }),
        [token, actor, isAdmin, isAgencyScoped, setSession, logout]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error('useAuth must be used inside an AuthProvider');
    }
    return ctx;
}