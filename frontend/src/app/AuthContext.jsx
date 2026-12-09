import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { authApi, dashboardApi } from '../api/endpoints.js';
import apiClient from '../api/client.js';
import { queryClient } from './providers.jsx';
import {
  persistAuthSession,
  clearPersistedAuthSession,
  restorePersistedAuthSession,
} from '../utils/nativeRuntime.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('acadflow_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('acadflow_token') || null);
  const [permissions, setPermissions] = useState(() => {
    try {
      const stored = localStorage.getItem('acadflow_permissions');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [activeRole, setActiveRole] = useState(() => {
    return localStorage.getItem('acadflow_active_role') || null;
  });

  useEffect(() => {
    if (token) {
      apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
      restorePersistedAuthSession().then((restored) => {
        if (!restored?.acadflow_token) return;
        setToken(restored.acadflow_token);
        apiClient.defaults.headers.common['Authorization'] = `Bearer ${restored.acadflow_token}`;
        try {
          if (restored.acadflow_user) setUser(JSON.parse(restored.acadflow_user));
          if (restored.acadflow_permissions) setPermissions(JSON.parse(restored.acadflow_permissions));
          if (restored.acadflow_active_role) setActiveRole(restored.acadflow_active_role);
        } catch {
          // ignore malformed stored JSON
        }
      });
    }
  }, [token]);

  const login = useCallback(async (email, password) => {
    const res = await authApi.login(email, password);
    const { access_token } = res.data;
    localStorage.setItem('acadflow_token', access_token);
    localStorage.setItem('token', access_token);
    setToken(access_token);
    apiClient.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;

    try {
      // 1. Fetch user profile and permissions concurrently (cuts network roundtrips)
      const [meRes, permRes] = await Promise.all([
        authApi.me(),
        apiClient.get('/me/permissions').catch(e => {
          console.warn('Failed to load permissions, falling back to role:', e);
          return null;
        }),
      ]);
      const userData = meRes.data;
      localStorage.setItem('acadflow_user', JSON.stringify(userData));
      setUser(userData);

      const permsData = permRes?.data || {
        primary_role: userData.role,
        duties: [userData.role],
        allowed_roles: [userData.role],
        department_id: userData.department_id,
      };
      localStorage.setItem('acadflow_permissions', JSON.stringify(permsData));
      setPermissions(permsData);

      const defaultRole = permsData.primary_role || userData.role;
      localStorage.setItem('acadflow_active_role', defaultRole);
      setActiveRole(defaultRole);
      persistAuthSession({
        acadflow_token: access_token,
        token: access_token,
        acadflow_user: userData,
        acadflow_permissions: permsData,
        acadflow_active_role: defaultRole,
      });

      // 2. Pre-warm destination dashboard query in background so it renders instantly
      if (defaultRole === 'student') {
        queryClient.prefetchQuery({
          queryKey: ['student-dashboard'],
          queryFn: () => dashboardApi.getDashboard().then(r => r.data),
        });
      } else if (defaultRole === 'faculty' || defaultRole === 'trainer' || defaultRole === 'mentor') {
        queryClient.prefetchQuery({
          queryKey: ['faculty-teaching-dashboard'],
          queryFn: () => dashboardApi.getDashboard().then(r => r.data),
        });
      }

      return { user: userData, permissions: permsData, role: defaultRole };
    } catch (err) {
      console.error('Error post-login initialization:', err);
      return null;
    }
  }, []);

  const switchRole = useCallback((newRole) => {
    localStorage.setItem('acadflow_active_role', newRole);
    setActiveRole(newRole);
    persistAuthSession({ acadflow_active_role: newRole });
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('acadflow_token');
    localStorage.removeItem('token');
    localStorage.removeItem('acadflow_user');
    localStorage.removeItem('acadflow_permissions');
    localStorage.removeItem('acadflow_active_role');
    clearPersistedAuthSession();
    delete apiClient.defaults.headers.common['Authorization'];
    setToken(null);
    setUser(null);
    setPermissions(null);
    setActiveRole(null);
  }, []);

  const currentRole = activeRole || permissions?.primary_role || user?.role || 'student';

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        permissions,
        activeRole: currentRole,
        switchRole,
        login,
        logout,
        isLoggedIn: !!token,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
