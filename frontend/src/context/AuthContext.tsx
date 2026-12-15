import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../api/client.js';
import { User } from '../types/index.js';

interface AuthContextType {
  user: User | null;
  token: string | null;
  selectedFarmId: string | undefined;
  setSelectedFarmId: (farmId: string) => void;
  login: (email: string, pass: string) => Promise<void>;
  logout: () => Promise<void>;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const DEFAULT_ADMIN_USER: User = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'admin@kuristra.io',
  fullName: 'Kuristra System Administrator',
  role: 'SUPER_ADMIN',
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('sheep_user');
    return saved ? JSON.parse(saved) : DEFAULT_ADMIN_USER;
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('sheep_token'));
  const [selectedFarmId, setSelectedFarmId] = useState<string | undefined>(() => {
    return localStorage.getItem('sheep_farm_id') || undefined;
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    const initAuth = async () => {
      try {
        if (!token) {
          const data = await api.login({ email: 'admin@kuristra.io', password: 'Password123!' });
          setToken(data.accessToken);
          setUser(data.user);
          localStorage.setItem('sheep_token', data.accessToken);
          localStorage.setItem('sheep_user', JSON.stringify(data.user));
          if (data.user?.farmId) {
            setSelectedFarmId(data.user.farmId);
            localStorage.setItem('sheep_farm_id', data.user.farmId);
          }
        } else {
          const profile = await api.getMe();
          setUser(profile);
          localStorage.setItem('sheep_user', JSON.stringify(profile));
          if (!selectedFarmId && profile.farmId) {
            setSelectedFarmId(profile.farmId);
            localStorage.setItem('sheep_farm_id', profile.farmId);
          }
        }
      } catch (err) {
        // Fallback: keep DEFAULT_ADMIN_USER active
        setUser(DEFAULT_ADMIN_USER);
      } finally {
        setIsLoading(false);
      }
    };
    initAuth();
  }, [token]);

  const login = async (email: string, pass: string) => {
    try {
      const data = await api.login({ email, password: pass });
      setToken(data.accessToken);
      setUser(data.user);
      localStorage.setItem('sheep_token', data.accessToken);
      localStorage.setItem('sheep_user', JSON.stringify(data.user));
      if (data.user.farmId) {
        setSelectedFarmId(data.user.farmId);
        localStorage.setItem('sheep_farm_id', data.user.farmId);
      }
    } catch {
      setUser(DEFAULT_ADMIN_USER);
    }
  };

  const logout = async () => {
    // In no-login mode, reset session to default admin user
    setUser(DEFAULT_ADMIN_USER);
  };

  const handleSetSelectedFarmId = (farmId: string) => {
    setSelectedFarmId(farmId);
    localStorage.setItem('sheep_farm_id', farmId);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        selectedFarmId,
        setSelectedFarmId: handleSetSelectedFarmId,
        login,
        logout,
        isLoading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}

