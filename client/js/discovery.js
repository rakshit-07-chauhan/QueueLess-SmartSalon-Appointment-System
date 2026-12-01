/**
 * QueueLess - Nearby Salon Discovery Client Module
 * Handles browser Geolocation, radius filtering (1-2 KM), manual fallback, and dynamic rendering.
 */

(function () {
  const state = {
    latitude: null,
    longitude: null,
    radiusKm: 2, // default: 2 KM
    isDetectingLocation: false,
    isSearchingSalons: false,
    salons: [],
    error: null,
    locationSource: null // 'gps' | 'manual' | 'preset'
  };

  // Preset Localities for quick demo & fallback
  const PRESET_LOCATIONS = [
    { name: '📍 Muradnagar (KIET University)', lat: 28.7525, lng: 77.5020 },
    { name: '📍 Raj Nagar (Ghaziabad)', lat: 28.6850, lng: 77.4450 },
    { name: '📍 Connaught Place (New Delhi)', lat: 28.6315, lng: 77.2167 },
    { name: '📍 Sector 18 (Noida)', lat: 28.5708, lng: 77.3271 }
  ];

  document.addEventListener('DOMContentLoaded', () => {
    initDiscoveryUI();
    // Automatically trigger initial location detection
    detectLocation();
  });

  function initDiscoveryUI() {
    const detectBtn = document.getElementById('detect-location-btn');
    const refreshBtn = document.getElementById('refresh-location-btn');
    const radiusAllBtn = document.getElementById('radius-all-btn');
    const radius1Btn = document.getElementById('radius-1km-btn');
    const radius2Btn = document.getElementById('radius-2km-btn');
    const presetSelect = document.getElementById('preset-location-select');
    const manualToggleBtn = document.getElementById('manual-toggle-btn');
    const manualForm = document.getElementById('manual-coords-form');

    // Populate preset locations
    if (presetSelect) {
      presetSelect.innerHTML = '<option value="">-- Or choose a sample location --</option>' +
        PRESET_LOCATIONS.map((p, idx) => `<option value="${idx}">${p.name}</option>`).join('');

      presetSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        if (val !== '') {
          const loc = PRESET_LOCATIONS[parseInt(val, 10)];
          setLocation(loc.lat, loc.lng, 'preset', loc.name);
        }
      });
    }

    if (detectBtn) {
      detectBtn.addEventListener('click', () => detectLocation());
    }

    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => detectLocation(true));
    }

    if (manualToggleBtn && manualForm) {
      manualToggleBtn.addEventListener('click', () => {
        const isHidden = manualForm.style.display === 'none';
        manualForm.style.display = isHidden ? 'flex' : 'none';
        manualToggleBtn.innerText = isHidden ? '✕ Hide Manual Coordinates' : '✏️ Enter Coordinates Manually';
      });

      manualForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const lat = parseFloat(document.getElementById('manual-lat').value);
        const lng = parseFloat(document.getElementById('manual-lng').value);
        if (!isNaN(lat) && !isNaN(lng)) {
          setLocation(lat, lng, 'manual', `Custom (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
        }
      });
    }
  }

  /**
   * Request browser geolocation
   */
  function detectLocation(isRefresh = false) {
    const statusText = document.getElementById('location-status-text');
    const detectBtn = document.getElementById('detect-location-btn');

    if (!navigator.geolocation) {
      handleLocationError('Geolocation is not supported by your browser. Please select an area manually.');
      return;
    }

    state.isDetectingLocation = true;
    updateStatus('📍 Accessing GPS coordinates...', 'var(--accent-amber)');
    if (detectBtn) detectBtn.disabled = true;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        state.isDetectingLocation = false;
        if (detectBtn) detectBtn.disabled = false;
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setLocation(lat, lng, 'gps', 'Device GPS Location');
      },
      (error) => {
        state.isDetectingLocation = false;
        if (detectBtn) detectBtn.disabled = false;
        let msg = 'Location access denied. Switched to Muradnagar (KIET) default.';
        if (error.code === error.TIMEOUT) {
          msg = 'Location request timed out. Using Muradnagar (KIET) default.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          msg = 'GPS location unavailable. Using Muradnagar (KIET) default.';
        }
        handleLocationError(msg);
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: isRefresh ? 0 : 60000
      }
    );
  }

  function setLocation(lat, lng, source, label) {
    state.latitude = lat;
    state.longitude = lng;
    state.locationSource = source;
    state.error = null;

    localStorage.setItem('queueless_user_lat', lat.toString());
    localStorage.setItem('queueless_user_lng', lng.toString());

    updateStatus(`✓ ${label} (${lat.toFixed(4)}, ${lng.toFixed(4)})`, 'var(--color-success)');
    hideErrorBanner();

    searchNearbySalons();
  }

  function setRadius(radius) {
    state.radiusKm = radius;

    const btnAll = document.getElementById('radius-all-btn');
    const btn1 = document.getElementById('radius-1km-btn');
    const btn2 = document.getElementById('radius-2km-btn');

    if (btnAll) btnAll.className = radius === 25 ? 'filter-pill active' : 'filter-pill';
    if (btn1) btn1.className = radius === 1 ? 'filter-pill active' : 'filter-pill';
    if (btn2) btn2.className = radius === 2 ? 'filter-pill active' : 'filter-pill';

    if (state.latitude && state.longitude) {
      searchNearbySalons();
    }
  }

  async function searchNearbySalons() {
    const resultsContainer = document.getElementById('nearby-salons-grid');
    const emptyStateContainer = document.getElementById('discovery-empty-state');
    const countBadge = document.getElementById('nearby-count-badge');
    const heroStatCount = document.getElementById('stat-salons-count');
    if (!resultsContainer) return;

    state.isSearchingSalons = true;
    if (emptyStateContainer) emptyStateContainer.style.display = 'none';
    if (countBadge) countBadge.innerText = 'Scanning...';

    resultsContainer.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 45px 20px;">
        <span class="spinner" style="width:28px;height:28px;border-width:2.5px;"></span>
        <p style="margin-top:12px;color:var(--text-secondary);font-size:0.9rem;">
          Querying MongoDB 2dsphere index within ${state.radiusKm} KM...
        </p>
      </div>
    `;

    try {
      const endpoint = `/salons/nearby?lat=${state.latitude}&lng=${state.longitude}&radiusKm=${state.radiusKm}`;
      const data = await window.queuelessApi.get(endpoint);

      state.isSearchingSalons = false;
      state.salons = data.salons || [];

      if (countBadge) countBadge.innerText = `${state.salons.length} Salons found`;
      if (heroStatCount) heroStatCount.innerText = `${state.salons.length}`;

      renderSalons(state.salons);
    } catch (err) {
      state.isSearchingSalons = false;
      resultsContainer.innerHTML = '';
      if (countBadge) countBadge.innerText = 'Error';
      const isDbError = err.status === 503 || (err.message && (err.message.includes('buffering timed out') || err.message.includes('MongoDB Atlas') || err.message.includes('whitelisted')));
      if (isDbError) {
        showErrorBanner(`
          <div style="font-weight:700;margin-bottom:4px;">⚠️ MongoDB Atlas Connection Blocked: Your Current IP is Not Whitelisted</div>
          <div style="font-size:0.86rem;color:var(--text-secondary);line-height:1.5;">
            MongoDB Atlas rejects connections when your internet IP changes.<br/>
            <strong>Fix in 30 seconds:</strong> Log in to <a href="https://cloud.mongodb.com" target="_blank" style="text-decoration:underline;color:var(--accent-amber);font-weight:bold;">cloud.mongodb.com</a> ➜ Click <strong>Network Access</strong> ➜ Click <strong>Add IP Address</strong> ➜ Select <strong>Allow Access from Anywhere (0.0.0.0/0)</strong> ➜ Click <strong>Confirm</strong>.
          </div>
        `);
      } else {
        showErrorBanner(`Failed to load nearby salons: ${err.message}`);
      }
    }
  }

  function renderSalons(salons) {
    const resultsContainer = document.getElementById('nearby-salons-grid');
    const emptyStateContainer = document.getElementById('discovery-empty-state');
    const emptyMessage = document.getElementById('empty-state-message');
    const emptyAction = document.getElementById('empty-state-action');

    if (!salons || salons.length === 0) {
      resultsContainer.innerHTML = '';
      if (emptyStateContainer) {
        emptyStateContainer.style.display = 'block';

        if (state.radiusKm === 1) {
          if (emptyMessage) emptyMessage.innerText = 'No registered salons found within 1 KM.';
          if (emptyAction) {
            emptyAction.innerHTML = `
              <button class="btn btn-primary" onclick="window.queuelessDiscovery.setRadius(2)">
                Expand radius to 2 KM ➜
              </button>
            `;
          }
        } else {
          if (emptyMessage) emptyMessage.innerText = `No registered salons found within ${state.radiusKm} KM.`;
          if (emptyAction) {
            emptyAction.innerHTML = `
              <p style="color:var(--text-muted);font-size:0.88rem;margin-bottom:14px;">Select a sample area with pre-seeded salons (e.g. Muradnagar KIET):</p>
              <button class="btn btn-primary" onclick="window.queuelessDiscovery.setLocation(28.7525, 77.5020, 'preset', 'Muradnagar (KIET)')">
                Load Muradnagar KIET Salons ➜
              </button>
            `;
          }
        }
      }
      return;
    }

    if (emptyStateContainer) emptyStateContainer.style.display = 'none';

    resultsContainer.innerHTML = salons.map((salon) => {
      const coverImage = (salon.images && salon.images[0]) || 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=600&q=80';
      const servicesList = salon.services && salon.services.length > 0
        ? salon.services.slice(0, 3).map(s => `<span class="tag" style="margin:2px 4px 2px 0;">${escapeHtml(s.serviceName)} (₹${s.price})</span>`).join('')
        : '<span style="color:var(--text-muted);font-size:0.8rem;">Full grooming services available</span>';

      const isSelected = window.queuelessApp && window.queuelessApp.getSelectedSalonId() === salon._id;

      return `
        <div class="card salon-card ${isSelected ? 'selected' : ''}" id="salon-card-${salon._id}">
          <div>
            <div class="card-img-wrapper">
              <img src="${coverImage}" alt="${escapeHtml(salon.salonName)}" loading="lazy" />
              <span class="card-distance-badge">
                📍 ${salon.distanceFormatted || 'Nearby'}
              </span>
            </div>

            <h3 style="font-size:1.25rem;margin-bottom:6px;color:var(--text-white);">${escapeHtml(salon.salonName)}</h3>
            <p style="color:var(--text-secondary);font-size:0.88rem;margin-bottom:8px;">
              📍 ${escapeHtml(salon.address)}, ${escapeHtml(salon.city)}
            </p>
            <p style="color:var(--text-muted);font-size:0.82rem;margin-bottom:14px;">
              🕒 Open ${salon.openingHours || '09:00'} – ${salon.closingHours || '21:00'}
            </p>

            <div style="margin-bottom:16px;">
              <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;color:var(--accent-amber);margin-bottom:6px;letter-spacing:0.04em;">Featured Services:</div>
              <div style="display:flex;flex-wrap:wrap;">
                ${servicesList}
              </div>
            </div>
          </div>

          <div style="border-top:1px solid var(--border-subtle);padding-top:14px;margin-top:auto;display:flex;gap:10px;">
            <button type="button" class="btn btn-primary" style="flex:1;" onclick="window.queuelessApp.selectSalon('${salon._id}', '${escapeJs(salon.salonName)}', '${escapeJs(salon.address || '')}', '${escapeJs(salon.city || '')}')">
              Select Salon ➜
            </button>
            <a href="salon.html?id=${salon._id}${state.latitude && state.longitude ? `&lat=${state.latitude}&lng=${state.longitude}` : ''}" class="btn btn-ghost btn-sm" title="View Full Profile">
              Details ↗
            </a>
          </div>
        </div>
      `;
    }).join('');
  }

  function handleLocationError(msg) {
    state.error = msg;
    updateStatus('⚠️ ' + msg, 'var(--accent-amber)');
    showErrorBanner(msg);

    // Auto fallback to Muradnagar KIET
    const defaultPreset = PRESET_LOCATIONS[0];
    setTimeout(() => {
      setLocation(defaultPreset.lat, defaultPreset.lng, 'preset', `${defaultPreset.name} (Demo GPS)`);
    }, 1200);
  }

  function updateStatus(text, color) {
    const statusText = document.getElementById('location-status-text');
    if (statusText) {
      statusText.innerText = text;
      statusText.style.color = color;
    }
  }

  function showErrorBanner(msg) {
    const banner = document.getElementById('discovery-error-banner');
    if (banner) {
      banner.innerHTML = msg;
      banner.style.display = 'block';
    }
  }

  function hideErrorBanner() {
    const banner = document.getElementById('discovery-error-banner');
    if (banner) {
      banner.style.display = 'none';
    }
  }

  function escapeHtml(text) {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function escapeJs(text) {
    if (!text) return '';
    return text.replace(/'/g, "\\'").replace(/"/g, '&quot;');
  }

  // Expose global methods
  window.queuelessDiscovery = {
    detectLocation,
    setRadius,
    setLocation,
    getSalons: () => state.salons
  };
})();
