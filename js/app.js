// ============================================
// UniBite — App logic
// Single-page shell: swaps views inside #app
// without ever reloading the page (spec E1).
// ============================================

const state = {
  user: null,
  view: 'feed', // 'feed' | 'my-listings' | 'my-requests'
  listings: [],
};

const root = document.getElementById('app');

// The 14 major allergens the EU requires food businesses to declare
// (https://www.eufic.org/en/healthy-living/article/list-of-the-14-most-common-food-allergens)
const EU_ALLERGENS = [
  'Cereals containing gluten', 'Crustaceans', 'Eggs', 'Fish', 'Peanuts',
  'Soybeans', 'Milk', 'Nuts', 'Celery', 'Mustard',
  'Sesame seeds', 'Sulphur dioxide and sulphites', 'Lupin', 'Molluscs',
];

// ---------- bootstrap ----------
init();

async function init() {
  try {
    state.user = await api.me();
    renderShell();
  } catch {
    renderAuth('login');
  }
}

// ============================================
// AUTH SCREENS
// ============================================
function renderAuth(mode, errorMsg = '') {
  root.innerHTML = `
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="display">UniBite 🍲</div>
        <div class="subtitle">Share a plate. Save a trip to the kitchen.</div>
        ${errorMsg ? `<div class="error-msg">${escapeHtml(errorMsg)}</div>` : ''}
        <form id="auth-form">
          ${mode === 'register' ? `
            <div class="field">
              <label>Full name</label>
              <input type="text" name="name" required />
            </div>` : ''}
          <div class="field">
            <label>University email</label>
            <input type="email" name="email" required />
          </div>
          <div class="field">
            <label>Password</label>
            <input type="password" name="password" required minlength="6" />
          </div>
          <button type="submit" class="btn-primary" style="width:100%">
            ${mode === 'register' ? 'Create account' : 'Log in'}
          </button>
        </form>
        <div class="auth-switch">
          ${mode === 'register'
            ? `Already have an account? <button id="switch-mode">Log in</button>`
            : `New here? <button id="switch-mode">Create an account</button>`}
        </div>
      </div>
    </div>
  `;

  document.getElementById('switch-mode').addEventListener('click', () => {
    renderAuth(mode === 'register' ? 'login' : 'register');
  });

  document.getElementById('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    const body = Object.fromEntries(form.entries());
    try {
      state.user = mode === 'register' ? await api.register(body) : await api.login(body);
      renderShell();
    } catch (err) {
      renderAuth(mode, err.message);
    }
  });
}

// ============================================
// APP SHELL
// ============================================
function renderShell() {
  root.innerHTML = `
    <header class="topbar">
      <div class="brand"><span class="dot">-</span>UniBite<span class="dot">-</span></div>
      <nav id="main-nav">
        <button data-view="feed">🍽️ <span class="nav-text">Feed</span> <span class="notif-dot hidden" id="dot-feed"></span></button>
        <button data-view="my-listings">📋 <span class="nav-text">My listings</span> <span class="notif-dot hidden" id="dot-my-listings"></span></button>
        <button data-view="my-requests">📬 <span class="nav-text">My requests</span> <span class="notif-dot hidden" id="dot-my-requests"></span></button>
        ${state.user.role === 'admin' ? `<button data-view="admin">⚙️ <span class="nav-text">Admin</span></button>` : ''}
      </nav>
      <div class="row">
        <span style="color:#EFEBDD;font-size:0.88rem;font-weight:600">${escapeHtml(state.user.name)}</span>
        <span class="credit-badge"><span class="coin">${state.user.credits}</span> credits</span>
        <button class="btn-ghost" id="logout-btn">Log out</button>
      </div>
    </header>
    <main id="main-content"></main>
  `;

  document.getElementById('logout-btn').addEventListener('click', async () => {
    if (creditPollIntervalId) clearInterval(creditPollIntervalId);
    if (notifPollIntervalId) clearInterval(notifPollIntervalId);
    window.removeEventListener('focus', refreshUser);
    window.removeEventListener('focus', checkNotifications);
    console.log(`👋 User "${state.user.name}" logged out at ${new Date().toLocaleTimeString()}`);
    await api.logout();
    state.user = null;
    renderAuth('login');
  });

  document.querySelectorAll('#main-nav button').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.view));
  });

  navigate(state.view);
  startCreditPolling();
  startNotifPolling();
}

// ============================================
// NOTIFICATION DOTS
// Tracks the IDs the user has already seen in
// localStorage. Polls every 12s for new ones.
// Dot appears on the tab, disappears when visited.
// ============================================
let notifPollIntervalId = null;

function seenKey(tab) { return `unibite_seen_${state.user.id}_${tab}`; }

function getSeenIds(tab) {
  try { return new Set(JSON.parse(localStorage.getItem(seenKey(tab)) || '[]')); }
  catch { return new Set(); }
}

function markAllSeen(tab, ids) {
  localStorage.setItem(seenKey(tab), JSON.stringify([...ids]));
}

function setDot(tab, visible) {
  const dot = document.getElementById(`dot-${tab}`);
  if (dot) dot.classList.toggle('hidden', !visible);
}

async function checkNotifications() {
  try {
    // Feed — check for listing IDs not seen before
    const listings = await api.listListings();
    const seenFeed = getSeenIds('feed');
    const newFeed = listings.filter((l) => !seenFeed.has(String(l.id)));
    setDot('feed', newFeed.length > 0);

    // My requests — incoming (as cook): new or changed requests
    const incoming = await api.listRequests('incoming');
    const seenIncoming = getSeenIds('my-requests-incoming');
    const newIncoming = incoming.filter((r) => !seenIncoming.has(`${r.id}_${r.status}`));

    // My requests — outgoing (as consumer): picked_up but not yet rated
    const outgoing = await api.listRequests('mine');
    const seenOutgoing = getSeenIds('my-requests-outgoing');
    const newOutgoing = outgoing.filter(
      (r) => r.status === 'picked_up' && !r.rating_id && !seenOutgoing.has(String(r.id))
    );

    setDot('my-requests', newIncoming.length > 0 || newOutgoing.length > 0);
  } catch {
    // silently ignore — polling should never break the UI
  }
}

function clearNotifDot(tab) {
  if (tab === 'feed') {
    api.listListings().then((listings) => {
      markAllSeen('feed', new Set(listings.map((l) => String(l.id))));
      setDot('feed', false);
    }).catch(() => {});
  }
  if (tab === 'my-requests') {
    // Mark incoming (cook) requests as seen
    api.listRequests('incoming').then((requests) => {
      markAllSeen('my-requests-incoming', new Set(requests.map((r) => `${r.id}_${r.status}`)));
    }).catch(() => {});
    // Mark outgoing (consumer) picked_up unrated requests as seen
    api.listRequests('mine').then((requests) => {
      markAllSeen('my-requests-outgoing', new Set(
        requests.filter((r) => r.status === 'picked_up' && !r.rating_id).map((r) => String(r.id))
      ));
    }).catch(() => {});
    setDot('my-requests', false);
  }
}

function startNotifPolling() {
  checkNotifications();
  if (notifPollIntervalId) clearInterval(notifPollIntervalId);
  notifPollIntervalId = setInterval(checkNotifications, 12000);
  window.addEventListener('focus', checkNotifications);
}

// Keeps the credit badge honest even when the change happened in a
// DIFFERENT browser session (e.g. the cook approving your request while
// you're sitting on the Feed). There's no WebSocket here, so we simply
// re-check every few seconds, and immediately whenever this tab regains
// focus — both are plain JS events, no reload involved.
let creditPollIntervalId = null;
function startCreditPolling() {
  if (creditPollIntervalId) clearInterval(creditPollIntervalId);
  creditPollIntervalId = setInterval(refreshUser, 8000);
  window.addEventListener('focus', refreshUser);
}

function navigate(view) {
  state.view = view;
  document.querySelectorAll('#main-nav button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });

  clearNotifDot(view);

  if (view === 'feed') renderFeed();
  else if (view === 'my-listings') renderMyListings();
  else if (view === 'my-requests') renderMyRequests();
  else if (view === 'admin') renderAdmin();
}

async function refreshUser() {
  try {
    state.user = await api.me();
    const coin = document.querySelector('.credit-badge .coin');
    if (coin) coin.textContent = state.user.credits;
  } catch {
    // session expired or logged out elsewhere — ignore, next real action will catch it
  }
}

// ============================================
// FEED (Consumer view — browse all active listings)
// ============================================
const feedFilters = { lat: null, lng: null, max_distance_km: '', limit: '' };
let feedMap = null;
let feedMarkers = [];

async function renderFeed() {
  const content = document.getElementById('main-content');
  content.innerHTML = `
    <div class="section-header">
      <h2>What's cooking nearby</h2>
      <div class="subtitle">Active listings from your fellow students</div>
    </div>
    <div class="row" style="margin-bottom:1rem">
      <button class="btn-ghost" id="use-location-btn">📍 Use my location</button>
      <input type="number" id="max-distance-input" placeholder="Max distance (km)" style="width:160px" min="0.1" step="0.1" value="${feedFilters.max_distance_km}" />
      <input type="number" id="limit-input" placeholder="Limit results" style="width:130px" min="1" step="1" value="${feedFilters.limit}" />
      <button class="btn-accent" id="apply-filters-btn">Apply</button>
      <button class="btn-ghost" id="clear-filters-btn">Clear</button>
      <span id="location-status" class="listing-meta"></span>
    </div>
    <div id="feed-map" style="height:280px;border-radius:var(--radius-plate);overflow:hidden;margin-bottom:1.2rem;border:1.5px solid var(--color-border)"></div>
    <div id="feed-list"><div class="spinner"></div></div>
  `;

  initFeedMap();

  document.getElementById('use-location-btn').addEventListener('click', useMyLocation);
  document.getElementById('apply-filters-btn').addEventListener('click', () => {
    feedFilters.max_distance_km = document.getElementById('max-distance-input').value;
    feedFilters.limit = document.getElementById('limit-input').value;
    loadFeedListings();
  });
  document.getElementById('clear-filters-btn').addEventListener('click', () => {
    feedFilters.lat = null; feedFilters.lng = null; feedFilters.max_distance_km = ''; feedFilters.limit = '';
    document.getElementById('location-status').textContent = '';
    renderFeed();
  });

  if (feedFilters.lat !== null) {
    document.getElementById('location-status').textContent = '✓ Sorting by distance from your location';
  }

  loadFeedListings();
}

function useMyLocation() {
  const status = document.getElementById('location-status');
  if (!navigator.geolocation) {
    status.textContent = 'Geolocation not supported by this browser';
    return;
  }
  status.textContent = 'Locating…';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      feedFilters.lat = pos.coords.latitude;
      feedFilters.lng = pos.coords.longitude;
      status.textContent = '✓ Sorting by distance from your location';
      loadFeedListings();
    },
    () => { status.textContent = 'Could not get your location'; }
  );
}

function initFeedMap() {
  feedMap = L.map('feed-map').setView([37.9838, 23.7275], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(feedMap);
  setTimeout(() => feedMap.invalidateSize(), 150);
}

async function loadFeedListings() {
  const listEl = document.getElementById('feed-list');
  listEl.innerHTML = '<div class="spinner"></div>';
  try {
    const listings = await api.listListings({
      lat: feedFilters.lat, lng: feedFilters.lng,
      max_distance_km: feedFilters.max_distance_km, limit: feedFilters.limit,
    });
    renderListingGrid(listEl, listings, { mode: 'feed' });
    plotFeedMarkers(listings);
  } catch (err) {
    listEl.innerHTML = `<div class="error-msg">${escapeHtml(err.message)}</div>`;
  }
}

function plotFeedMarkers(listings) {
  feedMarkers.forEach((m) => feedMap.removeLayer(m));
  feedMarkers = [];

  const withCoords = listings.filter((l) => l.latitude && l.longitude);
  withCoords.forEach((l) => {
    const marker = L.marker([parseFloat(l.latitude), parseFloat(l.longitude)]).addTo(feedMap);
    marker.bindPopup(`<strong>${escapeHtml(l.title)}</strong><br>${escapeHtml(l.pickup_location)}<br>${l.portions_available}/${l.portions_total} portions left`);
    feedMarkers.push(marker);
  });

  if (feedFilters.lat !== null) {
    const youMarker = L.circleMarker([feedFilters.lat, feedFilters.lng], { radius: 8, color: '#D9A441', fillOpacity: 1 }).addTo(feedMap);
    youMarker.bindPopup('You are here');
    feedMarkers.push(youMarker);
  }

  if (withCoords.length > 0 || feedFilters.lat !== null) {
    const points = withCoords.map((l) => [parseFloat(l.latitude), parseFloat(l.longitude)]);
    if (feedFilters.lat !== null) points.push([feedFilters.lat, feedFilters.lng]);
    feedMap.fitBounds(points, { padding: [30, 30], maxZoom: 15 });
  }
}

function renderListingGrid(container, listings, { mode }) {
  if (listings.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="display">Nothing here yet</div>
        <p>${mode === 'feed' ? 'No active listings right now — check back soon.' : 'You haven\'t posted anything yet.'}</p>
      </div>`;
    return;
  }

  container.innerHTML = `<div class="listing-grid">${listings.map((l) => listingCardHtml(l, mode)).join('')}</div>`;

  if (mode === 'feed') {
    container.querySelectorAll('[data-request-id]').forEach((btn) => {
      btn.addEventListener('click', () => handleRequestPortion(btn.dataset.requestId));
    });
  }
  if (mode === 'mine') {
    container.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', () => handleDeleteListing(btn.dataset.deleteId));
    });
    container.querySelectorAll('[data-edit-id]').forEach((btn) => {
      btn.addEventListener('click', () => openListingModal(listings.find((l) => l.id == btn.dataset.editId)));
    });
  }
}

function listingCardHtml(l, mode) {
  const isActive = l.status === 'active';
  const allergenTags = (l.allergens || []).map((a) => `<span class="tag tag-allergen">${escapeHtml(a)}</span>`).join('');
  const pickupTime = new Date(l.pickup_time.replace(' ', 'T')).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

  return `
    <div class="listing-card ${isActive ? '' : 'inactive'}">
      <div class="listing-photo">${l.photo_url ? `<img src="${escapeHtml(l.photo_url)}" style="width:100%;height:100%;object-fit:cover" />` : '🍽️'}</div>
      <div class="listing-body">
        <div class="row-between">
          <div class="listing-title">${escapeHtml(l.title)}</div>
          <span class="tag ${isActive ? 'tag-status-active' : 'tag-status-inactive'}">${l.status}</span>
        </div>
        <div class="listing-meta">
          <span>👩‍🍳 ${escapeHtml(l.cook_name || '')}</span>
          <span>📍 ${escapeHtml(l.pickup_location)}</span>
          <span>🕐 ${pickupTime}</span>
          ${l.distance_km !== null ? `<span class="distance-chip">${l.distance_km} km away</span>` : ''}
        </div>
        ${l.notes ? `<div class="listing-notes">${escapeHtml(l.notes)}</div>` : ''}
        ${allergenTags ? `<div class="tag-row">${allergenTags}</div>` : ''}
        <div class="listing-footer">
          <span class="portions-count">${l.portions_available}/${l.portions_total} portions left</span>
          ${mode === 'feed'
            ? `<button class="btn-accent" data-request-id="${l.id}" ${isActive ? '' : 'disabled'}>Request</button>`
            : `<div class="row">
                 <button class="btn-ghost" data-edit-id="${l.id}">Edit</button>
                 <button class="btn-danger" data-delete-id="${l.id}">Delete</button>
               </div>`}
        </div>
      </div>
    </div>
  `;
}

async function handleRequestPortion(listingId) {
  try {
    await api.createRequest(listingId);
    await refreshUser();
    renderFeed();
    toast('Request sent! The cook will approve or reject it soon.');
  } catch (err) {
    toast(err.message, true);
  }
}

// ============================================
// MY LISTINGS (Cook view — manage own postings)
// ============================================
async function renderMyListings() {
  const content = document.getElementById('main-content');
  content.innerHTML = `
    <div class="section-header row-between">
      <div>
        <h2>My listings</h2>
        <div class="subtitle">Everything you've posted, active or not</div>
      </div>
      <button class="btn-primary" id="new-listing-btn">+ New listing</button>
    </div>
    <div id="my-listings-list"><div class="spinner"></div></div>
  `;

  document.getElementById('new-listing-btn').addEventListener('click', () => openListingModal());

  try {
    const listings = await api.listListings({ mine: 1 });
    renderListingGrid(document.getElementById('my-listings-list'), listings, { mode: 'mine' });
  } catch (err) {
    document.getElementById('my-listings-list').innerHTML = `<div class="error-msg">${escapeHtml(err.message)}</div>`;
  }
}

async function handleDeleteListing(id) {
  if (!confirm('Delete this listing? This can\'t be undone.')) return;
  try {
    await api.deleteListing(id);
    renderMyListings();
  } catch (err) {
    toast(err.message, true);
  }
}

function initPickupPickerMap(existing) {
  const hasCoords = existing && existing.latitude && existing.longitude;
  const center = hasCoords ? [parseFloat(existing.latitude), parseFloat(existing.longitude)] : [37.9838, 23.7275]; // fallback: Athens

  const map = L.map('pickup-map').setView(center, hasCoords ? 16 : 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);

  let marker = hasCoords ? L.marker(center).addTo(map) : null;

  map.on('click', (e) => {
    document.getElementById('pickup-lat').value = e.latlng.lat;
    document.getElementById('pickup-lng').value = e.latlng.lng;
    if (marker) marker.setLatLng(e.latlng);
    else marker = L.marker(e.latlng).addTo(map);
  });

  // Try to center on the user's real location if they haven't picked one yet
  if (!hasCoords && navigator.geolocation) {
    navigator.geolocation.getCurrentPosition((pos) => {
      map.setView([pos.coords.latitude, pos.coords.longitude], 15);
    });
  }

  setTimeout(() => map.invalidateSize(), 150);
}

function openListingModal(existing = null) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal">
      <h3>${existing ? 'Edit listing' : 'New listing'}</h3>
      <form id="listing-form">
        <div class="field">
          <label>Title</label>
          <input type="text" name="title" required value="${existing ? escapeHtml(existing.title) : ''}" />
        </div>
        <div class="field">
          <label>Notes (optional)</label>
          <textarea name="notes" rows="3">${existing ? escapeHtml(existing.notes || '') : ''}</textarea>
        </div>
        <div class="field">
          <label>Known allergens (optional) — EU list of 14 major allergens</label>
          <div class="allergen-checklist">
            ${EU_ALLERGENS.map((a) => {
              const checked = existing && (existing.allergens || []).includes(a) ? 'checked' : '';
              return `<label class="allergen-check"><input type="checkbox" name="allergens" value="${a}" ${checked}/> ${a}</label>`;
            }).join('')}
          </div>
        </div>
        <div class="field">
  <label>${existing ? 'Portions available' : 'Portions available'}</label>
  <input type="number" name="portions_available" min="0" required
    value="${existing ? existing.portions_available : '1'}" />
</div>
        <div class="field">
          <label>Photo (optional)</label>
          ${existing && existing.photo_url
            ? `<div style="margin-bottom:0.5rem"><img src="${escapeHtml(existing.photo_url)}" style="width:100%;max-height:140px;object-fit:cover;border-radius:10px" /></div>`
            : ''}
          <input type="file" name="photo" accept="image/*" id="photo-input" style="padding:0.4em 0" />
          <div id="photo-preview" style="margin-top:0.5rem"></div>
        </div>
        <div class="field">
          <label>Pickup location (name)</label>
          <input type="text" name="pickup_location" required value="${existing ? escapeHtml(existing.pickup_location) : ''}" placeholder="e.g. Dorm B, Room 12" />
        </div>
        <div class="field">
          <label>Pickup point on map (click to place a pin)</label>
          <div id="pickup-map" style="height:180px;border-radius:12px;overflow:hidden;border:1.5px solid var(--color-border)"></div>
          <input type="hidden" name="latitude" id="pickup-lat" value="${existing && existing.latitude ? existing.latitude : ''}" />
          <input type="hidden" name="longitude" id="pickup-lng" value="${existing && existing.longitude ? existing.longitude : ''}" />
        </div>
        <div class="field">
          <label>Pickup time</label>
          <input type="datetime-local" name="pickup_time" required value="${existing ? toLocalInputValue(existing.pickup_time) : ''}" />
        </div>
        <div class="row" style="justify-content:flex-end">
          <button type="button" class="btn-ghost" id="cancel-modal">Cancel</button>
          <button type="submit" class="btn-primary">${existing ? 'Save changes' : 'Post listing'}</button>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(backdrop);

  initPickupPickerMap(existing);

  backdrop.querySelector('#cancel-modal').addEventListener('click', () => backdrop.remove());
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });

    // Live photo preview
  backdrop.querySelector('#photo-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const preview = backdrop.querySelector('#photo-preview');
    const reader = new FileReader();
    reader.onload = (ev) => {
      preview.innerHTML = `<img src="${ev.target.result}" style="width:100%;max-height:140px;object-fit:cover;border-radius:10px" />`;
    };
    reader.readAsDataURL(file);
  });

  backdrop.querySelector('#listing-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    formData.delete('allergens'); // handled separately below since checkboxes share one name
    formData.delete('photo');     // handled separately via uploadPhoto
    const body = Object.fromEntries(formData.entries());
    body.pickup_time = body.pickup_time.replace('T', ' ') + ':00';
    body.allergens = Array.from(backdrop.querySelectorAll('input[name="allergens"]:checked'))
      .map((cb) => cb.value).join(',');

          // If a photo was selected, upload it first and get the URL back
    const photoFile = backdrop.querySelector('#photo-input').files[0];
    if (photoFile) {
      try {
        const result = await api.uploadPhoto(photoFile);
        if (result.url) body.photo_url = result.url;
        else { toast(result.error || 'Photo upload failed', true); return; }
      } catch {
        toast('Photo upload failed', true);
        return;
      }
    }

    try {
      if (existing) {
        body.id = existing.id;
        await api.updateListing(body);
      } else {
        body.portions = parseInt(body.portions, 10);
        await api.createListing(body);
      }
      backdrop.remove();
      renderMyListings();
    } catch (err) {
      toast(err.message, true);
    }
  });
}

// ============================================
// Placeholders — built in the next pass
// ============================================
// ============================================
// MY REQUESTS (two tabs: incoming as cook, outgoing as consumer)
// ============================================
let requestsTab = 'incoming';

async function renderMyRequests() {
  const content = document.getElementById('main-content');
  content.innerHTML = `
    <div class="section-header">
      <h2>My requests</h2>
      <div class="subtitle">Manage requests on your listings, or track ones you've sent</div>
    </div>
    <div class="row" style="margin-bottom:1.2rem">
      <button class="btn-ghost" id="tab-incoming">Incoming (as cook)</button>
      <button class="btn-ghost" id="tab-outgoing">Sent by me</button>
    </div>
    <div id="requests-list"><div class="spinner"></div></div>
  `;

  document.getElementById('tab-incoming').addEventListener('click', () => { requestsTab = 'incoming'; renderMyRequests(); });
  document.getElementById('tab-outgoing').addEventListener('click', () => { requestsTab = 'outgoing'; renderMyRequests(); });
  document.getElementById(requestsTab === 'incoming' ? 'tab-incoming' : 'tab-outgoing').classList.add('active');
  document.getElementById(requestsTab === 'incoming' ? 'tab-incoming' : 'tab-outgoing').style.cssText = 'background:var(--color-primary);color:#fff;border-color:var(--color-primary)';

  try {
    const requests = await api.listRequests(requestsTab === 'incoming' ? 'incoming' : 'mine');
    requestsTab === 'incoming' ? renderIncomingRequests(requests) : renderOutgoingRequests(requests);
  } catch (err) {
    document.getElementById('requests-list').innerHTML = `<div class="error-msg">${escapeHtml(err.message)}</div>`;
  }
}

function statusTagHtml(status) {
  const map = {
    pending: ['#FBF3DF', '#8A6D1D'], approved: ['#E4EEDE', '#2F5233'],
    rejected: ['#EFEFEF', '#5C6B5F'], picked_up: ['#E1EBF5', '#2E5A8C'], no_show: ['#FBEAE6', '#C0533E'],
  };
  const [bg, fg] = map[status] || ['#EFEFEF', '#5C6B5F'];
  return `<span class="tag" style="background:${bg};color:${fg}">${status.replace('_', ' ')}</span>`;
}

function renderIncomingRequests(requests) {
  const list = document.getElementById('requests-list');
  if (requests.length === 0) {
    list.innerHTML = `<div class="empty-state"><div class="display">No requests yet</div><p>Once someone requests a portion from your listings, it'll show up here.</p></div>`;
    return;
  }
  list.innerHTML = requests.map((r) => `
    <div class="listing-card" style="flex-direction:row;align-items:center;justify-content:space-between;padding:1rem 1.2rem;margin-bottom:0.8rem">
      <div>
        <div class="listing-title" style="font-size:1rem">${escapeHtml(r.listing_title)}</div>
        <div class="listing-meta" style="flex-direction:row;gap:0.8rem;margin-top:0.3rem">
          <span>🙋 ${escapeHtml(r.consumer_name)}</span>
          <span>📍 ${escapeHtml(r.pickup_location)}</span>
        </div>
      </div>
      <div class="row">
        ${statusTagHtml(r.status)}
        ${r.status === 'pending' ? `
          <button class="btn-primary" data-act="approve" data-id="${r.id}">Approve</button>
          <button class="btn-danger" data-act="reject" data-id="${r.id}">Reject</button>
        ` : ''}
        ${r.status === 'approved' ? `
          <button class="btn-primary" data-act="picked_up" data-id="${r.id}">Mark picked up</button>
          <button class="btn-danger" data-act="no_show" data-id="${r.id}">No-show</button>
        ` : ''}
      </div>
    </div>
  `).join('');

  list.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api.updateRequest(btn.dataset.id, btn.dataset.act);
        await refreshUser();
        renderMyRequests();
      } catch (err) {
        toast(err.message, true);
      }
    });
  });
}

function renderOutgoingRequests(requests) {
  const list = document.getElementById('requests-list');
  if (requests.length === 0) {
    list.innerHTML = `<div class="empty-state"><div class="display">No requests sent</div><p>Browse the feed and request a portion to see it here.</p></div>`;
    return;
  }
  list.innerHTML = requests.map((r) => `
    <div class="listing-card" style="flex-direction:row;align-items:center;justify-content:space-between;padding:1rem 1.2rem;margin-bottom:0.8rem">
      <div>
        <div class="listing-title" style="font-size:1rem">${escapeHtml(r.listing_title)}</div>
        <div class="listing-meta" style="flex-direction:row;gap:0.8rem;margin-top:0.3rem">
          <span>👩‍🍳 ${escapeHtml(r.cook_name)}</span>
          <span>📍 ${escapeHtml(r.pickup_location)}</span>
        </div>
      </div>
      <div class="row">
        ${statusTagHtml(r.status)}
        ${r.status === 'picked_up' && !r.rating_id ? `<button class="btn-accent" data-rate-id="${r.id}">Rate it</button>` : ''}
        ${r.status === 'picked_up' && r.rating_id ? `<span class="tag tag-status-active">Rated ✓</span>` : ''}
      </div>
    </div>
  `).join('');

  list.querySelectorAll('[data-rate-id]').forEach((btn) => {
    btn.addEventListener('click', () => openRatingModal(btn.dataset.rateId));
  });
}

function openRatingModal(requestId) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal" style="max-width:360px;text-align:center">
      <h3>How was it?</h3>
      <div id="star-row" style="font-size:2rem;display:flex;justify-content:center;gap:0.3rem;margin:1rem 0;cursor:pointer">
        ${[1,2,3,4,5].map((n) => `<span data-star="${n}" style="opacity:0.3">★</span>`).join('')}
      </div>
      <div class="field">
        <textarea id="rate-comment" rows="3" placeholder="Optional comment..."></textarea>
      </div>
      <div class="row" style="justify-content:center">
        <button class="btn-ghost" id="cancel-rate">Cancel</button>
        <button class="btn-primary" id="submit-rate" disabled>Submit rating</button>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  let selectedStars = 0;
  const stars = backdrop.querySelectorAll('[data-star]');
  stars.forEach((star) => {
    star.addEventListener('click', () => {
      selectedStars = parseInt(star.dataset.star, 10);
      stars.forEach((s) => { s.style.opacity = parseInt(s.dataset.star, 10) <= selectedStars ? '1' : '0.3'; });
      backdrop.querySelector('#submit-rate').disabled = false;
    });
  });

  backdrop.querySelector('#cancel-rate').addEventListener('click', () => backdrop.remove());
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });

  backdrop.querySelector('#submit-rate').addEventListener('click', async () => {
    try {
      await api.createRating({
        request_id: requestId,
        stars: selectedStars,
        comment: backdrop.querySelector('#rate-comment').value,
      });
      backdrop.remove();
      renderMyRequests();
      toast('Thanks for rating!');
    } catch (err) {
      toast(err.message, true);
    }
  });
}

async function renderAdmin() {
  const content = document.getElementById('main-content');
  content.innerHTML = `
    <div class="section-header">
      <h2>Admin dashboard</h2>
      <div class="subtitle">Platform-wide activity and rankings</div>
    </div>
    <div id="admin-stats"><div class="spinner"></div></div>
    <div id="admin-boards" style="margin-top:2rem"></div>
  `;

  try {
    const [stats, boards] = await Promise.all([api.adminStats(), api.adminLeaderboard()]);
    renderAdminStats(stats);
    renderAdminBoards(boards);
  } catch (err) {
    document.getElementById('admin-stats').innerHTML = `<div class="error-msg">${escapeHtml(err.message)}</div>`;
  }
}

function renderAdminStats(stats) {
  const cards = [
    { label: 'Portions shared (last 30 days)', value: stats.portions_last_30_days, emoji: '📅' },
    { label: 'Portions shared (all time)', value: stats.total_portions_all_time, emoji: '🍽️' },
    { label: 'Registered students', value: stats.total_students, emoji: '🎓' },
    { label: 'Active listings right now', value: stats.active_listings_now, emoji: '🔥' },
  ];
  document.getElementById('admin-stats').innerHTML = `
    <div class="listing-grid">
      ${cards.map((c) => `
        <div class="listing-card" style="padding:1.3rem">
          <div style="font-size:1.6rem">${c.emoji}</div>
          <div class="display" style="font-size:2rem;margin:0.2rem 0">${c.value}</div>
          <div class="listing-meta">${c.label}</div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderAdminBoards(boards) {
  const donorsHtml = boards.top_donors.length
    ? boards.top_donors.map((d, i) => `
        <div class="row-between" style="padding:0.6rem 0;border-bottom:1px solid var(--color-border)">
          <span>${i === 0 ? '🏆' : `#${i + 1}`} ${escapeHtml(d.name)}</span>
          <strong>${d.portions_given} portions</strong>
        </div>
      `).join('')
    : `<p class="listing-meta">No completed pickups yet.</p>`;

  const mealsHtml = boards.top_rated_meals.length
    ? boards.top_rated_meals.map((m, i) => `
        <div class="row-between" style="padding:0.6rem 0;border-bottom:1px solid var(--color-border)">
          <span>${i === 0 ? '⭐' : `#${i + 1}`} ${escapeHtml(m.title)} <span class="listing-meta">by ${escapeHtml(m.cook_name)}</span></span>
          <strong>${m.avg_rating} / 5 <span class="listing-meta">(${m.rating_count})</span></strong>
        </div>
      `).join('')
    : `<p class="listing-meta">No ratings yet.</p>`;

  document.getElementById('admin-boards').innerHTML = `
    <div class="listing-grid" style="grid-template-columns:1fr 1fr">
      <div class="listing-card" style="padding:1.3rem">
        <h3 style="font-size:1.1rem">Top donors</h3>
        ${donorsHtml}
      </div>
      <div class="listing-card" style="padding:1.3rem">
        <h3 style="font-size:1.1rem">Highest-rated meals</h3>
        ${mealsHtml}
      </div>
    </div>
  `;
}

// ============================================
// Small utilities
// ============================================
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

function toLocalInputValue(mysqlDatetime) {
  // "2026-07-12 18:30:00" -> "2026-07-12T18:30" for <input type="datetime-local">
  return mysqlDatetime.replace(' ', 'T').slice(0, 16);
}

function toast(message, isError = false) {
  const el = document.createElement('div');
  el.textContent = message;
  el.style.cssText = `
    position: fixed; bottom: 1.5rem; left: 50%; transform: translateX(-50%);
    background: ${isError ? '#C0533E' : '#2F5233'}; color: #fff;
    padding: 0.7em 1.3em; border-radius: 999px; font-size: 0.88rem;
    box-shadow: 0 6px 18px rgba(0,0,0,0.2); z-index: 100;
  `;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}