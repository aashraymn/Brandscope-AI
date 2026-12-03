const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('bs_token');
}

async function request(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers
  };

  const res = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.message || 'Request failed');
  }

  return data;
}

export const api = {
  auth: {
    register: (body) => request('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
    verifyRegisterOtp: (body) => request('/auth/register/verify-otp', { method: 'POST', body: JSON.stringify(body) }),
    login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
    verifyOtp: (body) => request('/auth/login/verify-otp', { method: 'POST', body: JSON.stringify(body) }),
    forgotPassword: (body) =>
  request('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify(body)
  }),

resetPassword: (body) =>
  request('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(body)
  }),
    logout: () => request('/auth/logout', { method: 'POST' }),
    me: () => request('/auth/me'),
  },
  company: {
    get: () => request('/company'),
    update: (body) => request('/company', { method: 'PUT', body: JSON.stringify(body) }),
    detectSegment: (body) => request('/company/detect-segment', { method: 'POST', body: JSON.stringify(body) }),
  },
  ctr: {
    recommend: (body) => request('/ctr/recommend', { method: 'POST', body: JSON.stringify(body) }),
    options: () => request('/ctr/options'),
  },
  brand: {
    analyze: (formData) => {
      const token = getToken();
      return fetch(`${API_BASE}/brand/analyze`, {
        method: 'POST',
        headers: { ...(token && { Authorization: `Bearer ${token}` }) },
        body: formData
      }).then(r => r.json());
    },
  },
  history: {
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/history${qs ? '?' + qs : ''}`);
    },
    get: (id) => request(`/history/${id}`),
    delete: (id) => request(`/history/${id}`, { method: 'DELETE' }),
  },
  insights: {
    get: () => request('/insights'),
  },
  pdf: {
    getReportUrl: (id) => `${API_BASE}/pdf/report/${id}`,
  }
};