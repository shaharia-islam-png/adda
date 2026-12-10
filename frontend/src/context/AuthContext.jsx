import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api from "../api/client.js";
import { authService } from "../services/auth.js";

const UNLOCK_STORAGE_KEY = "adda_secret_unlocked";
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [secretUnlocked, setSecretUnlocked] = useState(
    () => sessionStorage.getItem(UNLOCK_STORAGE_KEY) === "true"
  );

  const lockApp = useCallback(() => {
    sessionStorage.removeItem(UNLOCK_STORAGE_KEY);
    setSecretUnlocked(false);
  }, []);

  useEffect(() => {
    let active = true;
    const fallbackTimer = setTimeout(() => {
      if (active) setLoading(false);
    }, 5000);

    authService
      .me()
      .then((data) => {
        if (!active) return;
        setUser(data);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        lockApp();
      })
      .finally(() => {
        clearTimeout(fallbackTimer);
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      clearTimeout(fallbackTimer);
    };
  }, [lockApp]);

  // অন্য ট্যাবে গেলে বা মিনিমাইজ করলে সাথে সাথে লক হবে
  useEffect(() => {
    if (!user || !secretUnlocked) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        lockApp();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [user, secretUnlocked, lockApp]);

  const login = useCallback(async (identifier, password, rememberMe) => {
    const data = await authService.login(identifier, password, rememberMe);
    sessionStorage.setItem(UNLOCK_STORAGE_KEY, "true");
    setSecretUnlocked(true);
    setUser(data.user);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await authService.register(payload);
    return data;
  }, []);

  const verifySecretCode = useCallback(async (code) => {
    const { data } = await api.post("/auth/verify-secret-code/", { code });
    sessionStorage.setItem(UNLOCK_STORAGE_KEY, "true");
    setSecretUnlocked(true);
    return data;
  }, []);

  const resendSecretCode = useCallback(async () => {
    const { data } = await api.post("/auth/resend-secret-code/");
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      lockApp();
      setUser(null);
    }
  }, [lockApp]);

  const refreshUser = useCallback(async () => {
    try {
      const data = await authService.me();
      setUser(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      secretUnlocked,
      lockApp,
      login,
      register,
      verifySecretCode,
      resendSecretCode,
      logout,
      refreshUser,
      setUser,
    }),
    [
      user,
      loading,
      secretUnlocked,
      lockApp,
      login,
      register,
      verifySecretCode,
      resendSecretCode,
      logout,
      refreshUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}