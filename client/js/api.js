/**
 * QueueLess Client API Utility
 * Provides standardized Fetch API wrappers with JWT token & session management
 */

const isSeparateDevServer =
  window.location.protocol === 'file:' ||
  ['5500', '3000'].includes(window.location.port);

const API_BASE_URL = isSeparateDevServer
  ? 'http://localhost:5000/api'
  : `${window.location.origin}/api`;

/**
 * Perform a JSON API request
 * @param {string} endpoint - Relative path (e.g. '/auth/login', '/health')
 * @param {object} options - Fetch options (method, body, headers)
 * @returns {Promise<any>}
 */
async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    ...(options.headers || {})
  };

  // Add JWT token from localStorage if present
  const token = localStorage.getItem('queueless_token');
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const config = {
    ...options,
    headers,
    credentials: 'include' // Transmit HTTP-only cookies if present
  };

  if (config.body && typeof config.body === 'object' && !(config.body instanceof FormData)) {
    config.body = JSON.stringify(config.body);
  }

  try {
    const response = await fetch(url, config);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMsg = data.message || `Request failed with status ${response.status}`;
      const error = new Error(errorMsg);
      error.status = response.status;
      error.data = data;

      // Handle token expiration/invalid token (401)
      if (response.status === 401 && !endpoint.includes('/auth/login')) {
        api.clearSession();
      }

      throw error;
    }

    return data;
  } catch (error) {
    console.error(`[API Request Error] ${options.method || 'GET'} ${endpoint}:`, error.message);
    throw error;
  }
}

// Convenience methods and Authentication Helpers
const api = {
  get: (endpoint, headers) => apiRequest(endpoint, { method: 'GET', headers }),
  post: (endpoint, body, headers) => apiRequest(endpoint, { method: 'POST', body, headers }),
  put: (endpoint, body, headers) => apiRequest(endpoint, { method: 'PUT', body, headers }),
  patch: (endpoint, body, headers) => apiRequest(endpoint, { method: 'PATCH', body, headers }),
  delete: (endpoint, headers) => apiRequest(endpoint, { method: 'DELETE', headers }),
  baseUrl: API_BASE_URL,

  // --- Auth Specific Methods ---
  login: async (email, password) => {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password }
    });
    if (res.token) {
      localStorage.setItem('queueless_token', res.token);
      localStorage.setItem('queueless_user', JSON.stringify(res.user));
    }
    return res;
  },

  registerCustomer: async (customerData) => {
    const res = await apiRequest('/auth/register/customer', {
      method: 'POST',
      body: customerData
    });
    if (res.token) {
      localStorage.setItem('queueless_token', res.token);
      localStorage.setItem('queueless_user', JSON.stringify(res.user));
    }
    return res;
  },

  registerShopkeeper: async (shopkeeperData) => {
    const res = await apiRequest('/auth/register/shopkeeper', {
      method: 'POST',
      body: shopkeeperData
    });
    if (res.token) {
      localStorage.setItem('queueless_token', res.token);
      localStorage.setItem('queueless_user', JSON.stringify(res.user));
    }
    return res;
  },

  logout: async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch (e) {
      console.warn('Logout API notification failed, clearing local session.', e);
    } finally {
      api.clearSession();
    }
  },

  getMe: async () => {
    return await apiRequest('/auth/me', { method: 'GET' });
  },

  clearSession: () => {
    localStorage.removeItem('queueless_token');
    localStorage.removeItem('queueless_user');
  },

  getToken: () => localStorage.getItem('queueless_token'),

  getCachedUser: () => {
    const u = localStorage.getItem('queueless_user');
    try {
      return u ? JSON.parse(u) : null;
    } catch (e) {
      return null;
    }
  },

  // --- Admin Specific Methods ---
  onboardSalon: (data) => api.post('/admin/salons/onboard', data),
  deleteSalon: (id) => api.delete(`/admin/salons/${id}`),
  getAdminSalonsDetailed: () => api.get('/admin/salons/detailed'),
  getAdminServicesAudit: () => api.get('/admin/services-audit')
};

window.queuelessApi = api;
