// ============================================
// UniBite — API layer
// All backend calls go through here so the rest
// of the app never touches fetch() directly.
// ============================================

const API_BASE = 'api'; // relative to index.html — works wherever the folder is mounted

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}/${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  let data;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const message = (data && data.error) || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data;
}

const api = {
  // ---- auth ----
  register: (body) => apiFetch('auth/register.php', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => apiFetch('auth/login.php', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => apiFetch('auth/logout.php', { method: 'POST' }),
  me: () => apiFetch('auth/me.php'),

  // ---- listings ----
  listListings: (params = {}) => {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== null && v !== undefined && v !== ''));
    const qs = new URLSearchParams(clean).toString();
    return apiFetch(`listings/list.php${qs ? '?' + qs : ''}`);
  },
  createListing: (body) => apiFetch('listings/create.php', { method: 'POST', body: JSON.stringify(body) }),
  updateListing: (body) => apiFetch('listings/update.php', { method: 'PUT', body: JSON.stringify(body) }),
  deleteListing: (id) => apiFetch('listings/delete.php', { method: 'DELETE', body: JSON.stringify({ id }) }),
    uploadPhoto: (file) => {
    const formData = new FormData();
    formData.append('photo', file);
    return fetch(`${API_BASE}/listings/upload_photo.php`, {
      method: 'POST',
      credentials: 'include',
      body: formData,
    }).then((r) => r.json());
  },
  
  uploadPhoto: (file) => {
    const formData = new FormData();
    formData.append('photo', file);
    return fetch(`${API_BASE}/listings/upload_photo.php`, {
      method: 'POST',
      credentials: 'include',
      body: formData, // no Content-Type header — browser sets multipart boundary automatically
    }).then((r) => r.json());
  },

  // ---- requests ----
  createRequest: (listingId) => apiFetch('requests/create.php', { method: 'POST', body: JSON.stringify({ listing_id: listingId }) }),
  updateRequest: (id, action) => apiFetch('requests/update.php', { method: 'PUT', body: JSON.stringify({ id, action }) }),
  listRequests: (mode) => apiFetch(`requests/list.php?mode=${mode}`),

  // ---- ratings ----
  createRating: (body) => apiFetch('ratings/create.php', { method: 'POST', body: JSON.stringify(body) }),

  // ---- admin ----
  adminStats: () => apiFetch('admin/stats.php'),
  adminLeaderboard: () => apiFetch('admin/leaderboard.php'),
};
