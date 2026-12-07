// Crust & Chilly POS - Advanced Executive Daily Counter & Bills History Module 2.0
// Features: Executive 5-Card Scorecard with Visual Payment Split Ribbon,
// One-Tap Quick Filter Chips (Cash, UPI, Card, Dine-in, Takeaway, Void),
// Multi-Select Floating Bulk Action Bar (Export, Mark Completed),
// Expandable Bill Item Breakdown, 1-Click Payment Mode Switcher, WhatsApp Receipt Sharing,
// End-of-Day Shift Settlement Wizard (Z-Report Close Register),
// Cash Drawer Physical Denominations Workstation with Quick Steppers (+1, +5, +10),
// Real-Time Variance Calculation (Balanced / Surplus / Shortage),
// Till Cash Payouts Petty Log, Shift Velocity Rush Timeline, Shift Settlement Audit Log.

window.views = window.views || {};
window.views.counter = {
  activeTab: "bills", // 'bills' | 'drawer' | 'velocity' | 'shifts'
  activeDateStr: null,
  selectedPeriod: "today", // 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom'
  quickFilterChip: "all", // 'all' | 'cash' | 'upi' | 'card' | 'dinein' | 'takeaway' | 'void'
  searchQuery: "",
  paymentFilter: "all", // 'all' | 'Cash' | 'UPI' | 'Card'
  statusFilter: "all", // 'all' | 'Completed' | 'Preparing' | 'Ready' | 'Pending' | 'Cancelled'
  typeFilter: "all", // 'all' | 'Dine-in' | 'Takeaway'
  sortBy: "newest", // 'newest' | 'oldest' | 'highest' | 'lowest'
  expandedOrderId: null, // Track currently expanded bill row
  selectedOrderIds: new Set(), // Multi-select bill IDs for bulk actions
  velocityChartMode: "sales", // 'sales' | 'profit' | 'mix'
  velocityChart: null,
  _boundDbUpdate: null,

  // Physical Denominations state
  denominations: {
    500: 0,
    200: 0,
    100: 0,
    50: 0,
    20: 0,
    10: 0,
    coins: 0
  },

  getReferenceNow() {
    if (window.testClock && typeof window.testClock.getNow === "function") {
      return window.testClock.getNow();
    }
    return new Date();
  },

  pad2(val) {
    const s = String(val);
    return s.length < 2 ? ("0" + s) : s;
  },

  getLocalDateStr(d) {
    if (!d || isNaN(d.getTime())) d = this.getReferenceNow();
    if (window.db && typeof window.db.getLocalDateKey === "function") {
      return window.db.getLocalDateKey(d);
    }
    const year = d.getFullYear();
    const month = this.pad2(d.getMonth() + 1);
    const day = this.pad2(d.getDate());
    return `${year}-${month}-${day}`;
  },

  getIstDateString(dateObj) {
    return this.getLocalDateStr(dateObj);
  },

  getOrderDateStr(orderOrDate) {
    if (!orderOrDate) return "";
    if (typeof orderOrDate === "string") {
      if (orderOrDate.length >= 10 && orderOrDate.includes("-")) {
        const sub = orderOrDate.substring(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(sub)) return sub;
      }
      const d = new Date(orderOrDate);
      if (!isNaN(d.getTime())) return this.getLocalDateStr(d);
      return orderOrDate.substring(0, 10);
    }
    if (orderOrDate instanceof Date) {
      return this.getLocalDateStr(orderOrDate);
    }
    if (orderOrDate && orderOrDate.createdAt) {
      return this.getOrderDateStr(orderOrDate.createdAt);
    }
    return "";
  },

  loadSavedDenominations() {
    try {
      const savedDenoms = localStorage.getItem(`crust_denom_${this.activeDateStr}`);
      if (savedDenoms) {
        this.denominations = JSON.parse(savedDenoms);
      } else {
        this.denominations = { 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0 };
      }
    } catch (e) {
      this.denominations = { 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0 };
    }
  },

  init(container) {
    const today = this.getReferenceNow();
    this.activeDateStr = this.getIstDateString(today);
    this.loadSavedDenominations();
    this.selectedOrderIds.clear();

    if (!this._boundDbUpdate) {
      this._boundDbUpdate = () => {
        if (!document.getElementById("counter-total-sales")) return;
        const activeEl = document.activeElement;
        if (activeEl && (activeEl.id === "counter-search-input" || activeEl.classList.contains("counter-denom-input"))) {
          this.renderKpis();
          return;
        }
        this.render();
      };
      window.addEventListener("db-update", this._boundDbUpdate);
    }

    container.innerHTML = `
      <div class="view-animate" style="display: flex; flex-direction: column; gap: 14px; max-width: 100%; width: 100%; overflow-x: hidden;">
        
        <!-- Top Command Bar: Period Navigation & Action Hub -->
        <div class="glass-card counter-control-bar" style="padding: 12px 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; border-radius: 14px; background: #ffffff; border: 1px solid #f0f3f9;">
          
          <!-- Period Selector & Date Navigation -->
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 13.5px; font-weight: 800; color: var(--text-dark); white-space: nowrap; display: flex; align-items: center; gap: 7px;">
                <i class="fa-solid fa-cash-register" style="color: #2563eb; font-size: 15px;"></i> Daily Counter:
              </span>
            </div>

            <!-- Quick Time Presets -->
            <div class="rep-preset-pills" id="counter-time-pills-group" style="display: flex; gap: 5px; flex-wrap: wrap; align-items: center;">
              <button type="button" class="btn-rep-preset counter-time-pill ${this.selectedPeriod === 'today' ? 'active' : ''}" data-period="today">Today</button>
              <button type="button" class="btn-rep-preset counter-time-pill ${this.selectedPeriod === 'yesterday' ? 'active' : ''}" data-period="yesterday">Yesterday</button>
              <button type="button" class="btn-rep-preset counter-time-pill ${this.selectedPeriod === 'week' ? 'active' : ''}" data-period="week">Last 7 Days</button>
              <button type="button" class="btn-rep-preset counter-time-pill ${this.selectedPeriod === 'month' ? 'active' : ''}" data-period="month">This Month</button>
              <button type="button" class="btn-rep-preset counter-time-pill ${this.selectedPeriod === 'all' ? 'active' : ''}" data-period="all">All Time</button>
            </div>

            <!-- Date Picker -->
            <div style="display: flex; align-items: center; gap: 6px;">
              <input type="date" id="counter-date-picker" class="form-input" value="${this.activeDateStr}" style="height: 35px; font-size: 11.5px; font-weight: 700; padding: 4px 8px; border-radius: 10px; width: 135px;">
            </div>
          </div>

          <!-- Utility Operations Toolbar -->
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            
            <!-- Swiggy & Zomato Weekly Payout Launcher -->
            <button class="btn btn-secondary" id="btn-counter-agg-payout" style="height: 36px; padding: 0 13px; font-size: 12px; font-weight: 800; border-radius: 10px; display: inline-flex; align-items: center; gap: 6px; background: #fff7ed; color: #c2410c; border: 1px solid #fed7aa; cursor: pointer;" title="Log Weekly Swiggy / Zomato Payout & View Margin">
              <i class="fa-solid fa-motorcycle" style="color: #ea580c;"></i> Swiggy/Zomato Payout
            </button>

            <!-- End Shift / Close Register Wizard -->
            <button class="btn btn-primary" id="btn-counter-close-shift" style="height: 36px; padding: 0 16px; font-size: 12px; font-weight: 800; border-radius: 10px; display: inline-flex; align-items: center; gap: 7px; background: linear-gradient(135deg, #ff9b73 0%, #ff784b 100%); color: #ffffff; border: none; box-shadow: 0 3px 12px rgba(255, 138, 92, 0.35); cursor: pointer;" title="End Shift & Settle Register (Z-Report)">
              <i class="fa-solid fa-file-invoice-dollar"></i> Close Register
            </button>

            <!-- Quick Cash Out Expense Button -->
            <button class="btn btn-secondary" id="btn-counter-expense" style="height: 36px; padding: 0 13px; font-size: 12px; font-weight: 800; border-radius: 10px; display: inline-flex; align-items: center; gap: 6px; background: #fff1f2; color: #e11d48; border: 1px solid #fecdd3; cursor: pointer;" title="Record Till Cash Expense / Payout">
              <i class="fa-solid fa-hand-holding-dollar" style="color: #e11d48;"></i> + Cash Out
            </button>

            <!-- Export CSV -->
            <button class="btn btn-secondary" id="btn-export-csv" style="height: 36px; padding: 0 13px; font-size: 12px; font-weight: 800; border-radius: 10px; display: inline-flex; align-items: center; gap: 6px;" title="Download Bills CSV Excel">
              <i class="fa-solid fa-file-csv" style="color: #059669;"></i> Export CSV
            </button>

            <!-- Z-Report Day Summary Slip -->
            <button class="btn btn-secondary" id="btn-print-daysummary" style="height: 36px; padding: 0 13px; font-size: 12px; font-weight: 800; border-radius: 10px; display: inline-flex; align-items: center; gap: 6px;" title="Print 80mm Z-Report Day Summary">
              <i class="fa-solid fa-print" style="color: #2563eb;"></i> Day Summary
            </button>

            <!-- 1-Click Share Counter Summary on WhatsApp -->
            <button type="button" class="btn btn-secondary" onclick="views.counter.shareCounterWhatsApp()" style="height: 36px; padding: 0 13px; font-size: 12px; font-weight: 800; border-radius: 10px; display: inline-flex; align-items: center; gap: 6px; background: #ecfdf5; color: #059669; border-color: #a7f3d0;" title="Share Counter &amp; Drawer Summary on WhatsApp">
              <i class="fa-brands fa-whatsapp"></i> Share
            </button>

            <!-- Refresh Button -->
            <button class="btn btn-secondary" id="btn-counter-refresh" style="height: 36px; padding: 0 12px; font-size: 12px; font-weight: 800; border-radius: 10px; display: inline-flex; align-items: center; gap: 6px;" title="Refresh Counter Records">
              <i class="fa-solid fa-arrows-rotate"></i>
            </button>
          </div>
        </div>

        <!-- 5-Card Executive Counter Scorecard Grid -->
        <div class="rep-kpi-grid counter-kpi-grid">
          
          <!-- Card 1: Net Sales Volume -->
          <div class="rep-kpi-card counter-kpi-card counter-kpi-interactive" id="counter-card-total" title="Click to show all active bills">
            <div class="dash-kpi-icon-wrap rep-ring-coral">
              <i class="fa-solid fa-cash-register"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="counter-total-sales" style="color: #ff8a5c;">₹0</div>
              <div class="rep-kpi-label">Net Counter Collection</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-neutral" id="counter-orders-active-pill"><i class="fa-solid fa-receipt"></i> 0 Valid Bills</span>
                <span class="dash-sub-pill pill-cash" id="counter-gross-profit-pill"><i class="fa-solid fa-coins"></i> +₹0 Profit</span>
                <span class="dash-sub-pill pill-neutral" id="counter-orders-void-pill" style="display: none; color: #dc2626;"><i class="fa-solid fa-ban"></i> 0 Void</span>
              </div>
              <div class="rep-kpi-mini-progress">
                <div class="rep-kpi-mini-head"><span>Dish Profit Margin</span><span id="counter-margin-pct-lbl" style="color:#059669;">0%</span></div>
                <div class="rep-kpi-mini-track"><div id="counter-margin-pct-bar" class="rep-kpi-mini-fill" style="width:0%; background:linear-gradient(90deg, #ff8a5c, #10b981);"></div></div>
              </div>
            </div>
          </div>

          <!-- Card 2: Cash in Till -->
          <div class="rep-kpi-card counter-kpi-card counter-kpi-interactive" id="counter-card-cash" title="Click to filter Cash bills">
            <div class="dash-kpi-icon-wrap rep-ring-green">
              <i class="fa-solid fa-money-bill-wave"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="counter-cash-sales" style="color: #059669;">₹0</div>
              <div class="rep-kpi-label">Cash in Drawer (Till)</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-cash" id="counter-cash-pct-pill">0% of collections</span>
                <span class="dash-sub-pill pill-neutral" id="counter-cash-count">0 bills</span>
              </div>
              <div class="rep-kpi-mini-progress">
                <div class="rep-kpi-mini-head"><span>Cash Share</span><span id="counter-cash-bar-lbl" style="color:#059669;">0%</span></div>
                <div class="rep-kpi-mini-track"><div id="counter-cash-bar-fill" class="rep-kpi-mini-fill" style="width:0%; background:linear-gradient(90deg, #10b981, #059669);"></div></div>
              </div>
            </div>
          </div>

          <!-- Card 3: UPI / QR Online Collection -->
          <div class="rep-kpi-card counter-kpi-card counter-kpi-interactive" id="counter-card-upi" title="Click to filter UPI bills">
            <div class="dash-kpi-icon-wrap rep-ring-purple">
              <i class="fa-solid fa-qrcode"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="counter-upi-sales" style="color: #7c3aed;">₹0</div>
              <div class="rep-kpi-label">UPI / QR Collection</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-upi" id="counter-upi-pct-pill">0% of collections</span>
                <span class="dash-sub-pill pill-neutral" id="counter-upi-count">0 bills</span>
              </div>
              <div class="rep-kpi-mini-progress">
                <div class="rep-kpi-mini-head"><span>UPI / Digital Share</span><span id="counter-upi-bar-lbl" style="color:#7c3aed;">0%</span></div>
                <div class="rep-kpi-mini-track"><div id="counter-upi-bar-fill" class="rep-kpi-mini-fill" style="width:0%; background:linear-gradient(90deg, #8b5cf6, #7c3aed);"></div></div>
              </div>
            </div>
          </div>

          <!-- Card 4: Swiggy & Zomato Bank Payout Tracker -->
          <div class="rep-kpi-card counter-kpi-card counter-kpi-interactive" id="counter-card-card" title="Click to filter Swiggy &amp; Zomato orders">
            <div class="dash-kpi-icon-wrap rep-ring-cyan" style="background: #fff7ed; color: #ea580c; border-color: #fed7aa;">
              <i class="fa-solid fa-motorcycle"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="counter-card-sales" style="color: #ea580c;">₹0</div>
              <div class="rep-kpi-label">Swiggy &amp; Zomato Payout</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-neutral" id="counter-card-pct-pill">S: 0 · Z: 0 orders</span>
                <span class="dash-sub-pill pill-neutral" id="counter-aov-sub">Awaiting Payout</span>
              </div>
              <div class="rep-kpi-mini-progress">
                <div class="rep-kpi-mini-head"><span>Payout Ratio</span><span id="counter-sz-bar-lbl" style="color:#ea580c;">0%</span></div>
                <div class="rep-kpi-mini-track"><div id="counter-sz-bar-fill" class="rep-kpi-mini-fill" style="width:0%; background:linear-gradient(90deg, #f97316, #ea580c);"></div></div>
              </div>
            </div>
          </div>

          <!-- Card 5: Total Food Cost (Direct Counter + Swiggy/Zomato Kitchen COGS) -->
          <div class="rep-kpi-card counter-kpi-card" id="counter-card-food-cost" title="Total Food Cost = Direct Counter COGS + Swiggy &amp; Zomato Kitchen COGS">
            <div class="dash-kpi-icon-wrap rep-ring-amber" style="background: #fef3c7; color: #b45309; border-color: #fde68a;">
              <i class="fa-solid fa-fire-burner"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="counter-food-cost-val" style="color: #b45309;">₹0</div>
              <div class="rep-kpi-label">Total Food Cost</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-neutral" id="counter-pos-cost-pill">POS: ₹0</span>
                <span class="dash-sub-pill pill-neutral" id="counter-sz-cost-pill" style="color: #ea580c;">S/Z: ₹0</span>
              </div>
              <div class="rep-kpi-mini-progress">
                <div class="rep-kpi-mini-head"><span>Food Cost %</span><span id="counter-food-cost-pct-lbl" style="color:#b45309;">0%</span></div>
                <div class="rep-kpi-mini-track"><div id="counter-food-cost-pct-bar" class="rep-kpi-mini-fill" style="width:0%; background:#f59e0b;"></div></div>
              </div>
            </div>
          </div>

        </div>

        <!-- Live Visual Payment Split & Counter Pulse Ribbon -->
        <div class="glass-card" style="padding: 13px 18px; border-radius: 16px; background: #ffffff; border: 1px solid #f0f3f9; display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span style="font-size: 13.5px; font-weight: 800; color: var(--text-dark); display: flex; align-items: center; gap: 8px;">
                <i class="fa-solid fa-chart-pie" style="color: #2563eb;"></i> Live Payment Split Distribution
              </span>
              <span class="counter-digital-pill" id="counter-digital-share-badge">0% Cashless</span>
              <span style="font-size: 11px; color: var(--text-muted); font-weight: 600;" id="counter-pulse-orders-hint">Real-time register collections</span>
            </div>
            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
              <span style="font-size: 11.5px; font-weight: 750; color: #059669; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 4px 10px; border-radius: 20px; display: inline-flex; align-items: center; gap: 5px;">
                <span style="width: 7px; height: 7px; border-radius: 50%; background: #10b981;"></span>
                Cash: <strong id="ribbon-cash-pct" style="color: #059669;">0% (₹0)</strong>
              </span>
              <span style="font-size: 11.5px; font-weight: 750; color: #7c3aed; background: #f5f3ff; border: 1px solid #ddd6fe; padding: 4px 10px; border-radius: 20px; display: inline-flex; align-items: center; gap: 5px;">
                <span style="width: 7px; height: 7px; border-radius: 50%; background: #8b5cf6;"></span>
                UPI QR: <strong id="ribbon-upi-pct" style="color: #7c3aed;">0% (₹0)</strong>
              </span>
              <span style="font-size: 11.5px; font-weight: 750; color: #c2410c; background: #fff7ed; border: 1px solid #fed7aa; padding: 4px 10px; border-radius: 20px; display: inline-flex; align-items: center; gap: 5px;">
                <span style="width: 7px; height: 7px; border-radius: 50%; background: #ea580c;"></span>
                Swiggy/Zomato: <strong id="ribbon-card-pct" style="color: #c2410c;">0 orders (₹0)</strong>
              </span>
            </div>
          </div>

          <div style="width: 100%; height: 10px; background: #f1f5f9; border-radius: 8px; overflow: hidden; display: flex; padding: 1.5px; border: 1px solid #e2e8f0;">
            <div id="ribbon-bar-cash" style="width: 0%; height: 100%; background: linear-gradient(90deg, #10b981, #059669); border-radius: 6px; transition: width 0.4s ease;" title="Cash Share"></div>
            <div id="ribbon-bar-upi" style="width: 0%; height: 100%; background: linear-gradient(90deg, #8b5cf6, #7c3aed); border-radius: 6px; transition: width 0.4s ease;" title="UPI Share"></div>
            <div id="ribbon-bar-card" style="width: 0%; height: 100%; background: linear-gradient(90deg, #f97316, #ea580c); border-radius: 6px; transition: width 0.4s ease;" title="Swiggy / Zomato Share"></div>
          </div>
        </div>

        <!-- Sub-Tabs Navigation Strip -->
        <div class="glass-card" style="padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; border-radius: 16px; background: #ffffff; border: 1px solid #f0f3f9;">
          <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
            <button class="subtab-rep-btn ${this.activeTab === 'bills' ? 'active' : ''}" id="subtab-counter-bills">
              <i class="fa-solid fa-receipt"></i> Bills & Orders Stream
            </button>
            <button class="subtab-rep-btn ${this.activeTab === 'drawer' ? 'active' : ''}" id="subtab-counter-drawer">
              <i class="fa-solid fa-vault"></i> Cash Drawer & Denominations
            </button>
            <button class="subtab-rep-btn ${this.activeTab === 'velocity' ? 'active' : ''}" id="subtab-counter-velocity">
              <i class="fa-solid fa-chart-column"></i> Shift Rush & Velocity
            </button>
            <button class="subtab-rep-btn ${this.activeTab === 'shifts' ? 'active' : ''}" id="subtab-counter-shifts">
              <i class="fa-solid fa-clock-rotate-left"></i> Shift Settlement Audit
            </button>
          </div>
          <div style="font-size: 11.5px; font-weight: 700; color: #64748b; padding-right: 8px;" id="counter-subtab-indicator">
            <!-- Dynamic context indicator -->
          </div>
        </div>

        <!-- Sub-Tab Content Mount -->
        <div id="counter-subtab-mount"></div>

        <!-- Floating Multi-Select Bulk Action Bar -->
        <div id="counter-bulk-action-bar" style="display: none; position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); z-index: 1000; background: #ffffff; border: 1.5px solid #2563eb; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18); border-radius: 14px; padding: 10px 20px; align-items: center; gap: 16px; animation: slideUp 0.3s ease;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <div style="width: 28px; height: 28px; border-radius: 8px; background: #eff6ff; color: #2563eb; display: flex; align-items: center; justify-content: center; font-size: 13px;">
              <i class="fa-solid fa-check-double"></i>
            </div>
            <div>
              <div id="counter-bulk-count" style="font-size: 13px; font-weight: 800; color: var(--text-dark);">0 bills selected</div>
              <div id="counter-bulk-total" style="font-size: 11px; font-weight: 700; color: #2563eb;">Total: ₹0</div>
            </div>
          </div>

          <div style="height: 24px; width: 1px; background: var(--border-color);"></div>

          <div style="display: flex; gap: 8px; align-items: center;">
            <button type="button" class="btn btn-secondary" id="btn-bulk-export" style="height: 34px; padding: 0 12px; font-size: 11.5px; font-weight: 800; border-radius: 8px; display: inline-flex; align-items: center; gap: 6px;">
              <i class="fa-solid fa-file-csv" style="color: #059669;"></i> Export Selected
            </button>
            <button type="button" class="btn btn-primary" id="btn-bulk-complete" style="height: 34px; padding: 0 14px; font-size: 11.5px; font-weight: 800; border-radius: 8px; display: inline-flex; align-items: center; gap: 6px;">
              <i class="fa-solid fa-check"></i> Mark Completed
            </button>
            <button type="button" class="btn btn-secondary" id="btn-bulk-clear" style="height: 34px; padding: 0 10px; font-size: 11.5px; font-weight: 800; border-radius: 8px;" title="Clear Selection">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        </div>

      </div>
    `;

    this.bindGlobalEvents();
    this.render();
  },

  bindGlobalEvents() {
    const datePicker = document.getElementById("counter-date-picker");
    const btnRefresh = document.getElementById("btn-counter-refresh");
    const btnExpense = document.getElementById("btn-counter-expense");
    const btnAggPayout = document.getElementById("btn-counter-agg-payout");
    const btnExportCsv = document.getElementById("btn-export-csv");
    const btnPrintSummary = document.getElementById("btn-print-daysummary");
    const btnCloseShift = document.getElementById("btn-counter-close-shift");

    const tabBills = document.getElementById("subtab-counter-bills");
    const tabDrawer = document.getElementById("subtab-counter-drawer");
    const tabVelocity = document.getElementById("subtab-counter-velocity");
    const tabShifts = document.getElementById("subtab-counter-shifts");

    const switchSubTab = (tab) => {
      this.activeTab = tab;
      if (tabBills) tabBills.className = `subtab-rep-btn ${this.activeTab === "bills" ? "active" : ""}`;
      if (tabDrawer) tabDrawer.className = `subtab-rep-btn ${this.activeTab === "drawer" ? "active" : ""}`;
      if (tabVelocity) tabVelocity.className = `subtab-rep-btn ${this.activeTab === "velocity" ? "active" : ""}`;
      if (tabShifts) tabShifts.className = `subtab-rep-btn ${this.activeTab === "shifts" ? "active" : ""}`;
      this.renderSubTab();
    };

    if (tabBills) tabBills.onclick = () => switchSubTab("bills");
    if (tabDrawer) tabDrawer.onclick = () => switchSubTab("drawer");
    if (tabVelocity) tabVelocity.onclick = () => switchSubTab("velocity");
    if (tabShifts) tabShifts.onclick = () => switchSubTab("shifts");

    // Interactive KPI Card Shortcuts -> jump & filter bills cleanly
    const filterByCard = (chip) => {
      this.quickFilterChip = chip;
      if (this.activeTab !== "bills") {
        switchSubTab("bills");
      } else {
        this.renderSubTab();
      }
    };
    const totalCard = document.getElementById("counter-card-total");
    const cashCard = document.getElementById("counter-card-cash");
    const upiCard = document.getElementById("counter-card-upi");
    const cardCard = document.getElementById("counter-card-card");
    if (totalCard) totalCard.onclick = () => filterByCard("all");
    if (cashCard) cashCard.onclick = () => filterByCard("cash");
    if (upiCard) upiCard.onclick = () => filterByCard("upi");
    if (cardCard) cardCard.onclick = () => filterByCard("aggregator");
    if (btnAggPayout) {
      btnAggPayout.onclick = () => {
        if (window.views && window.views.reports && typeof window.views.reports.openAggregatorPayoutModal === "function") {
          window.views.reports.openAggregatorPayoutModal(() => this.render());
        } else if (window.app && typeof window.app.switchView === "function") {
          if (window.views && window.views.reports) window.views.reports.activeTab = "aggregators";
          window.app.switchView("reports");
        }
      };
    }

    // Quick Time Presets
    document.querySelectorAll(".counter-time-pill").forEach(pill => {
      pill.onclick = () => {
        document.querySelectorAll(".counter-time-pill").forEach(p => p.classList.remove("active"));
        pill.classList.add("active");
        this.selectedPeriod = pill.getAttribute("data-period");

        const today = this.getReferenceNow();
        if (this.selectedPeriod === "today") {
          this.activeDateStr = this.getIstDateString(today);
          if (datePicker) datePicker.value = this.activeDateStr;
        } else if (this.selectedPeriod === "yesterday") {
          const yest = new Date(today.getTime());
          yest.setDate(yest.getDate() - 1);
          this.activeDateStr = this.getIstDateString(yest);
          if (datePicker) datePicker.value = this.activeDateStr;
        }

        this.selectedOrderIds.clear();
        this.loadSavedDenominations();
        this.render();
      };
    });

    if (datePicker) {
      datePicker.onchange = (e) => {
        this.activeDateStr = e.target.value;
        this.selectedPeriod = "custom";
        document.querySelectorAll(".counter-time-pill").forEach(p => p.classList.remove("active"));
        this.selectedOrderIds.clear();
        this.loadSavedDenominations();
        this.render();
      };
    }

    if (btnRefresh) {
      btnRefresh.onclick = () => {
        this.render();
        window.showToast("Daily Counter refreshed.", "info");
      };
    }

    if (btnExpense) {
      btnExpense.onclick = () => this.openQuickCashOutModal();
    }

    if (btnExportCsv) {
      btnExportCsv.onclick = () => this.exportOrdersToCsv();
    }

    if (btnPrintSummary) {
      btnPrintSummary.onclick = () => this.showDaySummaryPrintModal();
    }

    if (btnCloseShift) {
      btnCloseShift.onclick = () => this.openShiftCloseWizardModal();
    }

    // Bulk actions bar event listeners
    const btnBulkExport = document.getElementById("btn-bulk-export");
    const btnBulkComplete = document.getElementById("btn-bulk-complete");
    const btnBulkClear = document.getElementById("btn-bulk-clear");

    if (btnBulkExport) {
      btnBulkExport.onclick = () => this.exportSelectedBillsToCsv();
    }

    if (btnBulkComplete) {
      btnBulkComplete.onclick = () => this.bulkMarkCompleted();
    }

    if (btnBulkClear) {
      btnBulkClear.onclick = () => {
        this.selectedOrderIds.clear();
        this.updateBulkActionBar();
        this.renderTableOnly();
      };
    }
  },

  getOpeningFloat() {
    const key = `crust_opening_float_${this.activeDateStr}`;
    const saved = localStorage.getItem(key);
    if (saved !== null && !isNaN(Number(saved))) {
      return Number(saved);
    }
    const settings = (window.db && window.db.get("settings")) || {};
    return Number(settings.defaultOpeningFloat) || 1000;
  },

  promptEditOpeningFloat() {
    const current = this.getOpeningFloat();
    window.customModal.prompt({
      title: "Morning Opening Cash Float",
      label: `Enter Opening Cash Float for ${this.activeDateStr} (₹):`,
      value: current,
      type: "number",
      min: 0,
      confirmText: "Save Float",
      onSubmit: (res) => {
        const num = Math.max(0, Number(res) || 0);
        localStorage.setItem(`crust_opening_float_${this.activeDateStr}`, num);
        window.showToast(`Opening cash float set to ₹${num.toLocaleString("en-IN")}`, "success");
        this.recalculateDrawerMath();
        return true;
      }
    });
  },

  saveAndRecalcDenominations() {
    try {
      localStorage.setItem(`crust_denom_${this.activeDateStr}`, JSON.stringify(this.denominations));
    } catch (e) {}
    this.recalculateDrawerMath();
  },

  getPeriodDateRange() {
    const now = this.getReferenceNow();
    const todayStr = this.getLocalDateStr(now);

    if (this.selectedPeriod === "all") {
      return { startStr: null, endStr: null };
    }
    if (this.selectedPeriod === "today") {
      return { startStr: todayStr, endStr: todayStr };
    }
    if (this.selectedPeriod === "yesterday") {
      const yest = new Date(now.getTime());
      yest.setDate(yest.getDate() - 1);
      const yestStr = this.getLocalDateStr(yest);
      return { startStr: yestStr, endStr: yestStr };
    }
    if (this.selectedPeriod === "week") {
      const sevenDaysAgo = new Date(now.getTime());
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
      return { startStr: this.getLocalDateStr(sevenDaysAgo), endStr: todayStr };
    }
    if (this.selectedPeriod === "month") {
      const yr = now.getFullYear();
      const mo = this.pad2(now.getMonth() + 1);
      const lastDay = this.pad2(new Date(yr, now.getMonth() + 1, 0).getDate());
      return { startStr: `${yr}-${mo}-01`, endStr: `${yr}-${mo}-${lastDay}` };
    }
    const targetDate = this.activeDateStr || todayStr;
    return { startStr: targetDate, endStr: targetDate };
  },

  getFilteredOrdersByPeriod(allOrders) {
    const now = this.getReferenceNow();
    const todayStr = this.getLocalDateStr(now);

    if (this.selectedPeriod === "all") {
      return allOrders;
    }

    if (this.selectedPeriod === "today") {
      return allOrders.filter(o => this.getOrderDateStr(o) === todayStr);
    }

    if (this.selectedPeriod === "yesterday") {
      const yest = new Date(now.getTime());
      yest.setDate(yest.getDate() - 1);
      const yestStr = this.getLocalDateStr(yest);
      return allOrders.filter(o => this.getOrderDateStr(o) === yestStr);
    }

    if (this.selectedPeriod === "week") {
      const sevenDaysAgo = new Date(now.getTime());
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
      sevenDaysAgo.setHours(0, 0, 0, 0);
      const startStr = this.getLocalDateStr(sevenDaysAgo);
      return allOrders.filter(o => {
        const dStr = this.getOrderDateStr(o);
        return dStr >= startStr && dStr <= todayStr;
      });
    }

    if (this.selectedPeriod === "month") {
      const currentMonth = this.pad2(now.getMonth() + 1);
      const currentYear = String(now.getFullYear());
      const prefix = `${currentYear}-${currentMonth}`;
      return allOrders.filter(o => this.getOrderDateStr(o).startsWith(prefix));
    }

    // Default to activeDateStr (Custom calendar selection)
    const targetDate = this.activeDateStr || todayStr;
    return allOrders.filter(o => this.getOrderDateStr(o) === targetDate);
  },

  render() {
    try {
      this.renderKpis();
    } catch (err) {
      console.error("Counter: renderKpis failed:", err);
    }
    try {
      this.renderSubTab();
    } catch (err) {
      console.error("Counter: renderSubTab failed:", err);
    }
  },

  renderKpis() {
    const allOrders = (window.db && window.db.get("orders")) || [];
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";

    const periodOrders = this.getFilteredOrdersByPeriod(allOrders);
    const validOrders = periodOrders.filter(o => o.status !== "Cancelled");
    const cancelledOrders = periodOrders.filter(o => o.status === "Cancelled");

    const isAggOrd = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const directValidOrders = validOrders.filter(o => !isAggOrd(o));
    const aggValidOrders = validOrders.filter(o => isAggOrd(o));

    // Dynamic Multi-Payment Attribution (Direct Cash/UPI + legacy Card/Split; Swiggy/Zomato excluded from Sales/Bill Count)
    let cashSales = 0;
    let upiSales = 0;
    let cardSales = 0;
    let cashBillsCount = 0;
    let upiBillsCount = 0;
    let cardBillsCount = 0;

    directValidOrders.forEach(o => {
      const pm = (o.paymentMethod || "Cash").toLowerCase();
      const tot = Number(o.total) || 0;
      if (pm === "cash") {
        cashSales += tot;
        cashBillsCount++;
      } else if (pm === "upi") {
        upiSales += tot;
        upiBillsCount++;
      } else if (pm === "card") {
        cardSales += tot;
        cardBillsCount++;
      } else if (pm === "split" && o.splitDetails) {
        const c = Number(o.splitDetails.cash) || 0;
        const u = Number(o.splitDetails.upi) || 0;
        const cr = Number(o.splitDetails.card) || 0;
        cashSales += c;
        upiSales += u;
        cardSales += cr;
        if (c > 0) cashBillsCount++;
        if (u > 0) upiBillsCount++;
        if (cr > 0) cardBillsCount++;
      } else {
        cashSales += tot;
        cashBillsCount++;
      }
    });

    const netSales = directValidOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const fin = (window.db && typeof window.db.calculateOrdersFinancials === "function")
      ? window.db.calculateOrdersFinancials(validOrders)
      : { grossProfit: Math.round(netSales * 0.68), totalCOGS: Math.round(netSales * 0.32), directCOGS: Math.round(netSales * 0.32), aggregatorCOGS: 0, swiggyOrdersCount: 0, zomatoOrdersCount: 0 };
    const directCOGSVal = Math.round(fin.directCOGS !== undefined ? fin.directCOGS : (fin.totalCOGS || 0));
    const grossDishProfit = Math.max(0, Math.round((fin.netSales !== undefined ? fin.netSales : netSales) - directCOGSVal));
    const aggCOGS = Math.round(fin.aggregatorCOGS || 0);
    const totalFoodCost = Math.round(fin.totalCOGS !== undefined ? fin.totalCOGS : (directCOGSVal + aggCOGS));
    const swiggyCnt = Number(fin.swiggyOrdersCount) || aggValidOrders.filter(o => String(o.paymentMethod || "").toLowerCase() === "swiggy").length;
    const zomatoCnt = Number(fin.zomatoOrdersCount) || aggValidOrders.filter(o => String(o.paymentMethod || "").toLowerCase() === "zomato").length;
    const swiggyMenuVal = Math.round(fin.swiggyMenuValue !== undefined
      ? fin.swiggyMenuValue
      : aggValidOrders.filter(o => String(o.paymentMethod || "").toLowerCase() === "swiggy").reduce((s, o) => s + (Number(o.total) || 0), 0));
    const zomatoMenuVal = Math.round(fin.zomatoMenuValue !== undefined
      ? fin.zomatoMenuValue
      : aggValidOrders.filter(o => String(o.paymentMethod || "").toLowerCase() === "zomato").reduce((s, o) => s + (Number(o.total) || 0), 0));
    const aggMenuTotal = Math.round(fin.aggregatorMenuValue !== undefined
      ? fin.aggregatorMenuValue
      : (swiggyMenuVal + zomatoMenuVal));
    const periodRange = this.getPeriodDateRange();
    const settleSummary = (window.db && typeof window.db.getAggregatorSettlementsSummary === "function")
      ? window.db.getAggregatorSettlementsSummary(periodRange.startStr, periodRange.endStr)
      : { totalPayout: 0, swiggyPayout: 0, zomatoPayout: 0 };
    const payoutTotal = Math.round(Number(settleSummary.totalPayout) || 0);
    const swiggyPayout = Math.round(Number(settleSummary.swiggyPayout) || 0);
    const zomatoPayout = Math.round(Number(settleSummary.zomatoPayout) || 0);
    const avgTicketVal = directValidOrders.length > 0 ? Math.round(netSales / directValidOrders.length) : 0;

    // Percentage shares
    const cashPct = netSales > 0 ? Math.round((cashSales / netSales) * 100) : 0;
    const upiPct = netSales > 0 ? Math.round((upiSales / netSales) * 100) : 0;
    const cardPct = netSales > 0 ? Math.round((cardSales / netSales) * 100) : 0;
    const digitalPct = netSales > 0 ? Math.min(100, Math.round(((upiSales + cardSales) / netSales) * 100)) : 0;

    // Update Top Scorecard Elements
    const totalEl = document.getElementById("counter-total-sales");
    const ordersEl = document.getElementById("counter-orders-count");
    const activePill = document.getElementById("counter-orders-active-pill");
    const grossProfitPill = document.getElementById("counter-gross-profit-pill");
    const voidPill = document.getElementById("counter-orders-void-pill");

    const cashEl = document.getElementById("counter-cash-sales");
    const cashCountEl = document.getElementById("counter-cash-count");
    const cashPctPill = document.getElementById("counter-cash-pct-pill");

    const upiEl = document.getElementById("counter-upi-sales");
    const upiCountEl = document.getElementById("counter-upi-count");
    const upiPctPill = document.getElementById("counter-upi-pct-pill");

    const cardEl = document.getElementById("counter-card-sales");
    const cardCountEl = document.getElementById("counter-card-count");
    const cardPctPill = document.getElementById("counter-card-pct-pill");
    const aovSubEl = document.getElementById("counter-aov-sub");
    const foodCostEl = document.getElementById("counter-food-cost-val");
    const posCostPill = document.getElementById("counter-pos-cost-pill");
    const szCostPill = document.getElementById("counter-sz-cost-pill");
    const digitalShareBadge = document.getElementById("counter-digital-share-badge");
    const pulseHintEl = document.getElementById("counter-pulse-orders-hint");

    if (totalEl) totalEl.textContent = `${currency}${Math.round(netSales).toLocaleString("en-IN")}`;
    if (ordersEl) ordersEl.textContent = `${directValidOrders.length} valid bills placed`;
    if (activePill) activePill.innerHTML = `<i class="fa-solid fa-receipt"></i> ${directValidOrders.length} Bills`;
    if (grossProfitPill) {
      const pSign = grossDishProfit >= 0 ? "+" : "-";
      grossProfitPill.innerHTML = `<i class="fa-solid fa-coins"></i> ${pSign}${currency}${Math.abs(grossDishProfit).toLocaleString("en-IN")} Profit`;
    }
    if (voidPill) {
      if (cancelledOrders.length > 0) {
        voidPill.style.display = "inline-flex";
        voidPill.innerHTML = `<i class="fa-solid fa-ban"></i> ${cancelledOrders.length} Void`;
      } else {
        voidPill.style.display = "none";
      }
    }

    if (cashEl) cashEl.textContent = `${currency}${Math.round(cashSales).toLocaleString("en-IN")}`;
    if (cashCountEl) cashCountEl.textContent = `${cashBillsCount} bills`;
    if (cashPctPill) cashPctPill.textContent = `${cashPct}% share`;

    if (upiEl) upiEl.textContent = `${currency}${Math.round(upiSales).toLocaleString("en-IN")}`;
    if (upiCountEl) upiCountEl.textContent = `${upiBillsCount} bills`;
    if (upiPctPill) upiPctPill.textContent = `${upiPct}% share`;

    if (cardEl) cardEl.textContent = `${currency}${payoutTotal.toLocaleString("en-IN")}`;
    if (cardCountEl) cardCountEl.textContent = `${aggValidOrders.length} orders`;
    if (cardPctPill) cardPctPill.textContent = `S: ${swiggyCnt} · Z: ${zomatoCnt} orders`;
    if (aovSubEl) {
      aovSubEl.textContent = payoutTotal > 0
        ? `S ${currency}${swiggyPayout.toLocaleString("en-IN")} · Z ${currency}${zomatoPayout.toLocaleString("en-IN")}`
        : (aggMenuTotal > 0 ? `Orders: ${currency}${aggMenuTotal.toLocaleString("en-IN")} (Pending)` : "Awaiting Payout");
    }
    if (foodCostEl) foodCostEl.textContent = `${currency}${totalFoodCost.toLocaleString("en-IN")}`;
    if (posCostPill) posCostPill.textContent = `POS: ${currency}${directCOGSVal.toLocaleString("en-IN")}`;
    if (szCostPill) szCostPill.textContent = `S/Z: ${currency}${aggCOGS.toLocaleString("en-IN")}`;
    if (digitalShareBadge) digitalShareBadge.textContent = `${digitalPct}% Cashless`;
    if (pulseHintEl) pulseHintEl.textContent = `${directValidOrders.length} POS bills · Avg ${currency}${avgTicketVal.toLocaleString("en-IN")}${aggValidOrders.length > 0 ? ` · ${aggValidOrders.length} Swiggy/Zomato (Orders ${currency}${aggMenuTotal.toLocaleString("en-IN")})` : ""}`;

    // Update Visual Payment Split Ribbon
    const ribbonCash = document.getElementById("ribbon-bar-cash");
    const ribbonUpi = document.getElementById("ribbon-bar-upi");
    const ribbonCard = document.getElementById("ribbon-bar-card");
    const ribbonCashPct = document.getElementById("ribbon-cash-pct");
    const ribbonUpiPct = document.getElementById("ribbon-upi-pct");
    const ribbonCardPct = document.getElementById("ribbon-card-pct");

    if (ribbonCash) ribbonCash.style.width = `${cashPct}%`;
    if (ribbonUpi) ribbonUpi.style.width = `${upiPct}%`;
    if (ribbonCard) ribbonCard.style.width = `${cardPct}%`;
    if (ribbonCashPct) ribbonCashPct.textContent = `${cashPct}% (₹${Math.round(cashSales).toLocaleString("en-IN")})`;
    if (ribbonUpiPct) ribbonUpiPct.textContent = `${upiPct}% (₹${Math.round(upiSales).toLocaleString("en-IN")})`;
    if (ribbonCardPct) ribbonCardPct.textContent = `${aggValidOrders.length} orders (Orders ${currency}${aggMenuTotal.toLocaleString("en-IN")} · Payout ${currency}${payoutTotal.toLocaleString("en-IN")} · Cost ${currency}${aggCOGS.toLocaleString("en-IN")})`;

    // Update 5 KPI Card Progress Bars
    const counterMarginPct = netSales > 0 ? Math.max(0, Math.min(100, Math.round((grossDishProfit / netSales) * 100))) : 0;
    const marginLblEl = document.getElementById("counter-margin-pct-lbl");
    const marginBarEl = document.getElementById("counter-margin-pct-bar");
    if (marginLblEl) marginLblEl.textContent = `${counterMarginPct}%`;
    if (marginBarEl) marginBarEl.style.width = `${counterMarginPct}%`;

    const cashBarLblEl = document.getElementById("counter-cash-bar-lbl");
    const cashBarFillEl = document.getElementById("counter-cash-bar-fill");
    if (cashBarLblEl) cashBarLblEl.textContent = `${cashPct}%`;
    if (cashBarFillEl) cashBarFillEl.style.width = `${cashPct}%`;

    const upiBarLblEl = document.getElementById("counter-upi-bar-lbl");
    const upiBarFillEl = document.getElementById("counter-upi-bar-fill");
    if (upiBarLblEl) upiBarLblEl.textContent = `${upiPct}%`;
    if (upiBarFillEl) upiBarFillEl.style.width = `${upiPct}%`;

    const szPayoutRatio = aggMenuTotal > 0 ? Math.min(100, Math.round((payoutTotal / aggMenuTotal) * 100)) : (payoutTotal > 0 ? 100 : 0);
    const szBarLblEl = document.getElementById("counter-sz-bar-lbl");
    const szBarFillEl = document.getElementById("counter-sz-bar-fill");
    if (szBarLblEl) szBarLblEl.textContent = aggMenuTotal > 0 ? `${szPayoutRatio}%` : (payoutTotal > 0 ? "100%" : "0%");
    if (szBarFillEl) szBarFillEl.style.width = `${szPayoutRatio}%`;

    const totalRevenueBase = netSales + payoutTotal;
    const foodCostRatioPct = totalRevenueBase > 0 ? Math.min(100, Math.round((totalFoodCost / totalRevenueBase) * 100)) : 0;
    const foodCostLblEl = document.getElementById("counter-food-cost-pct-lbl");
    const foodCostBarEl = document.getElementById("counter-food-cost-pct-bar");
    if (foodCostLblEl) {
      foodCostLblEl.textContent = `${foodCostRatioPct}%`;
      foodCostLblEl.style.color = foodCostRatioPct <= 35 ? "#059669" : (foodCostRatioPct <= 45 ? "#b45309" : "#dc2626");
    }
    if (foodCostBarEl) {
      foodCostBarEl.style.width = `${foodCostRatioPct}%`;
      foodCostBarEl.style.background = foodCostRatioPct <= 35 ? "#10b981" : (foodCostRatioPct <= 45 ? "#f59e0b" : "#ef4444");
    }

    this.recalculateDrawerMath();
  },

  shareCounterWhatsApp() {
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";
    const totalTxt = (document.getElementById("counter-total-sales") || {}).textContent || `${currency}0`;
    const cashTxt = (document.getElementById("counter-cash-sales") || {}).textContent || `${currency}0`;
    const upiTxt = (document.getElementById("counter-upi-sales") || {}).textContent || `${currency}0`;
    const szTxt = (document.getElementById("counter-card-sales") || {}).textContent || `${currency}0`;
    const costTxt = (document.getElementById("counter-food-cost-val") || {}).textContent || `${currency}0`;
    const periodRange = this.getPeriodDateRange();
    const lines = [
      `*Crust & Chilly — Daily Counter Summary*`,
      `📅 ${periodRange.startStr === periodRange.endStr ? periodRange.startStr : `${periodRange.startStr} to ${periodRange.endStr}`}`,
      `--------------------------`,
      `💰 Net Collection: *${totalTxt}*`,
      `💵 Cash in Till: ${cashTxt}`,
      `📱 UPI / QR: ${upiTxt}`,
      `🛵 Swiggy/Zomato Payout: ${szTxt}`,
      `🍔 Total Food Cost: ${costTxt}`
    ];
    window.open(`https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`, "_blank");
  },

  renderSubTab() {
    const mount = document.getElementById("counter-subtab-mount");
    if (!mount) return;

    const ind = document.getElementById("counter-subtab-indicator");
    if (ind) {
      if (this.activeTab === "bills") {
        ind.innerHTML = `<i class="fa-solid fa-circle-check" style="color: #059669;"></i> Real-time orders audit`;
      } else if (this.activeTab === "drawer") {
        ind.innerHTML = `<i class="fa-solid fa-shield-halved" style="color: #2563eb;"></i> Physical cash reconciliation`;
      } else if (this.activeTab === "velocity") {
        ind.innerHTML = `<i class="fa-solid fa-fire" style="color: #d97706;"></i> Rush & peak throughput`;
      } else if (this.activeTab === "shifts") {
        ind.innerHTML = `<i class="fa-solid fa-clock-rotate-left" style="color: #6366f1;"></i> Shift closing audit log`;
      }
    }

    if (this.activeTab === "bills") {
      this.renderBillsTab(mount);
    } else if (this.activeTab === "drawer") {
      this.renderDrawerTab(mount);
    } else if (this.activeTab === "velocity") {
      this.renderVelocityTab(mount);
    } else if (this.activeTab === "shifts") {
      this.renderShiftsTab(mount);
    }
  },

  // =========================================================================
  // SUB-TAB 1: BILLS & ORDERS AUDIT STREAM (WITH QUICK FILTER CHIPS & BULK)
  // =========================================================================
  renderBillsTab(mount) {
    const allOrders = (window.db && window.db.get("orders")) || [];
    const periodOrders = this.getFilteredOrdersByPeriod(allOrders);
    const validOrders = periodOrders.filter(o => o.status !== "Cancelled");
    const cashCount = validOrders.filter(o => (o.paymentMethod || "Cash").toLowerCase() === "cash").length;
    const upiCount = validOrders.filter(o => (o.paymentMethod || "").toLowerCase() === "upi").length;
    const swiggyCount = validOrders.filter(o => (o.paymentMethod || "").toLowerCase() === "swiggy").length;
    const zomatoCount = validOrders.filter(o => (o.paymentMethod || "").toLowerCase() === "zomato").length;
    const dineInCount = validOrders.filter(o => (o.type || "Dine-in") === "Dine-in").length;
    const takeawayCount = validOrders.filter(o => (o.type || "Dine-in") === "Takeaway").length;
    const voidCount = periodOrders.filter(o => o.status === "Cancelled").length;

    mount.innerHTML = `
      <div class="glass-card view-animate" style="padding: 18px 20px; display: flex; flex-direction: column; gap: 14px; border-radius: 16px; background: #ffffff; border: 1px solid #f0f3f9;">
        
        <!-- Header & Top Filter Row -->
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
          <div>
            <h3 style="font-size: 15px; font-weight: 900; color: var(--text-dark); margin: 0 0 2px 0; display: flex; align-items: center; gap: 8px;">
              <i class="fa-solid fa-receipt" style="color: #2563eb;"></i> Bills Audit & Orders Stream
            </h3>
            <p style="font-size: 11.5px; color: var(--text-muted); margin: 0; font-weight: 600;">
              Tap any bill to expand items • Select multiple for bulk operations • Switch payment • WhatsApp receipt.
            </p>
          </div>

          <!-- Live Search Box with Instant Clear -->
          <div class="counter-search-box" style="position: relative; width: 260px;">
            <input type="text" id="counter-search-input" class="form-input" placeholder="Search Bill# / Token / Phone / Item..." value="${window.escapeHtml ? window.escapeHtml(this.searchQuery) : this.searchQuery}" style="padding: 6px 30px 6px 32px; font-size: 12px; height: 36px; border-radius: 10px; width: 100%;">
            <i class="fa-solid fa-magnifying-glass" style="position: absolute; left: 10px; top: 11px; color: var(--text-muted); font-size: 12px; pointer-events: none;"></i>
            ${this.searchQuery ? `
              <button type="button" id="btn-clear-search" style="position: absolute; right: 8px; top: 8px; border: none; background: #e2e8f0; color: var(--text-dark); width: 20px; height: 20px; border-radius: 50%; font-size: 10px; cursor: pointer; display: flex; align-items: center; justify-content: center;">
                <i class="fa-solid fa-xmark"></i>
              </button>
            ` : ''}
          </div>
        </div>

        <!-- 1-Tap Quick Filter Chips Strip -->
        <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap; background: #f8fafc; padding: 6px 8px; border-radius: 10px; border: 1px solid var(--border-color);">
          <span style="font-size: 11px; font-weight: 800; color: var(--text-muted); margin-right: 4px; text-transform: uppercase;">Quick Filter:</span>
          
          <button type="button" class="counter-quick-chip ${this.quickFilterChip === 'all' ? 'active' : ''}" data-chip="all">
            All Bills <span class="chip-badge">${periodOrders.length}</span>
          </button>
          
          <button type="button" class="counter-quick-chip ${this.quickFilterChip === 'cash' ? 'active' : ''}" data-chip="cash">
            <i class="fa-solid fa-money-bill-wave" style="color: #059669;"></i> Cash <span class="chip-badge">${cashCount}</span>
          </button>

          <button type="button" class="counter-quick-chip ${this.quickFilterChip === 'upi' ? 'active' : ''}" data-chip="upi">
            <i class="fa-solid fa-qrcode" style="color: #7c3aed;"></i> UPI QR <span class="chip-badge">${upiCount}</span>
          </button>

          <button type="button" class="counter-quick-chip ${this.quickFilterChip === 'swiggy' ? 'active' : ''}" data-chip="swiggy">
            <i class="fa-solid fa-motorcycle" style="color: #ea580c;"></i> Swiggy <span class="chip-badge">${swiggyCount}</span>
          </button>

          <button type="button" class="counter-quick-chip ${this.quickFilterChip === 'zomato' ? 'active' : ''}" data-chip="zomato">
            <i class="fa-solid fa-utensils" style="color: #e11d48;"></i> Zomato <span class="chip-badge">${zomatoCount}</span>
          </button>

          <button type="button" class="counter-quick-chip ${this.quickFilterChip === 'dinein' ? 'active' : ''}" data-chip="dinein">
            <i class="fa-solid fa-utensils" style="color: #0284c7;"></i> Dine-in <span class="chip-badge">${dineInCount}</span>
          </button>

          <button type="button" class="counter-quick-chip ${this.quickFilterChip === 'takeaway' ? 'active' : ''}" data-chip="takeaway">
            <i class="fa-solid fa-bag-shopping" style="color: #d97706;"></i> Takeaway <span class="chip-badge">${takeawayCount}</span>
          </button>

          ${voidCount > 0 ? `
            <button type="button" class="counter-quick-chip ${this.quickFilterChip === 'void' ? 'active' : ''}" data-chip="void" style="border-color: #fca5a5;">
              <i class="fa-solid fa-ban" style="color: #dc2626;"></i> Void Bills <span class="chip-badge" style="background: #fef2f2; color: #dc2626;">${voidCount}</span>
            </button>
          ` : ''}

          <div style="margin-left: auto; display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
            <select id="counter-status-filter" class="form-input" style="height: 30px; font-size: 11px; font-weight: 700; border-radius: 8px; width: 125px; padding: 2px 6px;">
              <option value="all" ${this.statusFilter === 'all' ? 'selected' : ''}>All Statuses</option>
              <option value="Pending" ${this.statusFilter === 'Pending' ? 'selected' : ''}>Pending</option>
              <option value="Preparing" ${this.statusFilter === 'Preparing' ? 'selected' : ''}>Preparing</option>
              <option value="Ready" ${this.statusFilter === 'Ready' ? 'selected' : ''}>Ready</option>
              <option value="Completed" ${this.statusFilter === 'Completed' ? 'selected' : ''}>Completed</option>
              <option value="Cancelled" ${this.statusFilter === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>
            <select id="counter-sort-by" class="form-input" style="height: 30px; font-size: 11px; font-weight: 700; border-radius: 8px; width: 120px; padding: 2px 6px;">
              <option value="newest" ${this.sortBy === 'newest' ? 'selected' : ''}>Newest First</option>
              <option value="oldest" ${this.sortBy === 'oldest' ? 'selected' : ''}>Oldest First</option>
              <option value="highest" ${this.sortBy === 'highest' ? 'selected' : ''}>Highest ₹</option>
              <option value="lowest" ${this.sortBy === 'lowest' ? 'selected' : ''}>Lowest ₹</option>
            </select>
          </div>
        </div>

        <!-- Dashboard-style 4-Chip Filtered Summary Strip -->
        <div class="counter-v2-summary-strip" id="counter-bills-summary-strip">
          <div class="counter-v2-stat-chip">
            <span class="counter-v2-stat-lbl">MATCHING BILLS</span>
            <strong class="counter-v2-stat-val" id="counter-records-count">0 bills</strong>
          </div>
          <div class="counter-v2-stat-chip">
            <span class="counter-v2-stat-lbl">NET COLLECTED</span>
            <strong class="counter-v2-stat-val" id="counter-records-amount" style="color: #2563eb;">₹0</strong>
          </div>
          <div class="counter-v2-stat-chip">
            <span class="counter-v2-stat-lbl">EST. DISH PROFIT</span>
            <strong class="counter-v2-stat-val" id="counter-records-profit" style="color: #059669;">+₹0</strong>
          </div>
          <div class="counter-v2-stat-chip">
            <span class="counter-v2-stat-lbl">AVERAGE TICKET</span>
            <strong class="counter-v2-stat-val" id="counter-records-aov" style="color: #7c3aed;">₹0</strong>
          </div>
        </div>

        <!-- Orders Table Container -->
        <div class="table-container" style="max-height: 520px; overflow-y: auto; overflow-x: auto; width: 100%; -webkit-overflow-scrolling: touch; border-radius: 10px; border: 1px solid var(--border-color);">
          <table class="premium-table">
            <thead>
              <tr>
                <th style="width: 36px; text-align: center;">
                  <input type="checkbox" id="counter-select-all-checkbox" style="cursor: pointer; width: 15px; height: 15px;">
                </th>
                <th style="min-width: 120px;">Bill # / Token</th>
                <th>Time & Date</th>
                <th>Customer & Type</th>
                <th style="min-width: 180px;">Items Summary</th>
                <th>Payment</th>
                <th>Discount</th>
                <th style="text-align: right;">Total Amount</th>
                <th>Status</th>
                <th style="text-align: center; min-width: 160px;">Actions</th>
              </tr>
            </thead>
            <tbody id="counter-orders-table-body">
              <!-- Rendered dynamically -->
            </tbody>
          </table>
        </div>
      </div>
    `;

    this.bindBillsViewEvents(mount);
    this.renderTableOnly();
  },

  bindBillsViewEvents(mount) {
    const searchInput = mount.querySelector("#counter-search-input");
    const btnClearSearch = mount.querySelector("#btn-clear-search");
    const sortBy = mount.querySelector("#counter-sort-by");
    const statusSelect = mount.querySelector("#counter-status-filter");
    const selectAllCheckbox = mount.querySelector("#counter-select-all-checkbox");

    if (searchInput) {
      searchInput.oninput = (e) => {
        this.searchQuery = e.target.value.trim().toLowerCase();
        this.renderTableOnly();
      };
    }

    if (btnClearSearch) {
      btnClearSearch.onclick = () => {
        this.searchQuery = "";
        if (searchInput) searchInput.value = "";
        this.renderBillsTab(document.getElementById("counter-subtab-mount"));
      };
    }

    if (sortBy) {
      sortBy.onchange = (e) => {
        this.sortBy = e.target.value;
        this.renderTableOnly();
      };
    }

    if (statusSelect) {
      statusSelect.onchange = (e) => {
        this.statusFilter = e.target.value;
        this.renderTableOnly();
      };
    }

    // Quick filter chips click
    mount.querySelectorAll(".counter-quick-chip").forEach(chip => {
      chip.onclick = () => {
        mount.querySelectorAll(".counter-quick-chip").forEach(c => c.classList.remove("active"));
        chip.classList.add("active");
        this.quickFilterChip = chip.getAttribute("data-chip");
        this.renderTableOnly();
      };
    });

    // Select all visible checkbox
    if (selectAllCheckbox) {
      selectAllCheckbox.onchange = (e) => {
        const isChecked = e.target.checked;
        const visibleOrderIds = this.getCurrentlyFilteredOrderIds();
        if (isChecked) {
          visibleOrderIds.forEach(id => this.selectedOrderIds.add(id));
        } else {
          visibleOrderIds.forEach(id => this.selectedOrderIds.delete(id));
        }
        this.updateBulkActionBar();
        this.renderTableOnly();
      };
    }
  },

  getVisibleFilteredOrders() {
    const allOrders = (window.db && window.db.get("orders")) || [];
    let orders = this.getFilteredOrdersByPeriod(allOrders);

    if (this.quickFilterChip === "cash") {
      orders = orders.filter(o => o.status !== "Cancelled" && (o.paymentMethod || "Cash").toLowerCase() === "cash");
    } else if (this.quickFilterChip === "upi") {
      orders = orders.filter(o => o.status !== "Cancelled" && (o.paymentMethod || "").toLowerCase() === "upi");
    } else if (this.quickFilterChip === "swiggy") {
      orders = orders.filter(o => o.status !== "Cancelled" && (o.paymentMethod || "").toLowerCase() === "swiggy");
    } else if (this.quickFilterChip === "zomato") {
      orders = orders.filter(o => o.status !== "Cancelled" && (o.paymentMethod || "").toLowerCase() === "zomato");
    } else if (this.quickFilterChip === "aggregator") {
      orders = orders.filter(o => o.status !== "Cancelled" && ["swiggy", "zomato"].includes((o.paymentMethod || "").toLowerCase()));
    } else if (this.quickFilterChip === "card") {
      orders = orders.filter(o => o.status !== "Cancelled" && (o.paymentMethod || "").toLowerCase() === "card");
    } else if (this.quickFilterChip === "dinein") {
      orders = orders.filter(o => o.status !== "Cancelled" && (o.type || "Dine-in") === "Dine-in");
    } else if (this.quickFilterChip === "takeaway") {
      orders = orders.filter(o => o.status !== "Cancelled" && (o.type || "Dine-in") === "Takeaway");
    } else if (this.quickFilterChip === "void") {
      orders = orders.filter(o => o.status === "Cancelled");
    }

    if (this.statusFilter && this.statusFilter !== "all") {
      orders = orders.filter(o => (o.status || "Pending") === this.statusFilter);
    }

    if (this.searchQuery) {
      const q = this.searchQuery;
      orders = orders.filter(o => {
        const id = (o.id || "").toLowerCase();
        const num = String(o.orderNumber || "").toLowerCase();
        const tok = String(o.tokenNumber || "");
        const name = (o.customerName || "").toLowerCase();
        const phone = String(o.customerPhone || "");
        const items = (o.items || []).map(i => (i.name || "").toLowerCase()).join(" ");
        return id.includes(q) || num.includes(q) || tok.includes(q) || name.includes(q) || phone.includes(q) || items.includes(q);
      });
    }

    return orders.slice().sort((a, b) => {
      if (this.sortBy === "newest") {
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      } else if (this.sortBy === "oldest") {
        return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      } else if (this.sortBy === "highest") {
        return (Number(b.total) || 0) - (Number(a.total) || 0);
      } else if (this.sortBy === "lowest") {
        return (Number(a.total) || 0) - (Number(b.total) || 0);
      }
      return 0;
    });
  },

  getCurrentlyFilteredOrderIds() {
    return this.getVisibleFilteredOrders().map(o => o.id);
  },

  advanceBillStatus(orderId) {
    const orders = (window.db && window.db.get("orders")) || [];
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx === -1) return;
    const cur = orders[idx].status || "Pending";
    const nextMap = { "Pending": "Preparing", "Preparing": "Ready", "Ready": "Completed" };
    const nextStatus = nextMap[cur];
    if (!nextStatus) return;

    orders[idx].status = nextStatus;
    if (nextStatus === "Completed") orders[idx].completedAt = new Date().toISOString();
    window.db.set("orders", orders);
    if (window.showToast) window.showToast(`Bill #${orders[idx].orderNumber || orderId} -> ${nextStatus}`, "success");
    this.render();
  },

  updateBulkActionBar() {
    const bar = document.getElementById("counter-bulk-action-bar");
    const countEl = document.getElementById("counter-bulk-count");
    const totalEl = document.getElementById("counter-bulk-total");
    if (!bar) return;

    if (this.selectedOrderIds.size === 0) {
      bar.style.display = "none";
      return;
    }

    bar.style.display = "flex";
    const allOrders = (window.db && window.db.get("orders")) || [];
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";

    const selectedOrders = allOrders.filter(o => this.selectedOrderIds.has(o.id));
    const totalSum = selectedOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    if (countEl) countEl.textContent = `${this.selectedOrderIds.size} bills selected`;
    if (totalEl) totalEl.textContent = `Total: ${currency}${Math.round(totalSum).toLocaleString("en-IN")}`;
  },

  renderTableOnly() {
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";
    const esc = window.escapeHtml || ((s) => String(s || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));

    const orders = this.getVisibleFilteredOrders();
    const isAggOrd = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const activeMatching = orders.filter(o => o.status !== "Cancelled");
    const activeDirectMatching = activeMatching.filter(o => !isAggOrd(o));
    const totalMatching = activeDirectMatching.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const finMatching = (window.db && typeof window.db.calculateOrdersFinancials === "function")
      ? window.db.calculateOrdersFinancials(activeMatching)
      : { grossProfit: Math.round(totalMatching * 0.68), aggregatorCOGS: 0 };
    const matchingProfit = Math.round(finMatching.grossProfit || 0);
    const matchingAov = activeDirectMatching.length > 0 ? Math.round(totalMatching / activeDirectMatching.length) : 0;

    const countEl = document.getElementById("counter-records-count");
    const amountEl = document.getElementById("counter-records-amount");
    const profitEl = document.getElementById("counter-records-profit");
    const aovEl = document.getElementById("counter-records-aov");

    if (countEl) countEl.textContent = `${orders.length} (${activeDirectMatching.length} POS)`;
    if (amountEl) amountEl.textContent = `${currency}${Math.round(totalMatching).toLocaleString("en-IN")}`;
    if (profitEl) profitEl.textContent = `${matchingProfit >= 0 ? "+" : "-"}${currency}${Math.abs(matchingProfit).toLocaleString("en-IN")}`;
    if (aovEl) aovEl.textContent = `${currency}${matchingAov.toLocaleString("en-IN")}`;

    const tbody = document.getElementById("counter-orders-table-body");
    if (!tbody) return;

    if (orders.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="10" style="text-align: center; color: var(--text-muted); padding: 45px; font-weight: 600;">
            <i class="fa-solid fa-receipt" style="font-size: 32px; opacity: 0.3; display: block; margin-bottom: 8px;"></i>
            No orders found matching your selected criteria.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = orders.map(o => {
      const orderDate = new Date(o.createdAt);
      const timeStr = orderDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const dateStr = this.selectedPeriod !== "today" && this.selectedPeriod !== "yesterday"
        ? `${orderDate.toLocaleDateString("en-IN", { day: '2-digit', month: 'short' })} `
        : "";

      const itemCount = (o.items || []).reduce((sum, i) => sum + (i.quantity || 1), 0);
      const itemsBrief = (o.items || []).map(i => `${i.name} (x${i.quantity})`).join(", ");

      let statusBadge = "badge-pending";
      if (o.status === "Preparing") statusBadge = "badge-preparing";
      if (o.status === "Ready") statusBadge = "badge-ready";
      if (o.status === "Completed") statusBadge = "badge-completed";
      if (o.status === "Cancelled") statusBadge = "badge-cancelled";

      const pm = (o.paymentMethod || "Cash").toLowerCase();
      const isAggRow = pm === "swiggy" || pm === "zomato";
      let payBadge = `<span style="background: #ecfdf5; color: #059669; border: 1px solid #a7f3d0; padding: 2px 7px; border-radius: 8px; font-size: 11px; font-weight: 800;"><i class="fa-solid fa-money-bill"></i> Cash</span>`;
      if (pm === "upi") {
        payBadge = `<span style="background: #f5f3ff; color: #7c3aed; border: 1px solid #ddd6fe; padding: 2px 7px; border-radius: 8px; font-size: 11px; font-weight: 800;"><i class="fa-solid fa-qrcode"></i> UPI</span>`;
      } else if (pm === "swiggy") {
        payBadge = `<span style="background: #fff7ed; color: #ea580c; border: 1px solid #fed7aa; padding: 2px 7px; border-radius: 8px; font-size: 11px; font-weight: 800;"><i class="fa-solid fa-motorcycle"></i> Swiggy</span>`;
      } else if (pm === "zomato") {
        payBadge = `<span style="background: #fff1f2; color: #e11d48; border: 1px solid #fecdd3; padding: 2px 7px; border-radius: 8px; font-size: 11px; font-weight: 800;"><i class="fa-solid fa-utensils"></i> Zomato</span>`;
      } else if (pm === "card") {
        payBadge = `<span style="background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; padding: 2px 7px; border-radius: 8px; font-size: 11px; font-weight: 800;"><i class="fa-solid fa-credit-card"></i> Card</span>`;
      }

      const discTotal = (Number(o.bogoDiscount) || 0) + (Number(o.discount) || 0);
      const discReasonBadge = (discTotal > 0 && o.discountReason)
        ? `<div style="font-size: 9.5px; color: #64748b; font-weight: 700; margin-top: 2px;">🏷️ ${window.escapeHtml(o.discountReason)}</div>`
        : "";
      const discTag = discTotal > 0
        ? `<span style="color: #16a34a; font-weight: 800; font-size: 11px;">-${currency}${discTotal.toFixed(0)}</span>${discReasonBadge}`
        : `<span style="color: var(--text-muted); font-size: 11px;">-</span>`;

      const typeBadge = (o.type || "Dine-in") === "Takeaway"
        ? `<span style="background: #fffbeb; color: #b45309; border: 1px solid #fde68a; padding: 1px 6px; border-radius: 6px; font-size: 10px; font-weight: 800;">Takeaway</span>`
        : `<span style="background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; padding: 1px 6px; border-radius: 6px; font-size: 10px; font-weight: 800;">Dine-in</span>`;

      const isCancelled = o.status === "Cancelled";
      const isExpanded = this.expandedOrderId === o.id;
      const isSelected = this.selectedOrderIds.has(o.id);
      const billFin = !isCancelled && window.db && typeof window.db.calculateOrdersFinancials === "function"
        ? window.db.calculateOrdersFinancials([o])
        : null;
      const billCost = billFin ? Math.round(billFin.totalCOGS || 0) : Math.round(Number(o.totalCOGS) || (Number(o.total) || 0) * 0.32);
      const billProfit = isAggRow ? 0 : (billFin ? Math.round(billFin.grossProfit || 0) : Math.round((Number(o.total) || 0) * 0.68));
      const nextStepLabel = o.status === "Pending" ? "Start" : o.status === "Preparing" ? "Ready" : o.status === "Ready" ? "Done" : "";

      // Expanded items row preview
      const expandedDetailsHtml = isExpanded ? `
        <tr class="bill-expanded-row" style="background: #f8fafc;">
          <td colspan="10" style="padding: 12px 18px; border-top: none; border-bottom: 2px solid #cbd5e1;">
            <div style="background: #ffffff; border: 1px solid var(--border-color); border-radius: 10px; padding: 12px 16px;">
              <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px dashed var(--border-color); padding-bottom: 6px; margin-bottom: 8px; flex-wrap: wrap; gap: 6px;">
                <span style="font-size: 12px; font-weight: 800; color: #2563eb;">Itemized Bill Breakdown · ${isAggRow ? `<span style="color:#ea580c;">Kitchen Cost ${currency}${billCost.toLocaleString("en-IN")} (Non-POS · Pending Weekly Payout)</span>` : `<span style="color: #059669;">Est. Dish Profit +${currency}${billProfit.toLocaleString("en-IN")}</span>`}</span>
                <span style="font-size: 11px; color: var(--text-muted);">Timestamp: ${new Date(o.createdAt).toLocaleString("en-IN")}</span>
              </div>
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px;">
                ${(o.items || []).map(it => `
                  <div style="display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 1px solid var(--border-color); border-radius: 8px; padding: 6px 10px; font-size: 12px;">
                    <div>
                      <strong style="color: var(--text-dark);">${esc(it.name || "Item")}</strong>
                      <span style="color: var(--text-muted); font-size: 11px; margin-left: 4px;">x${it.quantity || 1}</span>
                    </div>
                    <span style="font-weight: 800; color: #2563eb;">${currency}${Number(it.lineTotal || (it.price * it.quantity)).toFixed(2)}</span>
                  </div>
                `).join("")}
              </div>
            </div>
          </td>
        </tr>
      ` : '';

      return `
        <tr class="bill-row-clickable ${isCancelled ? 'table-row-dimmed' : ''} ${isSelected ? 'row-selected' : ''}" data-id="${o.id}" style="${isCancelled ? 'opacity: 0.6; background: #fff5f5;' : isSelected ? 'background: #eff6ff;' : ''} cursor: pointer;">
          <td style="text-align: center;" onclick="event.stopPropagation();">
            <input type="checkbox" class="counter-bill-checkbox" data-id="${o.id}" ${isSelected ? 'checked' : ''} style="cursor: pointer; width: 15px; height: 15px;">
          </td>
          <td>
            <div style="font-weight: 800; color: var(--text-dark); font-size: 13.5px; display: flex; align-items: center; gap: 5px;">
              <i class="fa-solid fa-chevron-${isExpanded ? 'down' : 'right'}" style="font-size: 10px; color: #94a3b8;"></i>
              #${esc(o.orderNumber || o.id)}
            </div>
            <div style="font-size: 11px; font-weight: 800; color: #2563eb; margin-left: 15px;">Token #${o.tokenNumber || 1}</div>
          </td>
          <td>
            <div style="font-size: 12px; font-weight: 700; color: var(--text-dark);">${timeStr}</div>
            <div style="font-size: 10.5px; color: var(--text-muted);">${dateStr}</div>
          </td>
          <td>
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="font-weight: 700; color: var(--text-dark);">${esc(o.customerName || "Walk-in Guest")}</span>
              ${typeBadge}
            </div>
            <div style="font-size: 11px; color: var(--text-muted);">${esc(o.customerPhone || "No phone")}</div>
          </td>
          <td style="max-width: 220px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 12px; color: var(--text-dark);" title="${esc(itemsBrief)}">
            <strong style="color: #2563eb;">${itemCount}x</strong> ${esc(itemsBrief)}
          </td>
          <td>${payBadge}</td>
          <td>${discTag}</td>
          <td style="text-align: right;">
            <div style="font-weight: 900; color: ${isCancelled ? '#94a3b8' : isAggRow ? '#ea580c' : '#2563eb'}; font-size: 14px; ${isCancelled ? 'text-decoration: line-through;' : ''}">
              ${currency}${Number(o.total || 0).toFixed(2)}
            </div>
            ${!isCancelled ? (isAggRow
              ? `<div style="font-size: 10px; font-weight: 800; color: #b45309;">Cost ${currency}${billCost.toLocaleString("en-IN")} · Non-POS</div>`
              : `<div style="font-size: 10px; font-weight: 800; color: #059669;">+${currency}${billProfit.toLocaleString("en-IN")} profit</div>`) : ''}
          </td>
          <td><span class="badge ${statusBadge}">${esc(o.status || "Pending")}</span></td>
          <td style="text-align: center;" onclick="event.stopPropagation();">
            <div style="display: flex; align-items: center; justify-content: center; gap: 5px;">
              
              ${(!isCancelled && nextStepLabel) ? `
                <button class="btn-advance-bill-status" data-id="${o.id}" title="Advance order to next status" style="padding: 4px 8px; font-size: 10.5px; font-weight: 800; border-radius: 8px; border: 1px solid #a7f3d0; background: #ecfdf5; color: #059669; cursor: pointer;">
                  <i class="fa-solid fa-forward-step"></i> ${nextStepLabel}
                </button>
              ` : ''}

              <!-- View / Reprint Bill -->
              <button class="btn btn-secondary btn-reprint-counter" data-id="${o.id}" title="View & Print 80mm Bill" style="padding: 5px 8px; font-size: 11px; border-radius: 8px; font-weight: 700;">
                <i class="fa-solid fa-receipt" style="color: #2563eb;"></i> View
              </button>
              
              <!-- WhatsApp Share -->
              <button class="btn-wa-share" data-id="${o.id}" title="Share Receipt on WhatsApp">
                <i class="fa-brands fa-whatsapp"></i> WA
              </button>

              ${!isCancelled ? `
                <!-- Switch Payment Mode -->
                <button class="btn-edit-paymode" data-id="${o.id}" title="Change Payment Mode (Cash/UPI/Card)">
                  <i class="fa-solid fa-repeat"></i>
                </button>
                
                <!-- Void Order -->
                <button class="btn-void-order" data-id="${o.id}" title="Cancel & Void this Bill">
                  <i class="fa-solid fa-ban"></i> Void
                </button>
              ` : ''}
            </div>
          </td>
        </tr>
        ${expandedDetailsHtml}
      `;
    }).join("");

    // Bind row click for expandable items
    tbody.querySelectorAll(".bill-row-clickable").forEach(row => {
      row.onclick = () => {
        const orderId = row.getAttribute("data-id");
        this.expandedOrderId = this.expandedOrderId === orderId ? null : orderId;
        this.renderTableOnly();
      };
    });

    // Bind individual checkboxes
    tbody.querySelectorAll(".counter-bill-checkbox").forEach(chk => {
      chk.onchange = (e) => {
        const id = e.target.getAttribute("data-id");
        if (e.target.checked) {
          this.selectedOrderIds.add(id);
        } else {
          this.selectedOrderIds.delete(id);
        }
        this.updateBulkActionBar();
        this.renderTableOnly();
      };
    });

    // Bind action listeners
    tbody.querySelectorAll(".btn-advance-bill-status").forEach(btn => {
      btn.onclick = () => {
        const orderId = btn.getAttribute("data-id");
        this.advanceBillStatus(orderId);
      };
    });

    tbody.querySelectorAll(".btn-reprint-counter").forEach(btn => {
      btn.onclick = () => {
        const orderId = btn.getAttribute("data-id");
        this.showReceiptModal(orderId);
      };
    });

    tbody.querySelectorAll(".btn-wa-share").forEach(btn => {
      btn.onclick = () => {
        const orderId = btn.getAttribute("data-id");
        this.shareOrderWhatsApp(orderId);
      };
    });

    tbody.querySelectorAll(".btn-edit-paymode").forEach(btn => {
      btn.onclick = () => {
        const orderId = btn.getAttribute("data-id");
        this.promptChangePaymentMode(orderId);
      };
    });

    tbody.querySelectorAll(".btn-void-order").forEach(btn => {
      btn.onclick = () => {
        const orderId = btn.getAttribute("data-id");
        this.promptVoidOrder(orderId);
      };
    });
  },

  exportSelectedBillsToCsv() {
    if (this.selectedOrderIds.size === 0) return;
    const allOrders = (window.db && window.db.get("orders")) || [];
    const selectedOrders = allOrders.filter(o => this.selectedOrderIds.has(o.id));
    this.generateAndDownloadCsv(selectedOrders, `Selected_Bills_${this.activeDateStr}`);
  },

  bulkMarkCompleted() {
    if (this.selectedOrderIds.size === 0) return;
    const count = this.selectedOrderIds.size;
    window.customModal.confirm({
      title: "Mark Bills Completed",
      message: `Mark ${count} selected bill(s) as Completed?`,
      confirmText: "Mark Completed",
      onConfirm: () => {
        this.selectedOrderIds.forEach(id => {
          window.db.updateOrderStatus(id, "Completed");
        });
        window.showToast(`${count} orders marked Completed!`, "success");
        this.selectedOrderIds.clear();
        this.updateBulkActionBar();
        this.render();
        return true;
      }
    });
  },

  // =========================================================================
  // SUB-TAB 2: CASH DRAWER RECONCILIATION & DENOMINATIONS WORKSTATION
  // =========================================================================
  renderDrawerTab(mount) {
    const allExpenses = (window.db && window.db.get("expenses")) || [];
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";

    // Cash expenses for active date
    const targetDate = this.activeDateStr;
    const periodExpenses = allExpenses.filter(e => {
      const eDate = e.date || (e.createdAt ? this.getIstDateString(new Date(e.createdAt)) : "");
      const isCash = (e.paymentMode || e.paymentMethod || "Cash").toLowerCase() === "cash";
      return isCash && (this.selectedPeriod === "all" || eDate === targetDate);
    });

    const esc = window.escapeHtml || ((s) => String(s || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));
    const expenseRowsHtml = periodExpenses.length === 0
      ? `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 25px; font-weight: 600;">No cash payouts recorded for ${this.activeDateStr}.</td></tr>`
      : periodExpenses.map(e => `
        <tr>
          <td style="font-weight: 700; color: var(--text-dark);">${esc(e.title || e.description || "Expense")}</td>
          <td><span style="font-size: 11px; font-weight: 700; background: #eff6ff; color: #2563eb; padding: 2px 8px; border-radius: 6px;">${esc(e.category || 'General')}</span></td>
          <td style="font-size: 11.5px; color: var(--text-muted);">${e.createdAt ? new Date(e.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--'}</td>
          <td style="font-weight: 900; color: #dc2626; text-align: right;">-${currency}${Number(e.amount).toFixed(2)}</td>
          <td style="text-align: center;">
            <button class="btn btn-secondary btn-delete-expense" data-id="${e.id}" title="Remove this expense entry" style="padding: 3px 8px; font-size: 11px; border-radius: 6px; color: #dc2626;">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </td>
        </tr>
      `).join("");

    mount.innerHTML = `
      <div class="view-animate" style="display: flex; flex-direction: column; gap: 14px;">
        
        <!-- Drawer Settlement Container -->
        <div class="counter-tally-box">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; border-bottom: 1px dashed #cbd5e1; padding-bottom: 10px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <div style="width: 36px; height: 36px; border-radius: 10px; background: #ecfdf5; color: #059669; display: flex; align-items: center; justify-content: center; font-size: 18px;">
                <i class="fa-solid fa-vault"></i>
              </div>
              <div>
                <h4 style="margin: 0; font-size: 15px; font-weight: 800; color: var(--text-dark);">Cash Drawer Settlement & Notes Reconciliation</h4>
                <p style="margin: 2px 0 0 0; font-size: 11.5px; color: var(--text-muted);">Reconcile physical counted drawer notes with registered POS cash sales and petty payouts.</p>
              </div>
            </div>
            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
              <button type="button" class="btn btn-secondary" id="btn-auto-fill-denoms" style="height: 34px; font-size: 11.5px; padding: 0 12px; border-radius: 8px; font-weight: 800; background: #ecfdf5; color: #059669; border-color: #a7f3d0;" title="Auto-calculate ideal notes matching Expected Cash">
                <i class="fa-solid fa-wand-magic-sparkles"></i> Exact Tally
              </button>
              <button type="button" class="btn btn-secondary" id="btn-reset-denoms" style="height: 34px; font-size: 11.5px; padding: 0 12px; border-radius: 8px; font-weight: 700;">
                <i class="fa-solid fa-arrow-rotate-left"></i> Reset Notes
              </button>
              <button type="button" class="btn btn-primary" id="btn-print-tally-slip" style="height: 34px; font-size: 11.5px; padding: 0 14px; border-radius: 8px; font-weight: 800; box-shadow: 0 2px 8px rgba(37, 99, 235, 0.25);">
                <i class="fa-solid fa-print"></i> Print Tally Slip
              </button>
            </div>
          </div>

          <!-- Visual Cash Coverage & Variance Bar -->
          <div style="background: #ffffff; border: 1px solid var(--border-color); border-radius: 12px; padding: 10px 14px; margin-bottom: 14px;">
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; font-weight: 800; margin-bottom: 6px;">
              <span style="color: var(--text-dark);"><i class="fa-solid fa-scale-balanced" style="color: #2563eb; margin-right: 5px;"></i> Drawer Count Progress</span>
              <span id="tally-meter-label" style="color: #64748b;">0% Counted vs Expected</span>
            </div>
            <div style="width: 100%; height: 8px; background: #f1f5f9; border-radius: 999px; overflow: hidden;">
              <div id="tally-meter-fill" style="width: 0%; height: 100%; background: #2563eb; border-radius: 999px; transition: width 0.3s ease, background 0.3s ease;"></div>
            </div>
          </div>

          <!-- Drawer Calculation Math Summary Row -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 16px;">
            
            <!-- Opening Float -->
            <div style="background: #ffffff; border: 1px solid var(--border-color); border-radius: 12px; padding: 12px 14px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Opening Cash Float</span>
                <button type="button" id="btn-edit-float" title="Change Opening Cash Float" style="background: none; border: none; color: #2563eb; cursor: pointer; font-size: 11px; font-weight: 700;">
                  <i class="fa-solid fa-pen"></i> Edit
                </button>
              </div>
              <div id="tally-opening-float" style="font-size: 20px; font-weight: 900; color: var(--text-dark); margin-top: 4px;">₹1,000</div>
              <span style="font-size: 10.5px; color: var(--text-muted);">Morning shift base cash</span>
            </div>

            <!-- (+) Cash Sales -->
            <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 12px 14px;">
              <span style="font-size: 11px; font-weight: 700; color: #047857; text-transform: uppercase;">(+) Cash Sales</span>
              <div id="tally-cash-sales" style="font-size: 20px; font-weight: 900; color: #059669; margin-top: 4px;">₹0</div>
              <span id="tally-cash-bills-count" style="font-size: 10.5px; color: #065f46;">0 bills collected</span>
            </div>

            <!-- (-) Cash Paid Out / Expenses -->
            <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 12px 14px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 11px; font-weight: 700; color: #b91c1c; text-transform: uppercase;">(-) Cash Expenses</span>
                <span id="tally-expense-count" style="font-size: 10.5px; color: #991b1b; font-weight: 700;">${periodExpenses.length} entries</span>
              </div>
              <div id="tally-cash-out" style="font-size: 20px; font-weight: 900; color: #dc2626; margin-top: 4px;">₹0</div>
              <span style="font-size: 10.5px; color: #991b1b;">Petty cash paid from till</span>
            </div>

            <!-- (=) Expected Drawer Cash -->
            <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 12px 14px;">
              <span style="font-size: 11px; font-weight: 700; color: #1d4ed8; text-transform: uppercase;">(=) Expected in Drawer</span>
              <div id="tally-expected-cash" style="font-size: 20px; font-weight: 900; color: #2563eb; margin-top: 4px;">₹1,000</div>
              <span style="font-size: 10.5px; color: #1e40af;">Float + Cash In - Cash Out</span>
            </div>

            <!-- Physical Counted & Difference -->
            <div id="tally-diff-card" style="background: #f8fafc; border: 1.5px solid var(--border-color); border-radius: 12px; padding: 12px 14px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 11px; font-weight: 700; color: var(--text-dark); text-transform: uppercase;">Physical Counted</span>
                <span id="tally-variance-badge" style="font-size: 10.5px; font-weight: 800; padding: 1px 6px; border-radius: 6px; background: #e2e8f0; color: var(--text-dark);">₹0 Diff</span>
              </div>
              <div id="tally-actual-cash" style="font-size: 20px; font-weight: 900; color: var(--text-dark); margin-top: 4px;">₹0</div>
              <span id="tally-variance-desc" style="font-size: 10.5px; color: var(--text-muted);">Enter denominations below</span>
            </div>
          </div>

          <!-- Currency Denomination Note Counters Grid with Quick Stepper Chips (+1, +5, +10) -->
          <div style="background: #ffffff; border: 1px solid var(--border-color); border-radius: 12px; padding: 14px 16px;">
            <div style="font-size: 12.5px; font-weight: 800; color: var(--text-dark); margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between;">
              <span style="display: flex; align-items: center; gap: 6px;">
                <i class="fa-solid fa-money-bill-1-wave" style="color: #059669;"></i> Physical Cash Note Breakdown:
              </span>
              <span style="font-size: 11px; color: var(--text-muted); font-weight: 600;">Type counts or tap +1 / +5 to tally fast</span>
            </div>
            
            <div class="counter-denom-grid">
              ${[500, 200, 100, 50, 20, 10].map(val => `
                <div class="counter-denom-item">
                  <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
                    <span class="counter-denom-label">₹${val}</span>
                    <span id="denom-sub-${val}" style="font-size: 11.5px; font-weight: 800; color: #2563eb;">₹0</span>
                  </div>
                  <div style="display: flex; align-items: center; gap: 6px; width: 100%; margin-top: 4px;">
                    <input type="number" min="0" class="counter-denom-input" data-denom="${val}" value="${this.denominations[val] || ''}" placeholder="0" style="flex: 1;">
                    <div style="display: flex; gap: 2px;">
                      <button type="button" class="btn-denom-step" data-denom="${val}" data-step="1" title="Add 1 note">+1</button>
                      <button type="button" class="btn-denom-step" data-denom="${val}" data-step="5" title="Add 5 notes">+5</button>
                    </div>
                  </div>
                </div>
              `).join("")}

              <!-- Coins -->
              <div class="counter-denom-item">
                <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
                  <span class="counter-denom-label">Coins (₹)</span>
                  <span id="denom-sub-coins" style="font-size: 11.5px; font-weight: 800; color: #2563eb;">₹0</span>
                </div>
                <div style="display: flex; align-items: center; gap: 6px; width: 100%; margin-top: 4px;">
                  <input type="number" min="0" class="counter-denom-input" data-denom="coins" value="${this.denominations.coins || ''}" placeholder="0" style="flex: 1;">
                  <div style="display: flex; gap: 2px;">
                    <button type="button" class="btn-denom-step" data-denom="coins" data-step="10" title="Add ₹10 coins">+10</button>
                    <button type="button" class="btn-denom-step" data-denom="coins" data-step="50" title="Add ₹50 coins">+50</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Petty Cash Payouts Log for this Period -->
        <div class="glass-card" style="padding: 16px 20px; border-radius: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; border-bottom: 1px solid var(--border-color); padding-bottom: 10px;">
            <div>
              <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: var(--text-dark);">
                <i class="fa-solid fa-hand-holding-dollar" style="color: #dc2626; margin-right: 6px;"></i> Till Cash Payouts & Expenses Log
              </h4>
              <p style="margin: 2px 0 0 0; font-size: 11.5px; color: var(--text-muted);">Expenses deducted directly from the cash drawer during this period.</p>
            </div>
            <button class="btn btn-secondary" id="btn-add-payout-secondary" style="height: 32px; font-size: 11.5px; font-weight: 800; border-radius: 8px;">
              <i class="fa-solid fa-plus"></i> Add Cash Out
            </button>
          </div>

          <div class="table-container" style="max-height: 250px; overflow-y: auto;">
            <table class="premium-table" style="font-size: 12.5px;">
              <thead>
                <tr>
                  <th>Description / Purpose</th>
                  <th>Category</th>
                  <th>Time</th>
                  <th style="text-align: right;">Amount</th>
                  <th style="text-align: center;">Action</th>
                </tr>
              </thead>
              <tbody>
                ${expenseRowsHtml}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    `;

    this.bindDrawerEvents(mount);
    this.recalculateDrawerMath();
  },

  bindDrawerEvents(mount) {
    const btnEditFloat = mount.querySelector("#btn-edit-float");
    const btnAutoFill = mount.querySelector("#btn-auto-fill-denoms");
    const btnResetDenoms = mount.querySelector("#btn-reset-denoms");
    const btnPrintTallySlip = mount.querySelector("#btn-print-tally-slip");
    const btnAddPayoutSec = mount.querySelector("#btn-add-payout-secondary");

    if (btnEditFloat) {
      btnEditFloat.onclick = () => this.promptEditOpeningFloat();
    }

    if (btnAutoFill) {
      btnAutoFill.onclick = () => {
        const expected = Math.max(0, Math.round(this._lastExpectedCash || 0));
        let rem = expected;
        const notes = [500, 200, 100, 50, 20, 10];
        const nextDenoms = { 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0 };
        notes.forEach(n => {
          nextDenoms[n] = Math.floor(rem / n);
          rem = rem % n;
        });
        nextDenoms.coins = rem;
        this.denominations = nextDenoms;
        mount.querySelectorAll(".counter-denom-input").forEach(input => {
          const k = input.getAttribute("data-denom");
          input.value = nextDenoms[k] || "";
        });
        this.saveAndRecalcDenominations();
        if (window.showToast) window.showToast(`Matched notes to ₹${expected.toLocaleString("en-IN")} expected till cash.`, "success");
      };
    }

    if (btnResetDenoms) {
      btnResetDenoms.onclick = () => {
        this.denominations = { 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0 };
        mount.querySelectorAll(".counter-denom-input").forEach(input => input.value = "");
        this.saveAndRecalcDenominations();
      };
    }

    if (btnPrintTallySlip) {
      btnPrintTallySlip.onclick = () => this.printTallySlip();
    }

    if (btnAddPayoutSec) {
      btnAddPayoutSec.onclick = () => this.openQuickCashOutModal();
    }

    // Denomination inputs
    mount.querySelectorAll(".counter-denom-input").forEach(input => {
      input.oninput = (e) => {
        const denom = e.target.getAttribute("data-denom");
        const val = Math.max(0, parseInt(e.target.value, 10) || 0);
        this.denominations[denom] = val;
        this.saveAndRecalcDenominations();
      };
    });

    // Quick increment stepper buttons
    mount.querySelectorAll(".btn-denom-step").forEach(btn => {
      btn.onclick = () => {
        const denom = btn.getAttribute("data-denom");
        const step = parseInt(btn.getAttribute("data-step"), 10) || 1;
        const current = parseInt(this.denominations[denom], 10) || 0;
        this.denominations[denom] = current + step;

        const input = mount.querySelector(`.counter-denom-input[data-denom="${denom}"]`);
        if (input) input.value = this.denominations[denom];

        this.saveAndRecalcDenominations();
      };
    });

    // Delete expense buttons
    mount.querySelectorAll(".btn-delete-expense").forEach(btn => {
      btn.onclick = () => {
        const expId = btn.getAttribute("data-id");
        window.customModal.confirm({
          title: "Remove Cash Expense",
          message: "Are you sure you want to remove this cash expense entry? Till balance will be restored.",
          confirmText: "Remove",
          danger: true,
          onConfirm: () => {
            const expenses = (window.db && window.db.get("expenses")) || [];
            const filtered = expenses.filter(e => e.id !== expId);
            window.db.set("expenses", filtered);
            window.showToast("Cash expense removed. Till balance re-calculated.", "info");
            this.render();
            return true;
          }
        });
      };
    });
  },

  recalculateDrawerMath() {
    const allOrders = (window.db && window.db.get("orders")) || [];
    const allExpenses = (window.db && window.db.get("expenses")) || [];
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";

    const periodOrders = this.getFilteredOrdersByPeriod(allOrders);
    const isAggClose = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const validOrders = periodOrders.filter(o => o.status !== "Cancelled" && !isAggClose(o));

    // Cash Sales (with Split payments support)
    let cashSales = 0;
    let cashBillsCount = 0;
    validOrders.forEach(o => {
      const pm = (o.paymentMethod || "Cash").toLowerCase();
      const tot = Number(o.total) || 0;
      if (pm === "cash") {
        cashSales += tot;
        cashBillsCount++;
      } else if (pm === "split" && o.splitDetails) {
        const c = Number(o.splitDetails.cash) || 0;
        cashSales += c;
        if (c > 0) cashBillsCount++;
      }
    });

    // Filter cash expenses for active date
    const targetDate = this.activeDateStr;
    const periodExpenses = allExpenses.filter(e => {
      const eDate = e.date || (e.createdAt ? this.getIstDateString(new Date(e.createdAt)) : "");
      const isCash = (e.paymentMode || e.paymentMethod || "Cash").toLowerCase() === "cash";
      return isCash && (this.selectedPeriod === "all" || eDate === targetDate);
    });

    const cashOut = periodExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const openingFloat = this.getOpeningFloat();
    const expectedCash = openingFloat + cashSales - cashOut;
    this._lastExpectedCash = expectedCash;

    // Physical counted calculation
    const d = this.denominations;
    const sub500 = (d[500] || 0) * 500;
    const sub200 = (d[200] || 0) * 200;
    const sub100 = (d[100] || 0) * 100;
    const sub50 = (d[50] || 0) * 50;
    const sub20 = (d[20] || 0) * 20;
    const sub10 = (d[10] || 0) * 10;
    const subCoins = d.coins || 0;

    const actualCash = sub500 + sub200 + sub100 + sub50 + sub20 + sub10 + subCoins;
    const variance = Math.round(actualCash - expectedCash);

    // Update DOM in Tally panel
    const floatEl = document.getElementById("tally-opening-float");
    const cashSalesEl = document.getElementById("tally-cash-sales");
    const cashBillsCountEl = document.getElementById("tally-cash-bills-count");
    const cashOutEl = document.getElementById("tally-cash-out");
    const expenseCountEl = document.getElementById("tally-expense-count");
    const expectedEl = document.getElementById("tally-expected-cash");
    const actualEl = document.getElementById("tally-actual-cash");
    const diffBadgeEl = document.getElementById("tally-variance-badge");
    const diffDescEl = document.getElementById("tally-variance-desc");
    const diffCardEl = document.getElementById("tally-diff-card");
    const meterLabelEl = document.getElementById("tally-meter-label");
    const meterFillEl = document.getElementById("tally-meter-fill");

    if (floatEl) floatEl.textContent = `${currency}${openingFloat.toLocaleString("en-IN")}`;
    if (cashSalesEl) cashSalesEl.textContent = `${currency}${Math.round(cashSales).toLocaleString("en-IN")}`;
    if (cashBillsCountEl) cashBillsCountEl.textContent = `${cashBillsCount} cash orders`;
    if (cashOutEl) cashOutEl.textContent = `${currency}${Math.round(cashOut).toLocaleString("en-IN")}`;
    if (expenseCountEl) expenseCountEl.textContent = `${periodExpenses.length} cash payouts`;
    if (expectedEl) expectedEl.textContent = `${currency}${Math.round(expectedCash).toLocaleString("en-IN")}`;
    if (actualEl) actualEl.textContent = `${currency}${Math.round(actualCash).toLocaleString("en-IN")}`;
    if (meterLabelEl && meterFillEl) {
      const pctCov = expectedCash > 0 ? Math.min(100, Math.round((actualCash / expectedCash) * 100)) : (actualCash > 0 ? 100 : 0);
      meterFillEl.style.width = `${pctCov}%`;
      if (actualCash === 0) {
        meterFillEl.style.background = "#94a3b8";
        meterLabelEl.textContent = "0% Counted vs Expected";
      } else if (variance === 0) {
        meterFillEl.style.background = "#10b981";
        meterLabelEl.textContent = `100% Exact Balance (${currency}${Math.round(actualCash).toLocaleString("en-IN")})`;
      } else if (variance > 0) {
        meterFillEl.style.background = "#2563eb";
        meterLabelEl.textContent = `${pctCov}% (+${currency}${Math.abs(variance)} Surplus)`;
      } else {
        meterFillEl.style.background = "#ef4444";
        meterLabelEl.textContent = `${pctCov}% (-${currency}${Math.abs(variance)} Short)`;
      }
    }

    // Update denomination sub-labels
    const s500 = document.getElementById("denom-sub-500");
    const s200 = document.getElementById("denom-sub-200");
    const s100 = document.getElementById("denom-sub-100");
    const s50 = document.getElementById("denom-sub-50");
    const s20 = document.getElementById("denom-sub-20");
    const s10 = document.getElementById("denom-sub-10");
    const sCoins = document.getElementById("denom-sub-coins");

    if (s500) s500.textContent = `₹${sub500.toLocaleString("en-IN")}`;
    if (s200) s200.textContent = `₹${sub200.toLocaleString("en-IN")}`;
    if (s100) s100.textContent = `₹${sub100.toLocaleString("en-IN")}`;
    if (s50) s50.textContent = `₹${sub50.toLocaleString("en-IN")}`;
    if (s20) s20.textContent = `₹${sub20.toLocaleString("en-IN")}`;
    if (s10) s10.textContent = `₹${sub10.toLocaleString("en-IN")}`;
    if (sCoins) sCoins.textContent = `₹${subCoins.toLocaleString("en-IN")}`;

    // Variance badge styling
    if (diffBadgeEl && diffDescEl && diffCardEl) {
      if (actualCash === 0) {
        diffBadgeEl.textContent = "Uncounted";
        diffBadgeEl.style.background = "#f1f5f9";
        diffBadgeEl.style.color = "#64748b";
        diffDescEl.textContent = "Enter counted notes below";
        diffCardEl.style.borderColor = "var(--border-color)";
      } else if (variance === 0) {
        diffBadgeEl.textContent = "PERFECT MATCH";
        diffBadgeEl.style.background = "#ecfdf5";
        diffBadgeEl.style.color = "#059669";
        diffDescEl.textContent = "Cash drawer perfectly balanced!";
        diffCardEl.style.borderColor = "#10b981";
      } else if (variance > 0) {
        diffBadgeEl.textContent = `+${currency}${Math.abs(variance)} SURPLUS`;
        diffBadgeEl.style.background = "#eff6ff";
        diffBadgeEl.style.color = "#2563eb";
        diffDescEl.textContent = "Physical cash is higher than register";
        diffCardEl.style.borderColor = "#3b82f6";
      } else {
        diffBadgeEl.textContent = `-${currency}${Math.abs(variance)} SHORTAGE`;
        diffBadgeEl.style.background = "#fef2f2";
        diffBadgeEl.style.color = "#dc2626";
        diffDescEl.textContent = "Drawer cash has a shortfall!";
        diffCardEl.style.borderColor = "#ef4444";
      }
    }
  },

  // =========================================================================
  // SUB-TAB 3: SHIFT RUSH & VELOCITY ANALYTICS
  // =========================================================================
  renderVelocityTab(mount) {
    const allOrders = (window.db && window.db.get("orders")) || [];
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";

    const periodOrders = this.getFilteredOrdersByPeriod(allOrders);
    const isAggClose = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const validOrders = periodOrders.filter(o => o.status !== "Cancelled" && !isAggClose(o));
    const netSales = validOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    const avgTicket = validOrders.length > 0 ? Math.round(netSales / validOrders.length) : 0;
    const totalDiscounts = validOrders.reduce((sum, o) => sum + (Number(o.discount) || 0) + (Number(o.bogoDiscount) || 0), 0);

    let minToken = 999999;
    let maxToken = 0;
    let maxBillVal = 0;
    validOrders.forEach(o => {
      const tok = Number(o.tokenNumber) || 0;
      const tot = Number(o.total) || 0;
      if (tok > 0) {
        if (tok < minToken) minToken = tok;
        if (tok > maxToken) maxToken = tok;
      }
      if (tot > maxBillVal) maxBillVal = tot;
    });

    const tokenRangeText = maxToken > 0 ? `Token #${minToken} - #${maxToken}` : "None";

    // Payment shares
    const cashOrders = validOrders.filter(o => (o.paymentMethod || "Cash").toLowerCase() === "cash");
    const cashSales = cashOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const upiOrders = validOrders.filter(o => (o.paymentMethod || "").toLowerCase() === "upi");
    const upiSales = upiOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const cardOrders = validOrders.filter(o => (o.paymentMethod || "").toLowerCase() === "card");
    const cardSales = cardOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    const cashPct = netSales > 0 ? Math.round((cashSales / netSales) * 100) : 0;
    const upiPct = netSales > 0 ? Math.round((upiSales / netSales) * 100) : 0;
    const cardPct = netSales > 0 ? Math.round((cardSales / netSales) * 100) : 0;

    // Order type shares
    const dineInOrders = validOrders.filter(o => (o.type || "Dine-in") === "Dine-in");
    const takeawayOrders = validOrders.filter(o => (o.type || "Dine-in") === "Takeaway");
    const dineInPct = validOrders.length > 0 ? Math.round((dineInOrders.length / validOrders.length) * 100) : 0;
    const takeawayPct = validOrders.length > 0 ? (100 - dineInPct) : 0;

    mount.innerHTML = `
      <div class="view-animate" style="display: flex; flex-direction: column; gap: 14px;">
        
        <!-- Hourly Store Traffic & Revenue Rush Chart -->
        <div class="glass-card" style="padding: 16px 20px; display: flex; flex-direction: column; gap: 12px; border-radius: 16px; background: #ffffff; border: 1px solid #f0f3f9;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
            <div>
              <h4 style="margin: 0; font-size: 15px; font-weight: 800; color: var(--text-dark); display: flex; align-items: center; gap: 6px;">
                <i class="fa-solid fa-chart-column" style="color: #2563eb;"></i> Hourly Store Traffic & Rush Timeline
              </h4>
              <p style="margin: 2px 0 0 0; font-size: 11.5px; color: var(--text-muted);">Operational rush hours (1:00 PM – 11:50 PM): revenue, bills, and dish profit velocity.</p>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div class="dash-chart-toggle-group" id="counter-velocity-mode-toggle">
                <button type="button" class="dash-chart-toggle-btn ${this.velocityChartMode === 'sales' ? 'active' : ''}" data-vmode="sales">Sales & Bills</button>
                <button type="button" class="dash-chart-toggle-btn ${this.velocityChartMode === 'profit' ? 'active' : ''}" data-vmode="profit">+ Dish Profit</button>
                <button type="button" class="dash-chart-toggle-btn ${this.velocityChartMode === 'mix' ? 'active' : ''}" data-vmode="mix">Cash vs Digital</button>
              </div>
              <span id="counter-peak-hour-badge" style="font-size: 11.5px; font-weight: 800; background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; padding: 4px 10px; border-radius: 8px;">
                Peak: --
              </span>
            </div>
          </div>

          <!-- 4-Chip Velocity Summary Strip -->
          <div class="counter-v2-summary-strip" id="counter-velocity-summary-strip">
            <div class="counter-v2-stat-chip">
              <span class="counter-v2-stat-lbl">ACTIVE HOURS</span>
              <strong class="counter-v2-stat-val" id="vel-active-hours">0 hrs</strong>
            </div>
            <div class="counter-v2-stat-chip">
              <span class="counter-v2-stat-lbl">AVG / ACTIVE HOUR</span>
              <strong class="counter-v2-stat-val" id="vel-avg-hour" style="color: #2563eb;">${currency}0</strong>
            </div>
            <div class="counter-v2-stat-chip">
              <span class="counter-v2-stat-lbl">BEST RUSH HOUR</span>
              <strong class="counter-v2-stat-val" id="vel-best-hour" style="color: #059669;">--</strong>
            </div>
            <div class="counter-v2-stat-chip">
              <span class="counter-v2-stat-lbl">EST. DISH PROFIT</span>
              <strong class="counter-v2-stat-val" id="vel-total-profit" style="color: #7c3aed;">+${currency}0</strong>
            </div>
          </div>

          <div class="dash-chart-wrap" style="height: 230px;">
            <canvas id="counterHourlyVelocityCanvas"></canvas>
          </div>
          <div class="counter-rush-strip" id="counter-rush-timeline" style="height: 62px;"></div>
        </div>

        <!-- Velocity & Payment Share Insights Grid -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px;">
          
          <!-- Payment Mode Share Breakdown -->
          <div class="glass-card" style="padding: 16px 18px; border-radius: 14px; display: flex; flex-direction: column; gap: 10px;">
            <h4 style="margin: 0; font-size: 13.5px; font-weight: 800; color: var(--text-dark);">
              <i class="fa-solid fa-wallet" style="color: #059669; margin-right: 6px;"></i> Payment Modes Distribution
            </h4>
            
            <!-- Horizontal Split Bar -->
            <div style="width: 100%; height: 10px; background: #e2e8f0; border-radius: 6px; overflow: hidden; display: flex; margin-top: 4px;">
              <div style="width: ${cashPct}%; height: 100%; background: #10b981;" title="Cash: ${cashPct}%"></div>
              <div style="width: ${upiPct}%; height: 100%; background: #8b5cf6;" title="UPI: ${upiPct}%"></div>
              <div style="width: ${cardPct}%; height: 100%; background: #3b82f6;" title="Card: ${cardPct}%"></div>
            </div>

            <div style="display: flex; flex-direction: column; gap: 6px; margin-top: 6px; font-size: 12px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="display: flex; align-items: center; gap: 6px;"><span style="width: 10px; height: 10px; border-radius: 50%; background: #10b981;"></span> Cash Orders</span>
                <strong>${currency}${Math.round(cashSales).toLocaleString("en-IN")} (${cashPct}%)</strong>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="display: flex; align-items: center; gap: 6px;"><span style="width: 10px; height: 10px; border-radius: 50%; background: #8b5cf6;"></span> UPI QR Orders</span>
                <strong>${currency}${Math.round(upiSales).toLocaleString("en-IN")} (${upiPct}%)</strong>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="display: flex; align-items: center; gap: 6px;"><span style="width: 10px; height: 10px; border-radius: 50%; background: #3b82f6;"></span> Card Swipes</span>
                <strong>${currency}${Math.round(cardSales).toLocaleString("en-IN")} (${cardPct}%)</strong>
              </div>
            </div>
          </div>

          <!-- Order Type & Ticket Velocity -->
          <div class="glass-card" style="padding: 16px 18px; border-radius: 14px; display: flex; flex-direction: column; gap: 10px;">
            <h4 style="margin: 0; font-size: 13.5px; font-weight: 800; color: var(--text-dark);">
              <i class="fa-solid fa-gauge-high" style="color: #2563eb; margin-right: 6px;"></i> Speed of Service & AOV
            </h4>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 4px;">
              <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px;">
                <span style="font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Average Ticket (AOV)</span>
                <div style="font-size: 18px; font-weight: 900; color: #2563eb; margin-top: 2px;">${currency}${avgTicket}</div>
                <span style="font-size: 10.5px; color: var(--text-muted);">${validOrders.length} valid checks</span>
              </div>

              <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px;">
                <span style="font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Largest Bill</span>
                <div style="font-size: 18px; font-weight: 900; color: #059669; margin-top: 2px;">${currency}${maxBillVal}</div>
                <span style="font-size: 10.5px; color: var(--text-muted);">Max order ticket</span>
              </div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12px; border-top: 1px dashed var(--border-color); padding-top: 8px; margin-top: 4px;">
              <span>Dine-in vs Takeaway:</span>
              <strong>🍽️ ${dineInPct}% Dine-in • 🥡 ${takeawayPct}% Takeaway</strong>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12px;">
              <span>Token Number Range:</span>
              <strong style="color: #2563eb;">${tokenRangeText}</strong>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12px;">
              <span>Total Discounts Dispensed:</span>
              <strong style="color: #16a34a;">-${currency}${Math.round(totalDiscounts).toLocaleString("en-IN")}</strong>
            </div>
          </div>

        </div>

      </div>
    `;

    mount.querySelectorAll("#counter-velocity-mode-toggle button").forEach(btn => {
      btn.onclick = () => {
        mount.querySelectorAll("#counter-velocity-mode-toggle button").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.velocityChartMode = btn.getAttribute("data-vmode") || "sales";
        this.renderRushMeter(validOrders);
      };
    });

    this.renderRushMeter(validOrders);
  },

  renderRushMeter(validOrders) {
    const timelineEl = document.getElementById("counter-rush-timeline");
    const peakBadgeEl = document.getElementById("counter-peak-hour-badge");
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";

    // Operational hours 1:00 PM to 11:50 PM (13..23)
    const hours = [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
    const hourCounts = {};
    const hourSales = {};
    const hourCash = {};
    const hourDigital = {};
    const hourOrdersMap = {};
    hours.forEach(h => {
      hourCounts[h] = 0;
      hourSales[h] = 0;
      hourCash[h] = 0;
      hourDigital[h] = 0;
      hourOrdersMap[h] = [];
    });

    const isAggVel = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());

    validOrders.forEach(o => {
      if (!o.createdAt) return;
      const h = new Date(o.createdAt).getHours();
      if (hourCounts[h] !== undefined) {
        hourOrdersMap[h].push(o);
        if (isAggVel(o)) return;
        const tot = Number(o.total) || 0;
        hourCounts[h]++;
        hourSales[h] += tot;
        const pm = (o.paymentMethod || "Cash").toLowerCase();
        if (pm === "cash") hourCash[h] += tot;
        else if (pm === "split" && o.splitDetails) {
          hourCash[h] += Number(o.splitDetails.cash) || 0;
          hourDigital[h] += (Number(o.splitDetails.upi) || 0) + (Number(o.splitDetails.card) || 0);
        } else {
          hourDigital[h] += tot;
        }
      }
    });

    const hourProfit = {};
    let totalPeriodProfit = 0;
    hours.forEach(h => {
      const list = hourOrdersMap[h];
      if (list.length === 0) {
        hourProfit[h] = 0;
      } else if (window.db && typeof window.db.calculateOrdersFinancials === "function") {
        const fin = window.db.calculateOrdersFinancials(list);
        hourProfit[h] = Math.round(fin.grossProfit || 0);
      } else {
        hourProfit[h] = Math.round(hourSales[h] * 0.68);
      }
      totalPeriodProfit += hourProfit[h];
    });

    const fmtHr = (h) => h === 0 ? "12a" : h === 12 ? "12p" : (h > 12 ? `${h - 12}p` : `${h}a`);
    const fmtHrFull = (h) => h === 0 ? "12 AM" : h === 12 ? "12 PM" : (h > 12 ? `${h - 12} PM` : `${h} AM`);

    const countValues = hours.map(h => hourCounts[h]);
    const maxCount = Math.max.apply(null, countValues.concat([1]));
    let peakHour = null;
    let peakCount = 0;
    let peakSalesVal = 0;
    let activeHoursCount = 0;
    let totalSalesAllHours = 0;

    hours.forEach(h => {
      if (hourCounts[h] > 0) activeHoursCount++;
      totalSalesAllHours += hourSales[h];
      if (hourSales[h] > peakSalesVal || (hourSales[h] === peakSalesVal && hourCounts[h] > peakCount)) {
        peakSalesVal = hourSales[h];
        peakCount = hourCounts[h];
        peakHour = h;
      }
    });

    if (peakBadgeEl) {
      if (peakCount > 0 && peakHour !== null) {
        peakBadgeEl.textContent = `Peak Rush: ${fmtHrFull(peakHour)} (${peakCount} bills • ${currency}${Math.round(hourSales[peakHour]).toLocaleString("en-IN")})`;
      } else {
        peakBadgeEl.textContent = "Peak: No Rush Yet";
      }
    }

    const activeEl = document.getElementById("vel-active-hours");
    const avgEl = document.getElementById("vel-avg-hour");
    const bestEl = document.getElementById("vel-best-hour");
    const profEl = document.getElementById("vel-total-profit");
    if (activeEl) activeEl.textContent = `${activeHoursCount} hrs`;
    if (avgEl) avgEl.textContent = `${currency}${activeHoursCount > 0 ? Math.round(totalSalesAllHours / activeHoursCount).toLocaleString("en-IN") : 0}`;
    if (bestEl) bestEl.textContent = (peakCount > 0 && peakHour !== null) ? `${fmtHrFull(peakHour)} (${peakCount})` : "--";
    if (profEl) profEl.textContent = `+${currency}${totalPeriodProfit.toLocaleString("en-IN")}`;

    if (timelineEl) {
      timelineEl.innerHTML = hours.map(h => {
        const count = hourCounts[h] || 0;
        const sales = hourSales[h] || 0;
        const heightPercent = Math.max(10, Math.round((count / maxCount) * 100));
        const isPeak = h === peakHour && count > 0;
        const label = fmtHr(h);

        return `
          <div class="counter-rush-col" title="${label}: ${count} bills (${currency}${Math.round(sales).toLocaleString('en-IN')})">
            <div class="counter-rush-bar ${isPeak ? 'peak' : ''}" style="height: ${heightPercent}%;"></div>
            <span class="counter-rush-hour" style="${isPeak ? 'color: #2563eb; font-weight: 900;' : ''}">${label}</span>
          </div>
        `;
      }).join("");
    }

    // Chart.js Interactive Hourly Visualization
    const canvas = document.getElementById("counterHourlyVelocityCanvas");
    if (canvas && typeof Chart !== "undefined") {
      try {
        if (this.velocityChart) {
          this.velocityChart.destroy();
        }
        const ctx = canvas.getContext("2d");
        const labels = hours.map(fmtHr);
        const salesArr = hours.map(h => Math.round(hourSales[h]));
        const billsArr = hours.map(h => hourCounts[h]);
        const profitArr = hours.map(h => Math.round(hourProfit[h]));
        const cashArr = hours.map(h => Math.round(hourCash[h]));
        const digitalArr = hours.map(h => Math.round(hourDigital[h]));

        let datasets = [];
        if (this.velocityChartMode === "mix") {
          datasets = [
            { label: "Cash (₹)", data: cashArr, backgroundColor: "rgba(16, 185, 129, 0.85)", borderRadius: 6 },
            { label: "UPI / Card (₹)", data: digitalArr, backgroundColor: "rgba(124, 58, 237, 0.85)", borderRadius: 6 }
          ];
        } else if (this.velocityChartMode === "profit") {
          datasets = [
            { label: "Hourly Sales (₹)", data: salesArr, backgroundColor: "rgba(37, 99, 235, 0.22)", borderColor: "#2563eb", borderWidth: 1.5, borderRadius: 6 },
            { label: "Est. Dish Profit (₹)", data: profitArr, backgroundColor: "rgba(16, 185, 129, 0.85)", borderColor: "#059669", borderWidth: 1.5, borderRadius: 6 }
          ];
        } else {
          datasets = [
            { label: "Hourly Sales (₹)", data: salesArr, backgroundColor: hours.map(h => (h === peakHour && hourCounts[h] > 0) ? "#ff7a45" : "rgba(37, 99, 235, 0.78)"), borderRadius: 6, yAxisID: "y" },
            { label: "Bills Count", type: "line", data: billsArr, borderColor: "#059669", backgroundColor: "#059669", borderWidth: 2.5, tension: 0.3, pointRadius: 3.5, yAxisID: "y1" }
          ];
        }

        const scalesCfg = this.velocityChartMode === "sales" ? {
          x: { grid: { display: false }, ticks: { color: "#64748b", font: { size: 10.5, weight: "bold" } } },
          y: { beginAtZero: true, grid: { color: "rgba(202, 213, 226, 0.45)" }, ticks: { color: "#64748b", font: { size: 10 }, callback: v => `${currency}${v}` } },
          y1: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, ticks: { stepSize: 1, color: "#059669", font: { size: 10, weight: "bold" } } }
        } : {
          x: { stacked: this.velocityChartMode === "mix", grid: { display: false }, ticks: { color: "#64748b", font: { size: 10.5, weight: "bold" } } },
          y: { stacked: this.velocityChartMode === "mix", beginAtZero: true, grid: { color: "rgba(202, 213, 226, 0.45)" }, ticks: { color: "#64748b", font: { size: 10 }, callback: v => `${currency}${v}` } }
        };

        this.velocityChart = new Chart(ctx, {
          type: "bar",
          data: { labels, datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            plugins: {
              legend: { position: "top", align: "end", labels: { boxWidth: 10, font: { size: 11, weight: "bold" } } }
            },
            scales: scalesCfg
          }
        });
      } catch (chartErr) {
        console.error("Velocity Chart error:", chartErr);
      }
    }
  },

  // =========================================================================
  // SUB-TAB 4: SHIFT SETTLEMENT AUDIT LOG (NEW ADVANCED FEATURE)
  // =========================================================================
  renderShiftsTab(mount) {
    let shiftHistory = [];
    try {
      shiftHistory = JSON.parse(localStorage.getItem("crust_shift_history") || "[]");
    } catch (e) {
      shiftHistory = [];
    }

    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";
    const esc = window.escapeHtml || ((s) => String(s || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));

    const totalSettledSales = shiftHistory.reduce((s, sh) => s + (Number(sh.totalSales) || 0), 0);
    const netCumVariance = shiftHistory.reduce((s, sh) => s + (Number(sh.variance) || 0), 0);
    const balancedCount = shiftHistory.filter(sh => Math.abs(Number(sh.variance) || 0) === 0).length;
    const accuracyPct = shiftHistory.length > 0 ? Math.round((balancedCount / shiftHistory.length) * 100) : 100;

    const rowsHtml = shiftHistory.length === 0
      ? `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 40px; font-weight: 600;">No shifts closed yet. Click "Close Register" to settle today's shift.</td></tr>`
      : shiftHistory.map(s => {
        const variance = Number(s.variance || 0);
        let varBadge = `<span style="background: #ecfdf5; color: #059669; font-weight: 800; padding: 2px 8px; border-radius: 6px; font-size: 11px;">Balanced</span>`;
        if (variance > 0) {
          varBadge = `<span style="background: #eff6ff; color: #2563eb; font-weight: 800; padding: 2px 8px; border-radius: 6px; font-size: 11px;">+${currency}${variance} Surplus</span>`;
        } else if (variance < 0) {
          varBadge = `<span style="background: #fef2f2; color: #dc2626; font-weight: 800; padding: 2px 8px; border-radius: 6px; font-size: 11px;">-${currency}${Math.abs(variance)} Short</span>`;
        }

        return `
          <tr>
            <td style="font-weight: 800; color: var(--text-dark);">${esc(s.date || '--')}</td>
            <td style="font-size: 12px; color: var(--text-muted);">${s.closedAt ? new Date(s.closedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--'}</td>
            <td style="font-weight: 700; color: #2563eb;">${esc(s.cashierName || 'Cashier')}</td>
            <td style="font-weight: 800; color: var(--text-dark);">${currency}${Number(s.totalSales || 0).toLocaleString("en-IN")}</td>
            <td style="font-weight: 700;">${currency}${Number(s.expectedCash || 0).toLocaleString("en-IN")}</td>
            <td style="font-weight: 800; color: #059669;">${currency}${Number(s.actualCash || 0).toLocaleString("en-IN")}</td>
            <td>${varBadge}</td>
          </tr>
        `;
      }).join("");

    mount.innerHTML = `
      <div class="glass-card view-animate" style="padding: 18px 20px; display: flex; flex-direction: column; gap: 14px; border-radius: 16px; background: #ffffff; border: 1px solid #f0f3f9;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
          <div>
            <h4 style="margin: 0; font-size: 15px; font-weight: 800; color: var(--text-dark);">
              <i class="fa-solid fa-clock-rotate-left" style="color: #6366f1; margin-right: 6px;"></i> Cashier Shift Settlement Log
            </h4>
            <p style="margin: 2px 0 0 0; font-size: 11.5px; color: var(--text-muted);">Historical permanent record of shift closures, expected cash, counted cash, and variance.</p>
          </div>
          <button type="button" class="btn btn-primary" id="btn-shift-close-trigger" style="height: 34px; font-size: 11.5px; padding: 0 14px; border-radius: 8px; font-weight: 800;">
            <i class="fa-solid fa-file-invoice-dollar"></i> Close Register Now
          </button>
        </div>

        <!-- 4-Chip Shift Audit Scorecard -->
        <div class="counter-v2-summary-strip">
          <div class="counter-v2-stat-chip">
            <span class="counter-v2-stat-lbl">SHIFTS CLOSED</span>
            <strong class="counter-v2-stat-val">${shiftHistory.length}</strong>
          </div>
          <div class="counter-v2-stat-chip">
            <span class="counter-v2-stat-lbl">SETTLED SALES</span>
            <strong class="counter-v2-stat-val" style="color: #2563eb;">${currency}${Math.round(totalSettledSales).toLocaleString("en-IN")}</strong>
          </div>
          <div class="counter-v2-stat-chip">
            <span class="counter-v2-stat-lbl">NET VARIANCE</span>
            <strong class="counter-v2-stat-val" style="color: ${netCumVariance === 0 ? '#059669' : (netCumVariance > 0 ? '#2563eb' : '#dc2626')};">${netCumVariance >= 0 ? '+' : '-'}${currency}${Math.abs(Math.round(netCumVariance)).toLocaleString("en-IN")}</strong>
          </div>
          <div class="counter-v2-stat-chip">
            <span class="counter-v2-stat-lbl">EXACT TALLY RATE</span>
            <strong class="counter-v2-stat-val" style="color: #059669;">${accuracyPct}%</strong>
          </div>
        </div>

        <div class="table-container" style="max-height: 400px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: 10px;">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Time Closed</th>
                <th>Cashier / Manager</th>
                <th>Total Sales</th>
                <th>Expected Cash</th>
                <th>Counted Cash</th>
                <th>Till Variance</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const triggerBtn = mount.querySelector("#btn-shift-close-trigger");
    if (triggerBtn) {
      triggerBtn.onclick = () => this.openShiftCloseWizardModal();
    }
  },

  // =========================================================================
  // ACTIONS: CHANGE PAYMENT MODE, VOID ORDER, CASH OUT, PRINTING, CSV
  // =========================================================================
  openShiftCloseWizardModal() {
    const allOrders = (window.db && window.db.get("orders")) || [];
    const allExpenses = (window.db && window.db.get("expenses")) || [];
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";

    const periodOrders = this.getFilteredOrdersByPeriod(allOrders);
    const isAggClose = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const validOrders = periodOrders.filter(o => o.status !== "Cancelled" && !isAggClose(o));

    const netSales = validOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const cashOrders = validOrders.filter(o => (o.paymentMethod || "Cash").toLowerCase() === "cash");
    const cashSales = cashOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const upiOrders = validOrders.filter(o => (o.paymentMethod || "").toLowerCase() === "upi");
    const upiSales = upiOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const cardOrders = validOrders.filter(o => (o.paymentMethod || "").toLowerCase() === "card");
    const cardSales = cardOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    const targetDate = this.activeDateStr;
    const periodExpenses = allExpenses.filter(e => {
      const eDate = e.date || (e.createdAt ? this.getIstDateString(new Date(e.createdAt)) : "");
      const isCash = (e.paymentMode || e.paymentMethod || "Cash").toLowerCase() === "cash";
      return isCash && (this.selectedPeriod === "all" || eDate === targetDate);
    });
    const cashExpenses = periodExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const openingFloat = this.getOpeningFloat();
    const expectedDrawerCash = openingFloat + cashSales - cashExpenses;

    const d = this.denominations;
    const sub500 = (d[500] || 0) * 500;
    const sub200 = (d[200] || 0) * 200;
    const sub100 = (d[100] || 0) * 100;
    const sub50 = (d[50] || 0) * 50;
    const sub20 = (d[20] || 0) * 20;
    const sub10 = (d[10] || 0) * 10;
    const subCoins = d.coins || 0;
    const actualCash = sub500 + sub200 + sub100 + sub50 + sub20 + sub10 + subCoins;
    const variance = actualCash - expectedDrawerCash;

    const currentUser = (window.auth && window.auth.getUser && window.auth.getUser()) || {};
    const defaultCashier = currentUser.name || "Cashier";

    const modalHtml = `
      <div style="display: flex; flex-direction: column; gap: 14px; font-size: 13px;">
        <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 12px 16px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <strong style="color: #1e40af; font-size: 14px;">Shift Settlement Summary (${this.activeDateStr})</strong>
            <span style="font-size: 11px; color: var(--text-muted);">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 10px; text-align: center;">
            <div style="background: #fff; padding: 8px; border-radius: 8px; border: 1px solid #e2e8f0;">
              <span style="font-size: 10.5px; color: var(--text-muted); display: block;">Net Sales</span>
              <strong style="font-size: 15px; color: #2563eb;">${currency}${Math.round(netSales).toLocaleString("en-IN")}</strong>
            </div>
            <div style="background: #fff; padding: 8px; border-radius: 8px; border: 1px solid #e2e8f0;">
              <span style="font-size: 10.5px; color: var(--text-muted); display: block;">Expected Cash</span>
              <strong style="font-size: 15px; color: #059669;">${currency}${Math.round(expectedDrawerCash).toLocaleString("en-IN")}</strong>
            </div>
            <div style="background: #fff; padding: 8px; border-radius: 8px; border: 1px solid #e2e8f0;">
              <span style="font-size: 10.5px; color: var(--text-muted); display: block;">Counted Cash</span>
              <strong style="font-size: 15px; color: ${variance === 0 ? '#059669' : variance > 0 ? '#2563eb' : '#dc2626'};">${currency}${Math.round(actualCash).toLocaleString("en-IN")}</strong>
            </div>
          </div>
        </div>

        <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 14px; font-size: 12px; display: flex; flex-direction: column; gap: 6px;">
          <div style="display: flex; justify-content: space-between;">
            <span>Opening Cash Float:</span>
            <strong>${currency}${openingFloat}</strong>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span>(+) Cash Sales (${cashOrders.length} bills):</span>
            <strong style="color: #059669;">+${currency}${cashSales}</strong>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span>(-) Cash Expenses (${periodExpenses.length} entries):</span>
            <strong style="color: #dc2626;">-${currency}${cashExpenses}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; border-top: 1px dashed var(--border-color); padding-top: 6px; font-weight: 800;">
            <span>Till Variance:</span>
            <span style="color: ${variance === 0 ? '#059669' : variance > 0 ? '#2563eb' : '#dc2626'};">
              ${variance === 0 ? 'Balanced (₹0)' : variance > 0 ? `+${currency}${variance} Surplus` : `-${currency}${Math.abs(variance)} Shortage`}
            </span>
          </div>
        </div>

        <div>
          <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 5px;">Cashier / Manager Name *</label>
          <input type="text" id="shift-cashier-name" class="form-input" value="${defaultCashier}" style="height: 38px; border-radius: 10px;">
        </div>

        <div>
          <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 5px;">Closing Notes / Remarks (Optional)</label>
          <textarea id="shift-closing-notes" class="form-input" placeholder="e.g. Shift ended smoothly, ₹50 difference due to coin shortage" style="height: 60px; border-radius: 10px; padding: 8px;"></textarea>
        </div>
      </div>
    `;

    window.customModal.show({
      title: "End Shift & Settle Register (Z-Report)",
      bodyHtml: modalHtml,
      confirmText: "Settle & Record Shift",
      cancelText: "Cancel",
      onConfirm: () => {
        const nameInput = document.getElementById("shift-cashier-name");
        const notesInput = document.getElementById("shift-closing-notes");
        const cashierName = nameInput ? nameInput.value.trim() : defaultCashier;
        const notes = notesInput ? notesInput.value.trim() : "";

        if (!cashierName) {
          window.showToast("Please provide Cashier name.", "error");
          return false;
        }

        const shiftRecord = {
          id: `SHIFT-${Date.now()}`,
          date: this.activeDateStr,
          closedAt: new Date().toISOString(),
          cashierName: cashierName,
          totalSales: netSales,
          cashSales: cashSales,
          upiSales: upiSales,
          cardSales: cardSales,
          openingFloat: openingFloat,
          cashExpenses: cashExpenses,
          expectedCash: expectedDrawerCash,
          actualCash: actualCash,
          variance: variance,
          notes: notes
        };

        try {
          const history = JSON.parse(localStorage.getItem("crust_shift_history") || "[]");
          history.unshift(shiftRecord);
          localStorage.setItem("crust_shift_history", JSON.stringify(history.slice(0, 100)));
        } catch (e) {}

        window.showToast(`Shift settled successfully for ${cashierName}!`, "success");
        this.render();
        this.showDaySummaryPrintModal();
        return true;
      }
    });
  },

  promptChangePaymentMode(orderId) {
    const orders = (window.db && window.db.get("orders")) || [];
    const order = orders.find(o => o.id === orderId);
    if (!order) return;

    const currentMode = order.paymentMethod || "Cash";
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";

    const modalHtml = `
      <div style="display: flex; flex-direction: column; gap: 14px; font-size: 13px;">
        <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 12px 14px;">
          <div style="font-weight: 800; color: #1e40af; font-size: 14px;">Order #${order.orderNumber || order.id} (Token #${order.tokenNumber || 1})</div>
          <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px;">
            Total: <strong>${currency}${Number(order.total).toFixed(2)}</strong> | Currently recorded as: <strong style="color: #2563eb;">${currentMode}</strong>
          </div>
        </div>

        <div>
          <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 6px;">Select New Payment Mode:</label>
          <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px;">
            <label style="border: 1.5px solid ${currentMode === 'Cash' ? '#10b981' : 'var(--border-color)'}; padding: 10px; border-radius: 10px; text-align: center; cursor: pointer; background: ${currentMode === 'Cash' ? '#ecfdf5' : '#fff'};">
              <input type="radio" name="new-pay-mode" value="Cash" ${currentMode === 'Cash' ? 'checked' : ''} style="margin-right: 4px;">
              <strong>Cash</strong>
            </label>
            <label style="border: 1.5px solid ${currentMode === 'UPI' ? '#7c3aed' : 'var(--border-color)'}; padding: 10px; border-radius: 10px; text-align: center; cursor: pointer; background: ${currentMode === 'UPI' ? '#f5f3ff' : '#fff'};">
              <input type="radio" name="new-pay-mode" value="UPI" ${currentMode === 'UPI' ? 'checked' : ''} style="margin-right: 4px;">
              <strong>UPI QR</strong>
            </label>
            <label style="border: 1.5px solid ${currentMode === 'Swiggy' ? '#ea580c' : 'var(--border-color)'}; padding: 10px; border-radius: 10px; text-align: center; cursor: pointer; background: ${currentMode === 'Swiggy' ? '#fff7ed' : '#fff'};">
              <input type="radio" name="new-pay-mode" value="Swiggy" ${currentMode === 'Swiggy' ? 'checked' : ''} style="margin-right: 4px;">
              <strong style="color:#ea580c;">Swiggy</strong>
            </label>
            <label style="border: 1.5px solid ${currentMode === 'Zomato' ? '#e11d48' : 'var(--border-color)'}; padding: 10px; border-radius: 10px; text-align: center; cursor: pointer; background: ${currentMode === 'Zomato' ? '#fff1f2' : '#fff'};">
              <input type="radio" name="new-pay-mode" value="Zomato" ${currentMode === 'Zomato' ? 'checked' : ''} style="margin-right: 4px;">
              <strong style="color:#e11d48;">Zomato</strong>
            </label>
          </div>
        </div>

        <div style="font-size: 11px; color: var(--text-muted); background: #f8fafc; padding: 8px 12px; border-radius: 8px;">
          <i class="fa-solid fa-circle-info" style="color: #2563eb;"></i> Changing this mode immediately re-balances Cash Drawer &amp; Swiggy/Zomato Cost tracking.
        </div>
      </div>
    `;

    window.customModal.show({
      title: "Update Bill Payment Method",
      bodyHtml: modalHtml,
      confirmText: "Save Payment Mode",
      cancelText: "Cancel",
      onConfirm: () => {
        const selectedRadio = document.querySelector('input[name="new-pay-mode"]:checked');
        if (!selectedRadio) return true;

        const newMode = selectedRadio.value;
        if (newMode !== currentMode) {
          order.paymentMethod = newMode;
          const isAggNew = newMode === "Swiggy" || newMode === "Zomato";
          order.isAggregator = isAggNew;
          order.platform = isAggNew ? newMode : null;
          order.updatedAt = new Date().toISOString();
          window.db.set("orders", orders);
          window.showToast(`Order #${order.orderNumber || order.id} updated to ${newMode}.`, "success");
          this.render();
        }
        return true;
      }
    });
  },

  shareOrderWhatsApp(orderId) {
    const orders = (window.db && window.db.get("orders")) || [];
    const order = orders.find(o => o.id === orderId);
    if (!order) return;

    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";
    const shopName = settings.restaurantName || "Crust & Chilly";

    let phone = (order.customerPhone || "").replace(/\D/g, "");
    if (!phone || phone.length < 10) {
      window.customModal.prompt({
        title: "Send Bill on WhatsApp",
        label: "Enter Customer WhatsApp Mobile Number (10 digits):",
        value: phone || "",
        type: "tel",
        placeholder: "e.g. 9876543210",
        confirmText: "Open WhatsApp",
        onSubmit: (val) => {
          const cleaned = String(val || "").replace(/\D/g, "");
          if (cleaned.length < 10) {
            window.showToast("Please enter a valid 10-digit mobile number.", "warning");
            return false;
          }
          order.customerPhone = cleaned.slice(-10);
          window.db.set("orders", orders);
          this.shareOrderWhatsApp(orderId);
          return true;
        }
      });
      return;
    }

    if (phone.length === 10) phone = `91${phone}`;

    const itemsText = (order.items || []).map(i => `• ${i.name} x${i.quantity} = ${currency}${(i.price * i.quantity)}`).join("%0A");

    const message = `*${encodeURIComponent(shopName)}*%0A`
      + `Order: *%23${order.orderNumber || order.id}* (Token *%23${order.tokenNumber || 1}*)%0A`
      + `Date: ${new Date(order.createdAt).toLocaleDateString("en-IN")}%0A`
      + `Customer: ${encodeURIComponent(order.customerName || "Valued Guest")}%0A`
      + `--------------------------%0A`
      + `${itemsText}%0A`
      + `--------------------------%0A`
      + `*Total Amount: ${currency}${Number(order.total).toFixed(2)}*%0A`
      + `Paid via: ${order.paymentMethod || "Cash"}%0A%0A`
      + `Thank you for dining at *${encodeURIComponent(shopName)}*! Enjoy your meal!`;

    const waUrl = `https://wa.me/${phone}?text=${message}`;
    window.open(waUrl, "_blank");
  },

  promptVoidOrder(orderId) {
    const orders = (window.db && window.db.get("orders")) || [];
    const order = orders.find(o => o.id === orderId);
    if (!order) return;

    window.customModal.confirm({
      title: `Void Order #${order.orderNumber || order.id}`,
      message: `Are you sure you want to VOID and CANCEL Order #${order.orderNumber || order.id} (₹${order.total})? This will remove it from net counter collection.`,
      confirmText: "Void & Cancel",
      danger: true,
      onConfirm: () => {
        window.db.updateOrderStatus(orderId, "Cancelled");
        window.showToast(`Order #${order.orderNumber || order.id} has been VOIDED.`, "error");
        this.render();
        return true;
      }
    });
  },

  openQuickCashOutModal() {
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";

    const modalHtml = `
      <div style="display: flex; flex-direction: column; gap: 14px; font-size: 13px;">
        <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 10px 14px; color: #991b1b; font-size: 12px; display: flex; align-items: center; gap: 8px;">
          <i class="fa-solid fa-hand-holding-dollar" style="font-size: 16px;"></i>
          <span>This expense will be deducted directly from today's physical cash drawer register.</span>
        </div>

        <div>
          <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 5px; font-size: 11.5px;">Quick Petty Cash Presets</label>
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            <button type="button" class="counter-quick-chip cashout-preset-btn" data-desc="Milk & Dairy Supply" data-amt="200" data-cat="Raw Materials">🥛 Milk ₹200</button>
            <button type="button" class="counter-quick-chip cashout-preset-btn" data-desc="Ice & Beverages" data-amt="150" data-cat="Beverages & Ice">🧊 Ice ₹150</button>
            <button type="button" class="counter-quick-chip cashout-preset-btn" data-desc="Parcel Boxes & Bags" data-amt="250" data-cat="Packaging & Disposables">📦 Packing ₹250</button>
            <button type="button" class="counter-quick-chip cashout-preset-btn" data-desc="Staff Tea & Snacks" data-amt="100" data-cat="Staff Refreshment">☕ Tea ₹100</button>
          </div>
        </div>

        <div>
          <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 5px;">Description / Purpose *</label>
          <input type="text" id="cashout-desc" class="form-input" placeholder="e.g. Milk, Amul Cheese, Ice, Veggies, Gas Refill" style="height: 38px; border-radius: 10px;">
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
          <div>
            <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 5px;">Amount (${currency}) *</label>
            <input type="number" id="cashout-amount" class="form-input" placeholder="0.00" min="1" step="any" style="height: 38px; font-weight: 800; font-size: 14px; border-radius: 10px;">
          </div>
          <div>
            <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 5px;">Category</label>
            <select id="cashout-cat" class="form-input" style="height: 38px; border-radius: 10px; font-weight: 600;">
              <option value="Raw Materials">Raw Materials (Dairy, Veg)</option>
              <option value="Beverages & Ice">Beverages & Ice</option>
              <option value="Packaging & Disposables">Packaging & Disposables</option>
              <option value="Gas & Fuel">Gas & Fuel</option>
              <option value="Staff Refreshment">Staff Refreshment</option>
              <option value="Store Maintenance">Store Maintenance</option>
              <option value="Other Petty Cash">Other Petty Cash</option>
            </select>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
          <div>
            <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 5px;">Payment Mode</label>
            <select id="cashout-mode" class="form-input" style="height: 38px; border-radius: 10px; font-weight: 700;">
              <option value="Cash" selected>Cash (Drawer Cash Out)</option>
              <option value="UPI">UPI / Online</option>
            </select>
          </div>
          <div>
            <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 5px;">Date</label>
            <input type="date" id="cashout-date" class="form-input" value="${this.activeDateStr}" style="height: 38px; border-radius: 10px; font-weight: 600;">
          </div>
        </div>
      </div>
    `;

    window.customModal.show({
      title: "Log Cash Out / Till Expense",
      bodyHtml: modalHtml,
      confirmText: "Record Cash Out",
      cancelText: "Cancel",
      onConfirm: () => {
        const descInput = document.getElementById("cashout-desc");
        const amountInput = document.getElementById("cashout-amount");
        const catInput = document.getElementById("cashout-cat");
        const modeInput = document.getElementById("cashout-mode");
        const dateInput = document.getElementById("cashout-date");

        const desc = descInput ? descInput.value.trim() : "";
        const amount = amountInput ? parseFloat(amountInput.value) : 0;
        const category = catInput ? catInput.value : "Raw Materials";
        const paymentMode = modeInput ? modeInput.value : "Cash";
        const date = dateInput && dateInput.value ? dateInput.value : this.activeDateStr;

        if (!desc) {
          window.showToast("Please provide expense description.", "error");
          return false;
        }
        if (!amount || isNaN(amount) || amount <= 0) {
          window.showToast("Please enter a valid amount.", "error");
          return false;
        }

        const expenses = (window.db && window.db.get("expenses")) || [];
        const newExpense = {
          id: `EXP-${Date.now()}`,
          title: desc,
          description: desc,
          amount: amount,
          category: category,
          paymentMode: paymentMode,
          date: date,
          createdAt: new Date().toISOString()
        };

        expenses.unshift(newExpense);
        window.db.set("expenses", expenses);

        window.showToast(`Logged ₹${amount} expense. Till updated!`, "success");
        this.render();
        return true;
      }
    });

    setTimeout(() => {
      document.querySelectorAll(".cashout-preset-btn").forEach(btn => {
        btn.onclick = () => {
          const dEl = document.getElementById("cashout-desc");
          const aEl = document.getElementById("cashout-amount");
          const cEl = document.getElementById("cashout-cat");
          if (dEl) dEl.value = btn.getAttribute("data-desc") || "";
          if (aEl) aEl.value = btn.getAttribute("data-amt") || "";
          if (cEl) cEl.value = btn.getAttribute("data-cat") || "Raw Materials";
        };
      });
    }, 30);
  },

  exportOrdersToCsv() {
    const orders = this.getVisibleFilteredOrders();

    if (orders.length === 0) {
      window.showToast("No orders available to export.", "error");
      return;
    }

    this.generateAndDownloadCsv(orders, `Crust_Chilly_Bills_${this.activeDateStr}`);
  },

  generateAndDownloadCsv(orders, filename) {
    const headers = ["Order No", "Token No", "Date", "Time", "Customer Name", "Customer Phone", "Type", "Items", "Payment Mode", "Subtotal", "Discount", "Total", "Status"];
    const rows = orders.map(o => {
      const dt = new Date(o.createdAt || Date.now());
      const dateStr = dt.toLocaleDateString("en-IN");
      const timeStr = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const itemsBrief = (o.items || []).map(i => `${i.name} (x${i.quantity})`).join("; ");
      const disc = (Number(o.bogoDiscount) || 0) + (Number(o.discount) || 0);

      return [
        `"#${o.orderNumber || o.id}"`,
        `"${o.tokenNumber || 1}"`,
        `"${dateStr}"`,
        `"${timeStr}"`,
        `"${(o.customerName || 'Walk-in').replace(/"/g, '""')}"`,
        `"${o.customerPhone || ''}"`,
        `"${o.type || 'Dine-in'}"`,
        `"${itemsBrief.replace(/"/g, '""')}"`,
        `"${o.paymentMethod || 'Cash'}"`,
        Number(o.subtotal || 0).toFixed(2),
        disc.toFixed(2),
        Number(o.total || 0).toFixed(2),
        `"${o.status || 'Completed'}"`
      ].join(",");
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `${filename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.showToast(`Exported ${orders.length} bills to CSV successfully!`, "success");
  },

  showDaySummaryPrintModal() {
    const allOrders = (window.db && window.db.get("orders")) || [];
    const allExpenses = (window.db && window.db.get("expenses")) || [];
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";

    const periodOrders = this.getFilteredOrdersByPeriod(allOrders);
    const isAggClose = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const validOrders = periodOrders.filter(o => o.status !== "Cancelled" && !isAggClose(o));
    const cancelledOrders = periodOrders.filter(o => o.status === "Cancelled");

    const grossSales = validOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const cashOrders = validOrders.filter(o => (o.paymentMethod || "Cash").toLowerCase() === "cash");
    const cashSales = cashOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    const upiOrders = validOrders.filter(o => (o.paymentMethod || "").toLowerCase() === "upi");
    const upiSales = upiOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    const cardOrders = validOrders.filter(o => (o.paymentMethod || "").toLowerCase() === "card");
    const cardSales = cardOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    const targetDate = this.activeDateStr;
    const periodExpenses = allExpenses.filter(e => {
      const eDate = e.date || (e.createdAt ? this.getIstDateString(new Date(e.createdAt)) : "");
      return eDate === targetDate;
    });

    const cashExpenses = periodExpenses.filter(e => (e.paymentMode || e.paymentMethod || "Cash").toLowerCase() === "cash")
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const openingFloat = this.getOpeningFloat();
    const expectedDrawerCash = openingFloat + cashSales - cashExpenses;

    const summaryHtml = `
      <div id="counter-summary-printable-area" style="font-family: 'Courier New', monospace; font-size: 12.5px; color: #000; background: #fff; padding: 14px; line-height: 1.4;">
        <div style="text-align: center; margin-bottom: 10px;">
          <h2 style="font-size: 17px; font-weight: 900; margin: 0; text-transform: uppercase;">${settings.restaurantName || "Crust & Chilly"}</h2>
          <p style="font-size: 11px; margin: 2px 0;">DAILY COUNTER SETTLEMENT (Z-REPORT)</p>
          <p style="font-size: 11px; margin: 0;">Date: ${this.activeDateStr} | Time: ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
        </div>

        <div style="border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 6px 0; margin-bottom: 8px;">
          <div style="display: flex; justify-content: space-between;">
            <span>Total Bills Issued:</span>
            <strong>${periodOrders.length} (${validOrders.length} Valid, ${cancelledOrders.length} Void)</strong>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 14px; font-weight: 900; margin-top: 4px;">
            <span>NET COUNTER SALES:</span>
            <span>${currency}${grossSales.toFixed(2)}</span>
          </div>
        </div>

        <div style="margin-bottom: 8px;">
          <strong style="text-decoration: underline;">PAYMENT COLLECTION BREAKDOWN:</strong>
          <div style="display: flex; justify-content: space-between; margin-top: 4px;">
            <span>Cash Sales (${cashOrders.length} bills):</span>
            <strong>${currency}${cashSales.toFixed(2)}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 2px;">
            <span>UPI / QR Sales (${upiOrders.length} bills):</span>
            <strong>${currency}${upiSales.toFixed(2)}</strong>
          </div>
          ${cardSales > 0 ? `
            <div style="display: flex; justify-content: space-between; margin-top: 2px;">
              <span>Card Sales (${cardOrders.length} bills):</span>
              <strong>${currency}${cardSales.toFixed(2)}</strong>
            </div>
          ` : ''}
        </div>

        <div style="border-top: 1px dashed #000; padding-top: 6px; margin-bottom: 8px;">
          <strong style="text-decoration: underline;">CASH DRAWER RECONCILIATION:</strong>
          <div style="display: flex; justify-content: space-between; margin-top: 4px;">
            <span>Opening Float:</span>
            <span>${currency}${openingFloat.toFixed(2)}</span>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span>(+) Cash Sales:</span>
            <span>+${currency}${cashSales.toFixed(2)}</span>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span>(-) Cash Expenses Paid:</span>
            <span>-${currency}${cashExpenses.toFixed(2)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 13px; font-weight: 900; border-top: 1px solid #000; margin-top: 4px; padding-top: 4px;">
            <span>EXPECTED DRAWER CASH:</span>
            <span>${currency}${expectedDrawerCash.toFixed(2)}</span>
          </div>
        </div>

        <div style="text-align: center; margin-top: 18px; font-size: 11px; border-top: 1px dashed #000; padding-top: 8px;">
          Cashier Sign: _____________________<br><br>
          Manager Sign: _____________________
        </div>
      </div>
    `;

    window.customModal.show({
      title: "Daily Counter Summary Slip (Z-Report)",
      bodyHtml: summaryHtml,
      confirmText: "Print Summary Slip",
      cancelText: "Close",
      onConfirm: () => {
        document.body.classList.add("printing-counter-summary");
        window.print();
        setTimeout(() => {
          document.body.classList.remove("printing-counter-summary");
        }, 1000);
        return true;
      }
    });
  },

  printTallySlip() {
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";
    const d = this.denominations;

    const sub500 = (d[500] || 0) * 500;
    const sub200 = (d[200] || 0) * 200;
    const sub100 = (d[100] || 0) * 100;
    const sub50 = (d[50] || 0) * 50;
    const sub20 = (d[20] || 0) * 20;
    const sub10 = (d[10] || 0) * 10;
    const subCoins = d.coins || 0;
    const actualCash = sub500 + sub200 + sub100 + sub50 + sub20 + sub10 + subCoins;

    const tallyHtml = `
      <div id="counter-tally-printable-area" style="font-family: 'Courier New', monospace; font-size: 12.5px; color: #000; background: #fff; padding: 14px; line-height: 1.4;">
        <div style="text-align: center; margin-bottom: 10px;">
          <h2 style="font-size: 17px; font-weight: 900; margin: 0; text-transform: uppercase;">${settings.restaurantName || "Crust & Chilly"}</h2>
          <p style="font-size: 11px; margin: 2px 0;">CASH DRAWER TALLY SLIP</p>
          <p style="font-size: 11px; margin: 0;">Date: ${this.activeDateStr} | Shift Closing</p>
        </div>

        <div style="border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 6px 0; margin-bottom: 8px;">
          <strong style="text-decoration: underline;">PHYSICAL NOTE DENOMINATIONS:</strong>
          <table style="width: 100%; font-size: 12px; margin-top: 4px;">
            <tr><td>Rs 500 x ${d[500] || 0}</td><td style="text-align: right;">${currency}${sub500}</td></tr>
            <tr><td>Rs 200 x ${d[200] || 0}</td><td style="text-align: right;">${currency}${sub200}</td></tr>
            <tr><td>Rs 100 x ${d[100] || 0}</td><td style="text-align: right;">${currency}${sub100}</td></tr>
            <tr><td>Rs 50 x ${d[50] || 0}</td><td style="text-align: right;">${currency}${sub50}</td></tr>
            <tr><td>Rs 20 x ${d[20] || 0}</td><td style="text-align: right;">${currency}${sub20}</td></tr>
            <tr><td>Rs 10 x ${d[10] || 0}</td><td style="text-align: right;">${currency}${sub10}</td></tr>
            <tr><td>Coins Total</td><td style="text-align: right;">${currency}${subCoins}</td></tr>
            <tr style="border-top: 1px solid #000; font-weight: 900; font-size: 14px;">
              <td>TOTAL CASH COUNTED:</td>
              <td style="text-align: right;">${currency}${actualCash}</td>
            </tr>
          </table>
        </div>

        <div style="text-align: center; margin-top: 16px; font-size: 11px;">
          Cashier Sign: _____________________<br><br>
          Verified By: _____________________
        </div>
      </div>
    `;

    window.customModal.show({
      title: "Print Cash Tally Slip",
      bodyHtml: tallyHtml,
      confirmText: "Print Slip",
      cancelText: "Close",
      onConfirm: () => {
        document.body.classList.add("printing-counter-tally");
        window.print();
        setTimeout(() => {
          document.body.classList.remove("printing-counter-tally");
        }, 1000);
        return true;
      }
    });
  },

  showReceiptModal(orderId) {
    const orders = (window.db && window.db.get("orders")) || [];
    const order = orders.find(o => o.id === orderId);
    if (!order) {
      window.showToast("Order not found.", "error");
      return;
    }

    if (window.views && window.views.pos && typeof window.views.pos.showReceiptModal === "function") {
      window.views.pos.showReceiptModal(order, false, "bill");
      return;
    }

    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";
    const dateStr = new Date(order.createdAt).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short"
    });

    const esc = typeof window.escapeHtml === "function" ? window.escapeHtml : (v) => String(v || "");
    const itemsHtml = (order.items || []).map(item => `
      <tr style="border-bottom: 1px dashed #cbd5e1;">
        <td style="padding: 6px 0; font-weight: 600;">${esc(item.name)}</td>
        <td style="padding: 6px 0; text-align: center;">x${item.quantity}</td>
        <td style="padding: 6px 0; text-align: right;">${currency}${item.price}</td>
        <td style="padding: 6px 0; text-align: right; font-weight: 700;">${currency}${item.lineTotal || (item.price * item.quantity)}</td>
      </tr>
    `).join("");

    const bodyHtml = `
      <style>
        @media print {
          @page { size: 80mm auto; margin: 0; }
          body * { visibility: hidden !important; }
          #app-container, .modal-header, .modal-footer, .modal-close-btn { display: none !important; }
          .modal-overlay, .modal-content, .modal-body {
            position: static !important;
            background: transparent !important;
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            max-width: none !important;
          }
          #receipt-print-area, #receipt-print-area * { visibility: visible !important; }
          #receipt-print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 76mm !important;
            border: none !important;
            border-radius: 0 !important;
            padding: 4mm !important;
          }
        }
      </style>
      <div id="receipt-print-area" style="font-family: 'Courier New', monospace; font-size: 13px; color: #1e293b; background: #fff; padding: 16px; border-radius: 12px; border: 1px solid #e2e8f0; line-height: 1.4;">
        <div style="text-align: center; margin-bottom: 12px;">
          <h2 style="font-size: 18px; font-weight: 900; margin: 0; text-transform: uppercase;">${settings.restaurantName || "Crust & Chilly"}</h2>
          <p style="font-size: 11px; margin: 2px 0; color: #64748b;">${settings.address || "Shop No. 09, Shela, Ahmedabad"}</p>
          <p style="font-size: 11px; margin: 0; color: #64748b;">Mo: ${settings.phone || "+91 9664870840"}</p>
        </div>

        <div style="border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 6px 0; margin-bottom: 10px; font-size: 12px;">
          <div style="display: flex; justify-content: space-between;">
            <span><strong>Order:</strong> #${order.orderNumber || order.id}</span>
            <span><strong style="color: #2563eb; font-size: 15px;">Token #${order.tokenNumber || 1}</strong></span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 2px;">
            <span><strong>Date:</strong> ${dateStr}</span>
            <span><strong>Type:</strong> ${order.type || "Dine-in"}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 2px;">
            <span><strong>Customer:</strong> ${order.customerName || "Walk-in Guest"}</span>
            <span><strong>Pay:</strong> ${order.paymentMethod || "Cash"}</span>
          </div>
        </div>

        <table style="width: 100%; font-size: 12px; margin-bottom: 10px;">
          <thead>
            <tr style="border-bottom: 1px solid #000;">
              <th style="text-align: left; padding-bottom: 4px;">Item</th>
              <th style="text-align: center; padding-bottom: 4px;">Qty</th>
              <th style="text-align: right; padding-bottom: 4px;">Rate</th>
              <th style="text-align: right; padding-bottom: 4px;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
        </table>

        <div style="border-top: 1px dashed #000; padding-top: 6px; font-size: 12px;">
          <div style="display: flex; justify-content: space-between;">
            <span>Subtotal:</span>
            <span>${currency}${Number(order.subtotal || 0).toFixed(2)}</span>
          </div>
          ${order.discount ? `
            <div style="display: flex; justify-content: space-between; color: #16a34a;">
              <span>Flat Discount:</span>
              <span>-${currency}${Number(order.discount).toFixed(2)}</span>
            </div>
          ` : ""}
          <div style="display: flex; justify-content: space-between; font-size: 15px; font-weight: 900; border-top: 1px solid #000; margin-top: 6px; padding-top: 4px;">
            <span>GRAND TOTAL:</span>
            <span>${currency}${Number(order.total || 0).toFixed(2)}</span>
          </div>
        </div>

        <div style="text-align: center; margin-top: 14px; font-size: 11px; color: #64748b;">
          *** Thank You! Visit Again ***<br>
          Follow us on Instagram: @crustandchillyindia
        </div>
      </div>
    `;

    window.customModal.show({
      title: `Bill Receipt #${order.orderNumber || order.id}`,
      bodyHtml: bodyHtml,
      confirmText: "Print Receipt",
      cancelText: "Close",
      onConfirm: () => {
        window.print();
        return true;
      }
    });
  }
};
