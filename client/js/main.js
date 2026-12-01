/**
 * QueueLess - Main Application Logic & 4-Step Booking Engine
 * Engineered with ChaiCode design system & reactive state transitions:
 * Step 1: Nearby Salons ➜ Step 2: Choose Service ➜ Step 3: Select Stylist ➜ Step 4: Reserve Slot & Queue Token
 */

(function () {
  function getLocalDateString(d = new Date()) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Global State for Customer Booking Journey
  const state = {
    currentStep: 1,
    selectedSalon: null,    // { id, name, address, city }
    selectedService: null,  // { id, name, price, duration, category }
    selectedStylist: null,  // { id, name, role }
    selectedDate: getLocalDateString(),
    selectedTime: null,
    servicesList: [],
    activeCategory: 'all',
    searchQuery: '',
    stylistsList: []
  };

  document.addEventListener('DOMContentLoaded', async () => {
    console.log('[QueueLess] Main app initialized.');

    // 1. Setup greeting and day dots
    initChaiCodeHeader();

    // 2. Setup backend health status indicator in navbar
    setupBackendStatusIndicator();
    await testBackendConnection();

    // 3. Setup auth UI in navbar
    await initAuthUI();

    // 4. Pre-fill customer info if logged in
    prefillCustomerInfo();

    // 5. Initialize Step 4 date input
    initDateControls();

    // 6. Setup booking form submission handler
    initBookingFormHandler();

    // 7. Setup appointment lookup handler
    initAppointmentLookupHandler();

    // 8. Connect to real-time socket events for live sync
    initSocketConnection();
  });

  /**
   * Initializes ChaiCode header elements: Dynamic Greeting & Day Dots
   */
  function initChaiCodeHeader() {
    // Dynamic greeting based on hour of day
    const greetingEl = document.getElementById('hero-greeting-heading');
    if (greetingEl) {
      const hour = new Date().getHours();
      let greeting = 'Good afternoon';
      if (hour < 12) greeting = 'Good morning';
      else if (hour >= 17) greeting = 'Good evening';

      const cachedUser = window.queuelessApi.getCachedUser();
      const userName = cachedUser && cachedUser.name ? cachedUser.name : 'Guest';
      greetingEl.innerText = `${greeting}, ${userName}`;
    }

    // Highlight today's dot in the "This week" card
    const todayDay = new Date().getDay(); // 0 is Sun, 1 is Mon...
    const dayDot = document.getElementById(`day-dot-${todayDay}`);
    if (dayDot) {
      dayDot.classList.add('active');
    }
  }

  /**
   * Creates and monitors discrete backend API connection status pill
   */
  function setupBackendStatusIndicator() {
    const pill = document.getElementById('backend-status-pill');
    if (!pill) return;

    pill.innerHTML = `
      <span class="spinner" style="width:8px;height:8px;border-width:1.5px;"></span>
      <span>API Connecting...</span>
    `;
  }

  async function testBackendConnection() {
    const pill = document.getElementById('backend-status-pill');
    try {
      const health = await window.queuelessApi.get('/health');
      const isDbConnected = health.database && health.database.connected;
      if (pill) {
        pill.innerHTML = `
          <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background-color:#10B981;box-shadow:0 0 6px #10B981;"></span>
          <span style="color:#E2ECF8;font-weight:600;">API Online ${isDbConnected ? '(DB Live)' : '(DB Offline)'}</span>
        `;
        pill.title = `Uptime: ${health.uptime} | MongoDB: ${health.database.status}`;
      }
    } catch (err) {
      if (pill) {
        pill.innerHTML = `
          <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background-color:#EF4444;box-shadow:0 0 6px #EF4444;"></span>
          <span style="color:#FCA5A5;font-weight:600;">API Offline</span>
        `;
        pill.title = 'Backend server on port 5000 not reachable';
      }
    }
  }

  /**
   * Initializes Auth widget in Navbar (Links to Salon Partner Login)
   */
  async function initAuthUI() {
    const widget = document.getElementById('nav-auth-widget');
    if (!widget) return;

    const token = window.queuelessApi.getToken();
    if (!token) {
      widget.innerHTML = `
        <a href="auth.html" class="btn btn-primary btn-sm" title="Salon Owners & Staff Login">
          🏢 Salon Partner Portal ↗
        </a>
      `;
      return;
    }

    try {
      const data = await window.queuelessApi.getMe();
      const user = data.user;
      const isDashboardRole = ['shopkeeper', 'staff', 'admin'].includes(user.role);

      widget.innerHTML = `
        <div style="display:inline-flex;align-items:center;gap:10px;">
          <span style="font-size:0.85rem;color:#E2ECF8;font-weight:600;">
            👤 ${escapeHtml(user.name)}
            <span class="tag" style="background:rgba(255,176,32,0.2);color:var(--accent-amber);border:1px solid rgba(255,176,32,0.4);margin-left:4px;font-size:0.75rem;padding:2px 6px;border-radius:4px;">
              ${user.role}
            </span>
          </span>
          ${isDashboardRole ? `<a href="admin.html" class="btn btn-primary btn-sm">Dashboard ↗</a>` : ''}
          <button id="nav-logout-btn" class="btn btn-ghost btn-sm" style="font-size:0.75rem;padding:4px 10px;">Logout</button>
        </div>
      `;

      document.getElementById('nav-logout-btn')?.addEventListener('click', async () => {
        await window.queuelessApi.logout();
        window.location.reload();
      });
    } catch (err) {
      window.queuelessApi.clearSession();
      widget.innerHTML = `<a href="auth.html" class="btn btn-primary btn-sm">🏢 Salon Partner Portal ↗</a>`;
    }
  }

  function prefillCustomerInfo() {
    // Purge any stored customer details from localStorage so each new booking starts fresh
    localStorage.removeItem('queueless_customer_name');
    localStorage.removeItem('queueless_customer_phone');

    const nameInput = document.getElementById('cust-full-name');
    const phoneInput = document.getElementById('cust-phone-number');
    const notesInput = document.getElementById('cust-booking-notes');
    const lookupInput = document.getElementById('lookup-phone-input');

    if (nameInput) {
      nameInput.value = '';
      nameInput.setAttribute('autocomplete', 'off');
    }
    if (phoneInput) {
      phoneInput.value = '';
      phoneInput.setAttribute('autocomplete', 'off');
    }
    if (notesInput) {
      notesInput.value = '';
    }
    if (lookupInput) {
      lookupInput.value = '';
      lookupInput.setAttribute('autocomplete', 'off');
    }
  }

  function initDateControls() {
    const dateInput = document.getElementById('booking-date-input');
    if (dateInput) {
      dateInput.min = state.selectedDate;
      dateInput.value = state.selectedDate;
    }
  }

  // =========================================================================
  // STEP 1 ➜ STEP 2: SALON SELECTION
  // =========================================================================
  async function selectSalon(salonId, salonName, address, city) {
    state.selectedSalon = { id: salonId, name: salonName, address, city };

    // Reset downstream selections if switching salons
    state.selectedService = null;
    state.selectedStylist = null;
    state.selectedTime = null;

    // 1. Highlight selected card in Step 1
    document.querySelectorAll('.salon-card').forEach(c => c.classList.remove('selected'));
    const chosenCard = document.getElementById(`salon-card-${salonId}`);
    if (chosenCard) chosenCard.classList.add('selected');

    // 2. Update Stepper bar
    updateStepperUI(2);

    // 3. Update Recap Bar
    const recapSalon = document.getElementById('recap-salon-text');
    const changeSalonBtn = document.getElementById('recap-change-salon-btn');
    if (recapSalon) {
      recapSalon.className = 'recap-value';
      recapSalon.innerText = `📍 ${salonName}`;
    }
    if (changeSalonBtn) changeSalonBtn.style.display = 'inline-block';

    // Clear downstream recaps
    resetRecapService();
    resetRecapStylist();

    // 4. Update Hero Flow Card
    const heroTitle = document.getElementById('hero-flow-step-title');
    const heroDesc = document.getElementById('hero-flow-step-desc');
    const heroProgress = document.getElementById('hero-progress-fill');
    const heroBtn = document.getElementById('hero-action-btn');
    if (heroTitle) heroTitle.innerText = `Step 2: Choose Service at ${salonName}`;
    if (heroDesc) heroDesc.innerText = `Salon selected: ${salonName}. Browse the service menu below to select your treatment.`;
    if (heroProgress) heroProgress.style.width = '50%';
    if (heroBtn) {
      heroBtn.innerText = 'Select Service ➜';
      heroBtn.href = '#step-2-section';
    }

    // 5. Unlock Step 2 Section
    const lockedBox = document.getElementById('step-2-locked-box');
    const unlockedArea = document.getElementById('step-2-unlocked-area');
    const heading = document.getElementById('step-2-heading');
    const subheading = document.getElementById('step-2-subheading');
    const salonBadge = document.getElementById('selected-salon-pill-badge');

    if (lockedBox) lockedBox.style.display = 'none';
    if (unlockedArea) unlockedArea.style.display = 'block';
    if (heading) heading.innerText = `Services at ${salonName}`;
    if (subheading) subheading.innerText = `Select a service from ${salonName} to view stylists qualified for it.`;
    if (salonBadge) {
      salonBadge.innerHTML = `
        <span class="tag" style="background:rgba(245,158,11,0.15);color:var(--accent-amber);border-color:rgba(245,158,11,0.35);font-size:0.85rem;padding:6px 14px;">
          📍 ${escapeHtml(salonName)} (Selected)
        </span>
      `;
    }

    // 6. Lock downstream steps until picked
    lockStep3();
    lockStep4();

    // 7. Fetch Services from MongoDB
    await fetchSalonServices(salonId);

    // 8. Smooth scroll to Step 2
    smoothScrollTo('#step-2-section');
  }

  async function fetchSalonServices(salonId) {
    const grid = document.getElementById('salon-services-grid');
    if (!grid) return;

    grid.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 40px 20px;">
        <span class="spinner" style="width:24px;height:24px;border-width:2px;"></span>
        <p style="margin-top:12px;color:var(--text-secondary);font-size:0.88rem;">
          Loading services from MongoDB...
        </p>
      </div>
    `;

    try {
      const res = await window.queuelessApi.get(`/salons/${salonId}/services`);
      state.servicesList = res.services || [];

      // Update category counts
      updateCategoryCounts();

      // Render services
      renderServicesGrid();
    } catch (err) {
      grid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 30px; color: var(--color-error);">
          Failed to load services for this salon: ${err.message}
        </div>
      `;
    }
  }

  function updateCategoryCounts() {
    const counts = { all: state.servicesList.length, hair: 0, skin: 0, beard: 0, spa: 0, nails: 0, makeup: 0 };

    state.servicesList.forEach(s => {
      const cat = (s.category || 'hair').toLowerCase();
      if (counts[cat] !== undefined) counts[cat]++;
      else if (cat.includes('beard') || cat.includes('shave')) counts.beard++;
      else if (cat.includes('facial') || cat.includes('skin')) counts.skin++;
      else if (cat.includes('massage') || cat.includes('spa')) counts.spa++;
      else counts.hair++;
    });

    Object.keys(counts).forEach(k => {
      const el = document.getElementById(`cat-count-${k}`);
      if (el) el.innerText = counts[k];
    });
  }

  function filterServicesCategory(cat) {
    state.activeCategory = cat;

    // Update active pill
    document.querySelectorAll('#service-category-pills .filter-pill').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-cat') === cat);
    });

    renderServicesGrid();
  }

  function handleServiceSearch(query) {
    state.searchQuery = (query || '').toLowerCase().trim();
    renderServicesGrid();
  }

  function renderServicesGrid() {
    const grid = document.getElementById('salon-services-grid');
    if (!grid) return;

    let filtered = state.servicesList;

    // Category filter
    if (state.activeCategory !== 'all') {
      filtered = filtered.filter(s => {
        const cat = (s.category || 'hair').toLowerCase();
        if (state.activeCategory === 'hair') return cat.includes('hair');
        if (state.activeCategory === 'beard') return cat.includes('beard') || cat.includes('shave');
        if (state.activeCategory === 'skin') return cat.includes('skin') || cat.includes('facial');
        if (state.activeCategory === 'spa') return cat.includes('spa') || cat.includes('massage');
        if (state.activeCategory === 'nails') return cat.includes('nail') || cat.includes('pedi') || cat.includes('mani');
        if (state.activeCategory === 'makeup') return cat.includes('makeup') || cat.includes('bridal');
        return cat === state.activeCategory;
      });
    }

    // Keyword filter
    if (state.searchQuery) {
      filtered = filtered.filter(s =>
        s.serviceName.toLowerCase().includes(state.searchQuery) ||
        (s.description && s.description.toLowerCase().includes(state.searchQuery))
      );
    }

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 45px 20px; background: var(--bg-surface); border: 1px dashed var(--border-card); border-radius: var(--radius-lg);">
          <div style="font-size:2rem;margin-bottom:8px;">✂️</div>
          <p style="color:var(--text-secondary);font-size:0.92rem;">No services match your active filter.</p>
          <button class="btn btn-ghost btn-sm" style="margin-top:10px;" onclick="window.queuelessApp.filterServicesCategory('all')">
            Show All Services
          </button>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered.map(service => {
      const isSelected = state.selectedService && state.selectedService.id === service._id;
      const catLabel = (service.category || 'Service').toUpperCase();

      return `
        <div class="card service-card ${isSelected ? 'selected' : ''}" id="service-card-${service._id}">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <span class="tag">${escapeHtml(catLabel)}</span>
              <span style="font-size:0.8rem;color:var(--text-muted);font-weight:600;">⏱️ ${service.durationMinutes} min</span>
            </div>

            <h3 style="font-size:1.15rem;margin-bottom:6px;color:var(--text-white);">${escapeHtml(service.serviceName)}</h3>
            <p style="color:var(--text-secondary);font-size:0.86rem;margin-bottom:14px;min-height:38px;">
              ${escapeHtml(service.description || 'Professional grooming service by certified salon stylists.')}
            </p>
          </div>

          <div style="border-top:1px solid var(--border-subtle);padding-top:14px;margin-top:auto;display:flex;align-items:center;justify-content:space-between;">
            <div>
              <span style="font-size:0.75rem;color:var(--text-muted);text-transform:uppercase;display:block;">Price</span>
              <span class="service-price-tag">₹${service.price}</span>
            </div>
            <button type="button" class="btn btn-primary btn-sm" onclick="window.queuelessApp.selectService('${service._id}', '${escapeJs(service.serviceName)}', ${service.price}, ${service.durationMinutes}, '${escapeJs(service.category || 'hair')}')">
              Select Service ➜
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  // =========================================================================
  // STEP 2 ➜ STEP 3: SERVICE SELECTION & QUALIFIED STYLISTS
  // =========================================================================
  async function selectService(serviceId, serviceName, price, duration, category) {
    if (!state.selectedSalon) {
      alert('Please select a salon first in Step 1.');
      navigateToStep(1);
      return;
    }

    state.selectedService = { id: serviceId, name: serviceName, price, duration, category };

    // Reset downstream stylist & slot
    state.selectedStylist = null;
    state.selectedTime = null;

    // 1. Highlight service card
    document.querySelectorAll('.service-card').forEach(c => c.classList.remove('selected'));
    const chosenCard = document.getElementById(`service-card-${serviceId}`);
    if (chosenCard) chosenCard.classList.add('selected');

    // 2. Update Stepper bar
    updateStepperUI(3);

    // 3. Update Recap Bar
    const recapService = document.getElementById('recap-service-text');
    const changeServiceBtn = document.getElementById('recap-change-service-btn');
    if (recapService) {
      recapService.className = 'recap-value';
      recapService.innerText = `✂️ ${serviceName} (₹${price})`;
    }
    if (changeServiceBtn) changeServiceBtn.style.display = 'inline-block';

    resetRecapStylist();

    // 4. Update Hero Flow Card
    const heroTitle = document.getElementById('hero-flow-step-title');
    const heroDesc = document.getElementById('hero-flow-step-desc');
    const heroProgress = document.getElementById('hero-progress-fill');
    const heroBtn = document.getElementById('hero-action-btn');
    if (heroTitle) heroTitle.innerText = `Step 3: Select Stylist for ${serviceName}`;
    if (heroDesc) heroDesc.innerText = `Selected ${serviceName} (₹${price}, ${duration} min). Choose a certified specialist or select auto-assign.`;
    if (heroProgress) heroProgress.style.width = '75%';
    if (heroBtn) {
      heroBtn.innerText = 'Select Stylist ➜';
      heroBtn.href = '#step-3-section';
    }

    // 5. Unlock Step 3 Section
    const lockedBox = document.getElementById('step-3-locked-box');
    const unlockedArea = document.getElementById('step-3-unlocked-area');
    const heading = document.getElementById('step-3-heading');
    const subheading = document.getElementById('step-3-subheading');
    const serviceBadge = document.getElementById('selected-service-pill-badge');

    if (lockedBox) lockedBox.style.display = 'none';
    if (unlockedArea) unlockedArea.style.display = 'block';
    if (heading) heading.innerText = `Specialists for ${serviceName}`;
    if (subheading) subheading.innerText = `Showing specialists qualified for ${serviceName} at ${state.selectedSalon.name}.`;
    if (serviceBadge) {
      serviceBadge.innerHTML = `
        <span class="tag" style="background:rgba(245,158,11,0.15);color:var(--accent-amber);border-color:rgba(245,158,11,0.35);font-size:0.85rem;padding:6px 14px;">
          ✂️ ${escapeHtml(serviceName)} (Selected)
        </span>
      `;
    }

    // 6. Lock Step 4 until stylist selected
    lockStep4();

    // 7. Fetch Stylists Qualified for this specific service from backend!
    await fetchServiceStylists(state.selectedSalon.id, serviceId);

    // 8. Smooth scroll to Step 3
    smoothScrollTo('#step-3-section');
  }

  async function fetchServiceStylists(salonId, serviceId) {
    const grid = document.getElementById('service-stylists-grid');
    if (!grid) return;

    grid.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 40px 20px;">
        <span class="spinner" style="width:24px;height:24px;border-width:2px;"></span>
        <p style="margin-top:12px;color:var(--text-secondary);font-size:0.88rem;">
          Querying certified stylists qualified for this service...
        </p>
      </div>
    `;

    try {
      const res = await window.queuelessApi.get(`/salons/${salonId}/services/${serviceId}/staff`);
      state.stylistsList = res.staff || [];

      renderStylistsGrid(state.stylistsList);
    } catch (err) {
      grid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 30px; color: var(--color-error);">
          Failed to load stylists for this service: ${err.message}
        </div>
      `;
    }
  }

  function renderStylistsGrid(stylists) {
    const grid = document.getElementById('service-stylists-grid');
    if (!grid) return;

    // Card 1: Any Available Specialist (Auto-Assign / Fastest Queue)
    const anySpecialistCard = `
      <div class="card stylist-card" style="border: 1px dashed var(--accent-amber);background: rgba(245,158,11,0.03);">
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <div class="stylist-avatar-wrap" style="background:linear-gradient(135deg, #f59e0b 0%, #ea580c 100%);color:#0c0c10;">
              ⚡
            </div>
            <span class="tag" style="background:rgba(16,185,129,0.15);color:var(--color-success);border-color:rgba(16,185,129,0.3);">
              Fastest Queue
            </span>
          </div>

          <h3 style="font-size:1.2rem;margin-bottom:6px;color:var(--text-white);">Any Available Specialist</h3>
          <p style="color:var(--text-secondary);font-size:0.86rem;margin-bottom:14px;">
            Auto-assigns the first available certified stylist on floor. Recommended for minimal wait time.
          </p>

          <div style="font-size:0.8rem;color:var(--accent-amber);margin-bottom:16px;">
            ✓ Lowest wait time in digital queue
          </div>
        </div>

        <div style="border-top:1px solid var(--border-subtle);padding-top:14px;margin-top:auto;">
          <button type="button" class="btn btn-primary" style="width:100%;" onclick="window.queuelessApp.selectStylist('any', 'Any Available Specialist', 'Auto-Assign')">
            Select Any Specialist ➜
          </button>
        </div>
      </div>
    `;

    // Individual Stylist Cards
    const stylistCards = stylists.map(st => {
      const isSelected = state.selectedStylist && state.selectedStylist.id === st._id;
      const initials = (st.name || 'ST').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
      const offDays = st.weeklyHolidays && st.weeklyHolidays.length > 0
        ? `Off: ${st.weeklyHolidays.join(', ')}`
        : 'Available all week';

      return `
        <div class="card stylist-card ${isSelected ? 'selected' : ''}" id="stylist-card-${st._id}">
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
              <div class="stylist-avatar-wrap">
                ${initials}
              </div>
              <span class="tag" style="background:rgba(245,158,11,0.12);color:var(--accent-amber);border-color:rgba(245,158,11,0.3);">
                Qualified Expert
              </span>
            </div>

            <h3 style="font-size:1.15rem;margin-bottom:4px;color:var(--text-white);">${escapeHtml(st.name)}</h3>
            <p style="color:var(--accent-amber);font-size:0.86rem;font-weight:600;margin-bottom:8px;">
              ${escapeHtml(st.roleTitle || 'Senior Stylist')}
            </p>

            <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:6px;">
              🕒 Schedule: ${st.workingSchedule?.start || '10:00'} – ${st.workingSchedule?.end || '19:00'}
            </div>
            <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:14px;">
              🗓️ ${offDays}
            </div>

            <div style="font-size:0.78rem;color:var(--color-success);font-weight:600;margin-bottom:14px;">
              ✓ Certified for ${escapeHtml(state.selectedService?.name || 'Selected Service')}
            </div>
          </div>

          <div style="border-top:1px solid var(--border-subtle);padding-top:14px;margin-top:auto;">
            <button type="button" class="btn btn-primary" style="width:100%;" onclick="window.queuelessApp.selectStylist('${st._id}', '${escapeJs(st.name)}', '${escapeJs(st.roleTitle || 'Stylist')}')">
              Select Stylist ➜
            </button>
          </div>
        </div>
      `;
    }).join('');

    grid.innerHTML = anySpecialistCard + stylistCards;
  }

  // =========================================================================
  // STEP 3 ➜ STEP 4: STYLIST SELECTION & APPOINTMENT BOOKING
  // =========================================================================
  async function selectStylist(staffId, staffName, roleTitle) {
    if (!state.selectedSalon || !state.selectedService) {
      alert('Please complete steps 1 and 2 first.');
      return;
    }

    state.selectedStylist = { id: staffId, name: staffName, role: roleTitle };
    state.selectedTime = null;

    // 1. Highlight stylist card
    document.querySelectorAll('.stylist-card').forEach(c => c.classList.remove('selected'));
    const chosenCard = document.getElementById(`stylist-card-${staffId}`);
    if (chosenCard) chosenCard.classList.add('selected');

    // 2. Update Stepper bar
    updateStepperUI(4);

    // 3. Update Recap Bar
    const recapStylist = document.getElementById('recap-stylist-text');
    const changeStylistBtn = document.getElementById('recap-change-stylist-btn');
    if (recapStylist) {
      recapStylist.className = 'recap-value';
      recapStylist.innerText = `👤 ${staffName}`;
    }
    if (changeStylistBtn) changeStylistBtn.style.display = 'inline-block';

    // 4. Update Hero Flow Card
    const heroTitle = document.getElementById('hero-flow-step-title');
    const heroDesc = document.getElementById('hero-flow-step-desc');
    const heroProgress = document.getElementById('hero-progress-fill');
    const heroBtn = document.getElementById('hero-action-btn');
    if (heroTitle) heroTitle.innerText = `Step 4: Pick Slot & Confirm Token`;
    if (heroDesc) heroDesc.innerText = `Ready to book at ${state.selectedSalon.name} for ${state.selectedService.name} with ${staffName}.`;
    if (heroProgress) heroProgress.style.width = '100%';
    if (heroBtn) {
      heroBtn.innerText = 'Reserve Slot ↗';
      heroBtn.href = '#step-4-section';
    }

    // 5. Unlock Step 4 Section
    const lockedBox = document.getElementById('step-4-locked-box');
    const unlockedArea = document.getElementById('step-4-unlocked-area');
    if (lockedBox) lockedBox.style.display = 'none';
    if (unlockedArea) unlockedArea.style.display = 'block';

    // 6. Populate Live Summary Box
    document.getElementById('confirm-salon-name').innerText = state.selectedSalon.name;
    document.getElementById('confirm-service-name').innerText = `${state.selectedService.name} (₹${state.selectedService.price}, ${state.selectedService.duration} min)`;
    document.getElementById('confirm-stylist-name').innerText = staffName;

    // 7. Calculate and render available slots
    await fetchSlotAvailability();

    // 8. Smooth scroll to Step 4
    smoothScrollTo('#step-4-section');
  }

  function formatTimeDisplay(timeStr) {
    if (!timeStr) return '';
    const parts = timeStr.split(':');
    if (parts.length < 2) return timeStr;
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (isNaN(h) || isNaN(m)) return timeStr;
    const period = h >= 12 ? 'PM' : 'AM';
    const displayHour = h % 12 === 0 ? 12 : h % 12;
    return `${displayHour}:${String(m).padStart(2, '0')} ${period}`;
  }

  async function fetchSlotAvailability() {
    const slotsContainer = document.getElementById('available-slots-container');
    const loadingIndicator = document.getElementById('slots-loading-indicator');
    if (!slotsContainer) return;

    if (loadingIndicator) loadingIndicator.style.display = 'block';
    slotsContainer.innerHTML = '<span style="color:var(--text-muted);font-size:0.85rem;">Calculating live slot availability...</span>';

    try {
      const staffQuery = state.selectedStylist && state.selectedStylist.id !== 'any'
        ? `&staffId=${state.selectedStylist.id}`
        : '';
      const endpoint = `/salons/${state.selectedSalon.id}/availability?serviceId=${state.selectedService.id}&date=${state.selectedDate}${staffQuery}`;
      
      const res = await window.queuelessApi.get(endpoint);
      const data = res.data || {};
      const slots = data.availableSlots || [];

      if (loadingIndicator) loadingIndicator.style.display = 'none';

      if (data.isHoliday) {
        slotsContainer.innerHTML = `
          <div style="width:100%;padding:14px;background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.25);border-radius:var(--radius-sm);color:#fca5a5;font-size:0.86rem;">
            🏖️ ${data.message || 'The salon is closed on this day (Weekly Holiday).'}. Please choose another date:
            <div style="margin-top:10px;display:flex;gap:10px;align-items:center;">
              <button type="button" class="btn btn-ghost btn-sm" onclick="window.queuelessApp.setDateQuick('tomorrow')">Try Tomorrow ➜</button>
            </div>
          </div>
        `;
        selectSlot('');
        return;
      }

      // Normalize slot list to extract 24-hr time string (e.g. "10:00")
      const slotList = slots.map(slot => {
        const timeStr = typeof slot === 'string' ? slot : (slot.time || '');
        const staffCount = slot.availableStaffCount || (slot.availableStaff ? slot.availableStaff.length : 0);
        return { timeStr, staffCount };
      }).filter(s => !!s.timeStr);

      if (slotList.length === 0) {
        slotsContainer.innerHTML = `
          <div style="width:100%;padding:14px;background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.25);border-radius:var(--radius-sm);color:#fca5a5;font-size:0.86rem;">
            ⚠️ No slots available for ${state.selectedDate} with this specialist. Please select another date or enter your preferred time below:
            <div style="margin-top:10px;display:flex;gap:10px;align-items:center;">
              <input type="time" id="fallback-time-input" style="padding:6px 10px;width:150px;background:var(--bg-input);color:var(--text-white);border:1px solid var(--border-subtle);border-radius:var(--radius-sm);" onchange="window.queuelessApp.selectSlot(this.value)" />
              <button type="button" class="btn btn-ghost btn-sm" onclick="window.queuelessApp.setDateQuick('tomorrow')">Try Tomorrow ➜</button>
            </div>
          </div>
        `;
        selectSlot('');
        return;
      }

      // If previously selected time is not in the new slot list, clear it
      const validTimes = slotList.map(s => s.timeStr);
      if (state.selectedTime && !validTimes.includes(state.selectedTime)) {
        state.selectedTime = null;
      }

      // Render clean slot chips with human-readable AM/PM formatting
      slotsContainer.innerHTML = slotList.map(item => {
        const timeStr = item.timeStr;
        const displayLabel = formatTimeDisplay(timeStr);
        const isSelected = state.selectedTime === timeStr;
        return `
          <button type="button" class="slot-chip ${isSelected ? 'selected' : ''}" data-time="${timeStr}" onclick="window.queuelessApp.selectSlot('${timeStr}', this)">
            ${displayLabel}
          </button>
        `;
      }).join('');

      // Auto-select first slot if none currently selected
      if (!state.selectedTime && slotList.length > 0) {
        const firstTime = slotList[0].timeStr;
        const firstBtn = slotsContainer.querySelector(`.slot-chip[data-time="${firstTime}"]`);
        selectSlot(firstTime, firstBtn);
      } else if (state.selectedTime) {
        const activeBtn = slotsContainer.querySelector(`.slot-chip[data-time="${state.selectedTime}"]`);
        if (activeBtn) activeBtn.classList.add('selected');
      }

    } catch (err) {
      if (loadingIndicator) loadingIndicator.style.display = 'none';
      slotsContainer.innerHTML = `
        <div style="width:100%;padding:12px;color:var(--text-secondary);font-size:0.85rem;">
          Defaulting to standard salon hours:
          <div style="margin-top:8px;">
            <input type="time" id="fallback-time-input" value="11:00" style="padding:6px 12px;width:160px;background:var(--bg-input);color:var(--text-white);border:1px solid var(--border-subtle);border-radius:var(--radius-sm);" onchange="window.queuelessApp.selectSlot(this.value)" />
          </div>
        </div>
      `;
      selectSlot('11:00');
    }
  }

  function selectSlot(timeStr, btnEl) {
    if (typeof timeStr === 'object' && timeStr !== null) {
      timeStr = timeStr.time || '';
    }
    state.selectedTime = timeStr || '';
    const timeHidden = document.getElementById('selected-slot-time');
    if (timeHidden) timeHidden.value = state.selectedTime;

    // Highlight chip
    document.querySelectorAll('.slot-chip').forEach(c => c.classList.remove('selected'));
    if (btnEl) {
      btnEl.classList.add('selected');
    } else if (state.selectedTime) {
      const match = document.querySelector(`.slot-chip[data-time="${state.selectedTime}"]`);
      if (match) match.classList.add('selected');
    }
  }

  function handleDateChange(newDate) {
    if (!newDate) return;
    state.selectedDate = newDate;
    state.selectedTime = null;
    fetchSlotAvailability();
  }

  function setDateQuick(target) {
    const d = new Date();
    if (target === 'tomorrow') {
      d.setDate(d.getDate() + 1);
    }
    const dateStr = getLocalDateString(d);
    const dateInput = document.getElementById('booking-date-input');
    if (dateInput) dateInput.value = dateStr;
    state.selectedDate = dateStr;
    state.selectedTime = null;
    fetchSlotAvailability();
  }

  // =========================================================================
  // SUBMIT APPOINTMENT RESERVATION & QUEUE CHECK-IN (NO LOGIN REQUIRED)
  // =========================================================================
  function initBookingFormHandler() {
    const form = document.getElementById('journey-booking-form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertBox = document.getElementById('booking-alert-box');
      const submitBtn = document.getElementById('confirm-booking-btn');

      if (alertBox) alertBox.style.display = 'none';

      // 1. Validate prerequisites
      if (!state.selectedSalon || !state.selectedService) {
        alert('Please complete steps 1 and 2 before confirming.');
        return;
      }

      const slotTime = state.selectedTime || document.getElementById('selected-slot-time')?.value;
      if (!slotTime) {
        if (alertBox) {
          alertBox.className = 'alert alert-error';
          alertBox.style.display = 'block';
          alertBox.innerText = 'Please select a preferred time slot from the chips above.';
        }
        return;
      }

      const name = document.getElementById('cust-full-name').value.trim();
      const phone = document.getElementById('cust-phone-number').value.trim();
      const notes = document.getElementById('cust-booking-notes').value.trim();

      const cleanPhone = phone.replace(/\D/g, '').slice(-10);
      if (cleanPhone.length !== 10) {
        if (alertBox) {
          alertBox.className = 'alert alert-error';
          alertBox.style.display = 'block';
          alertBox.innerText = 'Please enter a valid 10-digit mobile number to receive your digital queue token.';
        }
        return;
      }

      // Do NOT persist customer info in localStorage - fresh input for every booking
      localStorage.removeItem('queueless_customer_name');
      localStorage.removeItem('queueless_customer_phone');

      submitBtn.disabled = true;
      submitBtn.innerText = 'Reserving Slot & Issuing Token...';

      try {
        const payload = {
          salonId: state.selectedSalon.id,
          serviceId: state.selectedService.id,
          staffId: state.selectedStylist && state.selectedStylist.id !== 'any' ? state.selectedStylist.id : undefined,
          appointmentDate: state.selectedDate,
          time: slotTime,
          name,
          phone: cleanPhone,
          notes
        };

        const res = await window.queuelessApi.post('/appointments', payload);
        const appt = res.data;

        // Auto check-in to real-time queue
        try {
          await window.queuelessApi.post(`/queue/check-in/${appt._id}`);
        } catch (checkinErr) {
          console.log('Check-in status note:', checkinErr.message);
        }

        // Hide form & show confirmed success card
        form.style.display = 'none';
        const successCard = document.getElementById('booking-success-card');
        const tokenNumberEl = document.getElementById('success-token-number');
        const tokenTimeEl = document.getElementById('success-token-time');
        const liveQueueBtn = document.getElementById('success-live-queue-btn');

        if (tokenNumberEl) tokenNumberEl.innerText = `#${appt.tokenNumber || 'Q-101'}`;
        if (tokenTimeEl) tokenTimeEl.innerText = `${state.selectedDate} at ${slotTime} • ${state.selectedService.name}`;
        if (liveQueueBtn) liveQueueBtn.href = `salon.html?id=${state.selectedSalon.id}`;

        // Populate SMS confirmation preview, WhatsApp share and Native SMS App buttons
        const smsRecipientEl = document.getElementById('sms-recipient-phone');
        const smsMessageEl = document.getElementById('sms-message-text');
        const smsWhatsAppBtn = document.getElementById('sms-whatsapp-btn');
        const smsNativeBtn = document.getElementById('sms-native-btn');
        const smsStatusTag = document.getElementById('sms-delivery-status-tag');

        const smsText = (res.smsConfirmation && res.smsConfirmation.message)
          ? res.smsConfirmation.message
          : `QueueLess: Hi ${name}, your appointment at ${state.selectedSalon.name} for "${state.selectedService.name}" on ${state.selectedDate} at ${slotTime} is CONFIRMED! Your Queue Token is #${appt.tokenNumber || 'Q-101'}. Specialist: ${state.selectedStylist?.name || 'Assigned Specialist'}. Track live: ${window.location.origin}/salon.html?id=${state.selectedSalon.id}`;

        if (smsRecipientEl) smsRecipientEl.innerText = `+91 ${cleanPhone}`;
        if (smsMessageEl) smsMessageEl.innerText = smsText;
        if (smsWhatsAppBtn) {
          smsWhatsAppBtn.href = `https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${encodeURIComponent(smsText)}`;
        }
        if (smsNativeBtn) {
          // Standard RFC 5724 mobile SMS URI
          smsNativeBtn.href = `sms:+91${cleanPhone}?body=${encodeURIComponent(smsText)}`;
        }
        if (smsStatusTag) {
          if (res.smsConfirmation?.gateway === 'fast2sms') {
            smsStatusTag.innerText = 'Fast2SMS Sent';
            smsStatusTag.style.background = 'rgba(16,185,129,0.2)';
            smsStatusTag.style.color = '#34d399';
          } else if (res.smsConfirmation?.gateway === 'twilio') {
            smsStatusTag.innerText = 'Twilio Sent';
            smsStatusTag.style.background = 'rgba(16,185,129,0.2)';
            smsStatusTag.style.color = '#34d399';
          } else {
            smsStatusTag.innerText = 'Direct Dispatch Ready';
          }
        }
        window.__lastSmsText = smsText;

        if (successCard) {
          successCard.style.display = 'block';
          smoothScrollTo('#booking-success-card');
        }

        // Update Hero Flow Card with token
        const heroTitle = document.getElementById('hero-flow-step-title');
        const heroDesc = document.getElementById('hero-flow-step-desc');
        const heroBtn = document.getElementById('hero-action-btn');
        if (heroTitle) heroTitle.innerText = `Token #${appt.tokenNumber} Active!`;
        if (heroDesc) heroDesc.innerText = `Appointment confirmed at ${state.selectedSalon.name} for ${state.selectedService.name}.`;
        if (heroBtn) {
          heroBtn.innerText = '⚡ View Live Queue ↗';
          heroBtn.href = `salon.html?id=${state.selectedSalon.id}`;
        }

      } catch (err) {
        if (alertBox) {
          alertBox.className = 'alert alert-error';
          alertBox.style.display = 'block';
          alertBox.innerText = err.message || 'Failed to complete appointment reservation.';
        }
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerText = 'Confirm Appointment Reservation ↗';
      }
    });
  }

  function resetBookingFlow() {
    state.selectedService = null;
    state.selectedStylist = null;
    state.selectedTime = null;

    const form = document.getElementById('journey-booking-form');
    const successCard = document.getElementById('booking-success-card');
    const alertBox = document.getElementById('booking-alert-box');

    // Fresh inputs for new booking
    if (form) {
      form.reset();
      form.style.display = 'block';
    }

    const nameInput = document.getElementById('cust-full-name');
    const phoneInput = document.getElementById('cust-phone-number');
    const notesInput = document.getElementById('cust-booking-notes');
    const slotInput = document.getElementById('selected-slot-time');
    const lookupInput = document.getElementById('lookup-phone-input');

    if (nameInput) nameInput.value = '';
    if (phoneInput) phoneInput.value = '';
    if (notesInput) notesInput.value = '';
    if (slotInput) slotInput.value = '';
    if (lookupInput) lookupInput.value = '';
    if (alertBox) alertBox.style.display = 'none';
    if (successCard) successCard.style.display = 'none';

    // Remove any persisted values so new booking starts completely fresh
    localStorage.removeItem('queueless_customer_name');
    localStorage.removeItem('queueless_customer_phone');

    // Reset slot chip highlights
    document.querySelectorAll('.slot-chip').forEach(c => c.classList.remove('selected'));

    navigateToStep(1);
  }

  // =========================================================================
  // APPOINTMENT LOOKUP HANDLER (PUBLIC BY MOBILE NUMBER)
  // =========================================================================
  function initAppointmentLookupHandler() {
    const form = document.getElementById('lookup-appointment-form');
    const resultsContainer = document.getElementById('lookup-results');
    if (!form || !resultsContainer) return;

    // Ensure lookup input is clean and fresh (no auto-fill)
    const phoneInput = document.getElementById('lookup-phone-input');
    if (phoneInput) {
      phoneInput.value = '';
      phoneInput.setAttribute('autocomplete', 'off');
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const phone = document.getElementById('lookup-phone-input')?.value.trim();
      if (!phone) return;

      const cleanPhone = phone.replace(/\D/g, '').slice(-10);
      if (cleanPhone.length !== 10) {
        resultsContainer.innerHTML = '<div style="color:var(--color-error);text-align:center;padding:12px;">Please enter a valid 10-digit mobile number.</div>';
        return;
      }

      resultsContainer.innerHTML = `
        <div style="text-align:center;padding:25px;color:var(--accent-amber);">
          <span class="spinner" style="width:20px;height:20px;border-width:2px;"></span> Searching active appointments for ${cleanPhone}...
        </div>
      `;

      try {
        const res = await window.queuelessApi.get(`/appointments/lookup?phone=${encodeURIComponent(cleanPhone)}`);
        const { all = [] } = res.data || {};

        if (all.length === 0) {
          resultsContainer.innerHTML = `
            <div style="background:var(--bg-surface);border:1px solid var(--border-card);padding:25px;border-radius:var(--radius-lg);text-align:center;">
              <p style="color:var(--text-white);font-weight:700;font-size:1.1rem;margin-bottom:6px;">No Appointments Found</p>
              <p style="font-size:0.88rem;color:var(--text-secondary);margin-bottom:14px;">No appointments found under phone number ${cleanPhone}.</p>
              <a href="#step-1-section" class="btn btn-primary btn-sm">Book an Appointment Now ➜</a>
            </div>
          `;
          return;
        }

        resultsContainer.innerHTML = `
          <div style="background:var(--bg-surface);border:1px solid var(--border-card);padding:22px;border-radius:var(--radius-lg);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
              <h3 style="color:var(--text-white);font-size:1.15rem;margin:0;">Bookings for ${cleanPhone}</h3>
              <span class="tag" style="background:rgba(245,158,11,0.15);color:var(--accent-amber);">${all.length} Total Bookings</span>
            </div>
            ${all.map(appt => {
              const apptDateStr = appt.appointmentDate;
              const apptTimeStr = appt.time || (appt.startAt ? new Date(appt.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
              const salonName = appt.salonId?.salonName || 'Salon';
              const serviceName = appt.serviceId?.serviceName || 'Service';
              const stylistName = appt.staffId?.name || 'Assigned Specialist';
              const shareMsg = `QueueLess: Token #${appt.tokenNumber} for ${serviceName} at ${salonName} on ${apptDateStr} at ${apptTimeStr}. Specialist: ${stylistName}.`;
              return `
              <div style="border-bottom:1px solid var(--border-subtle);padding:14px 0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
                <div>
                  <strong style="color:var(--text-white);display:block;font-size:1.02rem;">${escapeHtml(serviceName)}</strong>
                  <span style="font-size:0.86rem;color:var(--text-secondary);">📍 ${escapeHtml(salonName)} • 🗓️ ${apptDateStr} at ${apptTimeStr}</span>
                  <span style="display:block;font-size:0.82rem;color:var(--accent-amber);margin-top:2px;">
                    Token: <strong>#${escapeHtml(appt.tokenNumber)}</strong> • Stylist: ${escapeHtml(stylistName)}
                  </span>
                </div>
                <div style="display:flex;align-items:center;gap:10px;">
                  <span class="tag" style="background:rgba(255,255,255,0.06);color:var(--text-white);text-transform:uppercase;">
                    ${appt.status}
                  </span>
                  <a href="https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${encodeURIComponent(shareMsg)}" target="_blank" class="btn btn-ghost btn-sm" style="color:#25D366;border-color:rgba(37,211,102,0.3);" title="Share via WhatsApp">
                    💬 WhatsApp
                  </a>
                  <a href="salon.html?id=${appt.salonId?._id || ''}" class="btn btn-primary btn-sm">
                    ⚡ Live Queue ↗
                  </a>
                </div>
              </div>
            `;}).join('')}
          </div>
        `;
      } catch (err) {
        resultsContainer.innerHTML = `
          <div style="padding:15px;color:var(--color-error);text-align:center;">
            ${err.message || 'Failed to search appointments.'}
          </div>
        `;
      }
    });
  }

  // =========================================================================
  // REAL-TIME SOCKET.IO EVENT LISTENER
  // =========================================================================
  function initSocketConnection() {
    if (typeof io === 'undefined') return;

    try {
      const socket = io();
      socket.on('connect', () => {
        console.log('[Socket.IO] Connected to real-time events.');
      });

      socket.on('queueUpdated', (data) => {
        console.log('[Socket.IO] Real-time queue event:', data);
      });
    } catch (e) {
      console.warn('[Socket.IO] Failed to connect:', e);
    }
  }

  // =========================================================================
  // STEPPER & RECAP HELPERS
  // =========================================================================
  function updateStepperUI(activeStep) {
    state.currentStep = activeStep;

    for (let i = 1; i <= 4; i++) {
      const item = document.getElementById(`stepper-item-${i}`);
      const badge = document.getElementById(`step-badge-${i}`);
      if (!item || !badge) continue;

      if (i < activeStep) {
        item.className = 'step-item completed';
        badge.innerText = '✓';
      } else if (i === activeStep) {
        item.className = 'step-item active';
        badge.innerText = i.toString();
      } else {
        item.className = 'step-item';
        badge.innerText = i.toString();
      }
    }
  }

  function navigateToStep(step) {
    if (step === 2 && !state.selectedSalon) {
      alert('Please select a nearby salon in Step 1 first.');
      return;
    }
    if (step === 3 && (!state.selectedSalon || !state.selectedService)) {
      alert('Please choose a service in Step 2 first.');
      return;
    }
    if (step === 4 && (!state.selectedSalon || !state.selectedService || !state.selectedStylist)) {
      alert('Please choose a stylist in Step 3 first.');
      return;
    }

    updateStepperUI(step);
    smoothScrollTo(`#step-${step}-section`);
  }

  function lockStep3() {
    const lockedBox = document.getElementById('step-3-locked-box');
    const unlockedArea = document.getElementById('step-3-unlocked-area');
    if (lockedBox) lockedBox.style.display = 'block';
    if (unlockedArea) unlockedArea.style.display = 'none';
  }

  function lockStep4() {
    const lockedBox = document.getElementById('step-4-locked-box');
    const unlockedArea = document.getElementById('step-4-unlocked-area');
    if (lockedBox) lockedBox.style.display = 'block';
    if (unlockedArea) unlockedArea.style.display = 'none';
  }

  function resetRecapService() {
    const recapService = document.getElementById('recap-service-text');
    const changeServiceBtn = document.getElementById('recap-change-service-btn');
    if (recapService) {
      recapService.className = 'recap-value empty';
      recapService.innerText = 'Not selected';
    }
    if (changeServiceBtn) changeServiceBtn.style.display = 'none';
  }

  function resetRecapStylist() {
    const recapStylist = document.getElementById('recap-stylist-text');
    const changeStylistBtn = document.getElementById('recap-change-stylist-btn');
    if (recapStylist) {
      recapStylist.className = 'recap-value empty';
      recapStylist.innerText = 'Not selected';
    }
    if (changeStylistBtn) changeStylistBtn.style.display = 'none';
  }

  function smoothScrollTo(targetSelector) {
    const el = document.querySelector(targetSelector);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  function copySmsText() {
    const text = window.__lastSmsText || document.getElementById('sms-message-text')?.innerText || '';
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        const btn = document.getElementById('sms-copy-btn');
        if (btn) {
          const orig = btn.innerText;
          btn.innerText = '✓ Copied!';
          setTimeout(() => { btn.innerText = orig; }, 2000);
        }
      }).catch(() => {
        alert('Confirmation Message:\n\n' + text);
      });
    } else {
      alert('Confirmation Message:\n\n' + text);
    }
  }

  // Expose global methods
  window.queuelessApp = {
    selectSalon,
    selectService,
    selectStylist,
    selectSlot,
    filterServicesCategory,
    handleServiceSearch,
    handleDateChange,
    setDateQuick,
    navigateToStep,
    resetBookingFlow,
    copySmsText,
    getSelectedSalonId: () => (state.selectedSalon ? state.selectedSalon.id : null)
  };
})();
