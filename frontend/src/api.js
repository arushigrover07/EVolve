import { API_BASE_URL } from './config';

const TOKEN_KEY = 'evolve_verified_session_token';
const USER_KEY = 'evolve_current_user';
const DEMO_MODE_KEY = 'evolve_demo_mode';
const DEMO_USER_KEY = 'evolve_demo_user';
const DEMO_BOOKINGS_KEY = 'evolve_demo_bookings';
const DEMO_SESSIONS_KEY = 'evolve_demo_sessions';

const DEMO_USER = {
  id: 'demo',
  name: 'Demo Visitor',
  email: 'demo@sandbox.local',
  role: 'customer',
  isDemo: true
};

// In-memory fallback if localStorage/sessionStorage is unavailable
let memoryToken = null;
let memoryUser = null;
let memoryDemoActive = false;
let memoryDemoBookings = null;
let memoryDemoSessions = null;

function readSessionJson(key, fallback) {
  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    }
  } catch {
    // Ignore
  }
  return fallback;
}

function writeSessionJson(key, value) {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore
  }
}

function createInitialDemoBookings() {
  const now = Date.now();
  return [
    {
      id: 1001,
      user_id: 'demo',
      charger_id: 1,
      start_time: new Date(now + 30 * 60000).toISOString(),
      end_time: new Date(now + 75 * 60000).toISOString(),
      status: 'BOOKED',
      created_at: new Date(now).toISOString(),
      charger_type: 'DC Fast',
      power_kw: '150.00',
      station_id: 1,
      station_name: 'EVolve Central Hub',
      station_location: 'Vellore'
    }
  ];
}

export function isDemoMode() {
  try {
    if (typeof sessionStorage !== 'undefined') {
      return sessionStorage.getItem(DEMO_MODE_KEY) === 'true';
    }
  } catch {
    // Ignore
  }
  return memoryDemoActive;
}

export function enterDemoMode() {
  clearAuthToken();
  memoryDemoActive = true;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(DEMO_MODE_KEY, 'true');
      writeSessionJson(DEMO_USER_KEY, DEMO_USER);
      if (!sessionStorage.getItem(DEMO_BOOKINGS_KEY)) {
        const seeded = createInitialDemoBookings();
        memoryDemoBookings = seeded;
        writeSessionJson(DEMO_BOOKINGS_KEY, seeded);
      }
      if (!sessionStorage.getItem(DEMO_SESSIONS_KEY)) {
        memoryDemoSessions = [];
        writeSessionJson(DEMO_SESSIONS_KEY, []);
      }
    } else {
      if (!memoryDemoBookings) memoryDemoBookings = createInitialDemoBookings();
      if (!memoryDemoSessions) memoryDemoSessions = [];
    }
  } catch {
    if (!memoryDemoBookings) memoryDemoBookings = createInitialDemoBookings();
    if (!memoryDemoSessions) memoryDemoSessions = [];
  }
  return { ...DEMO_USER };
}

export function exitDemoMode() {
  memoryDemoActive = false;
  memoryDemoBookings = null;
  memoryDemoSessions = null;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(DEMO_MODE_KEY);
      sessionStorage.removeItem(DEMO_USER_KEY);
      sessionStorage.removeItem(DEMO_BOOKINGS_KEY);
      sessionStorage.removeItem(DEMO_SESSIONS_KEY);
    }
  } catch {
    // Ignore
  }
}

export function getAuthToken() {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(TOKEN_KEY) || memoryToken;
    }
    return memoryToken;
  } catch {
    return memoryToken;
  }
}

export function setAuthToken(token) {
  if (typeof token !== 'string' || !token) {
    clearAuthToken();
    return;
  }
  memoryToken = token;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TOKEN_KEY, token);
    }
  } catch {
    // In-memory fallback retained
  }
}

export function clearAuthToken() {
  memoryToken = null;
  memoryUser = null;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }
  } catch {
    // Ignore
  }
}

export function getAuthUser() {
  if (isDemoMode()) {
    return readSessionJson(DEMO_USER_KEY, { ...DEMO_USER });
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : memoryUser;
    }
    return memoryUser;
  } catch {
    return memoryUser;
  }
}

export function setAuthUser(user) {
  memoryUser = user || null;
  try {
    if (typeof localStorage !== 'undefined') {
      if (user) {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(USER_KEY);
      }
    }
  } catch {
    // In-memory fallback retained
  }
}

export function isAuthenticated() {
  return Boolean(getAuthToken());
}

export function logout() {
  clearAuthToken();
  exitDemoMode();
}

/**
 * Checks whether the destination URL matches the configured backend API origin or current browser origin.
 * Prevents credentials from leaking to third-party or unrelated domains.
 */
export function isSafeApiOrigin(url) {
  if (!url || typeof url !== 'string') return false;
  if (url.startsWith('/') && !url.startsWith('//')) return true;

  try {
    const currentOrigin = typeof window !== 'undefined' && window.location ? window.location.origin : 'http://localhost';
    const targetUrl = new URL(url, currentOrigin);
    const apiUrl = new URL(API_BASE_URL || currentOrigin, currentOrigin);

    return targetUrl.origin === apiUrl.origin || targetUrl.origin === currentOrigin;
  } catch {
    return false;
  }
}

/**
 * Central API fetch wrapper.
 * Automatically attaches the verified session token as `Authorization: Bearer <token>`
 * for safe API origins. Never exposes tokens in error messages.
 */
export async function apiFetch(endpoint, options = {}) {
  const { headers = {}, skipAuth = false, ...restOptions } = options;

  let url = endpoint;
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    const base = API_BASE_URL || '';
    if (url.startsWith('/')) {
      url = `${base}${url}`;
    } else {
      url = `${base}/${url}`;
    }
  }

  const requestHeaders = new Headers(headers);

  // Set default JSON Content-Type if body is present and not set
  if (restOptions.body && !requestHeaders.has('Content-Type') && typeof restOptions.body === 'string') {
    requestHeaders.set('Content-Type', 'application/json');
  }

  // Attach verified token ONLY for safe origins and when not explicitly skipped
  if (!skipAuth && isSafeApiOrigin(url)) {
    const token = getAuthToken();
    if (token) {
      requestHeaders.set('Authorization', `Bearer ${token}`);
    }
  }

  const method = (restOptions.method || 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? 3 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(url, {
        ...restOptions,
        headers: requestHeaders
      });

      // Retry transient gateway/cold-start errors on idempotent GET requests
      if (method === 'GET' && [502, 503, 504].includes(response.status) && attempt < maxAttempts) {
        if (typeof setTimeout === 'function') {
          await new Promise((r) => setTimeout(r, attempt * 1500));
        }
        continue;
      }

      // Handle token expiry / invalidation gracefully: clear state on 401 from protected routes
      if (response.status === 401 && !url.includes('/api/login') && !url.includes('/api/mfa/verify')) {
        clearAuthToken();
      }

      return response;
    } catch (err) {
      if (method === 'GET' && attempt < maxAttempts) {
        if (typeof setTimeout === 'function') {
          await new Promise((r) => setTimeout(r, attempt * 1500));
        }
        continue;
      }
      const cleanMsg = err && err.message
        ? err.message.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
        : 'Network request failed';
      throw new Error(cleanMsg, { cause: err });
    }
  }
}

// ==========================================
// STATIONS API
// ==========================================

export async function getStations() {
  const res = await apiFetch('/api/stations');
  if (!res.ok) throw new Error(`Failed to fetch stations (${res.status})`);
  return res.json();
}

export async function getNearbyStations(latitude, longitude) {
  const res = await apiFetch(`/api/stations/nearby?latitude=${latitude}&longitude=${longitude}`);
  if (!res.ok) throw new Error(`Failed to fetch nearby stations (${res.status})`);
  return res.json();
}

export async function updateStation(id, stationData) {
  const res = await apiFetch(`/api/stations/${id}`, {
    method: 'PUT',
    body: JSON.stringify(stationData)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Failed to update station (${res.status})`);
  return data;
}

export async function deleteStation(id) {
  const res = await apiFetch(`/api/stations/${id}`, {
    method: 'DELETE'
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Failed to delete station (${res.status})`);
  return data;
}

// ==========================================
// CHARGERS API
// ==========================================

export async function getChargers(stationId) {
  const endpoint = stationId ? `/api/chargers?station_id=${stationId}` : '/api/chargers';
  const res = await apiFetch(endpoint);
  if (!res.ok) throw new Error(`Failed to fetch chargers (${res.status})`);
  return res.json();
}

export async function updateCharger(id, chargerData) {
  const res = await apiFetch(`/api/chargers/${id}`, {
    method: 'PUT',
    body: JSON.stringify(chargerData)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Failed to update charger (${res.status})`);
  return data;
}

export async function deleteCharger(id) {
  const res = await apiFetch(`/api/chargers/${id}`, {
    method: 'DELETE'
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Failed to delete charger (${res.status})`);
  return data;
}

// ==========================================
// BOOKINGS API
// ==========================================

export async function getBookings() {
  if (isDemoMode()) {
    const list = readSessionJson(DEMO_BOOKINGS_KEY, memoryDemoBookings || []);
    return Array.isArray(list) ? list : [];
  }
  const res = await apiFetch('/api/bookings');
  if (!res.ok) throw new Error(`Failed to fetch bookings (${res.status})`);
  return res.json();
}

export async function createBooking(bookingData) {
  if (isDemoMode()) {
    const list = readSessionJson(DEMO_BOOKINGS_KEY, memoryDemoBookings || []);
    const nextId = list.reduce((max, b) => Math.max(max, Number(b.id) || 1000), 1000) + 1;
    const newBooking = {
      id: nextId,
      user_id: 'demo',
      charger_id: bookingData.charger_id,
      start_time: bookingData.start_time,
      end_time: bookingData.end_time,
      status: 'BOOKED',
      created_at: new Date().toISOString(),
      charger_type: bookingData.charger_type || 'DC Fast',
      power_kw: bookingData.power_kw || '60.00',
      station_id: bookingData.station_id || 1,
      station_name: bookingData.station_name || 'Demo Station',
      station_location: bookingData.station_location || 'Local Sandbox'
    };
    const updated = [...list, newBooking];
    memoryDemoBookings = updated;
    writeSessionJson(DEMO_BOOKINGS_KEY, updated);
    return newBooking;
  }
  const res = await apiFetch('/api/bookings', {
    method: 'POST',
    body: JSON.stringify(bookingData)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Failed to create booking (${res.status})`);
  return data;
}

export async function updateBooking(id, bookingData) {
  const res = await apiFetch(`/api/bookings/${id}`, {
    method: 'PUT',
    body: JSON.stringify(bookingData)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Failed to update booking (${res.status})`);
  return data;
}

export async function deleteBooking(id) {
  if (isDemoMode()) {
    const list = readSessionJson(DEMO_BOOKINGS_KEY, memoryDemoBookings || []);
    const target = list.find((b) => String(b.id) === String(id));
    if (!target) throw new Error('Booking not found');
    const updated = list.filter((b) => String(b.id) !== String(id));
    memoryDemoBookings = updated;
    writeSessionJson(DEMO_BOOKINGS_KEY, updated);
    return { success: true, message: 'Demo booking cancelled', booking: target };
  }
  const res = await apiFetch(`/api/bookings/${id}`, {
    method: 'DELETE'
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Failed to delete booking (${res.status})`);
  return data;
}

// ==========================================
// CHARGING SESSIONS API
// ==========================================

export async function startSession(bookingId) {
  if (isDemoMode()) {
    const sessions = readSessionJson(DEMO_SESSIONS_KEY, memoryDemoSessions || []);
    const nextId = sessions.reduce((max, s) => Math.max(max, Number(s.id) || 2000), 2000) + 1;
    const session = {
      id: nextId,
      booking_id: bookingId,
      start_time: new Date().toISOString(),
      end_time: null,
      energy_used_kwh: 0,
      amount: 0
    };
    const updated = [...sessions, session];
    memoryDemoSessions = updated;
    writeSessionJson(DEMO_SESSIONS_KEY, updated);
    return session;
  }
  const res = await apiFetch('/api/sessions/start', {
    method: 'POST',
    body: JSON.stringify({ booking_id: bookingId })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Failed to start charging session (${res.status})`);
  return data;
}

export async function completeSession(id, energyUsedKwh) {
  if (isDemoMode()) {
    const sessions = readSessionJson(DEMO_SESSIONS_KEY, memoryDemoSessions || []);
    const energy = Number(energyUsedKwh);
    if (!Number.isFinite(energy) || energy < 0) {
      throw new Error('Valid non-negative energy_used_kwh is required');
    }
    const amount = Number((energy * 12).toFixed(2));
    const endTime = new Date().toISOString();
    let completed = null;
    const updated = sessions.map((s) => {
      if (String(s.id) === String(id)) {
        completed = { ...s, end_time: endTime, energy_used_kwh: energy, amount };
        return completed;
      }
      return s;
    });
    if (!completed) throw new Error('Charging session not found');
    memoryDemoSessions = updated;
    writeSessionJson(DEMO_SESSIONS_KEY, updated);
    return { success: true, message: 'Charging session completed', session: completed };
  }
  const res = await apiFetch(`/api/sessions/${id}/complete`, {
    method: 'POST',
    body: JSON.stringify({ energy_used_kwh: energyUsedKwh })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Failed to complete charging session (${res.status})`);
  return data;
}

export async function updateSession(id, sessionData) {
  const res = await apiFetch(`/api/sessions/${id}`, {
    method: 'PUT',
    body: JSON.stringify(sessionData)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Failed to update session (${res.status})`);
  return data;
}

export async function deleteSession(id) {
  const res = await apiFetch(`/api/sessions/${id}`, {
    method: 'DELETE'
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Failed to delete session (${res.status})`);
  return data;
}

// ==========================================
// AUTHENTICATION & MFA API
// ==========================================

export async function loginUser(email, password) {
  const res = await apiFetch('/api/login', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({ email, password })
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Authentication failed. Please check credentials.');
  }
  return data;
}

export async function verifyMfaCode(mfaToken, totpCode) {
  const res = await apiFetch('/api/mfa/verify', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({ mfa_token: mfaToken, totp_code: totpCode })
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Invalid or expired TOTP code.');
  }
  return data;
}
