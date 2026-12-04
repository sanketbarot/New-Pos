// Crust & Chilly POS - Executive Kitchen Display System (KDS 3.0)
// Dashboard-Grade Kitchen Telemetry, 4-Lane Kanban Board, Chef Expo Batch Prep,
// Order Audit & KOT Slips, Persistent Checklist & Rush Pinning, Live In-Place Timers & Optional Chime.

window.soundAlerts = {
  soundEnabled: false,
  audioCtx: null,

  init() {
    try {
      this.soundEnabled = localStorage.getItem("cc_kds_sound_enabled") === "true";
    } catch (e) {
      this.soundEnabled = false;
    }
    this.updateAllSoundUI();
  },

  updateAllSoundUI() {
    const btn = document.getElementById("btn-kds-sound-toggle");
    if (!btn) return;
    btn.className = `btn ${this.soundEnabled ? "btn-primary" : "btn-secondary"} kds-util-btn`;
    btn.innerHTML = this.soundEnabled
      ? `<i class="fa-solid fa-bell"></i> <span>Chime On</span>`
      : `<i class="fa-solid fa-bell-slash"></i> <span>Silent</span>`;
  },

  playTone(freq = 660, duration = 0.14, delay = 0) {
    if (!this.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.audioCtx) this.audioCtx = new AudioCtx();
      const ctx = this.audioCtx;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const startAt = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(0.08, startAt);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + duration);
    } catch (e) {}
  },

  playNewOrderSound() {
    this.playTone(587.33, 0.12, 0);
    this.playTone(880, 0.18, 0.13);
  },

  playOneMinWarningSound() {},
  playOverdueSound() {},

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    try {
      localStorage.setItem("cc_kds_sound_enabled", this.soundEnabled ? "true" : "false");
    } catch (e) {}
    this.updateAllSoundUI();
    if (this.soundEnabled) this.playNewOrderSound();
    if (typeof window.showToast === "function") {
      window.showToast(this.soundEnabled ? "Kitchen chime enabled for new orders" : "Kitchen switched to silent mode", "info");
    }
  }
};

window.views = window.views || {};
window.views.orders = {
  activeSubTab: "kds", // 'kds' | 'expo' | 'history'
  stationFilter: "all", // 'all' | categoryId
  typeFilter: "all", // 'all' | 'dine-in' | 'takeaway' | 'delivery'
  historyStatusFilter: "all", // 'all' | 'active' | 'completed' | 'cancelled'
  dishFilter: null, // null | dishName
  rushOnlyFilter: false,
  layoutMode: "4-lane", // '4-lane' shows all 4 columns by default | '3-lane' hides closed
  prioritySort: "fifo", // 'fifo' | 'overdue' | 'newest'
  searchQuery: "",
  checkedItems: {},
  pinnedOrders: {},
  timerInterval: null,
  containerEl: null,
  _lastOrderCount: null,

  getReferenceNow() {
    if (window.testClock && typeof window.testClock.getNow === "function") {
      const now = window.testClock.getNow();
      if (now instanceof Date && !isNaN(now.getTime())) return now;
    }
    return new Date();
  },

  getLocalDateStr(d = this.getReferenceNow()) {
    if (window.db && typeof window.db.getLocalDateKey === "function") {
      return window.db.getLocalDateKey(d);
    }
    const dt = d instanceof Date ? d : new Date(d);
    if (isNaN(dt.getTime())) return "";
    const offset = dt.getTimezoneOffset() * 60000;
    return new Date(dt.getTime() - offset).toISOString().substring(0, 10);
  },

  escapeHtml(str) {
    if (typeof window.escapeHtml === "function") return window.escapeHtml(str);
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  pad2(num) {
    const n = Math.floor(Math.abs(Number(num) || 0));
    return n < 10 ? `0${n}` : String(n);
  },

  formatSlaState(remainingSecs) {
    const absSecs = Math.abs(Math.floor(remainingSecs));
    const mins = Math.floor(absSecs / 60);
    const secs = absSecs % 60;
    const mmss = `${this.pad2(mins)}:${this.pad2(secs)}`;
    if (remainingSecs <= 0) {
      return {
        state: "overdue",
        delayText: `+${mins}m ${secs}s Overtime`,
        timerText: `Overdue (-${mmss})`,
        timerClass: "kds-timer-countdown overdue",
        containerClass: "kds-timer-container overdue",
        fillClass: "kds-card-progress-fill overdue"
      };
    }
    if (remainingSecs <= 120) {
      return {
        state: "warn",
        delayText: "",
        timerText: mmss,
        timerClass: "kds-timer-countdown warning-blink",
        containerClass: "kds-timer-container one-min-warn",
        fillClass: "kds-card-progress-fill warn"
      };
    }
    return {
      state: "ok",
      delayText: "",
      timerText: mmss,
      timerClass: "kds-timer-countdown",
      containerClass: "kds-timer-container",
      fillClass: "kds-card-progress-fill"
    };
  },

  loadPersistentUiState() {
    try {
      const rawChk = localStorage.getItem("cc_kds_checked");
      this.checkedItems = rawChk ? JSON.parse(rawChk) : {};
    } catch (e) {
      this.checkedItems = {};
    }
    try {
      const rawPin = localStorage.getItem("cc_kds_pinned");
      this.pinnedOrders = rawPin ? JSON.parse(rawPin) : {};
    } catch (e) {
      this.pinnedOrders = {};
    }
  },

  saveCheckedItems() {
    try {
      localStorage.setItem("cc_kds_checked", JSON.stringify(this.checkedItems || {}));
    } catch (e) {}
  },

  savePinnedOrders() {
    try {
      localStorage.setItem("cc_kds_pinned", JSON.stringify(this.pinnedOrders || {}));
    } catch (e) {}
  },

  init(container) {
    this.containerEl = container;
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.loadPersistentUiState();
    if (window.soundAlerts && typeof window.soundAlerts.init === "function") {
      window.soundAlerts.init();
    }

    container.innerHTML = `
      <div class="view-animate" style="display: flex; flex-direction: column; gap: 12px; width: 100%; min-width: 0;">
        
        <!-- Simple Top Header Bar -->
        <div class="kds-top-header-bar">
          <div class="kds-subnav-group">
            <button class="btn ${this.activeSubTab === 'kds' ? 'btn-primary' : 'btn-secondary'} kds-subtab-btn" id="btn-sub-kds">
              <i class="fa-solid fa-kitchen-set"></i> Kitchen
              <span id="kds-tab-active-badge" class="kds-tab-badge">0</span>
            </button>

            <button class="btn ${this.activeSubTab === 'expo' ? 'btn-primary' : 'btn-secondary'} kds-subtab-btn" id="btn-sub-expo" title="Consolidated Dish Batch View">
              <i class="fa-solid fa-fire-burner"></i> Batch Prep
              <span id="kds-tab-expo-badge" class="kds-tab-badge expo">0</span>
            </button>

            <button class="btn ${this.activeSubTab === 'history' ? 'btn-primary' : 'btn-secondary'} kds-subtab-btn" id="btn-sub-history">
              <i class="fa-solid fa-clock-rotate-left"></i> History & KOT
            </button>
          </div>
          
          <div class="kds-util-group">
            <div class="kds-search-wrapper">
              <i class="fa-solid fa-magnifying-glass kds-search-icon"></i>
              <input type="text" id="kds-quick-search-input" class="dash-search-input kds-search-input" placeholder="Search TK, #, dish..." value="${this.escapeHtml(this.searchQuery)}">
              <button type="button" id="kds-search-clear-btn" title="Clear search" style="display: ${this.searchQuery ? 'inline-flex' : 'none'}; position: absolute; right: 8px; top: 50%; transform: translateY(-50%); background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 12px;">
                <i class="fa-solid fa-circle-xmark"></i>
              </button>
            </div>

            <button type="button" id="btn-kds-recall-modal" class="btn btn-secondary kds-util-btn" title="Recall Recently Bumped Orders">
              <i class="fa-solid fa-arrow-rotate-left" style="color: #4361ee;"></i> Recall
            </button>

            <button type="button" id="btn-kds-layout-toggle" class="btn btn-secondary kds-util-btn" title="Show or Hide Closed Orders Column">
              <i class="fa-solid ${this.layoutMode === '4-lane' ? 'fa-table-columns' : 'fa-columns'}"></i>
              <span>${this.layoutMode === '4-lane' ? 'Hide Closed' : '+ Closed'}</span>
            </button>

            <button type="button" id="btn-kds-sound-toggle" class="btn ${window.soundAlerts.soundEnabled ? 'btn-primary' : 'btn-secondary'} kds-util-btn" title="Toggle new-order chime">
              <i class="fa-solid ${window.soundAlerts.soundEnabled ? 'fa-bell' : 'fa-bell-slash'}"></i>
            </button>

            <button type="button" id="btn-kds-fullscreen" class="kds-btn-fullscreen" title="Fullscreen Kitchen Screen">
              <i class="fa-solid fa-expand"></i>
            </button>
          </div>
        </div>

        <!-- Dynamic Mount View Body -->
        <div id="orders-content-mount"></div>
      </div>
    `;

    this.setupSubNavListeners();
    this.bindKeyboardAndRealtime();
    this.updateLiveClockDisplay();
    this.renderActiveTab();
    this.startGlobalTimerLoop();
  },

  updateLiveClockDisplay() {
    const el = document.getElementById("kds-live-clock");
    if (!el) return;
    el.textContent = this.getReferenceNow().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    });
  },

  bindKeyboardAndRealtime() {
    if (!this._shortcutsBound) {
      this._shortcutsBound = true;
      document.addEventListener("keydown", (e) => {
        if (!window.app || window.app.activeView !== "orders") return;
        const tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
        const isTyping = tag === "input" || tag === "textarea" || tag === "select";

        if (e.key === "Escape" && this.searchQuery) {
          this.searchQuery = "";
          const si = document.getElementById("kds-quick-search-input");
          const cb = document.getElementById("kds-search-clear-btn");
          if (si) si.value = "";
          if (cb) cb.style.display = "none";
          this.renderActiveTab();
          return;
        }
        if (isTyping) return;
        if (e.key === "/") {
          e.preventDefault();
          const si = document.getElementById("kds-quick-search-input");
          if (si) si.focus();
        } else if (e.key === "1") {
          this.switchSubTab("kds");
        } else if (e.key === "2") {
          this.switchSubTab("expo");
        } else if (e.key === "3") {
          this.switchSubTab("history");
        }
      });

      window.addEventListener("db-update", () => {
        if (window.app && window.app.activeView === "orders") {
          this.renderActiveTab();
        }
      });
    }
  },

  switchSubTab(tab) {
    this.activeSubTab = tab;
    this.updateTabButtons();
    this.renderActiveTab();
  },

  setupSubNavListeners() {
    const btnKds = document.getElementById("btn-sub-kds");
    const btnExpo = document.getElementById("btn-sub-expo");
    const btnHistory = document.getElementById("btn-sub-history");
    const btnSound = document.getElementById("btn-kds-sound-toggle");
    const btnRush = document.getElementById("btn-kds-rush-filter");
    const btnRecallModal = document.getElementById("btn-kds-recall-modal");
    const btnLayout = document.getElementById("btn-kds-layout-toggle");
    const searchInput = document.getElementById("kds-quick-search-input");
    const clearSearchBtn = document.getElementById("kds-search-clear-btn");
    const btnFullscreen = document.getElementById("btn-kds-fullscreen");

    if (btnKds) btnKds.onclick = () => this.switchSubTab("kds");
    if (btnExpo) btnExpo.onclick = () => this.switchSubTab("expo");
    if (btnHistory) btnHistory.onclick = () => this.switchSubTab("history");

    if (btnSound && window.soundAlerts) {
      btnSound.onclick = () => window.soundAlerts.toggleSound();
    }

    if (btnRush) {
      btnRush.onclick = () => this.toggleRushFilter();
    }

    if (btnRecallModal) {
      btnRecallModal.onclick = () => this.showRecentlyBumpedModal();
    }

    if (btnLayout) {
      btnLayout.onclick = () => {
        this.layoutMode = this.layoutMode === "4-lane" ? "3-lane" : "4-lane";
        const iconEl = btnLayout.querySelector("i");
        const spanEl = btnLayout.querySelector("span");
        if (iconEl) iconEl.className = `fa-solid ${this.layoutMode === '4-lane' ? 'fa-table-columns' : 'fa-columns'}`;
        if (spanEl) spanEl.textContent = this.layoutMode === "4-lane" ? "Hide Closed" : "+ Closed";
        this.renderActiveTab();
      };
    }

    if (btnFullscreen) {
      btnFullscreen.onclick = () => {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
          btnFullscreen.innerHTML = `<i class="fa-solid fa-compress"></i>`;
        } else {
          document.exitFullscreen().catch(() => {});
          btnFullscreen.innerHTML = `<i class="fa-solid fa-expand"></i>`;
        }
      };
    }
  },

  updateTabButtons() {
    const btnKds = document.getElementById("btn-sub-kds");
    const btnExpo = document.getElementById("btn-sub-expo");
    const btnHistory = document.getElementById("btn-sub-history");

    if (btnKds) btnKds.className = `btn ${this.activeSubTab === 'kds' ? 'btn-primary' : 'btn-secondary'} kds-subtab-btn`;
    if (btnExpo) btnExpo.className = `btn ${this.activeSubTab === 'expo' ? 'btn-primary' : 'btn-secondary'} kds-subtab-btn`;
    if (btnHistory) btnHistory.className = `btn ${this.activeSubTab === 'history' ? 'btn-primary' : 'btn-secondary'} kds-subtab-btn`;
  },

  computeKitchenMetrics() {
    const allOrders = (window.db && window.db.get("orders")) || [];
    const products = (window.db && window.db.get("products")) || [];
    const categories = (window.db && window.db.get("categories")) || [];
    const settings = (window.db && window.db.get("settings")) || {};
    const targetMinutes = Number(settings.targetPrepMinutes) || 15;
    const targetSeconds = targetMinutes * 60;
    const now = this.getReferenceNow();
    const todayStr = this.getLocalDateStr(now);

    const prodMap = new Map(products.map(p => [p.id, p]));
    const prodNameMap = new Map(products.map(p => [(p.name || "").trim().toLowerCase(), p]));
    const catNameMap = new Map(categories.map(c => [c.id, c.name]));

    const allActive = allOrders.filter(o => o && (o.status === "Pending" || o.status === "Preparing" || o.status === "Ready"));
    const pendingOrCooking = allActive.filter(o => o.status === "Pending" || o.status === "Preparing");

    let totalItemsCooking = 0;
    let overdueAll = 0;
    let nearingAll = 0;
    const stationItems = new Map();
    const typeCounts = { dine: 0, parcel: 0, delivery: 0 };

    allActive.forEach(o => {
      const t = (o.type || "Dine-in").toLowerCase();
      if (t.includes("takeaway") || t.includes("parcel")) typeCounts.parcel++;
      else if (t.includes("delivery")) typeCounts.delivery++;
      else typeCounts.dine++;
    });

    pendingOrCooking.forEach(o => {
      if (o.status === "Preparing") {
        const autoStart = new Date(o.createdAt).getTime() + 15000;
        const start = o.preparingStartedAt
          ? Math.min(new Date(o.preparingStartedAt).getTime(), autoStart)
          : autoStart;
        const elapsedSecs = Math.floor((now.getTime() - start) / 1000);
        const remaining = targetSeconds - elapsedSecs;
        if (remaining <= 0) overdueAll++;
        else if (remaining <= 120) nearingAll++;
      }
      if (Array.isArray(o.items)) {
        o.items.forEach(it => {
          const qty = Number(it.quantity) || 1;
          totalItemsCooking += qty;
          const prod = prodMap.get(it.productId) || prodNameMap.get((it.name || "").trim().toLowerCase());
          const cid = (prod && prod.category) || it.category;
          const cname = catNameMap.get(cid) || "Other";
          stationItems.set(cname, (stationItems.get(cname) || 0) + qty);
        });
      }
    });

    let hottestStation = "Kitchen Clear";
    let hottestQty = 0;
    stationItems.forEach((q, name) => {
      if (q > hottestQty) { hottestQty = q; hottestStation = `${name} (${q})`; }
    });

    const todayCompleted = allOrders.filter(o => {
      if (!o || !o.createdAt || o.status === "Cancelled") return false;
      const isToday = this.getLocalDateStr(o.createdAt) === todayStr;
      return isToday && (o.status === "Ready" || o.status === "Completed") && (o.prepDurationSeconds || (o.readyAt && o.createdAt));
    });

    let totalDurationSecs = 0;
    let onTimeCount = 0;
    let fastestSecs = null;
    todayCompleted.forEach(o => {
      const dur = Math.max(0, o.prepDurationSeconds || Math.round((new Date(o.readyAt || o.completedAt) - new Date(o.preparingStartedAt || o.createdAt)) / 1000));
      totalDurationSecs += dur;
      if (dur <= targetSeconds) onTimeCount++;
      if (fastestSecs === null || dur < fastestSecs) fastestSecs = dur;
    });

    const avgSecs = todayCompleted.length > 0 ? Math.round(totalDurationSecs / todayCompleted.length) : 0;
    const avgSpeedText = todayCompleted.length > 0 ? `${Math.floor(avgSecs / 60)}m ${avgSecs % 60}s` : "--m";
    const fastestText = fastestSecs !== null ? `${Math.floor(fastestSecs / 60)}m ${fastestSecs % 60}s` : "--m";
    const onTimeRate = todayCompleted.length > 0 ? Math.round((onTimeCount / todayCompleted.length) * 100) : 100;

    // Update top header badges consistently across all tabs
    const tabActiveBadge = document.getElementById("kds-tab-active-badge");
    if (tabActiveBadge) tabActiveBadge.textContent = allActive.length;
    const tabExpoBadge = document.getElementById("kds-tab-expo-badge");
    if (tabExpoBadge) tabExpoBadge.textContent = `${totalItemsCooking} Items`;
    const rushLabel = document.getElementById("kds-rush-filter-label");
    if (rushLabel) rushLabel.textContent = overdueAll > 0 ? `Overdue (${overdueAll})` : "Overdue Only";

    return {
      allOrders,
      products,
      categories,
      settings,
      targetMinutes,
      targetSeconds,
      now,
      todayStr,
      allActive,
      pendingOrCooking,
      totalItemsCooking,
      overdueAll,
      nearingAll,
      typeCounts,
      hottestStation,
      todayCompletedCount: todayCompleted.length,
      avgSecs,
      avgSpeedText,
      fastestText,
      onTimeRate
    };
  },

  renderExecutiveKpiGridHtml(m) {
    const speedStatus = m.todayCompletedCount === 0
      ? "Awaiting first bump"
      : (m.avgSecs <= m.targetSeconds * 0.65 ? "Fast Kitchen Pace" : (m.avgSecs <= m.targetSeconds ? "Within Target SLA" : "Above SLA Target"));

    return `
      <div class="kds-kpi-grid">
        <div class="kds-exec-kpi">
          <div class="kds-kpi-ring indigo"><i class="fa-solid fa-fire-burner"></i></div>
          <div class="kds-kpi-body">
            <span class="kds-kpi-lbl">Live Line Load</span>
            <strong class="kds-kpi-val">${m.pendingOrCooking.length} Tickets <small style="font-size:12px; font-weight:800; color:#4f46e5;">(${m.totalItemsCooking} items)</small></strong>
            <span class="kds-kpi-sub">Dine-in ${m.typeCounts.dine} • Parcel ${m.typeCounts.parcel} • Del ${m.typeCounts.delivery}</span>
          </div>
        </div>

        <div class="kds-exec-kpi">
          <div class="kds-kpi-ring emerald"><i class="fa-solid fa-gauge-high"></i></div>
          <div class="kds-kpi-body">
            <span class="kds-kpi-lbl">Avg Prep Speed</span>
            <strong class="kds-kpi-val">${m.avgSpeedText}</strong>
            <span class="kds-kpi-sub">Target: ${m.targetMinutes}m • ${speedStatus}</span>
          </div>
        </div>

        <div class="kds-exec-kpi">
          <div class="kds-kpi-ring cyan"><i class="fa-solid fa-bullseye"></i></div>
          <div class="kds-kpi-body">
            <span class="kds-kpi-lbl">On-Time SLA Score</span>
            <strong class="kds-kpi-val" style="color:${m.onTimeRate >= 85 ? '#059669' : '#d97706'};">${m.onTimeRate}%</strong>
            <span class="kds-kpi-sub">${m.todayCompletedCount} Fulfilled Today • Best: ${m.fastestText}</span>
          </div>
        </div>

        <div class="kds-exec-kpi clickable ${m.overdueAll > 0 ? 'alert-glow' : ''}" onclick="views.orders.toggleRushFilter()" title="Click to filter delayed orders">
          <div class="kds-kpi-ring ${m.overdueAll > 0 ? 'rose' : (m.nearingAll > 0 ? 'amber' : 'emerald')}">
            <i class="fa-solid ${m.overdueAll > 0 ? 'fa-triangle-exclamation' : 'fa-shield-halved'}"></i>
          </div>
          <div class="kds-kpi-body">
            <span class="kds-kpi-lbl">Delay & Station Radar</span>
            <strong class="kds-kpi-val" style="color:${m.overdueAll > 0 ? '#e11d48' : '#059669'};">
              ${m.overdueAll > 0 ? `${m.overdueAll} Delayed!` : (m.nearingAll > 0 ? `${m.nearingAll} Nearing SLA` : "0 Delays ✓")}
            </strong>
            <span class="kds-kpi-sub">Busiest: ${this.escapeHtml(m.hottestStation)}</span>
          </div>
        </div>
      </div>
    `;
  },

  renderActiveTab() {
    const mount = document.getElementById("orders-content-mount");
    if (!mount) return;
    if (window.db && typeof window.db.processAutoOrderTransitions === "function") {
      window.db.processAutoOrderTransitions();
    }

    if (this.activeSubTab === "kds") {
      this.renderKds(mount);
    } else if (this.activeSubTab === "expo") {
      this.renderExpo(mount);
    } else {
      this.renderHistory(mount);
    }
  },

  // Smart Parser for Kitchen Modifiers & Custom Notes
  parseModifiers(notes = "", itemName = "") {
    const combined = `${notes || ""} ${itemName || ""}`.toLowerCase();
    const mods = [];

    if (combined.includes("jain")) {
      mods.push({ label: "Jain 🌿", class: "kds-mod-jain" });
    }
    if (combined.includes("extra spicy") || combined.includes("spicy schezwan")) {
      mods.push({ label: "Extra Spicy 🌶️", class: "kds-mod-spicy" });
    } else if (combined.includes("less spicy") || combined.includes("mild")) {
      mods.push({ label: "Less Spicy 🍃", class: "kds-mod-mild" });
    }
    if (combined.includes("no onion") || combined.includes("no garlic") || combined.includes("without onion")) {
      mods.push({ label: "No Onion/Garlic 🧅", class: "kds-mod-onion" });
    }
    if (combined.includes("extra cheese") || combined.includes("cheese burst") || combined.includes("double cheese")) {
      mods.push({ label: "Extra Cheese 🧀", class: "kds-mod-cheese" });
    }
    if (combined.includes("parcel") || combined.includes("takeaway") || combined.includes("packing")) {
      mods.push({ label: "Parcel 🛍️", class: "kds-mod-parcel" });
    }
    if (combined.includes("urgent") || combined.includes("fast") || combined.includes("rush") || combined.includes("priority")) {
      mods.push({ label: "Urgent ⚡", class: "kds-mod-urgent" });
    }

    return mods;
  },

  // 1. KITCHEN KANBAN DISPLAY QUEUE
  renderKds(mount) {
    const m = this.computeKitchenMetrics();
    const { allOrders, products, categories, targetMinutes, targetSeconds, now } = m;
    const prodByName = new Map(products.map(p => [(p.name || "").trim().toLowerCase(), p]));

    // 1. Active cooking orders
    let activeOrders = allOrders.filter(o => o && (o.status === "Pending" || o.status === "Preparing" || o.status === "Ready"));

    // 2. Filter by fulfillment type
    if (this.typeFilter !== "all") {
      activeOrders = activeOrders.filter(o => (o.type || "Dine-in").toLowerCase().includes(this.typeFilter));
    }

    // 3. Filter by Kitchen Station / Category
    if (this.stationFilter !== "all") {
      activeOrders = activeOrders.filter(o => {
        if (!Array.isArray(o.items)) return false;
        return o.items.some(item => {
          const prod = prodByName.get((item.name || "").trim().toLowerCase());
          return (prod && prod.category === this.stationFilter) || item.category === this.stationFilter;
        });
      });
    }

    // 4. Filter by specific dish from batch aggregator
    if (this.dishFilter) {
      activeOrders = activeOrders.filter(o => {
        if (!Array.isArray(o.items)) return false;
        return o.items.some(i => i.name === this.dishFilter);
      });
    }

    // 5. Filter by Live Search Query
    if (this.searchQuery) {
      const q = this.searchQuery;
      activeOrders = activeOrders.filter(o =>
        String(o.orderNumber || "").toLowerCase().includes(q) ||
        String(o.tokenNumber || "").includes(q) ||
        (o.customerName && o.customerName.toLowerCase().includes(q)) ||
        (o.tableNumber && String(o.tableNumber).toLowerCase().includes(q)) ||
        (Array.isArray(o.items) && o.items.some(i => (i.name || "").toLowerCase().includes(q)))
      );
    }

    // 6. Filter by Rush / Overdue Only
    if (this.rushOnlyFilter) {
      activeOrders = activeOrders.filter(o => {
        if (this.pinnedOrders[o.id]) return true;
        if (o.notes && (o.notes.toLowerCase().includes("urgent") || o.notes.toLowerCase().includes("rush"))) return true;
        if (o.status === "Preparing") {
          const autoStart = new Date(o.createdAt).getTime() + 15000;
          const start = o.preparingStartedAt ? Math.min(new Date(o.preparingStartedAt).getTime(), autoStart) : autoStart;
          const elapsedSecs = Math.floor((now.getTime() - start) / 1000);
          return (targetSeconds - elapsedSecs) <= 0;
        }
        return false;
      });
    }

    // 7. Sort Active Orders (Pinned First, then FIFO / Urgent Overdue / Newest)
    const getOrderUrgencyAge = (o) => {
      const created = new Date(o.createdAt).getTime();
      return isNaN(created) ? 0 : created;
    };

    activeOrders.sort((a, b) => {
      const aPin = this.pinnedOrders[a.id] ? 1 : 0;
      const bPin = this.pinnedOrders[b.id] ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;

      if (this.prioritySort === "newest") {
        return getOrderUrgencyAge(b) - getOrderUrgencyAge(a);
      } else if (this.prioritySort === "overdue") {
        const aStart = new Date(a.preparingStartedAt || a.createdAt).getTime();
        const bStart = new Date(b.preparingStartedAt || b.createdAt).getTime();
        return aStart - bStart;
      }
      return getOrderUrgencyAge(a) - getOrderUrgencyAge(b);
    });

    const pendingOrders = activeOrders.filter(o => o.status === "Pending");
    const preparingOrders = activeOrders.filter(o => o.status === "Preparing");
    const readyOrders = activeOrders.filter(o => o.status === "Ready");

    // Batch Cook Aggregator Matrix (Live dishes across Pending & Cooking)
    const cookingTickets = [...pendingOrders, ...preparingOrders];
    let totalItemsCooking = 0;
    const dishCountMap = {};
    cookingTickets.forEach(o => {
      if (Array.isArray(o.items)) {
        o.items.forEach(it => {
          const qty = Number(it.quantity) || 1;
          dishCountMap[it.name] = (dishCountMap[it.name] || 0) + qty;
          totalItemsCooking += qty;
        });
      }
    });
    const dishAggregatorList = Object.entries(dishCountMap).sort((a, b) => b[1] - a[1]);

    // Station Categories count
    const stationCounts = {};
    categories.forEach(c => { stationCounts[c.id] = 0; });
    cookingTickets.forEach(o => {
      if (Array.isArray(o.items)) {
        o.items.forEach(it => {
          const prod = prodByName.get((it.name || "").trim().toLowerCase());
          const cid = (prod && prod.category) || it.category;
          if (cid && stationCounts[cid] !== undefined) {
            stationCounts[cid] += (Number(it.quantity) || 1);
          }
        });
      }
    });

    // Recently closed orders for quick recall
    const recentlyClosedOrders = allOrders
      .filter(o => o && (o.status === "Completed" || o.status === "Cancelled"))
      .slice(0, 10);

    mount.innerHTML = `
      <!-- Clean Single-Strip Live Status & Filters -->
      <div class="kds-simple-bar">
        <div class="kds-metric-pill-group">
          <div class="kds-metric-chip indigo">
            <span class="kds-metric-dot indigo"></span>
            <span class="kds-metric-num">${pendingOrders.length + preparingOrders.length} Active (${totalItemsCooking} dishes)</span>
          </div>
          <div class="kds-metric-chip emerald">
            <span class="kds-metric-dot emerald"></span>
            <span class="kds-metric-num">Avg: ${m.avgSpeedText}</span>
          </div>
          <div class="kds-metric-chip ${m.overdueAll > 0 ? 'alert' : 'normal'} ${this.rushOnlyFilter ? 'active-rush' : ''}" onclick="views.orders.toggleRushFilter()" style="cursor:pointer;" title="Click to show only delayed orders">
            <span class="kds-metric-dot ${m.overdueAll > 0 ? 'alert' : 'normal'}"></span>
            <span class="kds-metric-num">${m.overdueAll > 0 ? `${m.overdueAll} Delayed` : "On-Time ✓"}${this.rushOnlyFilter ? " (Filtered)" : ""}</span>
          </div>
        </div>

        <div class="kds-console-controls">
          <div class="kds-segmented-pills" id="kds-type-filter-pills">
            <button type="button" class="kds-segment-btn ${this.typeFilter === 'all' ? 'active' : ''}" data-type="all">All</button>
            <button type="button" class="kds-segment-btn ${this.typeFilter === 'dine-in' ? 'active' : ''}" data-type="dine-in">Dine-in</button>
            <button type="button" class="kds-segment-btn ${this.typeFilter === 'takeaway' ? 'active' : ''}" data-type="takeaway">Parcel</button>
            <button type="button" class="kds-segment-btn ${this.typeFilter === 'delivery' ? 'active' : ''}" data-type="delivery">Delivery</button>
          </div>

          <div class="kds-select-pill">
            <span class="kds-select-lbl">Station:</span>
            <select id="kds-station-select" class="kds-select-element">
              <option value="all" ${this.stationFilter === 'all' ? 'selected' : ''}>All (${cookingTickets.length})</option>
              ${categories.map(cat => {
                const count = stationCounts[cat.id] || 0;
                return `<option value="${this.escapeHtml(cat.id)}" ${this.stationFilter === cat.id ? 'selected' : ''}>${this.escapeHtml(cat.name)}${count > 0 ? ` (${count})` : ''}</option>`;
              }).join("")}
            </select>
          </div>

          <div class="kds-select-pill">
            <span class="kds-select-lbl">SLA:</span>
            <select id="kds-target-select" class="kds-select-element">
              <option value="5" ${targetMinutes === 5 ? 'selected' : ''}>5m</option>
              <option value="10" ${targetMinutes === 10 ? 'selected' : ''}>10m</option>
              <option value="12" ${targetMinutes === 12 ? 'selected' : ''}>12m</option>
              <option value="15" ${targetMinutes === 15 ? 'selected' : ''}>15m</option>
              <option value="20" ${targetMinutes === 20 ? 'selected' : ''}>20m</option>
            </select>
          </div>

          <div class="kds-select-pill">
            <span class="kds-select-lbl">Sort:</span>
            <select id="kds-priority-select" class="kds-select-element">
              <option value="fifo" ${this.prioritySort === 'fifo' ? 'selected' : ''}>Oldest First</option>
              <option value="overdue" ${this.prioritySort === 'overdue' ? 'selected' : ''}>Overdue First</option>
              <option value="newest" ${this.prioritySort === 'newest' ? 'selected' : ''}>Newest First</option>
            </select>
          </div>
        </div>

        ${dishAggregatorList.length > 0 ? `
          <div class="kds-inline-batch-wrap">
            <div class="kds-agg-title"><i class="fa-solid fa-fire-burner"></i> Cooking Now:</div>
            <div class="kds-agg-items">
              ${dishAggregatorList.slice(0, 8).map(([dishName, count]) => {
                const isSelected = this.dishFilter === dishName;
                return `
                  <div class="kds-agg-chip ${isSelected ? 'active-dish-filter' : ''}" data-dish-filter="${this.escapeHtml(dishName)}">
                    <span>${this.escapeHtml(dishName)}</span>
                    <span class="kds-agg-qty">${count}</span>
                  </div>
                `;
              }).join("")}
              ${this.dishFilter ? `<button type="button" id="btn-kds-clear-dish" class="kds-clear-filter-btn">Clear</button>` : ''}
            </div>
          </div>
        ` : ''}
      </div>

      <!-- Kanban Board -->
      <div class="kds-board ${this.layoutMode === '4-lane' ? 'kds-4-lanes' : 'kds-3-lanes'} view-animate" id="kds-kanban-board">
        
        <!-- LANE 1: PENDING -->
        <div class="kds-column">
          <div class="kds-column-header pending">
            <div class="kds-lane-badge pending">
              <i class="fa-regular fa-clock"></i>
              <span>New Orders</span>
              <span class="kds-order-count">${pendingOrders.length}</span>
            </div>
            ${pendingOrders.length > 0 ? `
              <div class="kds-col-actions">
                <button type="button" class="kds-col-action-btn" onclick="views.orders.startAllPending()" title="Start cooking all new orders">
                  <i class="fa-solid fa-play"></i> Start All
                </button>
              </div>
            ` : ''}
          </div>
          <div class="kds-order-list">
            ${this.generateKdsCards(pendingOrders, "Pending", targetSeconds)}
          </div>
        </div>

        <!-- LANE 2: PREPARING (COOKING) -->
        <div class="kds-column">
          <div class="kds-column-header preparing">
            <div class="kds-lane-badge preparing">
              <i class="fa-solid fa-fire-burner"></i>
              <span>Cooking (${targetMinutes}m SLA)</span>
              <span class="kds-order-count">${preparingOrders.length}</span>
            </div>
          </div>
          <div class="kds-order-list">
            ${this.generateKdsCards(preparingOrders, "Preparing", targetSeconds)}
          </div>
        </div>

        <!-- LANE 3: READY FOR PICKUP -->
        <div class="kds-column">
          <div class="kds-column-header ready">
            <div class="kds-lane-badge ready">
              <i class="fa-solid fa-bell"></i>
              <span>Ready for Serve</span>
              <span class="kds-order-count">${readyOrders.length}</span>
            </div>
            ${readyOrders.length > 0 ? `
              <div class="kds-col-actions">
                <button type="button" class="kds-col-action-btn" onclick="views.orders.bumpAllReady()" title="Complete and bump all ready orders">
                  <i class="fa-solid fa-check-double"></i> Bump All
                </button>
              </div>
            ` : ''}
          </div>
          <div class="kds-order-list">
            ${this.generateKdsCards(readyOrders, "Ready", targetSeconds)}
          </div>
        </div>

        <!-- LANE 4 (4-Lane mode): RECENTLY CLOSED -->
        ${this.layoutMode === '4-lane' ? `
          <div class="kds-column">
            <div class="kds-column-header completed">
              <div class="kds-lane-badge completed">
                <i class="fa-solid fa-circle-check"></i>
                <span>Recently Closed</span>
                <span class="kds-order-count">${recentlyClosedOrders.length}</span>
              </div>
            </div>
            <div class="kds-order-list">
              ${this.generateClosedKdsCards(recentlyClosedOrders.slice(0, 8))}
            </div>
          </div>
        ` : ''}

      </div>

      <!-- Bottom Quick Recall Bar (When in 3-Lane mode) -->
      ${this.layoutMode === '3-lane' && recentlyClosedOrders.length > 0 ? `
        <div class="kds-recent-bar">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="font-size: 11.5px; font-weight: 800; color: var(--text-muted); text-transform: uppercase;">
              <i class="fa-solid fa-arrow-rotate-left" style="color: #2563eb;"></i> Recently Bumped:
            </span>
            <div class="kds-recent-pills">
              ${recentlyClosedOrders.slice(0, 4).map(o => `
                <div class="kds-recent-chip">
                  <span>TK #${this.escapeHtml(o.tokenNumber || 1)} (#${this.escapeHtml(o.orderNumber)})</span>
                  <button type="button" data-recall-id="${this.escapeHtml(o.id)}">↺ Recall</button>
                </div>
              `).join("")}
            </div>
          </div>

          <button type="button" onclick="views.orders.showRecentlyBumpedModal()" style="background: none; border: none; color: #2563eb; font-size: 12px; font-weight: 800; cursor: pointer;">
            View All Bumped (${recentlyClosedOrders.length}) →
          </button>
        </div>
      ` : ''}
    `;

    this.bindKanbanInteractions(mount);
  },

  bindKanbanInteractions(mount) {
    const targetSelect = document.getElementById("kds-target-select");
    if (targetSelect) {
      targetSelect.onchange = (e) => {
        const val = Number(e.target.value) || 15;
        const curSettings = window.db.get("settings") || {};
        curSettings.targetPrepMinutes = val;
        window.db.set("settings", curSettings);
        window.showToast(`Kitchen SLA set to ${val} Minutes`, "info");
        this.renderActiveTab();
      };
    }

    const prioritySelect = document.getElementById("kds-priority-select");
    if (prioritySelect) {
      prioritySelect.onchange = (e) => {
        this.prioritySort = e.target.value;
        this.renderActiveTab();
      };
    }

    mount.querySelectorAll("#kds-type-filter-pills button").forEach(pill => {
      pill.onclick = () => {
        this.typeFilter = pill.getAttribute("data-type");
        this.renderActiveTab();
      };
    });

    mount.querySelectorAll("[data-station]").forEach(btn => {
      btn.onclick = () => this.setStationFilter(btn.getAttribute("data-station"));
    });

    const stationSelect = document.getElementById("kds-station-select");
    if (stationSelect) {
      stationSelect.onchange = (e) => this.setStationFilter(e.target.value || "all");
    }

    mount.querySelectorAll("[data-dish-filter]").forEach(chip => {
      chip.onclick = () => this.toggleDishFilter(chip.getAttribute("data-dish-filter"));
    });

    const clearDishBtn = document.getElementById("btn-kds-clear-dish");
    if (clearDishBtn) clearDishBtn.onclick = () => this.toggleDishFilter(null);

    mount.querySelectorAll("[data-pin-id]").forEach(btn => {
      btn.onclick = () => this.toggleOrderPin(btn.getAttribute("data-pin-id"));
    });

    mount.querySelectorAll(".kds-btn-advance").forEach(btn => {
      btn.onclick = () => this.advanceOrder(btn.getAttribute("data-id"), btn.getAttribute("data-next"));
    });

    mount.querySelectorAll(".kds-btn-recall, [data-recall-id]").forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute("data-id") || btn.getAttribute("data-recall-id");
        const prev = btn.getAttribute("data-prev") || "Preparing";
        this.recallOrder(id, prev);
      };
    });

    mount.querySelectorAll(".kds-btn-kot, .hist-btn-kot").forEach(btn => {
      btn.onclick = () => this.printKotSlip(btn.getAttribute("data-id"));
    });

    mount.querySelectorAll(".kds-btn-cancel").forEach(btn => {
      btn.onclick = () => this.confirmCancelOrder(btn.getAttribute("data-id"));
    });

    mount.querySelectorAll(".kds-order-item-check").forEach(itemEl => {
      itemEl.onclick = () => {
        const key = itemEl.getAttribute("data-check-key");
        this.checkedItems[key] = !this.checkedItems[key];
        this.saveCheckedItems();
        itemEl.classList.toggle("item-done", this.checkedItems[key]);
        const checkIcon = itemEl.querySelector(".kds-check-box");
        if (checkIcon) checkIcon.classList.toggle("checked", this.checkedItems[key]);

        const card = itemEl.closest(".kds-order-card");
        if (card) {
          const totalChecks = card.querySelectorAll(".kds-order-item-check").length;
          const doneChecks = card.querySelectorAll(".kds-order-item-check.item-done").length;
          const allDone = totalChecks > 0 && totalChecks === doneChecks;

          card.classList.toggle("all-items-done", allDone);
          const doneBanner = card.querySelector(".kds-all-done-banner");
          if (doneBanner) doneBanner.style.display = allDone ? "flex" : "none";

          const progressBar = card.querySelector(".kds-prep-progress-fill");
          const progressText = card.querySelector(".kds-prep-progress-text");
          const progressPctEl = card.querySelector(".kds-prep-progress-pct");
          if (progressBar && totalChecks > 0) {
            const pct = Math.round((doneChecks / totalChecks) * 100);
            progressBar.style.width = `${pct}%`;
            progressBar.style.background = pct === 100 ? "#10b981" : "#3b82f6";
            if (progressText) progressText.innerHTML = `<i class="fa-solid fa-list-check" style="color: ${pct === 100 ? '#059669' : '#2563eb'};"></i> Plated: ${doneChecks}/${totalChecks}`;
            if (progressPctEl) {
              progressPctEl.textContent = `${pct}%`;
              progressPctEl.style.color = pct === 100 ? "#059669" : "#2563eb";
            }
          }
        }
      };
    });
  },

  toggleOrderPin(orderId) {
    if (!orderId) return;
    this.pinnedOrders[orderId] = !this.pinnedOrders[orderId];
    if (!this.pinnedOrders[orderId]) delete this.pinnedOrders[orderId];
    this.savePinnedOrders();
    this.renderActiveTab();
  },

  confirmCancelOrder(orderId) {
    const orders = window.db.get("orders") || [];
    const order = orders.find(o => o.id === orderId);
    if (!order) return;
    const itemNames = (order.items || []).map(i => `${i.quantity}x ${this.escapeHtml(i.name)}`).join(", ");

    if (window.customModal) {
      window.customModal.show({
        title: `Void Order #${this.escapeHtml(order.orderNumber || orderId)}?`,
        bodyHtml: `
          <div style="display:flex; flex-direction:column; gap:10px; font-size:13px; color:#334155;">
            <div style="background:#fff1f2; border:1px solid #fecdd3; border-radius:10px; padding:10px 12px; color:#9f1239; font-weight:700;">
              Cancelling this ticket will automatically restore stock ingredients.
            </div>
            <div><strong>Items:</strong> ${itemNames || "None"}</div>
            <div><strong>Amount:</strong> ₹${Math.round(Number(order.total) || 0)} (${this.escapeHtml(order.paymentMethod || "UPI")})</div>
          </div>
        `,
        confirmText: "Yes, Void Order",
        cancelText: "Keep Cooking",
        onConfirm: () => {
          window.db.updateOrderStatus(orderId, "Cancelled");
          window.showToast("Order cancelled & ingredients refunded.", "info");
          this.renderActiveTab();
          return true;
        }
      });
    }
  },

  // 2. CHEF EXPO / BATCH COOK VIEW
  renderExpo(mount) {
    const m = this.computeKitchenMetrics();
    const { allOrders, products, categories } = m;
    const prodByName = new Map(products.map(p => [(p.name || "").trim().toLowerCase(), p]));

    let activeOrders = allOrders.filter(o => o && (o.status === "Pending" || o.status === "Preparing"));
    if (this.searchQuery) {
      const q = this.searchQuery;
      activeOrders = activeOrders.filter(o =>
        String(o.orderNumber || "").toLowerCase().includes(q) ||
        String(o.tokenNumber || "").includes(q) ||
        (Array.isArray(o.items) && o.items.some(i => (i.name || "").toLowerCase().includes(q)))
      );
    }

    const stationMap = {};
    categories.forEach(cat => {
      stationMap[cat.id] = { name: cat.name, dishes: {} };
    });
    stationMap["uncategorized"] = { name: "Other Items", dishes: {} };

    let totalItems = 0;
    let checkedTotalItems = 0;

    activeOrders.forEach(o => {
      if (Array.isArray(o.items)) {
        o.items.forEach((item, itemIdx) => {
          const prod = prodByName.get((item.name || "").trim().toLowerCase());
          const cid = (prod && prod.category && stationMap[prod.category]) ? prod.category : ((item.category && stationMap[item.category]) ? item.category : "uncategorized");
          const qty = Number(item.quantity) || 1;
          const checkKey = `${o.id}_${itemIdx}`;
          const isDone = this.checkedItems[checkKey] === true;
          totalItems += qty;
          if (isDone) checkedTotalItems += qty;

          if (!stationMap[cid].dishes[item.name]) {
            stationMap[cid].dishes[item.name] = { name: item.name, totalQty: 0, tickets: [] };
          }
          stationMap[cid].dishes[item.name].totalQty += qty;
          stationMap[cid].dishes[item.name].tickets.push({
            orderId: o.id,
            orderNumber: o.orderNumber,
            tokenNumber: o.tokenNumber || 1,
            tableNumber: o.tableNumber,
            type: o.type,
            quantity: qty,
            notes: o.notes,
            itemIdx,
            checkKey,
            isDone
          });
        });
      }
    });

    const activeStations = Object.entries(stationMap).filter(([_, data]) => Object.keys(data.dishes).length > 0);
    const prepPct = totalItems > 0 ? Math.round((checkedTotalItems / totalItems) * 100) : 0;

    let bodyHtml = "";
    if (activeStations.length === 0) {
      bodyHtml = `
        <div style="background: #ffffff; border: 1px solid var(--border-color); border-radius: 16px; padding: 60px 20px; text-align: center;">
          <i class="fa-solid fa-fire-burner" style="font-size: 38px; color: #cbd5e1; margin-bottom: 12px; display: block;"></i>
          <h3 style="font-size: 16px; font-weight: 850; color: var(--text-dark); margin-bottom: 4px;">No Active Items on the Line</h3>
          <p style="font-size: 13px; color: var(--text-muted); margin: 0;">Kitchen queue is currently clear. New POS orders will appear here automatically.</p>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="kds-expo-container view-animate">
          <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 13px 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <span style="font-size: 13px; font-weight: 900; color: #2563eb; background: #eff6ff; border: 1.5px solid #bfdbfe; padding: 4px 12px; border-radius: 8px;">
                <i class="fa-solid fa-kitchen-set"></i> ${totalItems} Dishes Across ${activeOrders.length} Tickets
              </span>
            </div>

            <div class="kds-expo-progress-wrap">
              <div style="display:flex; justify-content:space-between; font-size:11px; font-weight:800; color:#475569;">
                <span>Batch Prep Progress</span>
                <span style="color:${prepPct === 100 ? '#059669' : '#2563eb'};">${checkedTotalItems}/${totalItems} Prepped (${prepPct}%)</span>
              </div>
              <div class="kds-expo-progress-track">
                <div class="kds-expo-progress-fill" style="width:${prepPct}%;"></div>
              </div>
            </div>

            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <button class="btn btn-primary" onclick="views.orders.startAllPending()" style="border-radius: 10px; padding: 6px 14px; font-size: 12px; font-weight: 800;">
                <i class="fa-solid fa-play"></i> Start All Pending
              </button>
              <button class="btn btn-secondary" onclick="views.orders.bumpReadyCompletedBatches()" style="border-radius: 10px; padding: 6px 14px; font-size: 12px; font-weight: 800; background:#ecfdf5; color:#059669; border:1px solid #a7f3d0;">
                <i class="fa-solid fa-check-double"></i> Move Fully Plated to Ready
              </button>
            </div>
          </div>

          ${activeStations.map(([_, station]) => {
            const dishesList = Object.values(station.dishes).sort((a, b) => b.totalQty - a.totalQty);
            const stationTotalQty = dishesList.reduce((sum, d) => sum + d.totalQty, 0);

            return `
              <div class="kds-expo-station-block">
                <div class="kds-expo-station-header">
                  <div class="kds-expo-station-title">
                    <i class="fa-solid fa-utensils" style="color: #2563eb;"></i>
                    <span>${this.escapeHtml(station.name)}</span>
                    <span style="font-size: 11px; font-weight: 800; background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; padding: 2px 8px; border-radius: 8px;">
                      ${stationTotalQty} qty
                    </span>
                  </div>
                  <span style="font-size: 12px; font-weight: 700; color: var(--text-muted);">
                    ${dishesList.length} distinct dishes
                  </span>
                </div>

                <div class="kds-expo-grid">
                  ${dishesList.map(dish => {
                    const doneTicketsCount = dish.tickets.filter(t => t.isDone).length;
                    const allBatchDone = doneTicketsCount === dish.tickets.length;

                    return `
                      <div class="kds-expo-card ${allBatchDone ? 'all-items-done' : ''}">
                        <div class="kds-expo-card-header">
                          <div class="kds-expo-dish-name">${this.escapeHtml(dish.name)}</div>
                          <div class="kds-expo-dish-qty">x${dish.totalQty}</div>
                        </div>

                        <div class="kds-expo-tickets-list">
                          ${dish.tickets.map(t => {
                            const mods = this.parseModifiers(t.notes, dish.name);
                            const tableBit = t.tableNumber ? ` · ${this.escapeHtml(t.tableNumber)}` : "";
                            return `
                              <div class="kds-expo-ticket-pill ${t.isDone ? 'item-done' : ''}" style="cursor: pointer;" data-expo-check="${this.escapeHtml(t.checkKey)}" title="Click to check off">
                                <i class="fa-regular ${t.isDone ? 'fa-square-check' : 'fa-square'}" style="color: ${t.isDone ? '#059669' : '#94a3b8'};"></i>
                                <span>TK #${this.escapeHtml(t.tokenNumber)}${tableBit} (x${t.quantity})</span>
                                ${mods.map(mod => `<span class="kds-mod-pill ${mod.class}" style="padding: 1px 4px; font-size: 9px;">${mod.label}</span>`).join("")}
                              </div>
                            `;
                          }).join("")}
                        </div>

                        <button type="button" class="kds-expo-card-btn" data-batch-dish="${this.escapeHtml(dish.name)}">
                          <i class="fa-solid fa-check-double"></i> ${allBatchDone ? "All Marked Prepared ✓" : `Mark Batch Prepared (${dish.totalQty})`}
                        </button>
                      </div>
                    `;
                  }).join("")}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `;
    }

    mount.innerHTML = bodyHtml;

    mount.querySelectorAll("[data-expo-check]").forEach(el => {
      el.onclick = () => this.toggleExpoItem(el.getAttribute("data-expo-check"));
    });
    mount.querySelectorAll("[data-batch-dish]").forEach(btn => {
      btn.onclick = () => this.markDishBatchDone(btn.getAttribute("data-batch-dish"));
    });
  },

  bumpReadyCompletedBatches() {
    const orders = window.db.get("orders") || [];
    let bumped = 0;
    orders.forEach(o => {
      if ((o.status === "Pending" || o.status === "Preparing") && Array.isArray(o.items) && o.items.length > 0) {
        const allDone = o.items.every((_, idx) => this.checkedItems[`${o.id}_${idx}`] === true);
        if (allDone) {
          window.db.updateOrderStatus(o.id, "Ready");
          bumped++;
        }
      }
    });
    if (bumped > 0) {
      window.showToast(`Moved ${bumped} fully prepared ticket(s) to Ready!`, "success");
      this.renderActiveTab();
    } else {
      window.showToast("Check off all dishes on a ticket first to move it to Ready.", "info");
    }
  },

  // 3. ORDER AUDIT & HISTORY TAB
  renderHistory(mount) {
    const m = this.computeKitchenMetrics();
    const { allOrders: orders, settings } = m;
    const currency = settings.currencySymbol || "₹";

    let filtered = [...orders];
    if (this.historyStatusFilter === "active") {
      filtered = filtered.filter(o => o.status === "Pending" || o.status === "Preparing" || o.status === "Ready");
    } else if (this.historyStatusFilter === "completed") {
      filtered = filtered.filter(o => o.status === "Completed");
    } else if (this.historyStatusFilter === "cancelled") {
      filtered = filtered.filter(o => o.status === "Cancelled");
    }

    if (this.searchQuery) {
      const q = this.searchQuery;
      filtered = filtered.filter(o =>
        String(o.orderNumber || "").toLowerCase().includes(q) ||
        String(o.tokenNumber || "").includes(q) ||
        (o.customerName && o.customerName.toLowerCase().includes(q)) ||
        (o.customerPhone && String(o.customerPhone).includes(q)) ||
        (Array.isArray(o.items) && o.items.some(i => (i.name || "").toLowerCase().includes(q)))
      );
    }

    let rowsHtml = "";
    if (filtered.length === 0) {
      rowsHtml = `
        <tr>
          <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 40px; font-weight: 600;">
            No orders found matching current filter.
          </td>
        </tr>
      `;
    } else {
      rowsHtml = filtered.map(o => {
        const date = new Date(o.createdAt).toLocaleString("en-IN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
        const prepTime = o.prepDurationSeconds ? `${Math.floor(o.prepDurationSeconds / 60)}m ${o.prepDurationSeconds % 60}s` : "--";

        let statusBadge = "badge-pending";
        if (o.status === "Preparing") statusBadge = "badge-preparing";
        if (o.status === "Ready") statusBadge = "badge-ready";
        if (o.status === "Completed") statusBadge = "badge-completed";
        if (o.status === "Cancelled") statusBadge = "badge-cancelled";

        return `
          <tr>
            <td>
              <div style="font-weight: 850; color: var(--text-dark);">#${this.escapeHtml(o.orderNumber)}</div>
              <div style="font-size: 11px; font-weight: 850; color: #2563eb;">Token #${this.escapeHtml(o.tokenNumber || 1)}</div>
            </td>
            <td style="color: var(--text-muted); font-size: 12px; font-weight: 600;">${this.escapeHtml(date)}</td>
            <td>
              <div style="font-weight: 750; color: var(--text-dark);">${this.escapeHtml(o.customerName || "Walk-in")}</div>
              <div style="font-size: 11px; color: var(--text-muted);">${this.escapeHtml(o.customerPhone || "No Phone")}</div>
            </td>
            <td><span style="font-size: 11.5px; font-weight: 750; background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; padding: 2px 8px; border-radius: 8px;">${this.escapeHtml(o.type || "Dine-in")}</span></td>
            <td style="font-weight: 850; color: #2563eb; font-size: 13.5px;">${currency}${Number(o.total || 0).toFixed(0)}</td>
            <td>
              <div style="display: flex; flex-direction: column; align-items: flex-start; gap: 3px;">
                <span class="badge ${statusBadge}">${this.escapeHtml(o.status)}</span>
                ${o.status === "Completed" ? `<span style="font-size: 10px; color: #059669; font-weight: 700;"><i class="fa-solid fa-stopwatch"></i> ${prepTime}</span>` : ""}
              </div>
            </td>
            <td>
              <div style="display: flex; gap: 6px; align-items: center; flex-wrap: nowrap;">
                <button class="hist-action-btn hist-action-bill btn-reprint" data-id="${this.escapeHtml(o.id)}" style="height: 30px; padding: 0 11px; font-size: 11.5px; font-weight: 700; border-radius: 999px; border: 1px solid #dbeafe; background: #f8fafc; color: #1e293b; display: inline-flex; align-items: center; justify-content: center; gap: 5px; cursor: pointer; white-space: nowrap; box-shadow: 0 1px 2px rgba(15,23,42,0.04);" title="Print Customer Bill Receipt">
                  <i class="fa-solid fa-print" style="color: #2563eb; font-size: 11.5px;"></i> Bill
                </button>
                <button class="hist-action-btn hist-btn-kot" data-id="${this.escapeHtml(o.id)}" style="height: 30px; padding: 0 11px; font-size: 11.5px; font-weight: 700; border-radius: 999px; border: 1px solid #cbd5e1; background: #ffffff; color: #1e293b; display: inline-flex; align-items: center; justify-content: center; gap: 5px; cursor: pointer; white-space: nowrap; box-shadow: 0 1px 2px rgba(15,23,42,0.04);" title="Print Kitchen KOT Slip">
                  <i class="fa-solid fa-receipt" style="color: #475569; font-size: 11.5px;"></i> KOT
                </button>
                ${o.status === "Completed" ? `
                  <button class="hist-action-btn btn-recall-hist" data-id="${this.escapeHtml(o.id)}" style="width: 30px; height: 30px; padding: 0; font-size: 11.5px; border-radius: 999px; border: 1px solid #dbeafe; background: #eff6ff; color: #2563eb; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;" title="Recall Back to Kitchen">
                    <i class="fa-solid fa-arrow-rotate-left"></i>
                  </button>
                ` : o.status !== "Cancelled" ? `
                  <button class="hist-action-btn btn-cancel-history" data-id="${this.escapeHtml(o.id)}" style="width: 30px; height: 30px; padding: 0; font-size: 11.5px; border-radius: 999px; border: 1px solid #fecaca; background: #fef2f2; color: #dc2626; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;" title="Cancel Order">
                    <i class="fa-solid fa-ban"></i>
                  </button>
                ` : ""}
              </div>
            </td>
          </tr>
        `;
      }).join("");
    }

    mount.innerHTML = `
      <div class="kds-history-toolbar">
        <div class="kds-segmented-pills" role="group" aria-label="History Filter">
          <button type="button" class="kds-segment-btn ${this.historyStatusFilter === 'all' ? 'active' : ''}" data-hist-filter="all">All (${orders.length})</button>
          <button type="button" class="kds-segment-btn ${this.historyStatusFilter === 'active' ? 'active' : ''}" data-hist-filter="active">Active (${m.allActive.length})</button>
          <button type="button" class="kds-segment-btn ${this.historyStatusFilter === 'completed' ? 'active' : ''}" data-hist-filter="completed">Completed</button>
          <button type="button" class="kds-segment-btn ${this.historyStatusFilter === 'cancelled' ? 'active' : ''}" data-hist-filter="cancelled">Cancelled</button>
        </div>
        <span style="font-size: 12px; font-weight: 750; color: #64748b;">Showing ${filtered.length} Ticket(s) • Avg Prep: <strong style="color:#059669;">${m.avgSpeedText}</strong></span>
      </div>

      <div class="table-container view-animate" style="max-height: calc(100vh - 230px); min-height: 360px; overflow-y: auto; border-radius: 16px; border: 1px solid #e2e8f0; background: #fff;">
        <table class="premium-table" style="font-size: 12.5px; margin: 0;">
          <thead style="position: sticky; top: 0; z-index: 2; background: #f8fafc;">
            <tr>
              <th>Order / Token</th>
              <th>Date & Time</th>
              <th>Customer</th>
              <th>Type</th>
              <th>Total Amount</th>
              <th>Status & Prep</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    `;

    mount.querySelectorAll("[data-hist-filter]").forEach(btn => {
      btn.onclick = () => {
        this.historyStatusFilter = btn.getAttribute("data-hist-filter") || "all";
        this.renderActiveTab();
      };
    });

    mount.querySelectorAll(".btn-reprint").forEach(btn => {
      btn.onclick = () => {
        const orderId = btn.getAttribute("data-id");
        const order = orders.find(o => o.id === orderId);
        if (order && window.views.pos && typeof window.views.pos.showReceiptModal === "function") {
          window.views.pos.showReceiptModal(order, false, "bill");
        } else if (window.views.counter && window.views.counter.showReceiptModal) {
          window.views.counter.showReceiptModal(orderId);
        }
      };
    });

    mount.querySelectorAll(".kds-btn-kot, .hist-btn-kot").forEach(btn => {
      btn.onclick = () => this.printKotSlip(btn.getAttribute("data-id"));
    });

    mount.querySelectorAll(".btn-recall-hist").forEach(btn => {
      btn.onclick = () => this.recallOrder(btn.getAttribute("data-id"), "Preparing");
    });

    mount.querySelectorAll(".btn-cancel-history").forEach(btn => {
      btn.onclick = () => this.confirmCancelOrder(btn.getAttribute("data-id"));
    });
  },

  // CARD GENERATOR FOR KANBAN LANES
  generateKdsCards(ordersList, lane, targetSeconds = 900) {
    if (ordersList.length === 0) {
      let emptyIcon = "fa-clock";
      let emptyTitle = "Queue Clear";
      let emptySub = "No incoming orders in this lane";
      let emptyTheme = "pending";

      if (lane === "Preparing") {
        emptyIcon = "fa-fire-burner";
        emptyTitle = "Line is Free";
        emptySub = "All stations prepped and waiting";
        emptyTheme = "preparing";
      } else if (lane === "Ready") {
        emptyIcon = "fa-bell-concierge";
        emptyTitle = "Pass is Clear";
        emptySub = "All ready tickets have been served";
        emptyTheme = "ready";
      }

      return `
        <div class="kds-empty-box ${emptyTheme}">
          <div class="kds-empty-emblem ${emptyTheme}">
            <i class="fa-solid ${emptyIcon}"></i>
          </div>
          <div class="kds-empty-title">${emptyTitle}</div>
          <div class="kds-empty-subtitle">${emptySub}</div>
        </div>
      `;
    }

    const now = this.getReferenceNow();

    return ordersList.map(order => {
      const formattedTime = new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const isPinned = Boolean(this.pinnedOrders[order.id]);

      let allItemsDone = true;
      const itemsList = order.items || [];
      const itemsHtml = itemsList.map((item, idx) => {
        const checkKey = `${order.id}_${idx}`;
        const isDone = this.checkedItems[checkKey] === true;
        if (!isDone) allItemsDone = false;
        const itemModifiers = this.parseModifiers(order.notes, item.name);

        return `
          <li class="kds-order-item-check ${isDone ? 'item-done' : ''}" data-check-key="${this.escapeHtml(checkKey)}">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div class="kds-check-box ${isDone ? 'checked' : ''}">
                <i class="fa-solid fa-check"></i>
              </div>
              <span class="kds-item-name">${this.escapeHtml(item.name)}</span>
              ${itemModifiers.map(mod => `<span class="kds-mod-pill ${mod.class}">${mod.label}</span>`).join("")}
            </div>
            <span class="kds-item-qty">x${Number(item.quantity) || 1}</span>
          </li>
        `;
      }).join("");

      if (itemsList.length === 0) allItemsDone = false;

      let actionBtnText = "Start Cooking";
      let nextStatus = "Preparing";
      let icon = "fa-fire-burner";
      let btnClass = "kds-btn-advance";

      if (lane === "Preparing") {
        actionBtnText = "Mark Ready";
        nextStatus = "Ready";
        icon = "fa-bell";
      } else if (lane === "Ready") {
        actionBtnText = "Bump / Complete";
        nextStatus = "Completed";
        icon = "fa-circle-check";
        btnClass = "kds-btn-advance kds-btn-bump-ready";
      }

      let isOverdue = false;
      let isOneMinLeft = false;
      let delayText = "";
      let timerLabelHtml = `<i class="fa-regular fa-clock" style="margin-right: 4px;"></i> Time Left:`;
      let timerText = "--:--";
      let timerClass = "kds-timer-countdown";
      let containerClass = "kds-timer-container";
      let progressPct = 0;

      if (lane === "Pending") {
        const created = new Date(order.createdAt);
        const elapsedSecs = Math.max(0, Math.floor((now - created) / 1000));
        const remainingSecs = Math.max(0, 15 - elapsedSecs);
        progressPct = Math.min(100, Math.round((elapsedSecs / 15) * 100));
        timerLabelHtml = `<i class="fa-regular fa-hourglass-half" style="margin-right: 4px; color: #f59e0b;"></i> Auto-Start:`;
        timerText = `${remainingSecs}s`;
      } else if (lane === "Preparing") {
        const autoPrepStartTime = new Date(order.createdAt).getTime() + 15 * 1000;
        const start = order.preparingStartedAt
          ? new Date(Math.min(new Date(order.preparingStartedAt).getTime(), autoPrepStartTime))
          : new Date(autoPrepStartTime);
        const elapsedSecs = Math.floor((now - start) / 1000);
        const remainingSecs = targetSeconds - elapsedSecs;
        progressPct = Math.min(100, Math.max(0, Math.round((elapsedSecs / targetSeconds) * 100)));
        const sla = this.formatSlaState(remainingSecs);
        isOverdue = sla.state === "overdue";
        isOneMinLeft = sla.state === "warn";
        delayText = sla.delayText;
        timerText = sla.timerText;
        timerClass = sla.timerClass;
        containerClass = sla.containerClass;
        if (isOverdue) {
          timerLabelHtml = `<i class="fa-solid fa-triangle-exclamation" style="margin-right: 4px; color: #e11d48;"></i> Overtime:`;
        } else if (isOneMinLeft) {
          timerLabelHtml = `<i class="fa-solid fa-hourglass-end" style="margin-right: 4px; color: #d97706;"></i> Nearing SLA:`;
        }
      } else if (lane === "Ready") {
        const readyTime = new Date(order.readyAt || order.createdAt);
        const elapsedReadyMins = Math.max(0, Math.floor((now - readyTime) / 60000));
        timerLabelHtml = `<i class="fa-solid fa-bell" style="margin-right: 4px; color: #10b981;"></i> At Pass:`;
        timerText = `${elapsedReadyMins}m ago`;
      }

      const typeLower = (order.type || "").toLowerCase();
      const pmLower = String(order.paymentMethod || "").toLowerCase();
      const isSwiggy = pmLower === "swiggy";
      const isZomato = pmLower === "zomato";
      const isTakeaway = typeLower.includes("takeaway") || typeLower.includes("parcel");
      const isDelivery = typeLower.includes("delivery");

      let orderTypeBadge = `<span class="kds-order-type dine-in">${order.tableNumber ? `Table ${this.escapeHtml(order.tableNumber)}` : 'Dine-in'}</span>`;
      if (isSwiggy) orderTypeBadge = `<span class="kds-order-type" style="background:#fff7ed; color:#ea580c; border:1px solid #fed7aa;">Swiggy 🛵</span>`;
      else if (isZomato) orderTypeBadge = `<span class="kds-order-type" style="background:#fff1f2; color:#e11d48; border:1px solid #fecdd3;">Zomato 🍽️</span>`;
      else if (isTakeaway) orderTypeBadge = `<span class="kds-order-type takeaway">Parcel 🛍️</span>`;
      else if (isDelivery) orderTypeBadge = `<span class="kds-order-type delivery">Delivery 🛵</span>`;

      const orderNotesModifiers = this.parseModifiers(order.notes);
      const checkedCount = itemsList.filter((_, i) => this.checkedItems[`${order.id}_${i}`] === true).length;
      const platedPct = itemsList.length > 0 ? Math.round((checkedCount / itemsList.length) * 100) : 0;

      return `
        <div class="kds-order-card ${allItemsDone ? 'all-items-done' : ''} ${isOverdue ? 'kds-card-overdue' : isOneMinLeft ? 'kds-card-warning' : ''} ${isPinned ? 'kds-pinned-card' : ''}" data-card-id="${this.escapeHtml(order.id)}">
          
          ${isOverdue ? `
            <div class="kds-overtime-pill">
              <span class="kds-overtime-tag"><i class="fa-solid fa-triangle-exclamation"></i> KITCHEN DELAY</span>
              <span class="kds-overtime-val">${delayText}</span>
            </div>
          ` : isOneMinLeft ? `
            <div class="kds-warning-pill">
              <span class="kds-warning-tag"><i class="fa-solid fa-hourglass-end"></i> NEARING TARGET</span>
              <span class="kds-warning-val">UNDER 2 MINS</span>
            </div>
          ` : ""}

          <div class="kds-order-top">
            <div style="display: flex; align-items: center; gap: 7px;">
              <button type="button" class="kds-card-pin-btn ${isPinned ? 'pinned' : ''}" data-pin-id="${this.escapeHtml(order.id)}" title="${isPinned ? 'Unpin ticket' : 'Pin Rush Ticket to top'}">
                <i class="fa-solid fa-thumbtack"></i>
              </button>
              <span class="kds-token-badge">TK #${this.escapeHtml(order.tokenNumber || 1)}</span>
              <span class="kds-order-num">#${this.escapeHtml(order.orderNumber)}</span>
            </div>
            <div style="display: flex; align-items: center; gap: 6px;">
              <span class="kds-order-time">${this.escapeHtml(formattedTime)}</span>
              ${orderTypeBadge}
            </div>
          </div>

          ${order.notes ? `
            <div class="kds-note-banner">
              <i class="fa-solid fa-triangle-exclamation"></i>
              <div style="display: flex; flex-direction: column; gap: 2px;">
                <span><strong>Kitchen Note:</strong> ${this.escapeHtml(order.notes)}</span>
                ${orderNotesModifiers.length > 0 ? `
                  <div style="display: flex; gap: 4px; flex-wrap: wrap; margin-top: 2px;">
                    ${orderNotesModifiers.map(mod => `<span class="kds-mod-pill ${mod.class}">${mod.label}</span>`).join("")}
                  </div>
                ` : ''}
              </div>
            </div>
          ` : ''}

          ${itemsList.length > 1 ? `
            <div style="width: 100%; height: 4px; background: #f1f5f9; border-radius: 4px; overflow: hidden; margin: 4px 0 6px 0;" title="Plated ${checkedCount}/${itemsList.length}">
              <div class="kds-prep-progress-fill" style="width: ${platedPct}%; height: 100%; background: ${allItemsDone ? '#10b981' : '#3b82f6'}; border-radius: 4px; transition: width 0.25s ease;"></div>
            </div>
          ` : ''}

          <ul class="kds-order-items">
            ${itemsHtml}
          </ul>

          <div class="kds-all-done-banner" style="display: ${allItemsDone ? 'flex' : 'none'}; justify-content:space-between; align-items:center; gap:8px;">
            <span><i class="fa-solid fa-circle-check"></i> All Items Ready!</span>
            ${lane !== "Ready" ? `<button type="button" onclick="views.orders.advanceOrder('${this.escapeHtml(order.id)}', '${nextStatus}')" style="border:none; background:#059669; color:#fff; font-size:10px; font-weight:800; padding:3px 9px; border-radius:6px; cursor:pointer;">Bump →</button>` : ""}
          </div>

          ${(order.customerName && order.customerName !== "Walk-in Customer") ? `
            <div style="font-size: 11px; color: #64748b; font-weight: 700; margin-bottom: 6px;">
              <i class="fa-regular fa-user" style="margin-right: 4px;"></i> ${this.escapeHtml(order.customerName)}
            </div>
          ` : ''}

          <div style="display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; margin-bottom: 6px; border-radius: 10px; background: ${(isSwiggy || isZomato) ? '#fff7ed' : '#f8fafc'}; border: 1px solid ${(isSwiggy || isZomato) ? '#fed7aa' : '#e2e8f0'}; font-size: 12px;">
            <span style="color: ${isZomato ? '#be123c' : isSwiggy ? '#c2410c' : '#64748b'}; font-weight: 700;">
              <i class="fa-solid ${(isSwiggy || isZomato) ? 'fa-motorcycle' : 'fa-receipt'}" style="color: ${isZomato ? '#e11d48' : isSwiggy ? '#ea580c' : '#2563eb'}; margin-right: 4px;"></i>${(isSwiggy || isZomato) ? `${this.escapeHtml(order.paymentMethod)} Ticket (Cost ₹${Math.round(Number(order.totalCOGS) || 0)})` : `Bill Amount (${this.escapeHtml(order.paymentMethod || "UPI")})`}
            </span>
            <span style="font-weight: 900; color: #0f172a; font-size: 13.5px;">
              ₹${Math.round(Number(order.total) || 0).toLocaleString("en-IN")}
            </span>
          </div>

          <div class="${containerClass}" data-timer-id="${this.escapeHtml(order.id)}">
            <span class="kds-timer-label">${timerLabelHtml}</span>
            <span class="${timerClass}" data-timer-val="${this.escapeHtml(order.id)}" data-lane="${lane}" data-created="${this.escapeHtml(order.createdAt)}" data-started="${this.escapeHtml(order.preparingStartedAt || '')}">${timerText}</span>
          </div>
          ${lane !== "Ready" ? `
            <div class="kds-card-progress-bar">
              <div class="kds-card-progress-fill ${isOverdue ? 'overdue' : isOneMinLeft ? 'warn' : ''}" data-progress-fill="${this.escapeHtml(order.id)}" style="width: ${progressPct}%;"></div>
            </div>
          ` : ''}
          
          <div class="kds-card-action-row">
            <button class="${btnClass}" data-id="${this.escapeHtml(order.id)}" data-next="${nextStatus}">
              <i class="fa-solid ${icon}"></i> ${actionBtnText}
            </button>
            <button class="kds-btn-kot" data-id="${this.escapeHtml(order.id)}" title="Print Kitchen KOT Slip">
              <i class="fa-solid fa-print"></i> KOT
            </button>
            ${lane === "Ready" ? `
              <button class="kds-btn-recall" data-id="${this.escapeHtml(order.id)}" data-prev="Preparing" title="Recall back to Cooking lane">
                <i class="fa-solid fa-arrow-rotate-left"></i> Recall
              </button>
            ` : `
              <button class="kds-btn-cancel" data-id="${this.escapeHtml(order.id)}" title="Void Order">
                <i class="fa-solid fa-ban"></i>
              </button>
            `}
          </div>
        </div>
      `;
    }).join("");
  },

  generateClosedKdsCards(ordersList) {
    if (ordersList.length === 0) {
      return `
        <div class="kds-empty-box completed">
          <div class="kds-empty-emblem completed">
            <i class="fa-solid fa-circle-check"></i>
          </div>
          <div class="kds-empty-title">No Closed Orders</div>
          <div class="kds-empty-subtitle">Completed or cancelled orders will appear here automatically</div>
        </div>
      `;
    }

    return ordersList.map(order => {
      const isCompleted = order.status === "Completed";
      const prepDuration = order.prepDurationSeconds ? `${Math.floor(order.prepDurationSeconds / 60)}m ${order.prepDurationSeconds % 60}s` : "";

      return `
        <div class="kds-closed-order-card ${isCompleted ? 'status-completed' : 'status-cancelled'}">
          <div class="kds-order-top">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="kds-token-badge ${isCompleted ? 'completed' : 'cancelled'}">TK #${this.escapeHtml(order.tokenNumber || 1)}</span>
              <span class="kds-order-num">#${this.escapeHtml(order.orderNumber)}</span>
            </div>
            <div style="display: flex; gap: 6px; align-items: center;">
              ${prepDuration ? `<span class="kds-prep-duration-badge"><i class="fa-solid fa-stopwatch"></i> ${prepDuration}</span>` : ""}
              <span class="badge ${isCompleted ? 'badge-completed' : 'badge-cancelled'}">${this.escapeHtml((order.status || "").toUpperCase())}</span>
            </div>
          </div>
          <div class="kds-closed-dish-wrap">
            ${(order.items || []).map(i => `<span class="kds-closed-dish-chip">${this.escapeHtml(i.name)} <strong class="kds-closed-dish-qty">x${Number(i.quantity) || 1}</strong></span>`).join("")}
          </div>
          <div class="kds-closed-card-footer">
            <span class="kds-closed-cust"><i class="fa-regular fa-user" style="color: #94a3b8; margin-right: 5px;"></i> ${this.escapeHtml(order.customerName || "Walk-in")}</span>
            ${isCompleted ? `
              <button class="kds-btn-recall" data-id="${this.escapeHtml(order.id)}" data-prev="Preparing" title="Recall order back to kitchen queue">
                <i class="fa-solid fa-arrow-rotate-left"></i> Re-open
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }).join("");
  },

  // FAST KITCHEN COMMANDS
  advanceOrder(orderId, nextStatus) {
    window.db.updateOrderStatus(orderId, nextStatus);
    window.showToast(`Order status updated to ${nextStatus}`, "success");
    this.renderActiveTab();
  },

  recallOrder(orderId, prevStatus = "Preparing") {
    window.db.updateOrderStatus(orderId, prevStatus);
    window.showToast(`Order #${orderId} recalled back to ${prevStatus}`, "info");
    this.renderActiveTab();
  },

  startAllPending() {
    const orders = window.db.get("orders") || [];
    const pending = orders.filter(o => o.status === "Pending");
    if (pending.length === 0) {
      window.showToast("No pending orders to start", "info");
      return;
    }
    pending.forEach(o => window.db.updateOrderStatus(o.id, "Preparing"));
    window.showToast(`Started cooking ${pending.length} orders`, "success");
    this.renderActiveTab();
  },

  bumpAllReady() {
    const orders = window.db.get("orders") || [];
    const ready = orders.filter(o => o.status === "Ready");
    if (ready.length === 0) {
      window.showToast("No ready orders to bump", "info");
      return;
    }
    ready.forEach(o => window.db.updateOrderStatus(o.id, "Completed"));
    window.showToast(`Completed and bumped ${ready.length} orders`, "success");
    this.renderActiveTab();
  },

  setStationFilter(catId) {
    this.stationFilter = catId;
    this.renderActiveTab();
  },

  toggleDishFilter(dishName) {
    this.dishFilter = this.dishFilter === dishName ? null : dishName;
    this.renderActiveTab();
  },

  toggleRushFilter() {
    this.rushOnlyFilter = !this.rushOnlyFilter;
    const btn = document.getElementById("btn-kds-rush-filter");
    if (btn) btn.className = `btn ${this.rushOnlyFilter ? 'btn-danger' : 'btn-secondary'} kds-util-btn`;
    this.renderActiveTab();
  },

  toggleExpoItem(checkKey) {
    this.checkedItems[checkKey] = !this.checkedItems[checkKey];
    this.saveCheckedItems();
    this.renderActiveTab();
  },

  markDishBatchDone(dishName) {
    const allOrders = window.db.get("orders") || [];
    let count = 0;
    allOrders.forEach(o => {
      if ((o.status === "Pending" || o.status === "Preparing") && Array.isArray(o.items)) {
        o.items.forEach((it, idx) => {
          if (it.name === dishName) {
            this.checkedItems[`${o.id}_${idx}`] = true;
            count += (Number(it.quantity) || 1);
          }
        });
      }
    });
    this.saveCheckedItems();
    window.showToast(`Marked ${count}x ${dishName} as prepared!`, "success");
    this.renderActiveTab();
  },

  // RECENTLY BUMPED MODAL
  showRecentlyBumpedModal() {
    const orders = window.db.get("orders") || [];
    const closed = orders.filter(o => o.status === "Completed" || o.status === "Cancelled").slice(0, 15);

    if (closed.length === 0) {
      window.showToast("No recently bumped orders to recall", "info");
      return;
    }

    const modalBody = `
      <div style="max-height: 400px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px;">
        ${closed.map(o => {
          const formattedTime = new Date(o.updatedAt || o.completedAt || o.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const isCompleted = o.status === "Completed";
          return `
            <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 12px; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px;">
              <div>
                <div style="font-weight: 850; font-size: 13.5px; color: var(--text-dark);">
                  TK #${this.escapeHtml(o.tokenNumber || 1)} (#${this.escapeHtml(o.orderNumber)})
                  <span class="badge ${isCompleted ? 'badge-completed' : 'badge-cancelled'}" style="margin-left: 6px;">${this.escapeHtml(o.status)}</span>
                </div>
                <div style="font-size: 11.5px; color: var(--text-muted); margin-top: 2px;">
                  ${(o.items || []).map(i => `${this.escapeHtml(i.name)} (x${Number(i.quantity) || 1})`).join(", ")}
                </div>
                <div style="font-size: 11px; color: #64748b; margin-top: 2px;">
                  Bumped at: ${this.escapeHtml(formattedTime)} • ${this.escapeHtml(o.customerName || "Walk-in")}
                </div>
              </div>
              <button type="button" class="btn btn-secondary" data-modal-recall="${this.escapeHtml(o.id)}" style="border-radius: 8px; padding: 6px 12px; font-size: 11.5px; font-weight: 800; flex-shrink:0;">
                <i class="fa-solid fa-arrow-rotate-left" style="color: #2563eb;"></i> Recall
              </button>
            </div>
          `;
        }).join("")}
      </div>
    `;

    window.customModal.show({
      title: "Recently Bumped Orders (Recall)",
      bodyHtml: modalBody,
      hideFooter: true
    });

    setTimeout(() => {
      document.querySelectorAll("[data-modal-recall]").forEach(btn => {
        btn.onclick = () => {
          this.recallOrder(btn.getAttribute("data-modal-recall"));
          window.customModal.hide();
        };
      });
    }, 0);
  },

  // 4. KOT THERMAL PRINT GENERATOR
  printKotSlip(orderId) {
    const orders = window.db.get("orders") || [];
    const order = orders.find(o => o.id === orderId);
    if (!order) return;

    const settings = window.db.get("settings") || {};
    const restaurantName = settings.restaurantName || "Crust & Chilly";
    const timeStr = new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const itemsHtml = (order.items || []).map(item => `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; font-size: 13px; font-weight: 800; padding: 4px 0; border-bottom: 1px dashed #000;">
        <div style="flex: 1;">
          <span>${this.escapeHtml(item.name)}</span>
          ${item.note ? `<div style="font-size: 11px; font-weight: 700; margin-top: 2px;">* Note: ${this.escapeHtml(item.note)}</div>` : ""}
        </div>
        <span style="font-size: 15px; flex-shrink: 0;">x${Number(item.quantity) || 1}</span>
      </div>
    `).join("");

    const kotHtml = `
      <div id="kot-print-area" style="font-family: 'Courier New', monospace; font-size: 12.5px; color: #000; background: #fff; padding: 14px; line-height: 1.4;">
        <div style="text-align: center; margin-bottom: 8px;">
          <h2 style="font-size: 15px; font-weight: 900; margin: 0;">*** KITCHEN ORDER TICKET (KOT) ***</h2>
          <p style="font-size: 11.5px; margin: 2px 0; font-weight: 700;">${this.escapeHtml(restaurantName.toUpperCase())}</p>
        </div>

        <div style="border-top: 1.5px dashed #000; border-bottom: 1.5px dashed #000; padding: 6px 0; margin-bottom: 8px; font-size: 12.5px;">
          <div style="display: flex; justify-content: space-between; font-size: 16px; font-weight: 900;">
            <span>TOKEN: #${this.escapeHtml(order.tokenNumber || 1)}</span>
            <span>ORDER #${this.escapeHtml(order.orderNumber || order.id)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 3px;">
            <span>Type: <strong>${this.escapeHtml(order.type || "Dine-in")}</strong></span>
            <span>Time: <strong>${this.escapeHtml(timeStr)}</strong></span>
          </div>
          ${order.tableNumber ? `<div style="margin-top: 2px; font-weight: 800;">Table: ${this.escapeHtml(order.tableNumber)}</div>` : ''}
        </div>

        <div style="margin-bottom: 10px;">
          <div style="font-weight: 800; margin-bottom: 4px; font-size: 12px;">ITEMS TO PREPARE:</div>
          ${itemsHtml}
        </div>

        ${order.notes ? `
          <div style="border: 1px solid #000; padding: 6px; margin-bottom: 8px; font-weight: 700; font-size: 12px;">
            KITCHEN NOTE: ${this.escapeHtml(order.notes)}
          </div>
        ` : ''}

        <div style="text-align: center; margin-top: 12px; font-size: 11px;">
          Chef Stamp / Cook Initials: _______________
        </div>
      </div>
      <style>
        @media print {
          @page { margin: 0 !important; size: 80mm auto; }
          html, body { background: #fff !important; color: #000 !important; margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; }
          * { color: #000 !important; text-shadow: none !important; box-shadow: none !important; }
          #app-container, .main-workspace, .sidebar, .top-header, .toast-container, .modal-header, .modal-footer, .no-print { display: none !important; }
          #modal-container, .modal-overlay { position: static !important; width: 100% !important; height: auto !important; min-height: 0 !important; background: #fff !important; backdrop-filter: none !important; padding: 0 !important; margin: 0 !important; display: block !important; }
          #modal-container .modal-content, .modal-content { border: none !important; box-shadow: none !important; background: #fff !important; width: 100% !important; max-width: 100% !important; padding: 0 !important; margin: 0 !important; border-radius: 0 !important; transform: none !important; }
          #modal-container .modal-body, .modal-body { padding: 0 !important; margin: 0 !important; background: #fff !important; max-height: none !important; overflow: visible !important; }
          #kot-print-area { width: 72mm !important; max-width: 72mm !important; margin: 0 auto !important; padding: 2mm 3mm !important; box-sizing: border-box !important; border: none !important; }
        }
      </style>
    `;

    window.customModal.show({
      title: `Kitchen Order Ticket (KOT) #${this.escapeHtml(order.orderNumber || order.id)}`,
      bodyHtml: kotHtml,
      confirmText: "Print KOT",
      cancelText: "Close",
      onConfirm: () => {
        window.print();
        return true;
      }
    });
  },

  // 5. IN-PLACE LIVE TIMER LOOP (ZERO FLICKERING)
  startGlobalTimerLoop() {
    if (this.timerInterval) clearInterval(this.timerInterval);

    this.timerInterval = setInterval(() => {
      if (!window.app || window.app.activeView !== "orders") return;
      this.updateLiveClockDisplay();
      if (this.activeSubTab !== "kds") return;

      const settings = window.db.get("settings") || {};
      const targetMinutes = Number(settings.targetPrepMinutes) || 15;
      const targetSeconds = targetMinutes * 60;
      const now = this.getReferenceNow();
      let needTransition = false;

      document.querySelectorAll("[data-timer-val]").forEach(el => {
        const lane = el.getAttribute("data-lane");
        const createdStr = el.getAttribute("data-created");
        const startedStr = el.getAttribute("data-started");
        const orderId = el.getAttribute("data-timer-val");

        if (lane === "Pending") {
          const created = new Date(createdStr);
          const elapsedSecs = Math.max(0, Math.floor((now - created) / 1000));
          const remainingSecs = Math.max(0, 15 - elapsedSecs);
          el.textContent = `${remainingSecs}s`;

          const pendingPct = Math.min(100, Math.round((elapsedSecs / 15) * 100));
          const pendingFill = document.querySelector(`[data-progress-fill="${orderId}"]`);
          if (pendingFill) pendingFill.style.width = `${pendingPct}%`;
          if (remainingSecs === 0) needTransition = true;
        } else if (lane === "Preparing") {
          const autoPrepStartTime = new Date(createdStr).getTime() + 15 * 1000;
          const start = startedStr
            ? new Date(Math.min(new Date(startedStr).getTime(), autoPrepStartTime))
            : new Date(autoPrepStartTime);
          const elapsedSecs = Math.floor((now - start) / 1000);
          const remainingSecs = targetSeconds - elapsedSecs;
          const progressPct = Math.min(100, Math.max(0, Math.round((elapsedSecs / targetSeconds) * 100)));

          const fillEl = document.querySelector(`[data-progress-fill="${orderId}"]`);
          if (fillEl) fillEl.style.width = `${progressPct}%`;

          const container = document.querySelector(`[data-timer-id="${orderId}"]`);
          const card = document.querySelector(`[data-card-id="${orderId}"]`);
          const sla = this.formatSlaState(remainingSecs);

          el.textContent = sla.timerText;
          el.className = sla.timerClass;
          if (container) container.className = sla.containerClass;
          if (fillEl) fillEl.className = sla.fillClass;
          if (card) {
            card.classList.toggle("kds-card-overdue", sla.state === "overdue");
            card.classList.toggle("kds-card-warning", sla.state === "warn");
          }
        }
      });

      if (needTransition) {
        if (window.db && typeof window.db.processAutoOrderTransitions === "function") {
          window.db.processAutoOrderTransitions();
        }
        this.renderActiveTab();
      }
    }, 1000);
  }
};
