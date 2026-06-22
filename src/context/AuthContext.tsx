import * as SecureStore from "expo-secure-store";
import React, { createContext, useContext, useEffect, useRef, useState } from "react";

// --- Types ---

export interface User {
  id: string;
  name: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// --- Secure Storage Keys ---
const KEY_TOKEN = "pulse_route_token";
const KEY_USER = "pulse_route_user";
const KEY_EXPIRES_AT = "pulse_route_expires_at";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Timer reference to handle auto-logout on token expiration
  const autoLogoutTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 1. Initial hydration on app launch
  useEffect(() => {
    async function loadStoredCredentials() {
      try {
        const storedToken = await SecureStore.getItemAsync(KEY_TOKEN);
        const storedUserJson = await SecureStore.getItemAsync(KEY_USER);
        const storedExpiresAt = await SecureStore.getItemAsync(KEY_EXPIRES_AT);

        if (storedToken && storedUserJson && storedExpiresAt) {
          const expiresAt = parseInt(storedExpiresAt, 10);
          const currentTime = Date.now();

          // Check if token has expired
          if (currentTime < expiresAt) {
            setToken(storedToken);
            setUser(JSON.parse(storedUserJson));

            // Set up auto-logout for the remaining duration
            const remainingTime = expiresAt - currentTime;
            startAutoLogoutTimer(remainingTime);
          } else {
            // Token has expired; clean up storage
            await clearSession();
          }
        }
      } catch (err) {
        console.error("Failed to load stored authentication credentials:", err);
      } finally {
        setIsLoading(false);
      }
    }

    loadStoredCredentials();

    return () => {
      clearSessionTimer();
    };
  }, []);

  // 2. Timer management helpers
  const clearSessionTimer = () => {
    if (autoLogoutTimer.current) {
      clearTimeout(autoLogoutTimer.current);
      autoLogoutTimer.current = null;
    }
  };

  const startAutoLogoutTimer = (durationMs: number) => {
    clearSessionTimer();
    autoLogoutTimer.current = setTimeout(() => {
      console.warn("Session expired. Auto-logging out...");
      logout();
    }, durationMs);
  };

  // Helper to purge local secure storage
  const clearSession = async () => {
    try {
      await SecureStore.deleteItemAsync(KEY_TOKEN);
      await SecureStore.deleteItemAsync(KEY_USER);
      await SecureStore.deleteItemAsync(KEY_EXPIRES_AT);
    } catch (err) {
      console.error("Error clearing secure storage:", err);
    }
  };

  // 3. Login Action (Simulating API Contract)
  const login = async (username: string, password: string) => {
    setIsLoading(true);
    setError(null);
    try {
      // Simulate network request delay (800ms)
      await new Promise((resolve) => setTimeout(resolve, 800));

      // Quick validation check
      if (!username || !password) {
        throw new Error("Username and password are required");
      }

      // Mock successful response
      const mockApiResponse = {
        token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiIxMjMiLCJuYW1lIjoiQ291cmllciBOYW1lIn0.mockSignature",
        user: { id: "123", name: "Courier Name" },
        expires_in: 3600, // 1 hour in seconds
      };

      const expiresAtTimestamp = Date.now() + mockApiResponse.expires_in * 1000;

      // Encrypt and persist credentials to SecureStore (Keystore/Keychain)
      await SecureStore.setItemAsync(KEY_TOKEN, mockApiResponse.token);
      await SecureStore.setItemAsync(KEY_USER, JSON.stringify(mockApiResponse.user));
      await SecureStore.setItemAsync(KEY_EXPIRES_AT, expiresAtTimestamp.toString());

      // Update state
      setToken(mockApiResponse.token);
      setUser(mockApiResponse.user);

      // Start the expiration countdown
      startAutoLogoutTimer(mockApiResponse.expires_in * 1000);
    } catch (err: any) {
      setError(err.message || "Invalid credentials");
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Logout Action
  const logout = async () => {
    setIsLoading(true);
    try {
      clearSessionTimer();
      await clearSession();
      setToken(null);
      setUser(null);
    } catch (err) {
      console.error("Error logging out:", err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token,
        isLoading,
        error,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};