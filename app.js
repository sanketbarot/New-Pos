// Crust & Chilly POS - Root SPA Controller & Router
// Manages authentication flow, routing transitions, role restrictions, and global layout.

// Global runtime crash guards so unexpected errors never freeze the POS UI
(function installGlobalCrashGuards() {
  if (window.__ccCrashGuardsInstalled) return;
  window.__ccCrashGuardsInstalled = true;

  let lastErrorToastAt = 0;
  const isBenignBrowserNoise = (errMsg) => {
    const s = String(errMsg || "");
    return s.includes("ResizeObserver loop") || s === "Script error.";
  };

  const notifySafeRecovery = (errMsg) => {
    if (isBenignBrowserNoise(errMsg)) return;
    console.error("[POS Crash Guard]", errMsg);
    const now = Date.now();
    if (now - lastErrorToastAt > 5000 && typeof window.showToast === "function") {
      lastErrorToastAt = now;
      window.showToast("Recovered from an unexpected glitch. App is safe and running.", "info");
    }
  };

  window.addEventListener("error", (event) => {
    if (!event) return;
    const msg = event.message || (event.error && event.error.message) || "";
    if (isBenignBrowserNoise(msg)) return;
    notifySafeRecovery(msg || event.error || "Unknown script error");
  });

  window.addEventListener("unhandledrejection", (event) => {
    if (!event) return;
    const reason = event.reason;
    const msg = (reason && reason.message) ? reason.message : String(reason || "");
    if (!isBenignBrowserNoise(msg)) {
      console.warn("[POS Promise Guard]", reason);
    }
    event.preventDefault();
  });
})();

// Global toast notifier helper (XSS-safe text rendering)
window.showToast = function (message, type = "success") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;

  let icon = "fa-circle-check";
  if (type === "error") icon = "fa-circle-exclamation";
  if (type === "info") icon = "fa-circle-info";

  const safeMsg = typeof window.escapeHtml === "function" ? window.escapeHtml(message) : String(message || "");
  toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${safeMsg}</span>`;
  container.appendChild(toast);

  // Animate slide-out and remove toast after 3 seconds
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(100%)";
    toast.style.transition = "all 0.4s cubic-bezier(0.4, 0, 0.2, 1)";
    setTimeout(() => {
      toast.remove();
    }, 400);
  }, 3000);
};

// Global Modal utility helper
window.customModal = {
  element: null,
  confirmBtn: null,
  cancelBtn: null,
  closeBtn: null,
  body: null,
  title: null,
  onConfirmCallback: null,
  onCancelCallback: null,

  init() {
    this.element = document.getElementById("modal-container");
    this.confirmBtn = document.getElementById("modal-submit-btn");
    this.cancelBtn = document.getElementById("modal-cancel-btn");
    this.closeBtn = document.getElementById("modal-close-btn");
    this.title = document.getElementById("modal-title");
    this.body = document.getElementById("modal-body");

    // Close listeners
    const closeHandler = () => {
      const cb = this.onCancelCallback;
      this.onCancelCallback = null;
      if (cb) {
        try {
          cb();
        } catch (e) {
          console.error("Modal cancel handler error:", e);
        }
      }
      this.hide();
    };
    if (this.closeBtn) this.closeBtn.onclick = closeHandler;
    if (this.cancelBtn) this.cancelBtn.onclick = closeHandler;

    // Confirm listener
    if (this.confirmBtn) {
      this.confirmBtn.onclick = () => {
        try {
          if (this.onConfirmCallback) {
            // If confirm returns false, don't close the modal
            const result = this.onConfirmCallback();
            if (result === false) return;
          }
        } catch (e) {
          console.error("Modal confirm handler error:", e);
          if (typeof window.showToast === "function") {
            window.showToast("Action could not be completed. Please try again.", "error");
          }
          return;
        }
        this.onCancelCallback = null;
        this.hide();
      };
    }

    if (!this._escBound) {
      this._escBound = true;
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this.element && this.element.classList.contains("active")) {
          closeHandler();
        }
      });
    }
  },

  show({ title, bodyHtml, onConfirm, onCancel, confirmText = "Confirm", cancelText = "Cancel", hideFooter = false, modalClass = "" }) {
    if (!this.element) this.init();

    this.title.textContent = title;
    this.body.innerHTML = bodyHtml;

    this.onConfirmCallback = onConfirm;
    this.onCancelCallback = onCancel;

    this.confirmBtn.innerHTML = confirmText;
    this.cancelBtn.innerHTML = cancelText;

    const footer = document.getElementById("modal-footer");
    if (footer) {
      footer.style.display = hideFooter ? "none" : "flex";
    }
    this.element.classList.toggle("modal-hide-footer", Boolean(hideFooter));
    this.element.classList.remove("modal-wide-hub");
    if (modalClass) {
      String(modalClass).split(/\s+/).filter(Boolean).forEach(cls => this.element.classList.add(cls));
    }

    this.element.classList.add("active");
  },

  hide() {
    if (this.element) {
      this.element.classList.remove("active", "modal-hide-footer", "modal-wide-hub");
    }
    if (window.businessIntel && typeof window.businessIntel.handleModalClosed === "function") {
      window.businessIntel.handleModalClosed();
    }
  },

  prompt({ title = "Enter Value", label = "", value = "", type = "text", placeholder = "", min = "", max = "", step = "any", confirmText = "Save", cancelText = "Cancel", onSubmit }) {
    const safeValStr = String(value !== undefined && value !== null ? value : "");
    const safeVal = window.escapeHtml ? window.escapeHtml(safeValStr) : safeValStr;
    const safeLabel = window.escapeHtml ? window.escapeHtml(String(label || "")) : String(label || "");
    const attrs = [
      `type="${type}"`,
      `id="custom-modal-prompt-input"`,
      `class="form-input"`,
      `value="${safeVal}"`,
      placeholder ? `placeholder="${window.escapeHtml ? window.escapeHtml(placeholder) : placeholder}"` : "",
      min !== "" ? `min="${min}"` : "",
      max !== "" ? `max="${max}"` : "",
      type === "number" ? `step="${step}"` : "",
      `style="height: 40px; font-size: 14px; font-weight: 700; border-radius: 10px;"`
    ].filter(Boolean).join(" ");

    const bodyHtml = `
      <div style="display: flex; flex-direction: column; gap: 8px;">
        ${safeLabel ? `<label class="form-label" for="custom-modal-prompt-input" style="font-size: 13px; font-weight: 700; color: var(--text-dark); margin: 0;">${safeLabel}</label>` : ""}
        <input ${attrs}>
      </div>
    `;

    this.show({
      title,
      bodyHtml,
      confirmText,
      cancelText,
      onConfirm: () => {
        const inp = document.getElementById("custom-modal-prompt-input");
        const val = inp ? inp.value : "";
        if (typeof onSubmit === "function") {
          return onSubmit(val);
        }
        return true;
      }
    });

    setTimeout(() => {
      const inp = document.getElementById("custom-modal-prompt-input");
      if (inp) {
        inp.focus();
        if (typeof inp.select === "function") inp.select();
        inp.onkeydown = (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (this.confirmBtn) this.confirmBtn.click();
          }
        };
      }
    }, 30);
  },

  confirm({ title = "Confirm Action", message = "Are you sure?", confirmText = "Confirm", cancelText = "Cancel", danger = false, onConfirm }) {
    const safeMsg = window.escapeHtml ? window.escapeHtml(String(message || "")) : String(message || "");
    const bodyHtml = `
      <div style="display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px; border-radius: 12px; background: ${danger ? '#fef2f2' : '#f8fafc'}; border: 1px solid ${danger ? '#fecaca' : '#e2e8f0'};">
        <i class="fa-solid ${danger ? 'fa-triangle-exclamation' : 'fa-circle-question'}" style="font-size: 18px; color: ${danger ? '#dc2626' : '#2563eb'}; margin-top: 2px;"></i>
        <div style="font-size: 13px; font-weight: 600; color: #1e293b; line-height: 1.5;">${safeMsg}</div>
      </div>
    `;
    this.show({
      title,
      bodyHtml,
      confirmText,
      cancelText,
      onConfirm
    });
  }
};

// Clean Light Mode Theme Enforcement (Dark mode removed per user request)
try {
  localStorage.removeItem("cc_pos_theme");
  document.body.removeAttribute("data-theme");
} catch (e) { }

// Initialize views object namespace safely
window.views = window.views || {};

// App Controller Core Namespace
const app = {
  currentUser: null,
  activeView: null,

  init() {
    window.app = this; // Expose on window for db & external callbacks
    window.customModal.init();
    try {
      localStorage.removeItem("cc_pos_theme");
      document.body.removeAttribute("data-theme");
    } catch (e) { }

    // Bind Session authentication
    const loginForm = document.getElementById("login-form");
    const errorEl = document.getElementById("login-error-msg");
    const userField = document.getElementById("login-username");
    const passField = document.getElementById("login-password");

    const clearError = () => {
      if (errorEl) {
        errorEl.style.display = "none";
        errorEl.textContent = "";
      }
    };
    if (userField) userField.oninput = clearError;
    if (passField) passField.oninput = clearError;

    if (loginForm) {
      loginForm.onsubmit = async (e) => {
        e.preventDefault();
        clearError();
        const uVal = userField ? userField.value : "";
        const pVal = passField ? passField.value : "";

        const authResult = (typeof window.db.loginAsync === "function")
          ? await window.db.loginAsync(uVal, pVal)
          : window.db.login(uVal, pVal);
        if (authResult.success) {
          this.runAppSession();
        } else {
          const msg = authResult.message || "Invalid username or password. Please check credentials.";
          const safeMsg = typeof window.escapeHtml === "function" ? window.escapeHtml(msg) : msg;
          if (errorEl) {
            errorEl.style.display = "block";
            errorEl.innerHTML = `<i class="fa-solid fa-circle-exclamation"></i> ${safeMsg}`;
          }
          window.showToast(msg, "error");
        }
      };
    }

    // Toggle show/hide password view
    const togglePassBtn = document.getElementById("btn-toggle-password");
    if (togglePassBtn) {
      togglePassBtn.onclick = () => {
        const passInput = document.getElementById("login-password");
        const passIcon = document.getElementById("toggle-password-icon");
        if (passInput.type === "password") {
          passInput.type = "text";
          passIcon.className = "fa-solid fa-eye-slash";
        } else {
          passInput.type = "password";
          passIcon.className = "fa-solid fa-eye";
        }
      };
    }

    // Logout trigger
    const logoutBtn = document.getElementById("logout-button");
    if (logoutBtn) {
      logoutBtn.onclick = () => {
        window.db.logout();
        window.showToast("Session logged out successfully.", "info");
        this.showLogin();
      };
    }

    // Setup Cloud Sync status listeners
    this.setupCloudSyncUI();

    // Setup global reactive db-update & cross-tab storage listeners (Real-Time Zero-Refresh Sync)
    let _dbSyncTimer = null;
    const _pendingKeys = new Set();
    const scheduleReactiveRefresh = (key, source = "local") => {
      if (key) _pendingKeys.add(key);
      clearTimeout(_dbSyncTimer);
      _dbSyncTimer = setTimeout(() => {
        const keys = Array.from(_pendingKeys);
        _pendingKeys.clear();
        this.updateSidebarSummary();
        if (window.businessIntel && typeof window.businessIntel.refreshAll === "function") {
          try { window.businessIntel.refreshAll(); } catch (e) { }
        }
        const relevant = keys.some(k => ["orders", "products", "categories", "expenses", "purchases", "ingredients", "settings"].includes(k));
        if (!relevant) return;

        if (keys.includes("orders")) {
          this.checkAndNotifyNewOrders();
        }
        this.refreshActiveViewLive(keys);
      }, 40);
    };

    window.addEventListener("db-update", (e) => {
      const detail = e.detail || {};
      if (detail.source === "cloud") {
        this.onCloudUpdate(detail.key, detail.val);
        if (window.businessIntel && typeof window.businessIntel.refreshAll === "function") {
          try { window.businessIntel.refreshAll(); } catch (err) { }
        }
      } else {
        scheduleReactiveRefresh(detail.key, "local");
      }
    });

    // Cross-tab real-time sync (updates open Dashboard/Reports/KDS tabs without refresh)
    window.addEventListener("storage", (e) => {
      if (!e.key || !e.key.startsWith("new_pos_")) return;
      const key = e.key.slice("new_pos_".length);
      scheduleReactiveRefresh(key, "tab");
    });

    // Check session on startup
    this.runAppSession();

    // Bind route listener
    window.onhashchange = () => this.route();

    // Setup Sidebar v2.0 interactive collapse, keyboard shortcuts & quick dock
    this.setupSidebarEnhancements();

    // Setup PWA Service Worker and Install Prompts
    this.setupPWA();

    // Start header timer
    this.startHeaderTimer();
  },

  setupSidebarEnhancements() {
    if (this._sidebarEnhReady) return;
    this._sidebarEnhReady = true;

    const sidebar = document.getElementById("app-sidebar") || document.querySelector(".sidebar");
    const btnCollapse = document.getElementById("btn-sidebar-collapse");
    const iconCollapse = document.getElementById("icon-sidebar-collapse");

    const applyCollapseState = (collapsed) => {
      if (!sidebar) return;
      if (collapsed) {
        sidebar.classList.add("sidebar-collapsed");
        if (iconCollapse) iconCollapse.className = "fa-solid fa-angles-right";
      } else {
        sidebar.classList.remove("sidebar-collapsed");
        if (iconCollapse) iconCollapse.className = "fa-solid fa-angles-left";
      }
    };

    try {
      applyCollapseState(localStorage.getItem("crust_sidebar_collapsed") === "true");
    } catch (e) { }

    if (btnCollapse) {
      btnCollapse.onclick = () => {
        const next = !(sidebar && sidebar.classList.contains("sidebar-collapsed"));
        applyCollapseState(next);
        try { localStorage.setItem("crust_sidebar_collapsed", next ? "true" : "false"); } catch (e) { }
      };
    }

    // Sidebar Register Pulse Mode Switcher (Sales | Cash | Profit)
    let savedMode = "sales";
    try {
      const m = localStorage.getItem("crust_sidebar_pulse_mode");
      if (m === "sales" || m === "profit") savedMode = m;
    } catch (e) { }
    this._sidebarPulseMode = savedMode;
    const pulseTabsWrap = document.getElementById("sidebar-pulse-tabs");
    if (pulseTabsWrap && typeof pulseTabsWrap.querySelectorAll === "function") {
      const tabs = pulseTabsWrap.querySelectorAll(".sidebar-pulse-tab");
      const syncTabBtns = (activeMode) => {
        Array.prototype.forEach.call(tabs, (b) => {
          if (!b || !b.classList) return;
          if (b.dataset && b.dataset.pmode === activeMode) b.classList.add("active");
          else b.classList.remove("active");
        });
      };
      syncTabBtns(this._sidebarPulseMode);
      Array.prototype.forEach.call(tabs, (btn) => {
        btn.onclick = (e) => {
          if (e && typeof e.stopPropagation === "function") e.stopPropagation();
          const nextMode = (btn.dataset && btn.dataset.pmode) || "sales";
          this._sidebarPulseMode = nextMode;
          syncTabBtns(nextMode);
          try { localStorage.setItem("crust_sidebar_pulse_mode", nextMode); } catch (err) { }
          this.updateSidebarSummary();
        };
      });
    }

    // Global Alt+1..6 Quick Navigation Shortcuts
    const shortcutRoutes = ["dashboard", "pos", "orders", "menu", "counter", "reports"];
    document.addEventListener("keydown", (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      const idx = parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < shortcutRoutes.length && this.currentUser) {
        e.preventDefault();
        this.switchView(shortcutRoutes[idx]);
      }
    });
  },

  setupCloudSyncUI() {
    const handleStatus = (status, message) => {
      const pill = document.getElementById("cloud-sync-pill");
      const icon = document.getElementById("cloud-sync-icon");
      const text = document.getElementById("cloud-sync-text");
      const posPill = document.getElementById("pos-cloud-sync-pill");
      const posIcon = document.getElementById("pos-cloud-sync-icon");
      const posText = document.getElementById("pos-cloud-sync-text");

      const apply = (p, i, t) => {
        if (!p || !i || !t) return;
        p.className = `cloud-sync-pill ${status}`;
        if (status === "connected") {
          i.style.color = "#10b981"; // Emerald green
          i.className = "fa-solid fa-circle";
          t.textContent = "Cloud Synced";
          p.title = "Cloud sync active on live domain. All devices (Laptop & PC) are real-time connected.";
        } else if (status === "local-only") {
          i.style.color = "#3b82f6"; // Blue
          i.className = "fa-solid fa-laptop-code";
          t.textContent = "Local Only (Cloud Off)";
          p.title = "Local test environment. Live Firebase sync is isolated so local test data never touches production database.";
        } else if (status === "permission-denied") {
          i.style.color = "#ef4444"; // Red
          i.className = "fa-solid fa-triangle-exclamation";
          t.textContent = "Rules Permission Denied";
          p.title = "Firebase Firestore Rules need to be updated in Firebase Console. Click for help.";
        } else if (status === "connecting") {
          i.style.color = "#f59e0b"; // Amber
          i.className = "fa-solid fa-circle-notch fa-spin";
          t.textContent = "Syncing...";
          p.title = "Connecting to Cloud Firestore...";
        } else {
          i.style.color = "#ef4444";
          i.className = "fa-solid fa-circle-exclamation";
          t.textContent = "Sync Offline";
          p.title = message || "Could not connect to cloud";
        }
      };

      apply(pill, icon, text);
      apply(posPill, posIcon, posText);
    };

    window.addEventListener("cloud-sync-status", (e) => {
      const { status, message } = e.detail || {};
      handleStatus(status, message);
    });

    // Initial status apply
    handleStatus(window.cloudSyncStatus || "connecting", window.cloudSyncMessage || "");

    // Click handler for help modal when status is clicked
    const openHelp = () => {
      const isDenied = window.cloudSyncStatus === "permission-denied";
      const isAdminUser = this.currentUser && this.currentUser.role === "admin";
      window.customModal.show({
        title: isDenied ? "Firebase Firestore Permission Required" : "Cloud Sync Status",
        bodyHtml: `
          <div style="font-size: 13.5px; line-height: 1.6; color: var(--text-dark);">
            <div style="margin-bottom: 12px; padding: 10px 14px; border-radius: 12px; background: ${isDenied ? '#fee2e2' : '#ecfdf5'}; color: ${isDenied ? '#991b1b' : '#065f46'}; font-weight: 700;">
              <i class="fa-solid ${isDenied ? 'fa-triangle-exclamation' : 'fa-circle-check'}"></i>
              ${isDenied ? 'Firestore Rules Denied: Multi-device sync is paused until rules are updated.' : 'Firestore Cloud is connected and synchronizing live!'}
            </div>
            ${isDenied ? (isAdminUser ? `
              <p style="margin-bottom: 8px;"><strong>Laptop and PC વચ્ચે ડેટા સિંક કરવા માટે Firebase Console માં આ 1 મિનિટનું સેટિંગ કરો:</strong></p>
              <ol style="padding-left: 20px; margin-bottom: 14px; color: var(--text-muted);">
                <li><a href="https://console.firebase.google.com/" target="_blank" rel="noopener noreferrer" style="color: #2563eb; font-weight: 700; text-decoration: underline;">Firebase Console</a> ખોલો અને <strong>crust-chilly-new-pos</strong> પ્રોજેક્ટ પસંદ કરો.</li>
                <li>ડાબી બાજુએ <strong>Firestore Database</strong> પર ક્લિક કરો.</li>
                <li>ઉપર <strong>Rules</strong> ટેબ પર ક્લિક કરો.</li>
                <li>ત્યાં રહેલા રૂલ્સ અપડેટ કરીને <strong>Publish</strong> કરો અને પેજ રિફ્રેશ કરો.</li>
              </ol>
            ` : `
              <p style="color: var(--text-muted);">Cloud sync permissions need administrator attention. Please contact the store admin.</p>
            `) : `
              <p>તમારું POS System Google Firebase Firestore Cloud સાથે લાઈવ જોડાયેલું છે. લેપટોપ અથવા પીસી પરથી જે પણ બિલ બનશે તે તરત જ બંને ડીવાઈસ પર દેખાશે.</p>
            `}
          </div>
        `,
        confirmText: "Close",
        hideFooter: false
      });
    };

    const pill = document.getElementById("cloud-sync-pill");
    if (pill) pill.onclick = openHelp;
  },

  deferredInstallPrompt: null,

  setupPWA() {
    // 1. Register Service Worker for PWA with Auto-Update Detection
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
          .then((reg) => {
            console.log("[PWA] Service Worker registered with scope:", reg.scope);

            const applyOrPromptUpdate = () => {
              const hasActiveCart = Boolean(window.views && window.views.pos && Array.isArray(window.views.pos.cart) && window.views.pos.cart.length > 0);
              if (reg.waiting) {
                if (!hasActiveCart) {
                  reg.waiting.postMessage({ type: "SKIP_WAITING" });
                } else {
                  this.showPwaUpdateBanner(reg);
                }
              }
            };

            applyOrPromptUpdate();

            reg.addEventListener("updatefound", () => {
              const newWorker = reg.installing;
              if (!newWorker) return;
              newWorker.addEventListener("statechange", () => {
                if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
                  applyOrPromptUpdate();
                }
              });
            });

            // Check for new updates on tab focus and every 60 seconds
            document.addEventListener("visibilitychange", () => {
              if (document.visibilityState === "visible") {
                reg.update().catch(() => { });
              }
            });
            setInterval(() => {
              reg.update().catch(() => { });
            }, 60000);
          })
          .catch((err) => {
            console.warn("[PWA] Service Worker registration failed:", err);
          });
      });

      let refreshing = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
    }

    this.setupOrderNotificationUI();

    // 2. Capture install prompt on Desktop & Android Chrome/Edge
    const installBtn = document.getElementById("btn-pwa-install");
    const mobileInstallBtn = document.getElementById("mobile-btn-pwa-install");

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      this.deferredInstallPrompt = e;
      if (installBtn) installBtn.style.display = "inline-flex";
      console.log("[PWA] beforeinstallprompt event captured and ready");
    });

    const triggerInstall = () => {
      if (this.deferredInstallPrompt) {
        this.deferredInstallPrompt.prompt();
        this.deferredInstallPrompt.userChoice.then((choiceResult) => {
          if (choiceResult.outcome === "accepted") {
            window.showToast("Thank you for installing Crust & Chilly App!", "success");
            if (installBtn) installBtn.style.display = "none";
          }
          this.deferredInstallPrompt = null;
        });
      } else {
        // Fallback guidance for iOS Safari or other browsers
        const isIos = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
        const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;

        if (isStandalone) {
          window.showToast("App is already installed and running!", "info");
          return;
        }

        window.customModal.show({
          title: "Install Crust & Chilly App",
          bodyHtml: isIos ? `
            <div style="font-size: 13.5px; line-height: 1.6; color: var(--text-dark);">
              <div style="margin-bottom: 12px; padding: 10px 14px; border-radius: 12px; background: #eff6ff; color: #1e40af; font-weight: 700;">
                <i class="fa-solid fa-mobile-screen"></i> iPhone / iPad પર એપ બનાવવાની રીત:
              </div>
              <ol style="padding-left: 20px; margin: 10px 0; color: var(--text-muted);">
                <li>Safari બ્રાઉઝરમાં નીચે <strong>Share બટન</strong> (<i class="fa-solid fa-arrow-up-from-bracket"></i>) દબાવો.</li>
                <li>નીચે સ્ક્રોલ કરીને <strong>"Add to Home Screen"</strong> (<i class="fa-solid fa-plus-square"></i>) પસંદ કરો.</li>
                <li>ઉપર ખૂણામાં <strong>"Add"</strong> પર ક્લિક કરો.</li>
              </ol>
              <p style="color: var(--text-dark); font-size: 12.5px; font-weight: 600;">તમારા ફોનની હોમ સ્ક્રીન પર ક્રસ્ટ એન્ડ ચીલીની એપ બની જશે!</p>
            </div>
          ` : `
            <div style="font-size: 13.5px; line-height: 1.6; color: var(--text-dark);">
              <div style="margin-bottom: 12px; padding: 10px 14px; border-radius: 12px; background: #eff6ff; color: #1e40af; font-weight: 700;">
                <i class="fa-solid fa-download"></i> એપ ઇન્સ્ટોલ કરવાની રીત:
              </div>
              <ol style="padding-left: 20px; margin: 10px 0; color: var(--text-muted);">
                <li>બ્રાઉઝરમાં જમણી બાજુ ઉપરના <strong>3 ડોટ્સ (Menu)</strong> પર ક્લિક કરો.</li>
                <li><strong>"Install app"</strong> અથવા <strong>"Add to Home screen"</strong> પર ક્લિક કરો.</li>
                <li><strong>"Install"</strong> કન્ફર્મ કરો.</li>
              </ol>
              <p style="color: var(--text-dark); font-size: 12.5px; font-weight: 600;">આ એપ તમારા મોબાઈલ અને કમ્પ્યુટરમાં સોફ્ટવેરની જેમ સેવ થઈ જશે!</p>
            </div>
          `,
          confirmText: "Got It",
          hideFooter: false
        });
      }
    };

    if (installBtn) installBtn.onclick = triggerInstall;
    if (mobileInstallBtn) mobileInstallBtn.onclick = triggerInstall;

    window.addEventListener("appinstalled", () => {
      console.log("[PWA] App installed successfully");
      if (installBtn) installBtn.style.display = "none";
      window.showToast("Crust & Chilly App installed successfully!", "success");
    });
  },

  showPwaUpdateBanner(reg) {
    if (document.getElementById("pwa-update-banner")) return;
    const banner = document.createElement("div");
    banner.id = "pwa-update-banner";
    banner.className = "pwa-update-banner";
    banner.innerHTML = `
      <div class="pwa-update-text">
        <i class="fa-solid fa-sparkles"></i>
        <span>New App Update Ready!</span>
      </div>
      <button type="button" id="btn-pwa-apply-update" class="pwa-update-btn">
        <i class="fa-solid fa-rotate"></i> Update Now
      </button>
    `;
    document.body.appendChild(banner);

    const btn = document.getElementById("btn-pwa-apply-update");
    if (btn) {
      btn.onclick = () => {
        if (reg && reg.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
        } else {
          window.location.reload();
        }
      };
    }
  },

  setupOrderNotificationUI() {
    const btn = document.getElementById("btn-order-alerts");
    if (!btn) return;

    const refreshBtn = () => {
      if (!("Notification" in window)) {
        btn.className = "btn-header-alerts";
        btn.innerHTML = `<i class="fa-regular fa-bell"></i> <span>Order Alerts</span>`;
        btn.title = "Tap to check Notification support";
        return;
      }
      const perm = Notification.permission;
      if (perm === "granted") {
        btn.className = "btn-header-alerts granted";
        btn.innerHTML = `<i class="fa-solid fa-bell"></i> <span>Alerts On</span>`;
        btn.title = "New Order Mobile Alerts Active (Tap to test)";
      } else if (perm === "denied") {
        btn.className = "btn-header-alerts denied";
        btn.innerHTML = `<i class="fa-solid fa-bell-slash"></i> <span>Alerts Blocked</span>`;
        btn.title = "Notifications blocked in browser settings";
      } else {
        btn.className = "btn-header-alerts";
        btn.innerHTML = `<i class="fa-regular fa-bell"></i> <span>Order Alerts</span>`;
        btn.title = "Tap to enable New Order Mobile Notifications";
      }
    };

    refreshBtn();

    btn.onclick = () => {
      if (!("Notification" in window)) {
        window.showToast("આ બ્રાઉઝરમાં Notification સપોર્ટ માટે પહેલા PWA App (Add to Home Screen) ઇન્સ્ટોલ કરો.", "info");
        return;
      }
      if (Notification.permission === "granted") {
        this.notifyNewOrder({
          id: "test_" + Date.now(),
          orderNumber: "TEST",
          total: 249,
          type: "Dine-in",
          tableNumber: "T-1",
          items: [{ name: "Test Burger" }],
          paymentMethod: "UPI"
        }, true);
        return;
      }
      Notification.requestPermission().then((perm) => {
        refreshBtn();
        if (perm === "granted") {
          window.showToast("New Order Mobile Alerts enabled!", "success");
        } else {
          window.showToast("Please allow notifications in browser settings.", "info");
        }
      });
    };
  },

  notifyNewOrder(order, isTest = false) {
    if (!order) return;
    const ordNo = order.orderNumber || order.id || "";
    const total = Math.round(Number(order.total) || 0);
    const itemsCount = Array.isArray(order.items) ? order.items.length : 0;
    const tbl = order.tableNumber ? ` (${order.tableNumber})` : "";
    const title = isTest ? `🔔 Test Alert: Order #${ordNo} — ₹${total}` : `🍔 New Order #${ordNo} — ₹${total}`;
    const body = `${order.type || "Dine-in"}${tbl} • ${itemsCount} items • ${order.paymentMethod || "Cash"}`;

    window.showToast(isTest ? `Test Alert મોકલ્યો! (Order #${ordNo} — ₹${total})` : `New Order #${ordNo} — ₹${total}`, "success");

    if (navigator.vibrate) {
      try { navigator.vibrate([180, 80, 180]); } catch (e) { }
    }

    if ("Notification" in window && Notification.permission === "granted") {
      const logoUrl = new URL("logo.jpg", window.location.origin + "/").href;
      const options = {
        body,
        icon: logoUrl,
        tag: `cc-order-${ordNo}`,
        renotify: true,
        vibrate: [180, 80, 180]
      };
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.getRegistration()
          .then((reg) => {
            if (reg && typeof reg.showNotification === "function") {
              return reg.showNotification(title, options);
            }
            new Notification(title, options);
          })
          .catch(() => { try { new Notification(title, options); } catch (e) { } });
      } else {
        try { new Notification(title, options); } catch (e) { }
      }
    }
  },

  checkAndNotifyNewOrders() {
    const currentOrders = (window.db && window.db.get("orders")) || [];
    if (!this._notifiedOrderIds) {
      this._notifiedOrderIds = new Set(currentOrders.map(o => o && o.id).filter(Boolean));
      this.lastKnownOrderCount = currentOrders.length;
      return;
    }

    const newOrders = currentOrders.filter(o => o && o.id && !this._notifiedOrderIds.has(o.id) && o.status !== "Cancelled");
    currentOrders.forEach(o => { if (o && o.id) this._notifiedOrderIds.add(o.id); });
    this.lastKnownOrderCount = currentOrders.length;

    if (newOrders.length > 0) {
      if (window.soundAlerts && typeof window.soundAlerts.playNewOrderSound === "function") {
        try { window.soundAlerts.playNewOrderSound(); } catch (e) { }
      }
      this.notifyNewOrder(newOrders[0], false);
    }
  },

  refreshActiveViewLive(keys = []) {
    const safeRun = (fn) => {
      try {
        if (typeof fn === "function") fn();
      } catch (err) {
        console.error("[Live Sync] View refresh error:", err);
      }
    };
    const v = this.activeView;
    if (v === "dashboard" && window.views.dashboard) {
      safeRun(() => window.views.dashboard.calculateAndRenderMetrics());
      safeRun(() => window.views.dashboard.renderInventoryWatch());
    } else if (v === "pos" && window.views.pos) {
      if (keys.includes("products") || keys.includes("categories")) {
        safeRun(() => window.views.pos.renderProducts());
      }
      if (keys.includes("orders")) {
        safeRun(() => window.views.pos.populateCustomerAutocompletes());
      }
      safeRun(() => window.views.pos.calculateBillTotals());
    } else if (v === "orders" && window.views.orders) {
      safeRun(() => window.views.orders.renderActiveTab());
    } else if (v === "menu" && window.views.menu) {
      safeRun(() => window.views.menu.render());
    } else if (v === "counter" && window.views.counter) {
      safeRun(() => window.views.counter.render());
    } else if (v === "reports" && window.views.reports) {
      safeRun(() => window.views.reports.processDataAndRender());
    }
  },

  onCloudUpdate(key, val) {
    console.log(`[Cloud Sync] Received cloud update for '${key}'`);
    const safeRun = (fn) => {
      try {
        if (typeof fn === "function") fn();
      } catch (err) {
        console.error(`[Cloud Sync] UI refresh error on '${key}':`, err);
      }
    };

    // 1. Orders updated in Cloud (from another terminal / device)
    if (key === "orders") {
      safeRun(() => this.updateSidebarSummary());

      // Check if a new order arrived from cloud
      this.checkAndNotifyNewOrders();

      if (this.activeView === "orders" && window.views.orders) {
        safeRun(() => window.views.orders.renderActiveTab());
      }
      if (this.activeView === "dashboard" && window.views.dashboard) {
        safeRun(() => window.views.dashboard.calculateAndRenderMetrics());
      }
      if (this.activeView === "reports" && window.views.reports) {
        safeRun(() => window.views.reports.processDataAndRender());
      }
      if (this.activeView === "counter" && window.views.counter) {
        safeRun(() => window.views.counter.render());
      }
      if (this.activeView === "pos" && window.views.pos) {
        safeRun(() => window.views.pos.renderProducts());
        safeRun(() => window.views.pos.populateCustomerAutocompletes());
      }

      window.showToast("🔔 Live Sync: Orders updated from Cloud!", "info");
    }

    // 2. Expenses or Purchases updated
    if (key === "expenses" || key === "purchases") {
      safeRun(() => this.updateSidebarSummary());
      if (this.activeView === "dashboard" && window.views.dashboard) {
        safeRun(() => window.views.dashboard.calculateAndRenderMetrics());
      }
      if (this.activeView === "reports" && window.views.reports) {
        safeRun(() => window.views.reports.processDataAndRender());
      }
    }

    // 3. Products or Categories updated
    if (key === "products" || key === "categories") {
      if (this.activeView === "pos" && window.views.pos) {
        safeRun(() => window.views.pos.renderCategories());
        safeRun(() => window.views.pos.renderProducts());
      } else if (this.activeView === "menu" && window.views.menu) {
        safeRun(() => window.views.menu.render());
      }
    }

    // 4. Settings updated
    if (key === "settings") {
      if (this.activeView === "dashboard" && window.views.dashboard) {
        safeRun(() => window.views.dashboard.calculateAndRenderMetrics());
      }
    }
  },

  runAppSession() {
    this.currentUser = window.db.getCurrentUser();

    if (this.currentUser) {
      // Hide login, show dashboard app
      document.getElementById("auth-view").style.display = "none";
      document.getElementById("app-container").style.display = "flex";

      // Update User Panel in sidebar
      document.getElementById("header-username").textContent = this.currentUser.name;
      document.getElementById("header-role").textContent = this.currentUser.role;
      document.getElementById("header-avatar-letter").textContent = this.currentUser.name.charAt(0);

      // Ensure admin always has unrestricted full permissions across all views
      let permissions = window.db.get("permissions") || {
        admin: ["dashboard", "reports", "counter", "pos", "orders", "menu"]
      };

      const allAppViews = ["dashboard", "reports", "counter", "pos", "orders", "menu"];
      let permsChanged = false;
      if (!permissions.admin) { permissions.admin = [...allAppViews]; permsChanged = true; }
      allAppViews.forEach(v => {
        if (!permissions.admin.includes(v)) { permissions.admin.push(v); permsChanged = true; }
      });
      if (permissions.manager || permissions.staff) {
        delete permissions.manager;
        delete permissions.staff;
        permsChanged = true;
      }
      if (this.currentUser.role === "admin" && permsChanged) {
        window.db.set("permissions", permissions);
      }

      const role = this.currentUser.role || "admin";
      const allowedViews = allAppViews;

      document.querySelectorAll('.nav-menu .nav-item').forEach(el => {
        const view = el.getAttribute("data-view");
        el.style.display = (role === "admin" || allowedViews.includes(view)) ? "block" : "none";
      });

      // Update mobile bottom nav visibility
      document.querySelectorAll(".mobile-bottom-nav .mobile-nav-item").forEach(item => {
        const view = item.getAttribute("data-view");
        item.style.display = (role === "admin" || allowedViews.includes(view)) ? "flex" : "none";
      });

      // Trigger routing - preserving existing valid hash on refresh
      this.route();

      // Update sidebar summary metrics
      this.updateSidebarSummary();
      window.updateSidebarSummary = () => this.updateSidebarSummary();

      // Track known orders for new order alerts
      const initialOrders = window.db.get("orders") || [];
      this._notifiedOrderIds = new Set(initialOrders.map(o => o && o.id).filter(Boolean));
      this.lastKnownOrderCount = initialOrders.length;
      if (window.soundAlerts) window.soundAlerts.updateAllSoundUI();
    } else {
      this.showLogin();
    }
  },

  showLogin() {
    this.currentUser = null;
    document.getElementById("app-container").style.display = "none";
    document.getElementById("auth-view").style.display = "flex";
    document.getElementById("login-form").reset();
  },

  route() {
    if (!this.currentUser) return;

    const role = this.currentUser.role;
    let hash = window.location.hash.replace("#", "");

    // Read dynamic permissions matrix (Admin only)
    const allAppViews = ["dashboard", "reports", "counter", "pos", "orders", "menu"];
    const allowedViews = allAppViews;

    // Landing fallback defaults to first allowed view
    const defaultHash = allowedViews.includes("dashboard") ? "dashboard" : allowedViews[0];

    if (!hash) {
      hash = defaultHash;
      window.location.hash = `#${hash}`;
      return;
    }

    // Mobile PWA App Restriction: Only show Dashboard, Counter & Analytics on mobile screens
    const mobileAllowedViews = ["dashboard", "counter", "reports"];
    if (window.innerWidth <= 768 && !mobileAllowedViews.includes(hash)) {
      window.location.hash = "#dashboard";
      return;
    }

    if (role !== "admin" && !allowedViews.includes(hash)) {
      window.showToast(`Access Restricted: your role (${role}) does not have permission to access this page.`, "error");
      window.location.hash = `#${defaultHash}`;
      return;
    }

    // View validity fallback
    if (!window.views[hash]) {
      hash = defaultHash;
    }

    this.activeView = hash;

    // Highlight sidebar items
    const navItems = document.querySelectorAll(".nav-menu .nav-item");
    navItems.forEach(item => {
      if (item.getAttribute("data-view") === hash) {
        item.classList.add("active");
      } else {
        item.classList.remove("active");
      }
    });

    // Highlight mobile bottom navigation items
    const mobileNavItems = document.querySelectorAll(".mobile-bottom-nav .mobile-nav-item");
    mobileNavItems.forEach(item => {
      if (item.getAttribute("data-view") === hash) {
        item.classList.add("active");
      } else {
        item.classList.remove("active");
      }
    });

    // Update Header Title & Subtitle Badge
    const viewMeta = {
      dashboard: { title: "Executive Dashboard", badge: "Real-Time Operations & Sales Intelligence" },
      reports: { title: "Sales & Profit Analytics", badge: "P&L Intelligence & Recipe Margins" },
      counter: { title: "Daily Counter & Bills", badge: "Shift Register & Physical Drawer Tally" },
      pos: { title: "POS Billing Terminal", badge: "Express Order Punching & Token Dispense" },
      orders: { title: "Kitchen Display (KDS)", badge: "Live Expediter & Prep Station Queue" },
      menu: { title: "Menu Management", badge: "Catalog Pricing & Ingredients Cost Setup" }
    };

    const currentMeta = viewMeta[hash] || { title: "POS Billing Terminal", badge: "Terminal Ready" };
    const titleElem = document.getElementById("current-view-title");
    if (titleElem) {
      titleElem.textContent = currentMeta.title;
    }
    const badgeElem = document.getElementById("header-view-badge");
    if (badgeElem) {
      badgeElem.textContent = currentMeta.badge;
    }

    // Toggle global top header display based on active view (POS view has custom mockup header)
    const topHeader = document.querySelector(".top-header");
    if (topHeader) {
      topHeader.style.display = (hash === "pos") ? "none" : "flex";
    }

    // Clear viewport, fade-in and render
    const viewport = document.getElementById("view-viewport");
    const resetScrollToTop = () => {
      try { window.scrollTo(0, 0); } catch (e) { }
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
      if (viewport) viewport.scrollTop = 0;
      const mainContent = document.querySelector(".main-content");
      if (mainContent) mainContent.scrollTop = 0;
    };
    resetScrollToTop();
    viewport.innerHTML = "";
    if (hash === "pos") {
      viewport.classList.add("pos-viewport-mode");
    } else {
      viewport.classList.remove("pos-viewport-mode");
    }

    // Trigger module initialization callback inside crash-recovery boundary
    try {
      window.views[hash].init(viewport);
    } catch (err) {
      console.error(`[Router] Error rendering view '${hash}':`, err);
      const safeHash = typeof window.escapeHtml === "function" ? window.escapeHtml(hash) : hash;
      viewport.innerHTML = `
        <div class="glass-card" style="padding: 36px; text-align: center; max-width: 480px; margin: 40px auto; border-radius: 16px;">
          <i class="fa-solid fa-shield-halved" style="font-size: 36px; color: #ef4444; margin-bottom: 12px;"></i>
          <h3 style="margin-bottom: 8px;">View Recovered Safely</h3>
          <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 18px;">An unexpected issue occurred while loading <strong>${safeHash}</strong>. Your bills and data are safe.</p>
          <button type="button" class="btn btn-primary" onclick="window.app && window.app.route()">
            <i class="fa-solid fa-rotate-right"></i> Reload View
          </button>
        </div>
      `;
    }

    // Sync sound indicator state on the active view
    if (window.soundAlerts) {
      window.soundAlerts.updateAllSoundUI();
    }

    resetScrollToTop();
    requestAnimationFrame(resetScrollToTop);
  },



  startHeaderTimer() {
    const clock = document.getElementById("header-date-time");
    if (!clock) return;
    const isLocalTest = window.testClock && window.testClock.isLocalhost();

    const tick = () => {
      const date = new Date();
      const options = {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      };
      const isMockActive = isLocalTest && window.testClock.getTestDate();
      clock.innerHTML = `${isMockActive ? '<span style="background:#fef3c7;color:#b45309;padding:1px 6px;border-radius:6px;font-size:10px;font-weight:900;margin-right:4px;">TEST</span>' : ''}<i class="fa-regular fa-calendar-days" style="color: ${isMockActive ? '#d97706' : '#2563eb'}; font-size: 11px;"></i> ${date.toLocaleDateString('en-US', options)}`;
      if (isLocalTest) {
        clock.style.cursor = "pointer";
        clock.style.borderColor = isMockActive ? "#f59e0b" : "";
        clock.title = "Click to change Test Date (Localhost Only)";
      }
    };

    if (isLocalTest) {
      clock.onclick = () => this.openTestDateModal();
      window.addEventListener("test-clock-changed", () => {
        tick();
        this.updateSidebarSummary();
        this.route();
      });
    }

    tick();
    setInterval(tick, 1000);
  },

  openTestDateModal() {
    if (!window.testClock || !window.testClock.isLocalhost()) return;
    const curDate = new Date();
    const curYmd = `${curDate.getFullYear()}-${String(curDate.getMonth() + 1).padStart(2, "0")}-${String(curDate.getDate()).padStart(2, "0")}`;
    const realYmd = window.testClock.getRealDateStr();
    const activeTest = window.testClock.getTestDate();

    window.customModal.show({
      title: "Test Date Simulator (Localhost Only)",
      bodyHtml: `
        <div style="display: flex; flex-direction: column; gap: 12px; font-size: 13px;">
          <div style="padding: 9px 12px; border-radius: 10px; background: ${activeTest ? '#fef3c7' : '#eff6ff'}; color: ${activeTest ? '#92400e' : '#1e40af'}; font-weight: 700; font-size: 12px;">
            ${activeTest ? `Simulated Date Active: <strong>${activeTest}</strong> (Real: ${realYmd})` : `Running on Real Date: <strong>${realYmd}</strong>`}
          </div>
          <div>
            <label class="form-label" style="font-weight: 700; display: block; margin-bottom: 5px;">Select Test Date</label>
            <input type="date" id="test-clock-date-input" class="form-input" value="${curYmd}" style="height: 38px; border-radius: 10px; font-weight: 700;">
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button type="button" class="btn btn-secondary" onclick="window.testClock.shiftDays(-1); window.customModal.hide();" style="flex: 1; font-weight: 800;">
              <i class="fa-solid fa-backward"></i> -1 Day
            </button>
            <button type="button" class="btn btn-secondary" onclick="window.testClock.shiftDays(1); window.customModal.hide();" style="flex: 1; font-weight: 800;">
              +1 Day <i class="fa-solid fa-forward"></i>
            </button>
            <button type="button" class="btn btn-secondary" onclick="window.testClock.reset(); window.customModal.hide();" style="flex: 1; font-weight: 800; color: #dc2626; border-color: #fecaca; background: #fef2f2;">
              <i class="fa-solid fa-rotate-left"></i> Reset Real Date
            </button>
          </div>
        </div>
      `,
      confirmText: "Apply Test Date",
      cancelText: "Close",
      onConfirm: () => {
        const val = document.getElementById("test-clock-date-input") ? document.getElementById("test-clock-date-input").value : "";
        if (!val) return false;
        window.testClock.setTestDate(val === realYmd ? "" : val);
        window.showToast(`Test date set to ${val}`, "info");
        return true;
      }
    });
  },

  updateSidebarSummary() {
    const orders = (window.db && window.db.get("orders")) || [];
    const expenses = (window.db && window.db.get("expenses")) || [];
    const products = (window.db && window.db.get("products")) || [];
    const now = (window.testClock && typeof window.testClock.getNow === "function")
      ? window.testClock.getNow()
      : new Date();

    const toDateKey = (dt) => {
      if (!dt) return "";
      if (window.db && typeof window.db.getLocalDateKey === "function") {
        return window.db.getLocalDateKey(dt);
      }
      const d = (dt instanceof Date) ? dt : new Date(dt);
      if (isNaN(d.getTime())) return String(dt).substring(0, 10);
      const p2 = n => (String(n).length < 2 ? "0" + n : String(n));
      return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    };

    const todayKey = toDateKey(now);
    const yesterdayDate = new Date(now.getTime());
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterdayKey = toDateKey(yesterdayDate);

    // Filter non-cancelled orders from today; Swiggy/Zomato aggregator orders are excluded from direct sales/bills
    const isAggOrder = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const todayOrders = orders.filter(o => o && o.createdAt && o.status !== "Cancelled" && toDateKey(o.createdAt) === todayKey);
    const todayDirectOrders = todayOrders.filter(o => !isAggOrder(o));
    const totalOrdersCount = todayDirectOrders.length;
    const totalSalesAmount = todayDirectOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const avgOrderValue = totalOrdersCount > 0 ? (totalSalesAmount / totalOrdersCount) : 0;

    // Cash, Digital & Expense Breakdown (Direct POS bills only)
    let cashSales = 0;
    let digitalSales = 0;
    let cashBillsCount = 0;
    todayDirectOrders.forEach(o => {
      const pm = (o.paymentMethod || "Cash").toLowerCase();
      const tot = Number(o.total) || 0;
      if (pm === "cash") {
        cashSales += tot;
        cashBillsCount++;
      } else if (pm === "upi" || pm === "card") {
        digitalSales += tot;
      } else if (pm === "split" && o.splitDetails) {
        const c = Number(o.splitDetails.cash) || 0;
        cashSales += c;
        if (c > 0) cashBillsCount++;
        digitalSales += (Number(o.splitDetails.upi) || 0) + (Number(o.splitDetails.card) || 0);
      } else {
        cashSales += tot;
        cashBillsCount++;
      }
    });
    const cashlessPct = totalSalesAmount > 0 ? Math.min(100, Math.round((digitalSales / totalSalesAmount) * 100)) : 0;

    // Filter non-cancelled direct orders from yesterday
    const yesterdayOrders = orders.filter(o => o && o.createdAt && o.status !== "Cancelled" && !isAggOrder(o) && toDateKey(o.createdAt) === yesterdayKey);
    const yesterdaySalesAmount = yesterdayOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    // Fixed Overhead & Breakeven alignment + Till Cash + Aggregator Payouts
    const settings = (window.db && window.db.get("settings")) || {};
    const parsedFloat = Number(settings.openingFloat);
    const openingFloat = (settings.openingFloat !== undefined && settings.openingFloat !== "" && !isNaN(parsedFloat)) ? parsedFloat : 1000;
    const todayExpenseList = expenses.filter(e => e && (e.date || toDateKey(e.createdAt)) === todayKey);
    const todayExpenses = todayExpenseList.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const todayCashExpenses = todayExpenseList
      .filter(e => (e.paymentMode || e.paymentMethod || "Cash").toLowerCase() === "cash")
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const expectedTillCash = Math.round(openingFloat + cashSales - todayCashExpenses);

    const todaySettledPayout = (window.db && typeof window.db.getAggregatorSettlementsSummary === "function")
      ? (Number(window.db.getAggregatorSettlementsSummary(todayKey, todayKey).totalPayout) || 0)
      : 0;
    const fin = (window.db && typeof window.db.calculateOrdersFinancials === "function")
      ? window.db.calculateOrdersFinancials(todayOrders)
      : { totalCOGS: totalSalesAmount * 0.32, grossProfit: totalSalesAmount * 0.68 };
    const aggFoodCost = Math.round((fin && fin.aggregatorCOGS) || 0);
    const directCOGS = (fin && fin.directCOGS !== undefined) ? fin.directCOGS : ((fin && fin.totalCOGS) || 0);
    const beMetrics = (window.db && typeof window.db.getFixedOverheadMetrics === "function")
      ? window.db.getFixedOverheadMetrics({
        grossSales: totalSalesAmount,
        cogs: directCOGS,
        aggregatorCOGS: aggFoodCost,
        settledPayout: todaySettledPayout,
        loggedExpenses: todayExpenses,
        daysInPeriod: 1,
        avgOrderValue,
        targetDateStr: todayKey,
        enableCarryForward: true
      })
      : null;

    const totalCombinedRounded = beMetrics ? Math.round(beMetrics.totalCombinedExpenses || 0) : (Math.round(todayExpenses) + aggFoodCost);
    const grossDishProfit = Math.max(0, Math.round((totalSalesAmount - directCOGS) + todaySettledPayout));
    const carryCredit = beMetrics ? Math.round(beMetrics.carrySurplusCreditLeft || 0) : 0;
    const rawNetProfit = (grossDishProfit + carryCredit) - totalCombinedRounded;
    const dishMarginPct = (totalSalesAmount + todaySettledPayout) > 0 ? Math.round((grossDishProfit / (totalSalesAmount + todaySettledPayout)) * 100) : 68;
    const bePct = totalCombinedRounded > 0
      ? Math.max(0, Math.min(100, Math.round(((grossDishProfit + carryCredit) / totalCombinedRounded) * 100)))
      : ((totalSalesAmount + todaySettledPayout) > 0 ? 100 : 0);

    let growthPercent = 0;
    let isPositive = true;

    if (yesterdaySalesAmount > 0) {
      growthPercent = ((totalSalesAmount - yesterdaySalesAmount) / yesterdaySalesAmount) * 100;
      isPositive = growthPercent >= 0;
    } else if (totalSalesAmount > 0) {
      growthPercent = 100;
      isPositive = true;
    }

    let storedPulseMode = this._sidebarPulseMode;
    if (!storedPulseMode) {
      try { storedPulseMode = localStorage.getItem("crust_sidebar_pulse_mode"); } catch (e) {}
    }
    const mode = (storedPulseMode === "profit") ? "profit" : "sales";
    this._sidebarPulseMode = mode;
    const pulseTabsWrap = document.getElementById("sidebar-pulse-tabs");
    if (pulseTabsWrap && typeof pulseTabsWrap.querySelectorAll === "function") {
      pulseTabsWrap.querySelectorAll(".sidebar-pulse-tab").forEach((b) => {
        if (b && b.classList) {
          if (b.dataset && b.dataset.pmode === mode) b.classList.add("active");
          else b.classList.remove("active");
        }
      });
    }
    const heroLblEl = document.getElementById("sidebar-pulse-hero-lbl");
    const ordersEl = document.getElementById("sidebar-summary-orders");
    const salesEl = document.getElementById("sidebar-summary-sales");
    const avgEl = document.getElementById("sidebar-summary-avg");
    const stat1LblEl = document.getElementById("sidebar-stat-1-lbl");
    const stat2LblEl = document.getElementById("sidebar-stat-2-lbl");
    const growthEl = document.getElementById("sidebar-summary-growth");
    const profitTagEl = document.getElementById("sidebar-pulse-profit-tag");
    const beLabelEl = document.getElementById("sidebar-pulse-be-label");
    const beFillEl = document.getElementById("sidebar-pulse-be-fill");
    const mixLabelEl = document.getElementById("sidebar-pulse-mix-label");

    if (mode === "profit") {
      if (heroLblEl) heroLblEl.textContent = "DISH PROFIT EARNED";
      if (salesEl) salesEl.textContent = `₹${grossDishProfit.toLocaleString("en-IN")}`;
      if (profitTagEl) {
        profitTagEl.textContent = `${dishMarginPct}% Margin`;
        profitTagEl.style.color = "#2563eb";
        profitTagEl.style.background = "#eff6ff";
      }
      if (stat1LblEl) stat1LblEl.innerHTML = `<i class="fa-solid fa-receipt"></i> Total Exp`;
      if (ordersEl) ordersEl.textContent = `₹${totalCombinedRounded.toLocaleString("en-IN")}`;
      if (stat2LblEl) stat2LblEl.innerHTML = `<i class="fa-solid fa-sack-dollar"></i> Net P&L`;
      if (avgEl) {
        const nSign = rawNetProfit >= 0 ? "+" : "-";
        avgEl.textContent = `${nSign}₹${Math.abs(rawNetProfit).toLocaleString("en-IN")}`;
      }
      if (beLabelEl) beLabelEl.textContent = `${bePct}% B/E`;
      if (mixLabelEl) mixLabelEl.textContent = rawNetProfit >= 0 ? "Surplus" : `Left ₹${Math.max(0, totalCombinedRounded - (grossDishProfit + carryCredit))}`;
      if (beFillEl) {
        beFillEl.style.width = `${bePct}%`;
        beFillEl.style.background = bePct >= 100 ? "#10b981" : "#f59e0b";
      }
    } else {
      if (heroLblEl) heroLblEl.textContent = "TODAY'S SALES";
      if (stat1LblEl) stat1LblEl.innerHTML = `<i class="fa-solid fa-receipt"></i> Bills`;
      if (stat2LblEl) stat2LblEl.innerHTML = `<i class="fa-solid fa-chart-pie"></i> Avg Ticket`;
      if (ordersEl) ordersEl.textContent = totalOrdersCount;
      if (salesEl) salesEl.textContent = `₹${Math.round(totalSalesAmount).toLocaleString("en-IN")}`;
      if (avgEl) avgEl.textContent = `₹${Math.round(avgOrderValue).toLocaleString("en-IN")}`;
      if (profitTagEl) {
        const sign = rawNetProfit >= 0 ? "+" : "-";
        profitTagEl.textContent = `Net ${sign}₹${Math.abs(rawNetProfit).toLocaleString("en-IN")}`;
        profitTagEl.style.color = rawNetProfit >= 0 ? "#059669" : "#dc2626";
        profitTagEl.style.background = rawNetProfit >= 0 ? "#ecfdf5" : "#fef2f2";
      }
      if (beLabelEl) beLabelEl.textContent = `${bePct}% B/E`;
      if (beFillEl) {
        beFillEl.style.width = `${bePct}%`;
        beFillEl.style.background = bePct >= 100 ? "#10b981" : bePct >= 50 ? "#ff7a45" : "#2563eb";
      }
      if (mixLabelEl) mixLabelEl.textContent = `${cashlessPct}% Digital`;
    }

    if (growthEl) {
      const formattedPercent = Math.abs(growthPercent).toFixed(1);
      const icon = isPositive ? "fa-arrow-trend-up" : "fa-arrow-trend-down";
      const color = isPositive ? "#059669" : "#dc2626";
      const bg = isPositive ? "#ecfdf5" : "#fef2f2";
      const border = isPositive ? "#a7f3d0" : "#fecaca";
      const sign = isPositive ? "+" : "-";
      const yestHint = yesterdaySalesAmount > 0 ? `vs ₹${Math.round(yesterdaySalesAmount).toLocaleString("en-IN")} yest` : "vs yesterday";
      growthEl.style.color = color;
      growthEl.style.background = bg;
      growthEl.style.borderColor = border;
      growthEl.innerHTML = `<span class="growth-pill-badge" style="color: ${color};"><i class="fa-solid ${icon}"></i> ${sign}${formattedPercent}%</span> <span class="growth-pill-sub">${yestHint}</span>`;
    }

    this.updateSidebarNavBadges(orders, todayKey, products);
  },

  updateSidebarNavBadges(orders) {
    // Show remaining pending/preparing orders count on KDS only
    const kdsBadge = document.getElementById("nav-badge-kds");
    if (kdsBadge) {
      const remainingKds = (orders || []).filter(o => o && (o.status === "Pending" || o.status === "Preparing")).length;
      if (remainingKds > 0) {
        kdsBadge.style.display = "inline-flex";
        kdsBadge.textContent = remainingKds;
      } else {
        kdsBadge.style.display = "none";
      }
    }
  }
};

// Initialize SPA App on script load
document.addEventListener("DOMContentLoaded", () => {
  app.init();
});
