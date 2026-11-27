import React, { createContext, useContext, useEffect, useState } from "react";
import { authApi } from "../services/api";

export type User = { id: number; name: string; email: string; phone?: string | null; role: "USER" | "DONOR" | "RECIPIENT" | "ADMIN" };
type AuthContextValue = {
  user: User | null;
  loading: boolean;
  error: string;
  clearError: () => void;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  updateRole: (role: "DONOR" | "RECIPIENT") => Promise<User>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    authApi.me()
      .then((data) => setUser(data.user))
      .catch((err) => {
        setUser(null);
        if (err instanceof Error && err.message !== "Please sign in to continue.") {
          setError(err.message);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const run = async (operation: () => Promise<{ user: User }>) => {
    setError("");
    try {
      const result = await operation();
      setUser(result.user);
      return result.user;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong.";
      setError(message);
      throw err;
    }
  };

  const value: AuthContextValue = {
    user, loading, error, clearError: () => setError(""),
    login: (email, password) => run(() => authApi.login(email, password)),
    register: (name, email, password) => run(() => authApi.register(name, email, password)),
    updateRole: (role) => run(() => authApi.updateRole(role)),
    logout: async () => {
      try { await authApi.logout(); }
      finally { setUser(null); }
    }
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
