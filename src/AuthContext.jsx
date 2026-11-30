import { createContext, useCallback, useContext, useEffect, useState } from "react";
import * as api from "./api";

// AuthContext shares "who is signed in" with every screen, so we don't pass it around by hand.
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [membership, setMembership] = useState(null); // { role, business } or null
  const [loading, setLoading] = useState(true);

  // Reads the session again. Call it after sign in, sign out, or any change to the business.
  const refresh = useCallback(async () => {
    const current = await api.getSession();
    setUser(current);
    setMembership(current ? await api.getMembership(current.id) : null);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function signOut() {
    await api.signOut();
    await refresh();
  }

  return (
    <AuthContext.Provider value={{ user, membership, loading, refresh, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
