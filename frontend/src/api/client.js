import axios from 'axios';

export function resolveApiBaseUrl() {
  const envUrl = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '').trim();
  const isCapacitorNative =
    typeof window !== 'undefined' &&
    Boolean(window.Capacitor?.isNativePlatform?.());

  // Debug-only Wi-Fi override (e.g. localStorage.setItem('acadflow_debug_api_url', 'http://192.168.1.50:8000/api/v1'))
  if (import.meta.env.DEV) {
    try {
      const debugUrl = localStorage.getItem('acadflow_debug_api_url');
      if (debugUrl && debugUrl.trim()) return debugUrl.trim();
    } catch {
      // ignore storage errors
    }
  }

  if (envUrl) {
    // Require HTTPS in production release builds (unless targeting localhost for dev)
    if (
      import.meta.env.PROD &&
      envUrl.startsWith('http://') &&
      !envUrl.startsWith('http://localhost') &&
      !envUrl.startsWith('http://127.0.0.1')
    ) {
      throw new Error('Release builds require an HTTPS VITE_API_URL.');
    }
    return envUrl;
  }

  if (isCapacitorNative && import.meta.env.PROD) {
    console.warn('VITE_API_URL is not configured for Capacitor release build.');
  }

  return '/api/v1';
}

const apiClient = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
});

// ── Request interceptor: attach token from localStorage ─────────────────────
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('acadflow_token') || localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ── Response interceptor: retry transient GETs + handle 401 ─────────────────
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config;
    const isTransient = !error?.response || error.response.status >= 500;
    if (
      config &&
      isTransient &&
      !config._retried &&
      String(config.method || 'get').toLowerCase() === 'get'
    ) {
      config._retried = true;
      await new Promise((r) => setTimeout(r, 600));
      return apiClient(config);
    }

    if (error?.response?.status === 401) {
      // Clear stale auth and redirect to login
      localStorage.removeItem('acadflow_token');
      localStorage.removeItem('token');
      localStorage.removeItem('acadflow_user');
      localStorage.removeItem('acadflow_permissions');
      localStorage.removeItem('acadflow_active_role');
      delete apiClient.defaults.headers.common['Authorization'];

      const currentPath = window.location.pathname + window.location.search;
      if (!currentPath.startsWith('/login')) {
        window.location.href = `/login?next=${encodeURIComponent(currentPath)}`;
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;
