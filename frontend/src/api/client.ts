const API_BASE = '/api';

export class ApiError extends Error {
  status: number;
  data: any;
  constructor(message: string, status: number, data?: any) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

let isAuthenticating = false;

async function ensureAuthToken(): Promise<string | null> {
  const existingToken = localStorage.getItem('sheep_token');
  if (existingToken) return existingToken;

  if (isAuthenticating) return null;
  isAuthenticating = true;

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@kuristra.io', password: 'Password123!' }),
    });

    if (res.ok) {
      const data = await res.json();
      localStorage.setItem('sheep_token', data.accessToken);
      localStorage.setItem('sheep_user', JSON.stringify(data.user));
      if (data.user?.farmId) {
        localStorage.setItem('sheep_farm_id', data.user.farmId);
      }
      return data.accessToken;
    }
  } catch (err) {
    console.warn('[Auto-Auth] Could not automatically authenticate with backend:', err);
  } finally {
    isAuthenticating = false;
  }

  return null;
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  let token = localStorage.getItem('sheep_token');
  if (!token && !endpoint.includes('/auth/login')) {
    token = await ensureAuthToken();
  }

  const headers: Record<string, string> = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && !endpoint.includes('/auth/login')) {
    // Transparently refresh token and retry without bouncing the user
    localStorage.removeItem('sheep_token');
    const newToken = await ensureAuthToken();
    if (newToken) {
      headers['Authorization'] = `Bearer ${newToken}`;
      res = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
      });
    }
  }

  if (!res.ok) {
    let errorData: any = {};
    try {
      errorData = await res.json();
    } catch {
      // not json
    }
    throw new ApiError(errorData.message || `Request failed with status ${res.status}`, res.status, errorData);
  }

  // Handle CSV or text responses
  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('text/csv')) {
    return (await res.text()) as any;
  }

  return res.json();
}

export const api = {
  // Auth
  login: (credentials: { email: string; password: string }) =>
    request<{ accessToken: string; refreshToken: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),
  getMe: () => request<any>('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),

  // Farms
  getFarms: () => request<any[]>('/farms'),
  getFarm: (id: string) => request<any>(`/farms/${id}`),
  updateFarm: (id: string, data: any) => request(`/farms/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  // Sheep
  getSheepList: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<{ data: any[]; pagination: any }>(`/sheep?${qs}`);
  },
  getSheep: (id: string) => request<any>(`/sheep/${id}`),
  getSheepMonthlyAnalysis: (id: string, year: number, month: number) =>
    request<any>(`/sheep/${id}/monthly-analysis?year=${year}&month=${month}`),
  createSheep: (data: any) => request('/sheep', { method: 'POST', body: JSON.stringify(data) }),
  updateSheep: (id: string, data: any) => request(`/sheep/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteSheep: (id: string) => request(`/sheep/${id}`, { method: 'DELETE' }),
  assignDeviceToSheep: (id: string, deviceId: string, notes?: string) =>
    request(`/sheep/${id}/assign-device`, { method: 'POST', body: JSON.stringify({ deviceId, notes }) }),
  unassignDeviceFromSheep: (id: string) =>
    request(`/sheep/${id}/unassign-device`, { method: 'POST' }),

  // Devices
  getDevices: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any[]>(`/devices?${qs}`);
  },
  getDevice: (id: string) => request<any>(`/devices/${id}`),
  createDevice: (data: any) => request('/devices', { method: 'POST', body: JSON.stringify(data) }),

  // Dashboard & Live Monitoring
  getOverview: (farmId?: string) => {
    const qs = farmId ? `?farmId=${farmId}` : '';
    return request<any>(`/dashboard/overview${qs}`);
  },
  getLiveMonitoring: (farmId?: string) => {
    const qs = farmId ? `?farmId=${farmId}` : '';
    return request<any[]>(`/monitoring/live${qs}`);
  },
  getTelemetryStream: () => request<any[]>('/monitoring/stream/latest'),
  pushTelemetry: (payload: any) => request<any>('/telemetry/push', { method: 'POST', body: JSON.stringify(payload) }),

  // Activity & Temperature
  getActivitySummary: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any>(`/activity/summary?${qs}`);
  },
  getTemperatureSummary: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any>(`/temperature/summary?${qs}`);
  },

  // Alerts
  getAlerts: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<{ data: any[]; pagination: any }>(`/alerts?${qs}`);
  },
  acknowledgeAlert: (id: string) => request(`/alerts/${id}/acknowledge`, { method: 'POST' }),
  resolveAlert: (id: string, resolutionNotes: string) =>
    request(`/alerts/${id}/resolve`, { method: 'POST', body: JSON.stringify({ resolutionNotes }) }),

  // History
  getHistoryMonths: (farmId?: string) => {
    const qs = farmId ? `?farmId=${farmId}` : '';
    return request<any[]>(`/history/months${qs}`);
  },
  getMonthlyHistory: (year: number, month: number, farmId?: string, sheepId?: string) => {
    const p: Record<string, any> = { year, month };
    if (farmId) p.farmId = farmId;
    if (sheepId) p.sheepId = sheepId;
    const qs = new URLSearchParams(p).toString();
    return request<any>(`/history/monthly?${qs}`);
  },
  getYearlyHistory: (farmId?: string) => {
    const qs = farmId ? `?farmId=${farmId}` : '';
    return request<any[]>(`/history/yearly${qs}`);
  },
  getTelemetryHistory: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<{ data: any[]; pagination: any }>(`/history/telemetry?${qs}`);
  },

  // Reports
  getMonthlyReports: (farmId?: string) => {
    const qs = farmId ? `?farmId=${farmId}` : '';
    return request<any[]>(`/reports/monthly${qs}`);
  },
  getReport: (id: string) => request<any>(`/reports/${id}`),
  generateReport: (data: { farmId: string; reportingMonth: number; reportingYear: number }) =>
    request('/reports/generate', { method: 'POST', body: JSON.stringify(data) }),
  downloadReportCsv: async (id: string, filename: string) => {
    const csv = await request<string>(`/reports/${id}/csv`);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },

  // Settings & Notifications
  getSettings: (farmId?: string) => {
    const qs = farmId ? `?farmId=${farmId}` : '';
    return request<any>(`/settings${qs}`);
  },
  updateSettings: (data: any, farmId?: string) => {
    const qs = farmId ? `?farmId=${farmId}` : '';
    return request(`/settings${qs}`, { method: 'PUT', body: JSON.stringify(data) });
  },
  getNotifications: (farmId?: string) => {
    const qs = farmId ? `?farmId=${farmId}` : '';
    return request<any[]>(`/notifications${qs}`);
  },
  markNotificationRead: (id: string) => request(`/notifications/${id}/read`, { method: 'POST' }),

  // ML Training Dataset Recording Studio
  getRecordingState: () =>
    request<{ isRecording: boolean; label: string; target: string; startedAt: string | null; sessionCount: number }>(
      '/dataset/recording'
    ),
  setRecordingState: (data: { isRecording?: boolean; label?: string; target?: string }) =>
    request<{ isRecording: boolean; label: string; target: string; startedAt: string | null; sessionCount: number }>(
      '/dataset/recording',
      { method: 'POST', body: JSON.stringify(data) }
    ),
  getDatasetSamples: (params: { label?: string; limit?: number } = {}) => {
    const p: Record<string, string> = {};
    if (params.label) p.label = params.label;
    if (params.limit) p.limit = String(params.limit);
    const qs = new URLSearchParams(p).toString();
    return request<{ totalSamples: number; labelCounts: { label: string; count: number }[]; recordingState: any; filePath?: string; rows: any[] }>(
      `/dataset/samples?${qs}`
    );
  },
  deleteDatasetSample: (id: string) =>
    request<{ success: boolean; deletedId: string }>(`/dataset/samples/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  saveDatasetFile: () =>
    request<{ success: boolean; totalSamples: number; filePath: string; file?: any }>('/dataset/save', { method: 'POST', body: JSON.stringify({}) }),
  getSavedDatasetFiles: () =>
    request<{ id: string; fileName: string; filePath: string; totalRows: number; labelSummary: string; createdAt: string }[]>('/dataset/files'),
  deleteSavedDatasetFile: (id: string) =>
    request<{ success: boolean }>(`/dataset/files/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  clearDatasetSamples: (label?: string) => {
    const qs = label ? `?label=${encodeURIComponent(label)}` : '';
    return request<{ success: boolean }>(`/dataset/samples${qs}`, { method: 'DELETE' });
  },
};

