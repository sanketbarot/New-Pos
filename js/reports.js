// Crust & Chilly POS - Advanced Executive Sales & Profit Analytics Suite 2.0
// Features: Executive Financial Scorecard with Period-over-Period Growth Deltas,
// Store Health & Breakeven Analytics Gauge, Real-Time P&L Waterfall Ledger,
// Calibrated COGS Benchmark Slider, Multi-Stream Trajectory Line Charts (Revenue, Cost, Profit, Cumulative),
// 3-Mode Distribution Share Doughnut (Categories, Expenses, Payment Methods),
// Interactive Menu Engineering & Margin Matrix with 1-Tap Category Pills & Role Filters,
// Zero-Velocity Watchlist, Hourly Rush Curve (2 PM – 12 AM), Day of Week Profitability Matrix,
// Operational Insights (Fulfillment Channels, Cashless Adoption, Discounts Impact),
// Customer Loyalty Tracking, What-If Profit Simulation & Target Breakeven Calculator,
// Printable Official P&L Statement, and Full CSV Export.

window.views = window.views || {};
window.views.reports = {
  activeTab: "financial", // 'financial' | 'menu' | 'insights' | 'simulator'
  startDate: null,
  endDate: null,
  cogsPercent: 32, // Default 32% Food Cost / COGS benchmark
  activeChartMode: "both", // 'both' | 'revenue' | 'profit' | 'cumulative'
  activeDonutMode: "categories", // 'categories' | 'expenses' | 'payments'
  
  // Menu Engineering filters
  menuCategoryFilter: "all",
  menuRoleFilter: "all", // 'all' | 'star' | 'horse' | 'puzzle' | 'slow' | 'lowmargin'
  itemSearchQuery: "",
  itemSortKey: "profit", // 'profit' | 'gross' | 'qty' | 'margin' | 'lowmargin'
  
  // What-If Simulator state
  simSalesDelta: 0, // % change (-30 to +50)
  simCogsRate: 32, // % food cost (20 to 45)
  simExpenseDelta: 0, // % overhead change (-25 to +35)
  
  // Chart instances
  mainTrendChart: null,
  donutBreakdownChart: null,
  hourlyRushChart: null,
  _boundDbUpdate: null,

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

  init(container) {
    const today = this.getReferenceNow();
    const lastWeek = new Date(today.getTime());
    lastWeek.setDate(today.getDate() - 6);

    this.startDate = this.getLocalDateStr(lastWeek);
    this.endDate = this.getLocalDateStr(today);
    this.simCogsRate = this.cogsPercent;

    if (!this._boundDbUpdate) {
      this._boundDbUpdate = () => {
        if (!document.getElementById("rep-gross-sales")) return;
        const activeEl = document.activeElement;
        if (activeEl && activeEl.id === "rep-item-search-input") return;
        this.processDataAndRender();
      };
      window.addEventListener("db-update", this._boundDbUpdate);
    }

    container.innerHTML = `
      <div class="view-animate" style="display: flex; flex-direction: column; gap: 14px; max-width: 100%; width: 100%; overflow-x: hidden;">
        
        <!-- Top Executive Command Bar: Period Selector & Export Actions -->
        <div class="glass-card report-filter-bar" style="padding: 12px 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; border-radius: 14px;">
          
          <div class="report-dates-group" style="display: flex; gap: 10px; flex-wrap: wrap; align-items: center;">
            <span style="font-size: 13.5px; font-weight: 800; color: var(--text-dark); white-space: nowrap; display: flex; align-items: center; gap: 7px;">
              <i class="fa-solid fa-chart-line" style="color: #2563eb; font-size: 15px;"></i> Analytics Period:
            </span>
            
            <!-- Quick Date Preset Pills -->
            <div class="rep-preset-pills" id="rep-preset-group">
              <button type="button" class="btn-rep-preset" data-range="today">Today</button>
              <button type="button" class="btn-rep-preset" data-range="yesterday">Yesterday</button>
              <button type="button" class="btn-rep-preset active" data-range="last7">Last 7 Days</button>
              <button type="button" class="btn-rep-preset" data-range="last30">Last 30 Days</button>
              <button type="button" class="btn-rep-preset" data-range="thisMonth">This Month</button>
              <button type="button" class="btn-rep-preset" data-range="lastMonth">Last Month</button>
            </div>

            <!-- Date Pickers -->
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-left: 2px;">
              <input type="date" id="report-start-date" class="form-input" style="height: 35px; font-size: 11.5px; padding: 4px 8px; border-radius: 10px; width: 130px;" value="${this.startDate}">
              <span style="font-size: 12px; color: var(--text-muted); font-weight: 600;">to</span>
              <input type="date" id="report-end-date" class="form-input" style="height: 35px; font-size: 11.5px; padding: 4px 8px; border-radius: 10px; width: 130px;" value="${this.endDate}">
            </div>
            <button class="btn btn-primary" id="btn-reports-apply-filter" style="padding: 0 15px; height: 35px; font-size: 12px; border-radius: 10px; font-weight: 800; display: inline-flex; align-items: center; gap: 5px;">
              <i class="fa-solid fa-filter"></i> Apply
            </button>
          </div>

          <!-- Utility Operations Toolbar -->
          <div class="report-actions-group" style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
            <button type="button" class="btn btn-secondary" onclick="views.reports.sharePeriodPnLWhatsApp()" style="padding: 0 13px; height: 35px; font-size: 12px; border-radius: 10px; font-weight: 800; display: inline-flex; align-items: center; gap: 6px; background: #ecfdf5; color: #059669; border-color: #a7f3d0;" title="Share Period P&amp;L Summary on WhatsApp">
              <i class="fa-brands fa-whatsapp"></i> Share P&amp;L
            </button>
            <button class="btn btn-secondary" id="btn-report-export-csv" style="padding: 0 13px; height: 35px; font-size: 12px; border-radius: 10px; font-weight: 800; display: inline-flex; align-items: center; gap: 6px;" title="Export Detailed P&L CSV Sheet">
              <i class="fa-solid fa-file-csv" style="color: #2563eb;"></i> Export CSV
            </button>
            <button class="btn btn-secondary" id="btn-report-print-summary" style="padding: 0 13px; height: 35px; font-size: 12px; border-radius: 10px; font-weight: 800; display: inline-flex; align-items: center; gap: 6px;" title="Print Official 80mm / A4 P&L Report">
              <i class="fa-solid fa-print" style="color: #059669;"></i> Print P&L Report
            </button>
            <button type="button" class="btn btn-secondary" onclick="views.reports.processDataAndRender(); window.showToast && window.showToast('Analytics refreshed!', 'info');" style="height: 35px; width: 35px; padding: 0; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center;" title="Refresh Analytics">
              <i class="fa-solid fa-rotate-right"></i>
            </button>
          </div>
        </div>

        <!-- 5-Card Executive Financial Scorecard Grid with Growth Comparison -->
        <div class="rep-kpi-grid">
          
          <!-- Card 1: Gross Sales Revenue -->
          <div class="rep-kpi-card" id="rep-card-gross">
            <div class="dash-kpi-icon-wrap rep-ring-coral">
              <i class="fa-solid fa-arrow-trend-up"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="rep-gross-sales" style="color: #ff8a5c;">₹0</div>
              <div class="rep-kpi-label">Gross Sales Revenue</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-neutral" id="rep-gross-orders-badge"><i class="fa-solid fa-receipt"></i> 0 Bills</span>
                <span id="rep-growth-gross-badge" class="growth-tag growth-up"><i class="fa-solid fa-arrow-trend-up"></i> +0% vs prev</span>
              </div>
              <div class="rep-kpi-mini-progress">
                <div class="rep-kpi-mini-head"><span>Net Realization</span><span id="rep-gross-realize-pct" style="color:#ea580c;">100%</span></div>
                <div class="rep-kpi-mini-track"><div id="rep-gross-realize-bar" class="rep-kpi-mini-fill" style="width:100%; background:linear-gradient(90deg, #ff8a5c, #fb923c);"></div></div>
              </div>
            </div>
          </div>

          <!-- Card 2: Net Realized Revenue -->
          <div class="rep-kpi-card" id="rep-card-net">
            <div class="dash-kpi-icon-wrap rep-ring-cyan">
              <i class="fa-solid fa-wallet"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="rep-net-sales" style="color: #0284c7;">₹0</div>
              <div class="rep-kpi-label">Net Sales Realized</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-cash" id="rep-discounts-badge"><i class="fa-solid fa-tag"></i> Discounts: -₹0</span>
                <span id="rep-growth-aov-badge" class="dash-sub-pill pill-neutral">AOV: ₹0</span>
              </div>
              <div class="rep-kpi-mini-progress">
                <div class="rep-kpi-mini-head"><span>Daily Average</span><span id="rep-net-daily-lbl" style="color:#0284c7;">₹0/day</span></div>
                <div class="rep-kpi-mini-track"><div id="rep-net-daily-bar" class="rep-kpi-mini-fill" style="width:0%; background:linear-gradient(90deg, #0284c7, #38bdf8);"></div></div>
              </div>
            </div>
          </div>

          <!-- Card 3: Food Cost / Recipe COGS Benchmarking -->
          <div class="rep-kpi-card" id="rep-card-cogs" style="cursor: pointer;" onclick="document.getElementById('subtab-rep-menu')?.click()" title="Click to inspect Menu Item Margins">
            <div class="dash-kpi-icon-wrap rep-ring-amber">
              <i class="fa-solid fa-boxes-stacked"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="rep-cogs-val" style="color: #b45309;">₹0</div>
              <div class="rep-kpi-label">Food Cost (COGS)</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-neutral" id="rep-gross-margin-badge"><i class="fa-solid fa-percent"></i> 68% Margin</span>
              </div>
              <div class="rep-kpi-mini-progress">
                <div class="rep-kpi-mini-head"><span>Food Cost Ratio</span><span id="rep-cogs-pct-lbl" style="color:#b45309;">0%</span></div>
                <div class="rep-kpi-mini-track"><div id="rep-cogs-pct-bar" class="rep-kpi-mini-fill" style="width:0%; background:#f59e0b;"></div></div>
              </div>
            </div>
          </div>

          <!-- Card 4: Operating Expenses -->
          <div class="rep-kpi-card" id="rep-card-expense" style="cursor: pointer;" onclick="views.reports.openFixedOverheadModal()" title="Click to configure Monthly Fixed Costs">
            <div class="dash-kpi-icon-wrap rep-ring-rose">
              <i class="fa-solid fa-receipt"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="rep-expense-val" style="color: #e11d48;">₹0</div>
              <div class="rep-kpi-label">Operating Overheads</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-neutral" id="rep-expense-entries-badge"><i class="fa-solid fa-list-check"></i> 0 Expenses</span>
                <span class="dash-sub-pill pill-neutral" id="rep-fixed-overhead-pill">Fixed: ₹0</span>
              </div>
              <div class="rep-kpi-mini-progress">
                <div class="rep-kpi-mini-head"><span>Expense Ratio</span><span id="rep-exp-ratio-lbl" style="color:#e11d48;">0%</span></div>
                <div class="rep-kpi-mini-track"><div id="rep-exp-ratio-bar" class="rep-kpi-mini-fill" style="width:0%; background:linear-gradient(90deg, #e11d48, #fb7185);"></div></div>
              </div>
            </div>
          </div>

          <!-- Card 5: Net Operating Profit (Integer-Aligned with Dashboard) -->
          <div class="rep-kpi-card accent-green" id="rep-profit-card" style="cursor: pointer;" onclick="document.getElementById('subtab-rep-financial')?.click()" title="Click to view Executive P&amp;L Waterfall">
            <div class="dash-kpi-icon-wrap rep-ring-green" id="rep-profit-icon">
              <i class="fa-solid fa-sack-dollar"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="rep-net-profit-val" style="color: #059669; font-size: 26px;">₹0</div>
              <div class="rep-kpi-label" style="font-weight: 800; color: #059669;">ESTIMATED NET PROFIT</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-cash" id="rep-profit-earned-pill">Earned: ₹0</span>
                <span class="dash-sub-pill pill-neutral" id="rep-profit-left-pill">Left: ₹0</span>
                <span class="growth-tag growth-up" id="rep-profit-margin-badge"><i class="fa-solid fa-arrow-trend-up"></i> 0% Net Margin</span>
              </div>
              <div class="rep-kpi-mini-progress">
                <div class="rep-kpi-mini-head"><span>Expense Coverage</span><span id="rep-profit-cov-lbl" style="color:#059669;">0%</span></div>
                <div class="rep-kpi-mini-track"><div id="rep-profit-cov-bar" class="rep-kpi-mini-fill" style="width:0%; background:linear-gradient(90deg, #f59e0b, #10b981);"></div></div>
              </div>
            </div>
          </div>

        </div>

        <!-- Store Health & Breakeven Analytics Ribbon -->
        <div class="glass-card" style="padding: 10px 18px; border-radius: 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; background: #ffffff; border: 1px solid #f0f3f9;">
          <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="font-size: 12px; font-weight: 800; color: #1e293b; display: flex; align-items: center; gap: 6px;">
                <i class="fa-solid fa-shield-heart" style="color: #059669;"></i> Store Health:
              </span>
              <span id="rep-store-health-pill" style="font-size: 11.5px; font-weight: 900; background: #ecfdf5; color: #059669; border: 1px solid #a7f3d0; padding: 2px 10px; border-radius: 8px;">
                --
              </span>
            </div>

            <div style="height: 16px; width: 1px; background: #e2e8f0;" class="hide-mobile"></div>

            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span style="font-size: 12px; font-weight: 700; color: #64748b;">
                <i class="fa-solid fa-scale-balanced" style="color: #0284c7;"></i> Daily Breakeven:
              </span>
              <strong id="rep-breakeven-pill" style="font-size: 12px; color: #0284c7;">₹0 / day (~0 orders)</strong>
              <span id="rep-breakeven-progress-pill" class="dash-sub-pill pill-neutral" style="font-weight: 800;">0% B/E</span>
              <button type="button" id="btn-set-fixed-overheads" onclick="views.reports.openFixedOverheadModal()" style="padding: 3px 9px; border-radius: 8px; border: 1px solid #bae6fd; background: #f0f9ff; color: #0369a1; font-size: 11px; font-weight: 800; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;" title="Configure monthly rent, salaries, electricity & fixed costs">
                <i class="fa-solid fa-sliders"></i> Set Monthly Fixed Costs
              </button>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 8px;">
            <span class="dash-sub-pill pill-cash" id="rep-health-status-badge" style="font-weight: 800;">Healthy Profit</span>
            <span style="font-size: 11.5px; font-weight: 700; color: #64748b;" id="rep-period-comparison-label">
              Comparing vs previous equivalent period
            </span>
          </div>
        </div>

        <!-- Sub-Tabs Navigation Strip -->
        <div class="glass-card" style="padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; border-radius: 16px; background: #ffffff; border: 1px solid #f0f3f9;">
          <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
            <button class="subtab-rep-btn ${this.activeTab === 'financial' ? 'active' : ''}" id="subtab-rep-financial">
              <i class="fa-solid fa-chart-line"></i> Financial P&L & Charts
            </button>
            <button class="subtab-rep-btn ${this.activeTab === 'menu' ? 'active' : ''}" id="subtab-rep-menu">
              <i class="fa-solid fa-burger"></i> Menu Item Margins
            </button>
            <button class="subtab-rep-btn ${this.activeTab === 'insights' ? 'active' : ''}" id="subtab-rep-insights">
              <i class="fa-solid fa-fire"></i> Traffic & Customers
            </button>
            <button class="subtab-rep-btn ${this.activeTab === 'simulator' ? 'active' : ''}" id="subtab-rep-simulator">
              <i class="fa-solid fa-sliders"></i> What-If Profit Simulator
            </button>
            <button class="subtab-rep-btn ${this.activeTab === 'aggregators' ? 'active' : ''}" id="subtab-rep-aggregators">
              <i class="fa-solid fa-motorcycle" style="color: #ea580c;"></i> Swiggy &amp; Zomato Margin
            </button>
          </div>

          <div style="font-size: 11.5px; font-weight: 700; color: #64748b; padding-right: 8px;" id="rep-subtab-indicator">
            <!-- Dynamic context indicator -->
          </div>
        </div>

        <!-- Sub-Tab Content Mount -->
        <div id="rep-subtab-mount"></div>

      </div>
    `;

    this.bindEvents();
    this.processDataAndRender();
  },

  sharePeriodPnLWhatsApp() {
    const d = this.currentData || {};
    const currency = d.currency || "₹";
    const netSales = Math.round(d.netSales || 0);
    const settledPayout = Math.round(d.settledPayout || 0);
    const cogs = Math.round(d.estimatedCOGS || 0);
    const exp = Math.round(d.totalOperatingExpenses || 0);
    const netProf = Math.round(d.netProfit || 0);
    const billsCount = (d.directValidOrders || d.validOrders || []).length;
    const sign = netProf >= 0 ? "+" : "-";
    const lines = [
      `*Crust & Chilly — Sales & Profit Report*`,
      `📅 Period: ${this.startDate} to ${this.endDate}`,
      `🧾 POS Bills: ${billsCount}`,
      `--------------------------`,
      `💰 Net Sales: ${currency}${netSales.toLocaleString("en-IN")}${settledPayout > 0 ? ` (+${currency}${settledPayout.toLocaleString("en-IN")} S/Z Payout)` : ""}`,
      `🍔 Food Cost (COGS): ${currency}${cogs.toLocaleString("en-IN")}`,
      `🏪 Overheads & Fixed: ${currency}${exp.toLocaleString("en-IN")}`,
      `📈 *Estimated Net Profit: ${sign}${currency}${Math.abs(netProf).toLocaleString("en-IN")}* (${d.netMarginPct || 0}%)`
    ];
    window.open(`https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`, "_blank");
  },

  render() {
    this.processDataAndRender();
  },

  bindEvents() {
    const btnApply = document.getElementById("btn-reports-apply-filter");
    const btnExport = document.getElementById("btn-report-export-csv");
    const btnPrint = document.getElementById("btn-report-print-summary");
    const presetButtons = document.querySelectorAll(".btn-rep-preset");

    const tabFinancial = document.getElementById("subtab-rep-financial");
    const tabMenu = document.getElementById("subtab-rep-menu");
    const tabInsights = document.getElementById("subtab-rep-insights");
    const tabSimulator = document.getElementById("subtab-rep-simulator");
    const tabAggregators = document.getElementById("subtab-rep-aggregators");

    const switchSubTab = (tab) => {
      this.activeTab = tab;
      if (tabFinancial) tabFinancial.className = `subtab-rep-btn ${this.activeTab === "financial" ? "active" : ""}`;
      if (tabMenu) tabMenu.className = `subtab-rep-btn ${this.activeTab === "menu" ? "active" : ""}`;
      if (tabInsights) tabInsights.className = `subtab-rep-btn ${this.activeTab === "insights" ? "active" : ""}`;
      if (tabSimulator) tabSimulator.className = `subtab-rep-btn ${this.activeTab === "simulator" ? "active" : ""}`;
      if (tabAggregators) tabAggregators.className = `subtab-rep-btn ${this.activeTab === "aggregators" ? "active" : ""}`;
      this.renderSubTab();
    };

    if (tabFinancial) tabFinancial.onclick = () => switchSubTab("financial");
    if (tabMenu) tabMenu.onclick = () => switchSubTab("menu");
    if (tabInsights) tabInsights.onclick = () => switchSubTab("insights");
    if (tabSimulator) tabSimulator.onclick = () => switchSubTab("simulator");
    if (tabAggregators) tabAggregators.onclick = () => switchSubTab("aggregators");

    // Quick Date Preset Buttons
    const highlightPreset = (activeBtn) => {
      presetButtons.forEach(b => b.classList.remove("active"));
      if (activeBtn) activeBtn.classList.add("active");
    };

    presetButtons.forEach(btn => {
      btn.addEventListener("click", () => {
        const range = btn.getAttribute("data-range");
        const today = this.getReferenceNow();
        const todayStr = this.getLocalDateStr(today);

        if (range === "today") {
          this.startDate = todayStr;
          this.endDate = todayStr;
        } else if (range === "yesterday") {
          const y = new Date(today.getTime());
          y.setDate(today.getDate() - 1);
          const yStr = this.getLocalDateStr(y);
          this.startDate = yStr;
          this.endDate = yStr;
        } else if (range === "last7") {
          const l7 = new Date(today.getTime());
          l7.setDate(today.getDate() - 6);
          this.startDate = this.getLocalDateStr(l7);
          this.endDate = todayStr;
        } else if (range === "last30") {
          const l30 = new Date(today.getTime());
          l30.setDate(today.getDate() - 29);
          this.startDate = this.getLocalDateStr(l30);
          this.endDate = todayStr;
        } else if (range === "thisMonth") {
          const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
          this.startDate = this.getLocalDateStr(firstDay);
          this.endDate = todayStr;
        } else if (range === "lastMonth") {
          const firstDayPrev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
          const lastDayPrev = new Date(today.getFullYear(), today.getMonth(), 0);
          this.startDate = this.getLocalDateStr(firstDayPrev);
          this.endDate = this.getLocalDateStr(lastDayPrev);
        }

        const startInput = document.getElementById("report-start-date");
        const endInput = document.getElementById("report-end-date");
        if (startInput) startInput.value = this.startDate;
        if (endInput) endInput.value = this.endDate;

        highlightPreset(btn);
        this.processDataAndRender();
        window.showToast(`Analytics period set: ${this.startDate} to ${this.endDate}`, "info");
      });
    });

    // Custom Date Range Apply Button
    if (btnApply) {
      btnApply.onclick = () => {
        const s = document.getElementById("report-start-date").value;
        const e = document.getElementById("report-end-date").value;

        if (!s || !e) {
          window.showToast("Please choose valid start and end dates.", "error");
          return;
        }
        if (s > e) {
          window.showToast("Start date cannot be after end date.", "error");
          return;
        }

        this.startDate = s;
        this.endDate = e;
        highlightPreset(null);
        this.processDataAndRender();
        window.showToast("Analytics updated for custom range.", "success");
      };
    }

    // Export CSV & Print P&L Report
    if (btnExport) {
      btnExport.onclick = () => this.exportReportToCSV();
    }

    if (btnPrint) {
      btnPrint.onclick = () => this.showPrintSummaryModal();
    }

    const cogsCard = document.getElementById("rep-card-cogs");
    const profitCardEl = document.getElementById("rep-profit-card");
    const grossCard = document.getElementById("rep-card-gross");
    if (cogsCard) {
      cogsCard.style.cursor = "pointer";
      cogsCard.title = "Open Menu Item Margins & Recipes";
      cogsCard.onclick = () => switchSubTab("menu");
    }
    if (profitCardEl) {
      profitCardEl.style.cursor = "pointer";
      profitCardEl.title = "Simulate Profit & Breakeven Targets";
      profitCardEl.onclick = () => switchSubTab("simulator");
    }
    if (grossCard) {
      grossCard.style.cursor = "pointer";
      grossCard.title = "View Financial P&L Trajectory";
      grossCard.onclick = () => switchSubTab("financial");
    }
  },

  calculatePreviousPeriod(startDateStr, endDateStr) {
    const [sY, sM, sD] = startDateStr.split('-').map(Number);
    const [eY, eM, eD] = endDateStr.split('-').map(Number);
    const sDate = new Date(sY, sM - 1, sD);
    const eDate = new Date(eY, eM - 1, eD);
    
    const diffTime = Math.abs(eDate - sDate);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

    const prevEnd = new Date(sDate);
    prevEnd.setDate(prevEnd.getDate() - 1);
    const prevStart = new Date(prevEnd);
    prevStart.setDate(prevStart.getDate() - (diffDays - 1));

    return {
      prevStartStr: this.getLocalDateStr(prevStart),
      prevEndStr: this.getLocalDateStr(prevEnd),
      diffDays
    };
  },

  processDataAndRender() {
    const orders = (window.db && window.db.get("orders")) || [];
    const products = (window.db && window.db.get("products")) || [];
    const categories = (window.db && window.db.get("categories")) || [];
    const expenses = (window.db && window.db.get("expenses")) || [];
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";

    const startStr = this.startDate;
    const endStr = this.endDate;

    // 1. Current Period Filter
    const filteredOrders = orders.filter(o => {
      if (!o.createdAt) return false;
      const orderDate = new Date(o.createdAt);
      const d = !isNaN(orderDate.getTime()) ? this.getLocalDateStr(orderDate) : o.createdAt.substring(0, 10);
      return d >= startStr && d <= endStr;
    });

    const validOrders = filteredOrders.filter(o => o.status !== "Cancelled");
    const cancelledOrders = filteredOrders.filter(o => o.status === "Cancelled");
    const isAggOrd = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const directValidOrders = validOrders.filter(o => !isAggOrd(o));

    const periodExpenses = expenses.filter(e => {
      const dStr = e.date || (e.createdAt ? e.createdAt.substring(0, 10) : "");
      return dStr >= startStr && dStr <= endStr;
    });

    // 2. Previous Period Filter (for automated growth comparison on direct POS sales)
    const { prevStartStr, prevEndStr, diffDays } = this.calculatePreviousPeriod(startStr, endStr);
    const prevOrders = orders.filter(o => {
      if (!o.createdAt) return false;
      const orderDate = new Date(o.createdAt);
      const d = !isNaN(orderDate.getTime()) ? this.getLocalDateStr(orderDate) : o.createdAt.substring(0, 10);
      return d >= prevStartStr && d <= prevEndStr && o.status !== "Cancelled" && !isAggOrd(o);
    });

    const prevGrossSales = prevOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const prevAov = prevOrders.length > 0 ? (prevGrossSales / prevOrders.length) : 0;

    // 3. Current Financial Calculations (Direct POS Orders ONLY for Sales/Bills/AOV)
    let cashTotal = 0;
    let upiTotal = 0;
    let cardTotal = 0;
    let grossBilling = 0;
    let netSalesRealized = 0;
    let totalDiscounts = 0;
    let totalItemsCount = 0;

    directValidOrders.forEach(o => {
      const netAmt = Number(o.total) || 0;
      const discAmt = Number(o.discount) || 0;
      const subtotalAmt = Number(o.subtotal) || (netAmt + discAmt);

      grossBilling += subtotalAmt;
      netSalesRealized += netAmt;
      totalDiscounts += discAmt;

      const pm = (o.paymentMethod || "UPI").toLowerCase();
      if (pm === "split" && o.splitDetails) {
        cashTotal += Number(o.splitDetails.cash) || 0;
        upiTotal += Number(o.splitDetails.upi) || 0;
        cardTotal += Number(o.splitDetails.card) || 0;
      } else if (pm === "cash") cashTotal += netAmt;
      else if (pm === "card") cardTotal += netAmt;
      else upiTotal += netAmt;

      if (Array.isArray(o.items)) {
        o.items.forEach(it => { totalItemsCount += (Number(it.quantity) || 1); });
      }
    });

    const grossSales = grossBilling;
    const netSales = netSalesRealized;
    const periodLoggedExpenses = periodExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    // Dynamic item-level COGS (includes BOTH Direct + Swiggy/Zomato food costs!) + Logged Weekly Settlements
    const financials = (window.db && typeof window.db.calculateOrdersFinancials === "function")
      ? window.db.calculateOrdersFinancials(validOrders)
      : null;
    const periodSettle = (window.db && typeof window.db.getAggregatorSettlementsSummary === "function")
      ? window.db.getAggregatorSettlementsSummary(startStr, endStr)
      : { totalPayout: 0, swiggyPayout: 0, zomatoPayout: 0 };
    const settledPayout = Number(periodSettle.totalPayout) || 0;

    const estimatedCOGS = financials ? financials.totalCOGS : (netSalesRealized * (this.cogsPercent / 100));
    const directCOGSVal = financials ? (financials.directCOGS !== undefined ? financials.directCOGS : estimatedCOGS) : estimatedCOGS;
    const aggregatorCOGS = financials ? (financials.aggregatorCOGS || 0) : 0;
    const realizedRevenue = netSalesRealized + settledPayout;
    const directGrossProfit = Math.max(0, realizedRevenue - directCOGSVal);
    const grossProfit = realizedRevenue - estimatedCOGS;
    const grossMarginPct = realizedRevenue > 0 ? Math.round((grossProfit / realizedRevenue) * 100) : (100 - this.cogsPercent);
    const foodCostPct = realizedRevenue > 0 ? Math.round((estimatedCOGS / realizedRevenue) * 100) : this.cogsPercent;
    const aov = directValidOrders.length > 0 ? (netSalesRealized / directValidOrders.length) : 0;
    const itemsPerOrder = directValidOrders.length > 0 ? (totalItemsCount / directValidOrders.length).toFixed(1) : "0";
    const daysInPeriod = Math.max(1, diffDays);
    const isSingleDay = startStr === endStr;

    // Dashboard-Aligned Fixed Monthly Overheads, Carry-Forward & Breakeven Metrics
    let dailyFixedCost = 0;
    let periodFixedOverhead = 0;
    let totalOperatingExpenses = periodLoggedExpenses + Math.round(aggregatorCOGS);
    let netProfit = directGrossProfit - totalOperatingExpenses;
    let dailyBreakevenRevenue = 0;
    let breakevenOrdersCount = 0;
    let breakevenProgressPct = 100;
    let earnedRounded = Math.round(directGrossProfit);
    let leftToBreakeven = 0;
    let isBreakevenMet = true;
    let remainingToBreakevenSales = 0;
    let fixedMetrics = null;

    if (window.db && typeof window.db.getFixedOverheadMetrics === "function") {
      fixedMetrics = window.db.getFixedOverheadMetrics({
        grossSales: netSalesRealized,
        cogs: directCOGSVal,
        aggregatorCOGS,
        settledPayout,
        loggedExpenses: periodLoggedExpenses,
        daysInPeriod,
        avgOrderValue: aov,
        targetDateStr: endStr,
        enableCarryForward: isSingleDay
      });
      const carrySurplusCredit = Math.round(fixedMetrics.carrySurplusCreditLeft || 0);
      dailyFixedCost = Number(fixedMetrics.dailyFixedCost) || 0;
      periodFixedOverhead = Math.round(fixedMetrics.periodFixedOverhead || 0);
      totalOperatingExpenses = Math.round(fixedMetrics.totalCombinedExpenses || (periodLoggedExpenses + aggregatorCOGS + periodFixedOverhead));
      earnedRounded = Math.round(directGrossProfit);
      leftToBreakeven = Math.max(0, totalOperatingExpenses - (earnedRounded + carrySurplusCredit));
      netProfit = (earnedRounded + carrySurplusCredit) - totalOperatingExpenses;
      dailyBreakevenRevenue = Number(fixedMetrics.dailyBreakevenRevenue) || 0;
      breakevenOrdersCount = Number(fixedMetrics.breakevenOrdersDaily) || 0;
      breakevenProgressPct = Number(fixedMetrics.progressPct !== undefined ? fixedMetrics.progressPct : 100);
      isBreakevenMet = netProfit >= 0;
      remainingToBreakevenSales = Math.max(0, Number(fixedMetrics.remainingToBreakeven) || 0);
    } else {
      const fixedCfg = settings.fixedMonthlyOverheads || {};
      const monthlyFixedTotal = (Number(fixedCfg.rent) || 0)
        + (Number(fixedCfg.salaries) || 0)
        + (Number(fixedCfg.utilities) || 0)
        + (Number(fixedCfg.other) || 0);
      dailyFixedCost = monthlyFixedTotal / 30;
      periodFixedOverhead = Math.round(dailyFixedCost * daysInPeriod);
      totalOperatingExpenses = Math.round(periodLoggedExpenses + aggregatorCOGS + periodFixedOverhead);
      earnedRounded = Math.round(directGrossProfit);
      leftToBreakeven = Math.max(0, totalOperatingExpenses - earnedRounded);
      netProfit = earnedRounded - totalOperatingExpenses;
      const dailyExp = (periodLoggedExpenses / daysInPeriod) + dailyFixedCost;
      const gmRate = (grossMarginPct / 100) || 0.68;
      dailyBreakevenRevenue = gmRate > 0 ? (dailyExp / gmRate) : 0;
      breakevenOrdersCount = aov > 0 ? Math.ceil(dailyBreakevenRevenue / aov) : 0;
      breakevenProgressPct = totalOperatingExpenses > 0 ? Math.min(100, Math.round((earnedRounded / totalOperatingExpenses) * 100)) : 100;
      isBreakevenMet = netProfit >= 0;
      remainingToBreakevenSales = isBreakevenMet ? 0 : Math.ceil(leftToBreakeven / gmRate);
    }

    const netMarginPct = realizedRevenue > 0 ? ((netProfit / realizedRevenue) * 100).toFixed(1) : "0.0";

    // Growth deltas vs previous period
    const grossGrowthPct = prevGrossSales > 0 ? (((netSalesRealized - prevGrossSales) / prevGrossSales) * 100).toFixed(1) : null;
    const aovGrowthPct = prevAov > 0 ? (((aov - prevAov) / prevAov) * 100).toFixed(1) : null;

    // Store Health Score (0 to 100)
    let healthScore = 75;
    if (netProfit > (realizedRevenue * 0.25)) healthScore += 15;
    else if (netProfit > 0) healthScore += 8;
    else healthScore -= 20;

    if (netSalesRealized > 0 && (upiTotal + cardTotal) / netSalesRealized >= 0.5) healthScore += 5; // cashless adoption
    if (aov >= 200) healthScore += 5;
    healthScore = Math.max(10, Math.min(99, healthScore));

    // Cache calculations on instance
    this.currentData = {
      validOrders,
      directValidOrders,
      cancelledOrders,
      periodExpenses,
      categories,
      products,
      currency,
      grossSales: grossBilling,
      netSales: netSalesRealized,
      settledPayout,
      swiggyPayout: periodSettle.swiggyPayout || 0,
      zomatoPayout: periodSettle.zomatoPayout || 0,
      totalDiscounts,
      flatDiscounts: totalDiscounts,
      estimatedCOGS,
      directCOGSVal,
      aggregatorCOGS,
      directGrossProfit,
      grossProfit,
      grossMarginPct,
      foodCostPct,
      dailyFixedCost,
      periodFixedOverhead,
      periodLoggedExpenses,
      totalOperatingExpenses,
      netProfit,
      netMarginPct,
      earnedRounded,
      leftToBreakeven,
      isBreakevenMet,
      remainingToBreakevenSales,
      breakevenProgressPct,
      fixedMetrics,
      aov,
      itemsPerOrder,
      cashTotal,
      upiTotal,
      cardTotal,
      grossGrowthPct,
      aovGrowthPct,
      dailyBreakevenRevenue,
      breakevenOrdersCount,
      healthScore,
      prevGrossSales,
      daysInPeriod
    };

    // 4. Update Top 5 Scorecard Elements
    const grossSalesEl = document.getElementById("rep-gross-sales");
    const ordersSubEl = document.getElementById("rep-orders-sub");
    const grossOrdersBadge = document.getElementById("rep-gross-orders-badge");
    const grossGrowthBadge = document.getElementById("rep-growth-gross-badge");

    const netSalesEl = document.getElementById("rep-net-sales");
    const discountsBadge = document.getElementById("rep-discounts-badge");
    const aovBadge = document.getElementById("rep-growth-aov-badge");

    const cogsValEl = document.getElementById("rep-cogs-val");
    const cogsSubEl = document.getElementById("rep-cogs-sub");
    const grossMarginBadge = document.getElementById("rep-gross-margin-badge");

    const expenseValEl = document.getElementById("rep-expense-val");
    const expenseEntriesBadge = document.getElementById("rep-expense-entries-badge");
    const fixedOverheadPill = document.getElementById("rep-fixed-overhead-pill");

    const netProfitValEl = document.getElementById("rep-net-profit-val");
    const profitEarnedPill = document.getElementById("rep-profit-earned-pill");
    const profitLeftPill = document.getElementById("rep-profit-left-pill");
    const profitMarginBadge = document.getElementById("rep-profit-margin-badge");
    const healthStatusBadge = document.getElementById("rep-health-status-badge");
    const profitCard = document.getElementById("rep-profit-card");

    const storeHealthPill = document.getElementById("rep-store-health-pill");
    const breakevenPill = document.getElementById("rep-breakeven-pill");
    const breakevenProgressPill = document.getElementById("rep-breakeven-progress-pill");
    const compLabel = document.getElementById("rep-period-comparison-label");

    if (grossSalesEl) grossSalesEl.textContent = `${currency}${Math.round(grossBilling).toLocaleString("en-IN")}`;
    if (ordersSubEl) ordersSubEl.textContent = `${directValidOrders.length} POS transactions`;
    if (grossOrdersBadge) grossOrdersBadge.innerHTML = `<i class="fa-solid fa-receipt"></i> ${directValidOrders.length} Bills`;
    
    if (grossGrowthBadge) {
      if (grossGrowthPct !== null) {
        const isUp = Number(grossGrowthPct) >= 0;
        grossGrowthBadge.className = `growth-tag ${isUp ? 'growth-up' : 'growth-down'}`;
        grossGrowthBadge.innerHTML = `<i class="fa-solid ${isUp ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'}"></i> ${isUp ? '+' : ''}${grossGrowthPct}% vs prev`;
      } else {
        grossGrowthBadge.className = "growth-tag";
        grossGrowthBadge.innerHTML = `<i class="fa-solid fa-clock"></i> New period`;
      }
    }

    if (netSalesEl) netSalesEl.textContent = `${currency}${Math.round(netSalesRealized).toLocaleString("en-IN")}`;
    if (discountsBadge) {
      discountsBadge.innerHTML = settledPayout > 0
        ? `<i class="fa-solid fa-motorcycle"></i> Payouts: +${currency}${Math.round(settledPayout).toLocaleString("en-IN")}`
        : `<i class="fa-solid fa-tag"></i> Discounts: -${currency}${Math.round(totalDiscounts).toLocaleString("en-IN")}`;
    }
    if (aovBadge) aovBadge.textContent = `AOV: ${currency}${Math.round(aov)}`;

    const realizePct = grossBilling > 0 ? Math.min(100, Math.round((netSalesRealized / grossBilling) * 100)) : 100;
    const grossRealizePctEl = document.getElementById("rep-gross-realize-pct");
    const grossRealizeBarEl = document.getElementById("rep-gross-realize-bar");
    if (grossRealizePctEl) grossRealizePctEl.textContent = `${realizePct}%`;
    if (grossRealizeBarEl) grossRealizeBarEl.style.width = `${realizePct}%`;

    const avgDailyNetSales = daysInPeriod > 0 ? Math.round(netSalesRealized / daysInPeriod) : Math.round(netSalesRealized);
    const dailyTargetRef = Number((window.db && window.db.get("settings") && window.db.get("settings").dailySalesTarget) || 15000);
    const netDailyPct = dailyTargetRef > 0 ? Math.min(100, Math.round((avgDailyNetSales / dailyTargetRef) * 100)) : 0;
    const netDailyLblEl = document.getElementById("rep-net-daily-lbl");
    const netDailyBarEl = document.getElementById("rep-net-daily-bar");
    if (netDailyLblEl) netDailyLblEl.textContent = `${currency}${avgDailyNetSales.toLocaleString("en-IN")}/day`;
    if (netDailyBarEl) netDailyBarEl.style.width = `${netDailyPct}%`;

    if (cogsValEl) cogsValEl.textContent = `${currency}${Math.round(estimatedCOGS).toLocaleString("en-IN")}`;
    if (cogsSubEl) {
      cogsSubEl.textContent = aggregatorCOGS > 0
        ? `Includes ${currency}${Math.round(aggregatorCOGS).toLocaleString("en-IN")} Swiggy/Zomato Cost`
        : `Exact menu dish cost (${foodCostPct}% COGS)`;
    }
    if (grossMarginBadge) {
      grossMarginBadge.innerHTML = aggregatorCOGS > 0
        ? `<i class="fa-solid fa-motorcycle"></i> S/Z Cost: ${currency}${Math.round(aggregatorCOGS).toLocaleString("en-IN")}`
        : `<i class="fa-solid fa-percent"></i> ${grossMarginPct}% Margin`;
    }

    if (expenseValEl) expenseValEl.textContent = `${currency}${Math.round(totalOperatingExpenses).toLocaleString("en-IN")}`;
    if (expenseEntriesBadge) {
      expenseEntriesBadge.innerHTML = aggregatorCOGS > 0
        ? `<i class="fa-solid fa-receipt"></i> Logged: ${currency}${Math.round(periodLoggedExpenses).toLocaleString("en-IN")} + S/Z: ${currency}${Math.round(aggregatorCOGS).toLocaleString("en-IN")}`
        : `<i class="fa-solid fa-receipt"></i> Logged: ${currency}${Math.round(periodLoggedExpenses).toLocaleString("en-IN")}`;
    }
    if (fixedOverheadPill) fixedOverheadPill.textContent = `Fixed: ${currency}${Math.round(periodFixedOverhead).toLocaleString("en-IN")}`;

    const cogsRatioPct = netSalesRealized > 0 ? Math.min(100, Math.round((estimatedCOGS / netSalesRealized) * 100)) : 0;
    const cogsPctLblEl = document.getElementById("rep-cogs-pct-lbl");
    const cogsPctBarEl = document.getElementById("rep-cogs-pct-bar");
    if (cogsPctLblEl) {
      cogsPctLblEl.textContent = `${cogsRatioPct}%`;
      cogsPctLblEl.style.color = cogsRatioPct <= 35 ? "#059669" : (cogsRatioPct <= 45 ? "#b45309" : "#dc2626");
    }
    if (cogsPctBarEl) {
      cogsPctBarEl.style.width = `${cogsRatioPct}%`;
      cogsPctBarEl.style.background = cogsRatioPct <= 35 ? "#10b981" : (cogsRatioPct <= 45 ? "#f59e0b" : "#ef4444");
    }

    const expRatioPct = netSalesRealized > 0 ? Math.min(100, Math.round((totalOperatingExpenses / netSalesRealized) * 100)) : 0;
    const expRatioLblEl = document.getElementById("rep-exp-ratio-lbl");
    const expRatioBarEl = document.getElementById("rep-exp-ratio-bar");
    if (expRatioLblEl) expRatioLblEl.textContent = `${expRatioPct}% of Sales`;
    if (expRatioBarEl) expRatioBarEl.style.width = `${expRatioPct}%`;

    const directCOGS = financials ? (financials.directCOGS !== undefined ? financials.directCOGS : financials.totalCOGS) : estimatedCOGS;
    const directEarnedRounded = Math.max(0, Math.round((netSalesRealized - directCOGS) + settledPayout));

    if (profitEarnedPill) {
      profitEarnedPill.innerHTML = `Earned: ${currency}${directEarnedRounded.toLocaleString("en-IN")}`;
    }
    const covPctRep = totalOperatingExpenses > 0 ? Math.min(100, Math.round((directEarnedRounded / totalOperatingExpenses) * 100)) : (directEarnedRounded > 0 ? 100 : 0);
    const profitCovLblEl = document.getElementById("rep-profit-cov-lbl");
    const profitCovBarEl = document.getElementById("rep-profit-cov-bar");
    if (profitCovLblEl) {
      profitCovLblEl.textContent = `${covPctRep}% Covered`;
      profitCovLblEl.style.color = covPctRep >= 100 ? "#059669" : "#b45309";
    }
    if (profitCovBarEl) {
      profitCovBarEl.style.width = `${covPctRep}%`;
      profitCovBarEl.style.background = covPctRep >= 100 ? "linear-gradient(90deg, #10b981, #059669)" : "linear-gradient(90deg, #f59e0b, #10b981)";
    }
    if (profitLeftPill) {
      if (leftToBreakeven > 0) {
        profitLeftPill.style.display = "inline-flex";
        profitLeftPill.style.color = "#b45309";
        profitLeftPill.style.background = "#fffbeb";
        profitLeftPill.innerHTML = `⏳ Left: ${currency}${leftToBreakeven.toLocaleString("en-IN")}`;
      } else {
        profitLeftPill.style.display = "inline-flex";
        profitLeftPill.style.color = "#059669";
        profitLeftPill.style.background = "#ecfdf5";
        profitLeftPill.innerHTML = `✅ B/E Crossed`;
      }
    }

    if (netProfitValEl) {
      const isProfitable = netProfit >= 0;
      netProfitValEl.textContent = `${isProfitable ? '' : '-'}${currency}${Math.abs(Math.round(netProfit)).toLocaleString("en-IN")}`;
      netProfitValEl.style.color = isProfitable ? "#059669" : "#dc2626";

      if (profitCard) {
        profitCard.className = `rep-kpi-card ${isProfitable ? 'accent-green' : 'accent-rose'}`;
      }

      if (profitMarginBadge) {
        profitMarginBadge.className = `growth-tag ${isProfitable ? 'growth-up' : 'growth-down'}`;
        profitMarginBadge.innerHTML = `<i class="fa-solid ${isProfitable ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'}"></i> ${netMarginPct}% Net`;
      }

      if (healthStatusBadge) {
        if (netProfit > (netSalesRealized * 0.25)) {
          healthStatusBadge.className = "dash-sub-pill pill-cash";
          healthStatusBadge.textContent = "High Profitability";
        } else if (netProfit > 0) {
          healthStatusBadge.className = "dash-sub-pill pill-neutral";
          healthStatusBadge.textContent = "Profitable Operation";
        } else {
          healthStatusBadge.className = "dash-sub-pill pill-neutral";
          healthStatusBadge.style.color = "#dc2626";
          healthStatusBadge.textContent = `${leftToBreakeven.toLocaleString("en-IN")} to B/E`;
        }
      }
    }

    if (storeHealthPill) {
      storeHealthPill.textContent = `${healthScore}/100 · ${healthScore >= 80 ? 'Excellent' : healthScore >= 60 ? 'Moderate' : 'Needs Attention'}`;
      storeHealthPill.style.background = healthScore >= 80 ? "#ecfdf5" : healthScore >= 60 ? "#fffbeb" : "#fef2f2";
      storeHealthPill.style.color = healthScore >= 80 ? "#059669" : healthScore >= 60 ? "#b45309" : "#dc2626";
    }

    if (breakevenPill) {
      const fixedHint = dailyFixedCost > 0 ? ` · Fixed: ${currency}${Math.round(dailyFixedCost).toLocaleString("en-IN")}/day` : "";
      breakevenPill.textContent = `${currency}${Math.round(dailyBreakevenRevenue).toLocaleString("en-IN")} (~${breakevenOrdersCount} orders)${fixedHint}`;
    }

    if (breakevenProgressPill) {
      if (isBreakevenMet) {
        breakevenProgressPill.textContent = `100% B/E · +${currency}${Math.round(netProfit).toLocaleString("en-IN")} Surplus`;
        breakevenProgressPill.style.background = "#ecfdf5";
        breakevenProgressPill.style.color = "#059669";
      } else {
        breakevenProgressPill.textContent = `${breakevenProgressPct}% B/E (${currency}${Math.round(remainingToBreakevenSales).toLocaleString("en-IN")} sales left)`;
        breakevenProgressPill.style.background = "#fffbeb";
        breakevenProgressPill.style.color = "#b45309";
      }
    }

    if (compLabel) {
      compLabel.textContent = `vs prev ${daysInPeriod}d (${prevStartStr} to ${prevEndStr})`;
    }

    // 5. Render Active Sub-Tab
    try {
      this.renderSubTab();
    } catch (subTabErr) {
      console.error("Error in renderSubTab:", subTabErr);
    }
  },

  renderSubTab() {
    const mount = document.getElementById("rep-subtab-mount");
    if (!mount) return;

    try {
      const ind = document.getElementById("rep-subtab-indicator");
      if (ind) {
        if (this.activeTab === "financial") {
          ind.innerHTML = `<i class="fa-solid fa-chart-line" style="color: #2563eb;"></i> P&L & Trajectory Charts`;
        } else if (this.activeTab === "menu") {
          ind.innerHTML = `<i class="fa-solid fa-trophy" style="color: #eab308;"></i> Unit margins & sales role`;
        } else if (this.activeTab === "insights") {
          ind.innerHTML = `<i class="fa-solid fa-fire" style="color: #d97706;"></i> Rush, channels & loyalty`;
        } else if (this.activeTab === "simulator") {
          ind.innerHTML = `<i class="fa-solid fa-sliders" style="color: #7c3aed;"></i> What-if profit & target simulator`;
        } else if (this.activeTab === "aggregators") {
          ind.innerHTML = `<i class="fa-solid fa-motorcycle" style="color: #ea580c;"></i> Weekly Swiggy & Zomato Payouts & Margin`;
        }
      }

      if (this.activeTab === "financial") {
        this.renderFinancialTab(mount);
      } else if (this.activeTab === "menu") {
        this.renderMenuTab(mount);
      } else if (this.activeTab === "insights") {
        this.renderInsightsTab(mount);
      } else if (this.activeTab === "simulator") {
        this.renderSimulatorTab(mount);
      } else if (this.activeTab === "aggregators") {
        this.renderAggregatorsTab(mount);
      }
    } catch (e) {
      console.error("Error rendering reports subtab content:", e);
    }
  },

  // =========================================================================
  // SUB-TAB 1: FINANCIAL P&L & CHARTS
  // =========================================================================
  renderFinancialTab(mount) {
    const d = this.currentData || {};
    const currency = d.currency || "₹";
    const billsCount = (d.directValidOrders || d.validOrders || []).length;
    const netSales = Math.round(d.netSales || 0);
    const settledPayout = Math.round(d.settledPayout || 0);
    const totalRealized = netSales + settledPayout;
    const earned = Math.round(d.earnedRounded !== undefined ? d.earnedRounded : (d.grossProfit || 0));
    const totalExp = Math.round(d.totalOperatingExpenses || 0);
    const netProf = Math.round(d.netProfit || 0);
    const leftBE = Math.round(d.leftToBreakeven || 0);
    const gmPct = d.grossMarginPct || 68;
    const isProfit = netProf >= 0;

    const payoutNote = settledPayout > 0 ? ` (+${currency}${settledPayout.toLocaleString("en-IN")} Swiggy/Zomato payout)` : "";
    const storyHeadline = (billsCount === 0 && settledPayout === 0 && !(d.aggregatorCOGS > 0))
      ? `No bills recorded from ${this.startDate} to ${this.endDate}.`
      : isProfit
        ? `Realized ${currency}${netSales.toLocaleString("en-IN")}${payoutNote} across ${billsCount} POS bills · Profit ${currency}${earned.toLocaleString("en-IN")} (${gmPct}% margin) covered all ${currency}${totalExp.toLocaleString("en-IN")} expenses (+${currency}${netProf.toLocaleString("en-IN")} net profit).`
        : `Realized ${currency}${totalRealized.toLocaleString("en-IN")}${payoutNote} across ${billsCount} POS bills · ${currency}${earned.toLocaleString("en-IN")} earned; ${currency}${leftBE.toLocaleString("en-IN")} left to clear ${currency}${totalExp.toLocaleString("en-IN")} expenses.`;

    mount.innerHTML = `
      <div class="view-animate" style="display: flex; flex-direction: column; gap: 14px;">
        
        <!-- Plain-English Period Story Banner (Dashboard Style) -->
        <div class="rep-v2-story-banner ${isProfit ? 'story-good' : 'story-warn'}">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span class="rep-v2-story-icon"><i class="fa-solid ${isProfit ? 'fa-circle-check' : 'fa-bullseye'}"></i></span>
            <span id="rep-pnl-story-text" style="font-size: 12.5px; font-weight: 700; color: var(--text-dark); line-height: 1.4;">${storyHeadline}</span>
          </div>
          <span class="dash-sub-pill ${isProfit ? 'pill-cash' : 'pill-neutral'}" style="white-space: nowrap; font-weight: 800;">
            ${d.breakevenProgressPct !== undefined ? d.breakevenProgressPct : 0}% Breakeven
          </span>
        </div>

        <!-- Executive Profit & Loss (P&L) Waterfall Ledger Banner -->
        <div class="rep-pnl-waterfall-card">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 14.5px; font-weight: 900; color: var(--text-dark); display: flex; align-items: center; gap: 8px;">
                <i class="fa-solid fa-file-invoice-dollar" style="color: #2563eb;"></i> Executive P&L Financial Waterfall
              </span>
              <span style="font-size: 11px; color: var(--text-muted); font-weight: 600;">(Real-time cashflow realization)</span>
            </div>

            <!-- Real Dish Costing & Margin Realized Status Tag -->
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="font-size: 11.5px; font-weight: 750; color: #059669; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 4px 11px; border-radius: 12px; display: inline-flex; align-items: center; gap: 5px;">
                <i class="fa-solid fa-calculator"></i> Real Dish Costing & Margin
              </span>
            </div>
          </div>

          <!-- Step-by-Step Waterfall Flow -->
          <div class="rep-pnl-steps-flow" id="rep-waterfall-steps">
            <!-- Injected via JavaScript -->
          </div>
        </div>

        <!-- Charts Grid: Multi-Stream Trend + Dual Doughnut -->
        <div class="rep-charts-row">
          
          <!-- Chart 1: Interactive Multi-Stream Trend Chart -->
          <div class="dash-chart-card" style="min-height: 370px;">
            <div class="chart-header">
              <div>
                <div class="chart-title">
                  <i class="fa-solid fa-chart-line" style="color: #2563eb;"></i> Financial Trend Trajectory
                </div>
                <div style="font-size: 11px; color: var(--text-muted); font-weight: 600; margin-top: 2px;">
                  Daily revenue, cost baseline, and net operating profit
                </div>
              </div>

              <!-- Stream Mode Switcher -->
              <div class="dash-chart-toggle-group" id="rep-trend-mode-toggle">
                <button type="button" class="dash-chart-toggle-btn ${this.activeChartMode === 'both' ? 'active' : ''}" data-mode="both">Revenue & Profit</button>
                <button type="button" class="dash-chart-toggle-btn ${this.activeChartMode === 'revenue' ? 'active' : ''}" data-mode="revenue">Revenue Only</button>
                <button type="button" class="dash-chart-toggle-btn ${this.activeChartMode === 'profit' ? 'active' : ''}" data-mode="profit">Net Profit</button>
                <button type="button" class="dash-chart-toggle-btn ${this.activeChartMode === 'cumulative' ? 'active' : ''}" data-mode="cumulative">Cumulative</button>
              </div>
            </div>

            <!-- Dashboard-Style 4-Chip Trend Summary Strip -->
            <div class="rep-v2-summary-strip" id="rep-trend-summary-strip">
              <div class="rep-v2-stat-chip">
                <span class="rep-v2-stat-lbl">PERIOD SALES</span>
                <strong class="rep-v2-stat-val" id="rep-chart-sum-total" style="color: #2563eb;">₹0</strong>
              </div>
              <div class="rep-v2-stat-chip">
                <span class="rep-v2-stat-lbl">AVG / ACTIVE DAY</span>
                <strong class="rep-v2-stat-val" id="rep-chart-sum-avg">₹0</strong>
              </div>
              <div class="rep-v2-stat-chip">
                <span class="rep-v2-stat-lbl">BEST DAY</span>
                <strong class="rep-v2-stat-val" id="rep-chart-sum-peak" style="color: #ff7a45;">--</strong>
              </div>
              <div class="rep-v2-stat-chip">
                <span class="rep-v2-stat-lbl">DISH PROFIT</span>
                <strong class="rep-v2-stat-val" id="rep-chart-sum-profit" style="color: #059669;">+₹0</strong>
              </div>
            </div>

            <div class="dash-chart-wrap" style="height: 245px;">
              <canvas id="repMainTrendCanvas"></canvas>
            </div>
          </div>

          <!-- Chart 2: Distribution Share Doughnut (Categories, Expenses, Payments) -->
          <div class="dash-chart-card" style="min-height: 370px;">
            <div class="chart-header">
              <div>
                <div class="chart-title">
                  <i class="fa-solid fa-chart-pie" style="color: #10b981;"></i> Distribution Share
                </div>
                <div style="font-size: 11px; color: var(--text-muted); font-weight: 600; margin-top: 2px;">
                  Category sales, operating costs, and payment modes
                </div>
              </div>

              <!-- Doughnut Mode Switcher -->
              <div class="dash-chart-toggle-group" id="rep-donut-mode-toggle">
                <button type="button" class="dash-chart-toggle-btn ${this.activeDonutMode === 'categories' ? 'active' : ''}" data-mode="categories">Categories</button>
                <button type="button" class="dash-chart-toggle-btn ${this.activeDonutMode === 'expenses' ? 'active' : ''}" data-mode="expenses">Expenses</button>
                <button type="button" class="dash-chart-toggle-btn ${this.activeDonutMode === 'payments' ? 'active' : ''}" data-mode="payments">Payments</button>
              </div>
            </div>
            <div class="dash-chart-wrap" style="height: 220px; position: relative;">
              <canvas id="repDonutCanvas"></canvas>
              <div class="rep-v2-donut-center" id="rep-donut-center">
                <span class="rep-v2-donut-center-lbl" id="rep-donut-center-lbl">TOTAL</span>
                <strong class="rep-v2-donut-center-val" id="rep-donut-center-val">₹0</strong>
              </div>
            </div>
            <div class="rep-v2-donut-breakdown" id="rep-donut-breakdown"></div>
          </div>

        </div>

      </div>
    `;

    // Bind Trend Toggle
    mount.querySelectorAll("#rep-trend-mode-toggle button").forEach(btn => {
      btn.onclick = () => {
        mount.querySelectorAll("#rep-trend-mode-toggle button").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.activeChartMode = btn.getAttribute("data-mode");
        this.renderTrendChartOnly();
      };
    });

    // Bind Donut Toggle
    mount.querySelectorAll("#rep-donut-mode-toggle button").forEach(btn => {
      btn.onclick = () => {
        mount.querySelectorAll("#rep-donut-mode-toggle button").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.activeDonutMode = btn.getAttribute("data-mode");
        this.renderDonutChartOnly();
      };
    });

    if (this.currentData) {
      const { grossSales, totalDiscounts, netSales, settledPayout, directCOGSVal, directGrossProfit, totalOperatingExpenses, netProfit, currency } = this.currentData;
      this.renderWaterfallSteps(grossSales, totalDiscounts, netSales + (settledPayout || 0), directCOGSVal !== undefined ? directCOGSVal : 0, directGrossProfit !== undefined ? directGrossProfit : 0, totalOperatingExpenses, netProfit, currency, settledPayout || 0);
      this.renderTrendChartOnly();
      this.renderDonutChartOnly();
    }
  },

  // =========================================================================
  // SUB-TAB 2: MENU ITEM MARGINS & ENGINEERING (WITH QUICK PILLS)
  // =========================================================================
  renderMenuTab(mount) {
    const products = (window.db && window.db.get("products")) || [];
    const categories = (window.db && window.db.get("categories")) || [];
    const validOrders = (this.currentData && (this.currentData.directValidOrders || this.currentData.validOrders)) || [];
    const currency = (this.currentData && this.currentData.currency) || "₹";

    mount.innerHTML = `
      <div class="view-animate" style="display: flex; flex-direction: column; gap: 14px;">
        
        <!-- Menu Item Profitability Executive KPI Cards -->
        <div class="rep-kpi-grid" style="margin-bottom: 0px !important;">
          <div class="rep-kpi-card">
            <div class="dash-kpi-icon-wrap rep-ring-cyan">
              <i class="fa-solid fa-utensils"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="rep-menu-kpi-units">0</div>
              <div class="rep-kpi-label">Units Sold</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-neutral"><i class="fa-solid fa-receipt"></i> Items Served</span>
              </div>
            </div>
          </div>

          <div class="rep-kpi-card">
            <div class="dash-kpi-icon-wrap rep-ring-coral">
              <i class="fa-solid fa-coins"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="rep-menu-kpi-revenue" style="color: #ff8a5c;">₹0</div>
              <div class="rep-kpi-label">Gross Menu Sales</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-cash">Customer Billing</span>
              </div>
            </div>
          </div>

          <div class="rep-kpi-card">
            <div class="dash-kpi-icon-wrap rep-ring-amber">
              <i class="fa-solid fa-boxes-stacked"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="rep-menu-kpi-cogs" style="color: #b45309;">₹0</div>
              <div class="rep-kpi-label">Ingredient Cost (COGS)</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-neutral" id="rep-menu-kpi-cogs-pct">0% Cost Ratio</span>
              </div>
            </div>
          </div>

          <div class="rep-kpi-card">
            <div class="dash-kpi-icon-wrap rep-ring-green">
              <i class="fa-solid fa-sack-dollar"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="rep-menu-kpi-profit" style="color: #059669;">₹0</div>
              <div class="rep-kpi-label">Profit Made After Selling</div>
              <div class="rep-kpi-badges">
                <span class="growth-tag growth-up" id="rep-menu-kpi-margin-pct">0% Margin</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Menu Item Margin & Profitability Engineering Matrix -->
        <div class="glass-card" style="padding: 18px 20px; display: flex; flex-direction: column; gap: 12px; border-radius: 16px; background: #ffffff; border: 1px solid #f0f3f9;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
            <div>
              <h3 style="font-size: 15px; font-weight: 900; color: #1e293b; margin: 0; display: flex; align-items: center; gap: 8px;">
                <i class="fa-solid fa-trophy" style="color: #f59e0b;"></i> Menu Item Costing, Margins & Profit Realization Matrix
              </h3>
              <div style="font-size: 11px; color: #64748b; font-weight: 600; margin-top: 2px;">
                Calculated from actual recipe costs & dish pricing: selling price, recipe COGS, unit margin, and total profit earned after selling
              </div>
            </div>

            <!-- Search & Sort Controls -->
            <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
              <div style="position: relative; width: 220px;">
                <i class="fa-solid fa-magnifying-glass" style="position: absolute; left: 10px; top: 11px; font-size: 11px; color: #94a3b8;"></i>
                <input type="text" id="rep-item-search-input" class="form-input" placeholder="Search dish / category..." value="${this.itemSearchQuery}" style="height: 35px; font-size: 12px; padding-left: 28px; border-radius: 10px; width: 100%;">
              </div>
              <select id="rep-item-sort-select" class="form-input" style="height: 35px; font-size: 11.5px; border-radius: 10px; padding: 2px 8px; font-weight: 700; width: 190px;">
                <option value="profit" ${this.itemSortKey === 'profit' ? 'selected' : ''}>Sort: Highest Profit First</option>
                <option value="margin" ${this.itemSortKey === 'margin' ? 'selected' : ''}>Sort: Highest Margin %</option>
                <option value="lowmargin" ${this.itemSortKey === 'lowmargin' ? 'selected' : ''}>Sort: Lowest Margin (Watch)</option>
                <option value="gross" ${this.itemSortKey === 'gross' ? 'selected' : ''}>Sort: Highest Revenue</option>
                <option value="qty" ${this.itemSortKey === 'qty' ? 'selected' : ''}>Sort: Most Units Sold</option>
              </select>
            </div>
          </div>

          <!-- 1-Tap Category & Role Filter Pills Strip -->
          <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap; background: #f8fafc; padding: 6px 10px; border-radius: 10px; border: 1px solid #e2e8f0;">
            <span style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase;">Category:</span>
            <button type="button" class="rep-quick-chip ${this.menuCategoryFilter === 'all' ? 'active' : ''}" data-cat="all">All</button>
            ${categories.map(c => `
              <button type="button" class="rep-quick-chip ${this.menuCategoryFilter === c.id ? 'active' : ''}" data-cat="${c.id}">${window.escapeHtml ? window.escapeHtml(c.name) : c.name}</button>
            `).join("")}

            <div style="height: 18px; width: 1px; background: #e2e8f0; margin: 0 4px;"></div>

            <span style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase;">Role:</span>
            <button type="button" class="rep-quick-chip ${this.menuRoleFilter === 'all' ? 'active' : ''}" data-role="all">All Roles</button>
            <button type="button" class="rep-quick-chip ${this.menuRoleFilter === 'star' ? 'active' : ''}" data-role="star">🌟 Stars</button>
            <button type="button" class="rep-quick-chip ${this.menuRoleFilter === 'horse' ? 'active' : ''}" data-role="horse">🐎 Volume</button>
            <button type="button" class="rep-quick-chip ${this.menuRoleFilter === 'puzzle' ? 'active' : ''}" data-role="puzzle">💡 High Margin</button>
            <button type="button" class="rep-quick-chip ${this.menuRoleFilter === 'lowmargin' ? 'active' : ''}" data-role="lowmargin" style="border-color: #fde68a;">🔍 Margin &lt;50%</button>
            <button type="button" class="rep-quick-chip ${this.menuRoleFilter === 'slow' ? 'active' : ''}" data-role="slow">⚠️ Low Velocity</button>
          </div>

          <!-- Item Profitability Table -->
          <div class="table-container" style="max-height: 520px; overflow-y: auto; overflow-x: auto; width: 100%; -webkit-overflow-scrolling: touch; border-radius: 12px; border: 1px solid #f0f3f9;">
            <table class="premium-table" style="font-size: 12px; width: 100%;">
              <thead>
                <tr>
                  <th style="width: 30px;">#</th>
                  <th>Menu Item Description</th>
                  <th>Category</th>
                  <th style="text-align: right;">Selling Price</th>
                  <th style="text-align: right;">Recipe Cost (COGS)</th>
                  <th style="text-align: right;">Unit Margin</th>
                  <th style="text-align: center;">Units Sold</th>
                  <th style="text-align: right;">Total Sales</th>
                  <th style="text-align: right;">Total Food Cost</th>
                  <th style="text-align: right;">Net Profit Made</th>
                  <th style="text-align: center;">Sales Role</th>
                </tr>
              </thead>
              <tbody id="rep-item-profit-tbody">
                <!-- Injected via JS -->
              </tbody>
            </table>
          </div>
        </div>

        <!-- Slow Moving / Zero Velocity Watchlist Card -->
        <div class="glass-card" style="padding: 18px 20px; border-radius: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
            <div>
              <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: var(--text-dark);">
                <i class="fa-solid fa-triangle-exclamation" style="color: #ff7343; margin-right: 6px;"></i> Zero Velocity Menu Watchlist
              </h4>
              <p style="margin: 2px 0 0 0; font-size: 11.5px; color: var(--text-muted);">Active dishes with 0 sales in the selected period to optimize inventory.</p>
            </div>
            <span class="badge" style="background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; font-weight: 800;" id="rep-slow-items-badge">0 Unsold Items</span>
          </div>

          <div class="table-container" style="max-height: 240px; overflow-y: auto;">
            <table class="premium-table" style="font-size: 12.5px;">
              <thead>
                <tr>
                  <th>Dish Name</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th style="text-align: right;">Status</th>
                </tr>
              </thead>
              <tbody id="rep-slow-items-tbody">
                <!-- Injected via JS -->
              </tbody>
            </table>
          </div>
        </div>

      </div>
    `;

    const searchInput = mount.querySelector("#rep-item-search-input");
    const sortSelect = mount.querySelector("#rep-item-sort-select");

    if (searchInput) {
      searchInput.oninput = (e) => {
        this.itemSearchQuery = e.target.value.toLowerCase().trim();
        this.renderItemProfitTableOnly();
      };
    }

    if (sortSelect) {
      sortSelect.onchange = (e) => {
        this.itemSortKey = e.target.value;
        this.renderItemProfitTableOnly();
      };
    }

    // Category pills click
    mount.querySelectorAll(".rep-quick-chip[data-cat]").forEach(btn => {
      btn.onclick = () => {
        mount.querySelectorAll(".rep-quick-chip[data-cat]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.menuCategoryFilter = btn.getAttribute("data-cat");
        this.renderItemProfitTableOnly();
      };
    });

    // Role pills click
    mount.querySelectorAll(".rep-quick-chip[data-role]").forEach(btn => {
      btn.onclick = () => {
        mount.querySelectorAll(".rep-quick-chip[data-role]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.menuRoleFilter = btn.getAttribute("data-role");
        this.renderItemProfitTableOnly();
      };
    });

    this.renderItemProfitTableOnly();
    this.renderLowVelocityMenu(products, categories, validOrders, currency);
  },

  // =========================================================================
  // SUB-TAB 3: TRAFFIC, CHANNELS & CUSTOMER INSIGHTS
  // =========================================================================
  renderInsightsTab(mount) {
    const validOrders = (this.currentData && (this.currentData.directValidOrders || this.currentData.validOrders)) || [];
    const currency = (this.currentData && this.currentData.currency) || "₹";
    const grossSales = (this.currentData && this.currentData.grossSales) || 0;
    const cashTotal = (this.currentData && this.currentData.cashTotal) || 0;
    const upiTotal = (this.currentData && this.currentData.upiTotal) || 0;
    const cardTotal = (this.currentData && this.currentData.cardTotal) || 0;

    mount.innerHTML = `
      <div class="view-animate" style="display: flex; flex-direction: column; gap: 14px;">
        
        <!-- Chart 3: Peak Hourly Rush Curve (2 PM – 12 AM) -->
        <div class="dash-chart-card" style="min-height: 330px; border-radius: 14px;">
          <div class="chart-header">
            <div>
              <div class="chart-title">
                <i class="fa-solid fa-stopwatch" style="color: #f59e0b;"></i> Hourly Rush Curve (2 PM – 12 AM)
              </div>
              <div style="font-size: 11px; color: var(--text-muted); font-weight: 600; margin-top: 2px;">
                Sales density and orders volume by operational business hour
              </div>
            </div>
            <span id="rep-peak-hour-chip" class="dash-shift-live-pill shift-closing" style="font-size: 11px; font-weight: 800;">
              Calculating...
            </span>
          </div>
          <div class="dash-chart-wrap" style="height: 250px;">
            <canvas id="repHourlyRushCanvas"></canvas>
          </div>
        </div>

        <!-- Day of Week Performance Matrix (Sun - Sat) -->
        <div class="glass-card" style="padding: 16px 20px; display: flex; flex-direction: column; gap: 12px; border-radius: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
            <div>
              <h3 style="font-size: 14.5px; font-weight: 800; color: var(--text-dark); margin: 0; display: flex; align-items: center; gap: 7px;">
                <i class="fa-solid fa-calendar-week" style="color: #2563eb;"></i> Day of Week Profitability & Sales Matrix
              </h3>
              <div style="font-size: 11px; color: var(--text-muted); font-weight: 600; margin-top: 2px;">
                Sales volume, customer traffic, and average ticket size across days
              </div>
            </div>
            <span id="rep-best-day-badge" class="badge-menu-star" style="font-size: 11px; font-weight: 800;">Weekday vs Weekend</span>
          </div>
          <div id="rep-day-of-week-container" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px;">
            <!-- Injected via JS -->
          </div>
        </div>

        <!-- 3 Operational Insights Cards -->
        <div class="rep-insights-grid">
          
          <!-- Insight Card 1: Fulfillment Channels -->
          <div class="rep-insight-box">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
              <div style="font-weight: 800; font-size: 13.5px; color: var(--text-dark); display: flex; align-items: center; gap: 6px;">
                <i class="fa-solid fa-utensils" style="color: #2563eb;"></i> Fulfillment Channels
              </div>
              <span class="insight-badge" id="rep-orders-channel-badge">${validOrders.length} Bills</span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 10px;" id="rep-order-types-container">
              <!-- Injected dynamically -->
            </div>
          </div>

          <!-- Insight Card 2: Cash & Payment Reconciliation -->
          <div class="rep-insight-box">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
              <div style="font-weight: 800; font-size: 13.5px; color: var(--text-dark); display: flex; align-items: center; gap: 6px;">
                <i class="fa-solid fa-cash-register" style="color: #059669;"></i> Payment Collection Split
              </div>
              <span class="insight-badge" id="rep-payment-summary-badge" style="background: #ecfdf5; color: #065f46; border-color: #a7f3d0;">Total</span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 8px;" id="rep-cash-reconcile-container">
              <!-- Injected dynamically -->
            </div>
          </div>

          <!-- Insight Card 3: Promotional Discounts Impact -->
          <div class="rep-insight-box">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
              <div style="font-weight: 800; font-size: 13.5px; color: var(--text-dark); display: flex; align-items: center; gap: 6px;">
                <i class="fa-solid fa-tags" style="color: #8b5cf6;"></i> Discounts Impact
              </div>
              <span class="insight-badge" id="rep-discount-rate-badge" style="background: #f5f3ff; color: #5b21b6; border-color: #ddd6fe;">0% Discount</span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 10px;" id="rep-discounts-container">
              <!-- Injected dynamically -->
            </div>
          </div>

        </div>

        <!-- Customer Loyalty Table -->
        <div class="glass-card" style="padding: 18px 20px; border-radius: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
            <div>
              <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: var(--text-dark);">
                <i class="fa-solid fa-users" style="color: #10b981; margin-right: 6px;"></i> Customer Loyalty & Regular Guests
              </h4>
              <p style="margin: 2px 0 0 0; font-size: 11.5px; color: var(--text-muted);" id="rep-loyalty-subtext">Repeat customer visits in selected period.</p>
            </div>
            <span class="badge badge-completed" id="rep-repeat-rate-badge">0% Repeat Rate</span>
          </div>

          <div class="table-container" style="max-height: 250px; overflow-y: auto;">
            <table class="premium-table" style="font-size: 12.5px;">
              <thead>
                <tr>
                  <th>Customer Name</th>
                  <th>Phone / Contact</th>
                  <th>Orders Placed</th>
                  <th style="text-align: right;">Total Spent</th>
                </tr>
              </thead>
              <tbody id="rep-loyalty-tbody">
                <!-- Injected via JS -->
              </tbody>
            </table>
          </div>
        </div>

      </div>
    `;

    this.renderHourlyRushChartOnly();
    this.renderDayOfWeekPerformance(validOrders, currency);
    this.renderOrderChannels(validOrders, grossSales, currency);
    this.renderCashReconciliation(cashTotal, upiTotal, cardTotal, grossSales, currency);
    this.renderDiscountsImpact(validOrders, grossSales, currency);
    this.renderCustomerLoyalty(validOrders, currency);
  },

  // =========================================================================
  // SUB-TAB 4: WHAT-IF PROFIT SIMULATOR & BREAKEVEN TARGETS (NEW ADVANCED)
  // =========================================================================
  renderSimulatorTab(mount) {
    if (!this.currentData) return;

    const { grossSales, estimatedCOGS, totalOperatingExpenses, netProfit, currency, daysInPeriod } = this.currentData;

    mount.innerHTML = `
      <div class="view-animate" style="display: flex; flex-direction: column; gap: 14px;">
        
        <!-- Header Info + 1-Tap Business Presets -->
        <div class="glass-card" style="padding: 18px 20px; border-radius: 14px; display: flex; flex-direction: column; gap: 12px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
            <div>
              <h3 style="margin: 0; font-size: 16px; font-weight: 900; color: var(--text-dark); display: flex; align-items: center; gap: 8px;">
                <i class="fa-solid fa-sliders" style="color: #7c3aed;"></i> Real-Time What-If Profit Simulator & Sensitivity Lab
              </h3>
              <p style="margin: 3px 0 0 0; font-size: 12px; color: var(--text-muted);">
                Test sensitivity scenarios: Adjust projected sales growth, food cost targets, and overheads to see their direct impact on net profit.
              </p>
            </div>
            <button type="button" class="btn btn-secondary" id="btn-reset-simulator" style="height: 34px; font-size: 11.5px; font-weight: 800; border-radius: 8px;">
              <i class="fa-solid fa-arrow-rotate-left"></i> Reset Defaults
            </button>
          </div>
          <div style="display: flex; gap: 7px; flex-wrap: wrap; align-items: center; padding-top: 8px; border-top: 1px dashed #e2e8f0;">
            <span style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase;">Quick Scenarios:</span>
            <button type="button" class="rep-quick-chip sim-preset-btn" data-sales="25" data-cogs="32" data-exp="0">🚀 Weekend Rush (+25% Sales)</button>
            <button type="button" class="rep-quick-chip sim-preset-btn" data-sales="0" data-cogs="28" data-exp="0">🥬 Lean Kitchen (-4% COGS)</button>
            <button type="button" class="rep-quick-chip sim-preset-btn" data-sales="20" data-cogs="30" data-exp="0">🍱 Combo Push (+20% Sales, 30% Cost)</button>
            <button type="button" class="rep-quick-chip sim-preset-btn" data-sales="10" data-cogs="31" data-exp="-15">✂️ Tight Ops (+10% Sales, -15% Exp)</button>
          </div>
        </div>

        <!-- Simulator Grid: Sliders on Left, Live Projected Outcome on Right -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 14px;">
          
          <!-- Controls Panel -->
          <div class="glass-card" style="padding: 20px; border-radius: 14px; display: flex; flex-direction: column; gap: 16px;">
            <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: var(--text-dark); border-bottom: 1px solid var(--border-color); padding-bottom: 8px;">
              <i class="fa-solid fa-gears" style="color: #2563eb; margin-right: 6px;"></i> Simulation Parameters
            </h4>

            <!-- Slider 1: Sales Volume Variation -->
            <div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <label style="font-size: 12.5px; font-weight: 800; color: var(--text-dark);">
                  Expected Sales Growth / Drop:
                </label>
                <span id="sim-val-sales" style="font-size: 13px; font-weight: 900; color: #2563eb;">+0%</span>
              </div>
              <input type="range" id="sim-slider-sales" class="sim-slider" min="-30" max="50" step="5" value="${this.simSalesDelta}">
              <div style="display: flex; justify-content: space-between; font-size: 10px; color: var(--text-muted); margin-top: 2px;">
                <span>-30% Drop</span>
                <span>Current Baseline</span>
                <span>+50% Growth</span>
              </div>
            </div>

            <!-- Slider 2: Target Food Cost (COGS) % -->
            <div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <label style="font-size: 12.5px; font-weight: 800; color: var(--text-dark);">
                  Target Food Cost (COGS %):
                </label>
                <span id="sim-val-cogs" style="font-size: 13px; font-weight: 900; color: #b45309;">${this.simCogsRate}%</span>
              </div>
              <input type="range" id="sim-slider-cogs" class="sim-slider" min="20" max="45" step="1" value="${this.simCogsRate}">
              <div style="display: flex; justify-content: space-between; font-size: 10px; color: var(--text-muted); margin-top: 2px;">
                <span>20% (Ultra Lean)</span>
                <span>32% (Standard)</span>
                <span>45% (High Cost)</span>
              </div>
            </div>

            <!-- Slider 3: Overhead Expenses Variation -->
            <div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <label style="font-size: 12.5px; font-weight: 800; color: var(--text-dark);">
                  Overhead Expense Adjustment:
                </label>
                <span id="sim-val-expenses" style="font-size: 13px; font-weight: 900; color: #dc2626;">+0%</span>
              </div>
              <input type="range" id="sim-slider-expenses" class="sim-slider" min="-25" max="35" step="5" value="${this.simExpenseDelta}">
              <div style="display: flex; justify-content: space-between; font-size: 10px; color: var(--text-muted); margin-top: 2px;">
                <span>-25% Cut</span>
                <span>Current Expenses</span>
                <span>+35% Increase</span>
              </div>
            </div>
          </div>

          <!-- Live Outcome Dashboard -->
          <div class="glass-card" style="padding: 20px; border-radius: 14px; display: flex; flex-direction: column; justify-content: space-between; gap: 14px;">
            <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: var(--text-dark); border-bottom: 1px solid var(--border-color); padding-bottom: 8px;">
              <i class="fa-solid fa-chart-pie" style="color: #059669; margin-right: 6px;"></i> Projected Financial Impact
            </h4>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
              <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px;">
                <span style="font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Projected Sales</span>
                <div id="sim-out-sales" style="font-size: 18px; font-weight: 900; color: #2563eb; margin-top: 2px;">₹0</div>
                <span id="sim-out-sales-delta" style="font-size: 10.5px; color: var(--text-muted);">Baseline: ₹0</span>
              </div>

              <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px;">
                <span style="font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Projected Food Cost</span>
                <div id="sim-out-cogs" style="font-size: 18px; font-weight: 900; color: #b45309; margin-top: 2px;">₹0</div>
                <span id="sim-out-cogs-pct" style="font-size: 10.5px; color: var(--text-muted);">0% of sales</span>
              </div>

              <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px;">
                <span style="font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Projected Overheads</span>
                <div id="sim-out-expenses" style="font-size: 18px; font-weight: 900; color: #dc2626; margin-top: 2px;">₹0</div>
                <span id="sim-out-expenses-delta" style="font-size: 10.5px; color: var(--text-muted);">Fixed overheads</span>
              </div>

              <div id="sim-out-profit-card" style="background: #ecfdf5; border: 1.5px solid #a7f3d0; border-radius: 10px; padding: 10px 12px;">
                <span style="font-size: 11px; font-weight: 800; color: #047857; text-transform: uppercase;">PROJECTED NET PROFIT</span>
                <div id="sim-out-profit" style="font-size: 20px; font-weight: 900; color: #059669; margin-top: 2px;">₹0</div>
                <span id="sim-out-profit-diff" style="font-size: 11px; font-weight: 800; color: #059669;">+₹0 boost</span>
              </div>
            </div>

            <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 10px 14px; font-size: 11.5px; color: #1e40af;">
              <i class="fa-solid fa-circle-info" style="margin-right: 5px;"></i>
              <strong id="sim-tip-text">Pro-Tip: Reducing food cost by 3% yields the equivalent profit of a 10% sales surge!</strong>
            </div>
          </div>

        </div>

      </div>
    `;

    this.bindSimulatorEvents(mount);
    this.recalculateSimulation();
  },

  bindSimulatorEvents(mount) {
    const sSales = mount.querySelector("#sim-slider-sales");
    const sCogs = mount.querySelector("#sim-slider-cogs");
    const sExpenses = mount.querySelector("#sim-slider-expenses");
    const btnReset = mount.querySelector("#btn-reset-simulator");

    if (sSales) {
      sSales.oninput = (e) => {
        this.simSalesDelta = Number(e.target.value);
        mount.querySelector("#sim-val-sales").textContent = `${this.simSalesDelta >= 0 ? '+' : ''}${this.simSalesDelta}%`;
        this.recalculateSimulation();
      };
    }

    if (sCogs) {
      sCogs.oninput = (e) => {
        this.simCogsRate = Number(e.target.value);
        mount.querySelector("#sim-val-cogs").textContent = `${this.simCogsRate}%`;
        this.recalculateSimulation();
      };
    }

    if (sExpenses) {
      sExpenses.oninput = (e) => {
        this.simExpenseDelta = Number(e.target.value);
        mount.querySelector("#sim-val-expenses").textContent = `${this.simExpenseDelta >= 0 ? '+' : ''}${this.simExpenseDelta}%`;
        this.recalculateSimulation();
      };
    }

    if (btnReset) {
      btnReset.onclick = () => {
        this.simSalesDelta = 0;
        this.simCogsRate = this.cogsPercent;
        this.simExpenseDelta = 0;
        this.renderSimulatorTab(mount);
      };
    }

    mount.querySelectorAll(".sim-preset-btn").forEach(btn => {
      btn.onclick = () => {
        this.simSalesDelta = Number(btn.getAttribute("data-sales")) || 0;
        this.simCogsRate = Number(btn.getAttribute("data-cogs")) || this.cogsPercent;
        this.simExpenseDelta = Number(btn.getAttribute("data-exp")) || 0;
        if (sSales) sSales.value = this.simSalesDelta;
        if (sCogs) sCogs.value = this.simCogsRate;
        if (sExpenses) sExpenses.value = this.simExpenseDelta;
        const vSales = mount.querySelector("#sim-val-sales");
        const vCogs = mount.querySelector("#sim-val-cogs");
        const vExp = mount.querySelector("#sim-val-expenses");
        if (vSales) vSales.textContent = `${this.simSalesDelta >= 0 ? '+' : ''}${this.simSalesDelta}%`;
        if (vCogs) vCogs.textContent = `${this.simCogsRate}%`;
        if (vExp) vExp.textContent = `${this.simExpenseDelta >= 0 ? '+' : ''}${this.simExpenseDelta}%`;
        mount.querySelectorAll(".sim-preset-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.recalculateSimulation();
      };
    });
  },

  recalculateSimulation() {
    if (!this.currentData) return;

    const { netSales, grossSales, totalOperatingExpenses, netProfit, currency, aov, daysInPeriod } = this.currentData;
    const baseSales = netSales || grossSales || 0;

    const projSales = Math.max(0, baseSales * (1 + (this.simSalesDelta / 100)));
    const projCogs = projSales * (this.simCogsRate / 100);
    const projExpenses = Math.max(0, totalOperatingExpenses * (1 + (this.simExpenseDelta / 100)));
    const projGrossProfit = Math.max(0, projSales - projCogs);
    const projNetProfit = projGrossProfit - projExpenses;
    const profitDiff = projNetProfit - netProfit;

    const outSales = document.getElementById("sim-out-sales");
    const outSalesDelta = document.getElementById("sim-out-sales-delta");
    const outCogs = document.getElementById("sim-out-cogs");
    const outCogsPct = document.getElementById("sim-out-cogs-pct");
    const outExpenses = document.getElementById("sim-out-expenses");
    const outExpensesDelta = document.getElementById("sim-out-expenses-delta");
    const outProfit = document.getElementById("sim-out-profit");
    const outProfitDiff = document.getElementById("sim-out-profit-diff");
    const profitCard = document.getElementById("sim-out-profit-card");
    const simTipText = document.getElementById("sim-tip-text");

    if (outSales) outSales.textContent = `${currency}${Math.round(projSales).toLocaleString("en-IN")}`;
    if (outSalesDelta) outSalesDelta.textContent = `Baseline: ${currency}${Math.round(baseSales).toLocaleString("en-IN")}`;
    if (outCogs) outCogs.textContent = `${currency}${Math.round(projCogs).toLocaleString("en-IN")}`;
    if (outCogsPct) outCogsPct.textContent = `${this.simCogsRate}% target food cost`;
    if (outExpenses) outExpenses.textContent = `${currency}${Math.round(projExpenses).toLocaleString("en-IN")}`;
    if (outExpensesDelta) outExpensesDelta.textContent = `${this.simExpenseDelta >= 0 ? '+' : ''}${this.simExpenseDelta}% vs current overheads`;

    if (outProfit) {
      const isProfitable = projNetProfit >= 0;
      outProfit.textContent = `${isProfitable ? '' : '-'}${currency}${Math.abs(Math.round(projNetProfit)).toLocaleString("en-IN")}`;
      outProfit.style.color = isProfitable ? "#059669" : "#dc2626";

      if (profitCard) {
        profitCard.style.background = isProfitable ? "#ecfdf5" : "#fef2f2";
        profitCard.style.borderColor = isProfitable ? "#a7f3d0" : "#fecaca";
      }
    }

    if (outProfitDiff) {
      const isPositive = profitDiff >= 0;
      outProfitDiff.style.color = isPositive ? "#059669" : "#dc2626";
      outProfitDiff.textContent = `${isPositive ? '+' : ''}${currency}${Math.round(profitDiff).toLocaleString("en-IN")} vs actual current`;
    }

    if (simTipText) {
      const effMarginRate = Math.max(0.1, (100 - this.simCogsRate) / 100);
      const safeAov = aov > 0 ? Math.round(aov) : 150;
      const projBreakevenSales = Math.round(projExpenses / effMarginRate);
      const projBreakevenBillsDay = Math.max(1, Math.ceil((projBreakevenSales / Math.max(1, daysInPeriod || 1)) / safeAov));
      const extraBillsNeeded = projNetProfit < 0 ? Math.ceil(Math.abs(projNetProfit) / (safeAov * effMarginRate)) : 0;
      simTipText.textContent = projNetProfit >= 0
        ? `Breakeven Target: ${currency}${projBreakevenSales.toLocaleString("en-IN")} (~${projBreakevenBillsDay} bills/day at ${currency}${safeAov} AOV) · Net Margin ${(projSales > 0 ? ((projNetProfit / projSales) * 100).toFixed(1) : 0)}%`
        : `Need ${currency}${Math.round(Math.abs(projNetProfit) / effMarginRate).toLocaleString("en-IN")} more sales (~${extraBillsNeeded} extra bills at ${currency}${safeAov} AOV) to break even.`;
    }
  },

  renderWaterfallSteps(gross, discounts, net, cogs, grossProf, expenses, netProf, currency, settledPayout = 0) {
    const container = document.getElementById("rep-waterfall-steps");
    if (!container) return;

    const isProfitable = netProf >= 0;
    const grossMarginPct = net > 0 ? ((grossProf / net) * 100).toFixed(1) : "0.0";
    const netMarginPct = net > 0 ? ((netProf / net) * 100).toFixed(1) : "0.0";
    const cogsPct = net > 0 ? ((cogs / net) * 100).toFixed(1) : this.cogsPercent;

    container.innerHTML = `
      <!-- Step 1: Gross Sales -->
      <div class="rep-pnl-step">
        <div class="rep-pnl-step-title">1. Direct POS Sales</div>
        <div class="rep-pnl-step-amt" style="color: #ff8a5c;">${currency}${Math.round(gross).toLocaleString("en-IN")}</div>
        <div class="rep-pnl-step-tag" style="color: #64748b;">POS Cash + UPI</div>
      </div>

      <div class="rep-pnl-arrow"><i class="fa-solid fa-minus"></i></div>

      <!-- Step 2: Discounts -->
      <div class="rep-pnl-step" style="background: #fff8f5; border-color: #ffe0d2;">
        <div class="rep-pnl-step-title" style="color: #c2410c;">2. Discounts</div>
        <div class="rep-pnl-step-amt" style="color: #ff7343;">-${currency}${Math.round(discounts).toLocaleString("en-IN")}</div>
        <div class="rep-pnl-step-tag" style="color: #ff7343;">Discount Deductions</div>
      </div>

      <div class="rep-pnl-arrow"><i class="fa-solid fa-equals"></i></div>

      <!-- Step 3: Net Revenue -->
      <div class="rep-pnl-step" style="background: #f0f9ff; border-color: #bae6fd;">
        <div class="rep-pnl-step-title" style="color: #0369a1;">3. Net Realized</div>
        <div class="rep-pnl-step-amt" style="color: #0284c7;">${currency}${Math.round(net).toLocaleString("en-IN")}</div>
        <div class="rep-pnl-step-tag" style="color: #0284c7;">${settledPayout > 0 ? `Incl. +${currency}${Math.round(settledPayout).toLocaleString("en-IN")} Payouts` : "Direct Cashflow"}</div>
      </div>

      <div class="rep-pnl-arrow"><i class="fa-solid fa-minus"></i></div>

      <!-- Step 4: Food Cost COGS -->
      <div class="rep-pnl-step" style="background: #fffbeb; border-color: #fde68a;">
        <div class="rep-pnl-step-title" style="color: #b45309;">4. Food Cost (COGS)</div>
        <div class="rep-pnl-step-amt" style="color: #b45309;">-${currency}${Math.round(cogs).toLocaleString("en-IN")}</div>
        <div class="rep-pnl-step-tag" style="color: #b45309;">${cogsPct}% Dish Cost</div>
      </div>

      <div class="rep-pnl-arrow"><i class="fa-solid fa-equals"></i></div>

      <!-- Step 5: Gross Profit -->
      <div class="rep-pnl-step" style="background: #f0fdfa; border-color: #99f6e4;">
        <div class="rep-pnl-step-title" style="color: #0f766e;">5. Gross Profit</div>
        <div class="rep-pnl-step-amt" style="color: #0d9488;">${currency}${Math.round(grossProf).toLocaleString("en-IN")}</div>
        <div class="rep-pnl-step-tag" style="color: #0d9488;">${grossMarginPct}% Gross Margin</div>
      </div>

      <div class="rep-pnl-arrow"><i class="fa-solid fa-minus"></i></div>

      <!-- Step 6: Operating Overheads -->
      <div class="rep-pnl-step" style="background: #fff1f2; border-color: #fecdd3;">
        <div class="rep-pnl-step-title" style="color: #be123c;">6. Overhead Expenses</div>
        <div class="rep-pnl-step-amt" style="color: #e11d48;">-${currency}${Math.round(expenses).toLocaleString("en-IN")}</div>
        <div class="rep-pnl-step-tag" style="color: #e11d48;">Salaries & Bills</div>
      </div>

      <div class="rep-pnl-arrow"><i class="fa-solid fa-equals"></i></div>

      <!-- Step 7: Net Operating Profit -->
      <div class="rep-pnl-step step-highlight" style="background: ${isProfitable ? 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)' : '#fef2f2'}; border-color: ${isProfitable ? '#10b981' : '#fecaca'};">
        <div class="rep-pnl-step-title" style="color: ${isProfitable ? '#059669' : '#dc2626'}; font-weight: 900;">7. NET OPERATING PROFIT</div>
        <div class="rep-pnl-step-amt" style="color: ${isProfitable ? '#059669' : '#dc2626'}; font-size: 18px;">
          ${isProfitable ? '' : '-'}${currency}${Math.abs(Math.round(netProf)).toLocaleString("en-IN")}
        </div>
        <div class="rep-pnl-step-tag" style="color: ${isProfitable ? '#047857' : '#991b1b'}; font-weight: 800;">
          ${netMarginPct}% Net Margin
        </div>
      </div>
    `;
  },

  renderItemProfitTableOnly() {
    const tbody = document.getElementById("rep-item-profit-tbody");
    if (!tbody || !this.currentData) return;

    const { validOrders, directValidOrders, categories, products, currency } = this.currentData;
    const directList = directValidOrders || validOrders;
    const cogsRate = this.cogsPercent / 100;

    // Aggregate items sold (Direct POS bills only)
    const itemMap = {};
    directList.forEach(o => {
      if (Array.isArray(o.items)) {
        o.items.forEach(it => {
          const name = it.name || "Unknown Item";
          if (!itemMap[name]) {
            const prod = products.find(p => p.id === it.productId || p.name === name);
            const cat = prod ? categories.find(c => c.id === prod.category) : null;
            itemMap[name] = {
              name,
              productId: it.productId,
              categoryId: prod ? prod.category : null,
              categoryName: cat ? cat.name : "General",
              price: Number(it.price || 0),
              unitsSold: 0,
              grossSales: 0,
              veg: prod ? prod.veg : true
            };
          }
          itemMap[name].unitsSold += (Number(it.quantity) || 1);
          itemMap[name].grossSales += (Number(it.lineTotal) || (it.price * (it.quantity || 1)));
        });
      }
    });

    const costMap = (window.db && typeof window.db.getProductCostMap === "function") ? window.db.getProductCostMap() : {};

    let itemList = Object.keys(itemMap).map(k => {
      const i = itemMap[k];
      const prod = products.find(p => p.id === i.productId || p.name === i.name);
      const cleanKey = String(i.name).trim().toLowerCase();
      const costInfo = (i.productId && costMap[i.productId]) || costMap[cleanKey];
      
      const unitCost = (prod && prod.costPrice !== undefined && prod.costPrice !== null && !isNaN(prod.costPrice) && Number(prod.costPrice) > 0)
        ? Number(prod.costPrice)
        : (costInfo ? Number(costInfo.costPrice) : (i.price * cogsRate));
      
      const unitMargin = Math.max(0, i.price - unitCost);
      const marginPct = i.price > 0 ? Math.round((unitMargin / i.price) * 100) : (100 - this.cogsPercent);
      const estimatedCost = unitCost * i.unitsSold;
      const profitContributed = Math.max(0, i.grossSales - estimatedCost);
      const isFromRecipe = costInfo ? costInfo.isFromRecipe : false;
      const isCustom = costInfo ? costInfo.isCustom : false;

      return Object.assign({}, i, {
        unitCost,
        unitMargin,
        estimatedCost,
        profitContributed,
        marginPct,
        isFromRecipe,
        isCustom
      });
    });

    // Update Top Summary KPI Banner in Menu Margins tab
    const totalUnitsSold = itemList.reduce((sum, it) => sum + it.unitsSold, 0);
    const totalMenuRevenue = itemList.reduce((sum, it) => sum + it.grossSales, 0);
    const totalMenuCost = itemList.reduce((sum, it) => sum + it.estimatedCost, 0);
    const totalMenuProfit = itemList.reduce((sum, it) => sum + it.profitContributed, 0);
    const overallMarginPct = totalMenuRevenue > 0 ? Math.round((totalMenuProfit / totalMenuRevenue) * 100) : 0;
    const overallCostPct = totalMenuRevenue > 0 ? Math.round((totalMenuCost / totalMenuRevenue) * 100) : 0;

    const kpiUnits = document.getElementById("rep-menu-kpi-units");
    const kpiRevenue = document.getElementById("rep-menu-kpi-revenue");
    const kpiCogs = document.getElementById("rep-menu-kpi-cogs");
    const kpiCogsPct = document.getElementById("rep-menu-kpi-cogs-pct");
    const kpiProfit = document.getElementById("rep-menu-kpi-profit");
    const kpiMarginPct = document.getElementById("rep-menu-kpi-margin-pct");

    if (kpiUnits) kpiUnits.textContent = `${totalUnitsSold} Dishes`;
    if (kpiRevenue) kpiRevenue.textContent = `${currency}${Math.round(totalMenuRevenue).toLocaleString("en-IN")}`;
    if (kpiCogs) kpiCogs.textContent = `${currency}${Math.round(totalMenuCost).toLocaleString("en-IN")}`;
    if (kpiCogsPct) kpiCogsPct.textContent = `${overallCostPct}% Cost Ratio`;
    if (kpiProfit) kpiProfit.textContent = `+${currency}${Math.round(totalMenuProfit).toLocaleString("en-IN")}`;
    if (kpiMarginPct) kpiMarginPct.innerHTML = `<i class="fa-solid fa-arrow-trend-up"></i> ${overallMarginPct}% Margin`;

    // 1. Filter by Category Pill
    if (this.menuCategoryFilter !== "all") {
      itemList = itemList.filter(i => i.categoryId === this.menuCategoryFilter);
    }

    // 2. Filter by search query
    if (this.itemSearchQuery) {
      itemList = itemList.filter(i => 
        i.name.toLowerCase().includes(this.itemSearchQuery) || 
        i.categoryName.toLowerCase().includes(this.itemSearchQuery)
      );
    }

    // Determine thresholds for Menu Engineering Role
    const maxQty = Math.max.apply(null, itemList.map(i => i.unitsSold).concat([1]));
    const maxProfit = Math.max.apply(null, itemList.map(i => i.profitContributed).concat([1]));

    // 3. Filter by Role Chip
    if (this.menuRoleFilter !== "all") {
      itemList = itemList.filter(i => {
        const isStar = i.unitsSold >= maxQty * 0.4 && i.profitContributed >= maxProfit * 0.4;
        const isHorse = !isStar && i.unitsSold >= maxQty * 0.35;
        const isPuzzle = i.marginPct >= 65;
        const isSlow = i.unitsSold <= 2;
        const isLowMargin = i.marginPct < 50;

        if (this.menuRoleFilter === "star") return isStar;
        if (this.menuRoleFilter === "horse") return isHorse;
        if (this.menuRoleFilter === "puzzle") return isPuzzle;
        if (this.menuRoleFilter === "lowmargin") return isLowMargin;
        if (this.menuRoleFilter === "slow") return isSlow;
        return true;
      });
    }

    // 4. Sort
    if (this.itemSortKey === "gross") {
      itemList.sort((a, b) => b.grossSales - a.grossSales);
    } else if (this.itemSortKey === "qty") {
      itemList.sort((a, b) => b.unitsSold - a.unitsSold);
    } else if (this.itemSortKey === "margin") {
      itemList.sort((a, b) => b.marginPct - a.marginPct);
    } else if (this.itemSortKey === "lowmargin") {
      itemList.sort((a, b) => a.marginPct - b.marginPct);
    } else {
      itemList.sort((a, b) => b.profitContributed - a.profitContributed);
    }

    if (itemList.length === 0) {
      tbody.innerHTML = `<tr><td colspan="11" style="text-align: center; padding: 35px; color: #64748b; font-weight: 600;">No matching items sold during this period.</td></tr>`;
      return;
    }

    const esc = window.escapeHtml || ((s) => String(s || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));
    tbody.innerHTML = itemList.map((item, idx) => {
      let roleHtml = `<span class="badge-menu-horse">🐎 Volume Driver</span>`;
      if (item.unitsSold >= maxQty * 0.4 && item.profitContributed >= maxProfit * 0.4) {
        roleHtml = `<span class="badge-menu-star">🌟 Star Item</span>`;
      } else if (item.marginPct < 50) {
        roleHtml = `<span class="badge-menu-slow">🔍 Watch (${item.marginPct}%)</span>`;
      } else if (item.marginPct >= 65) {
        roleHtml = `<span class="badge-menu-puzzle">💡 High Margin</span>`;
      } else if (item.unitsSold <= 2) {
        roleHtml = `<span class="badge-menu-slow">⚠️ Low Velocity</span>`;
      }

      const costTypeTag = item.isFromRecipe 
        ? `<span style="font-size: 9.5px; font-weight: 800; background: #fef3c7; color: #b45309; padding: 1px 5px; border-radius: 4px; border: 1px solid #fde68a;">Recipe</span>` 
        : item.isCustom 
          ? `<span style="font-size: 9.5px; font-weight: 800; background: #e0f2fe; color: #0284c7; padding: 1px 5px; border-radius: 4px; border: 1px solid #bae6fd;">Custom</span>` 
          : `<span style="font-size: 9.5px; font-weight: 800; background: #f1f5f9; color: #64748b; padding: 1px 5px; border-radius: 4px;">Std 32%</span>`;

      return `
        <tr>
          <td style="font-size: 11px; color: #64748b; width: 20px; font-weight: 700;">#${idx + 1}</td>
          <td>
            <div style="font-weight: 800; color: #1e293b; display: flex; align-items: center; gap: 7px;">
              <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: ${item.veg !== false ? '#10b981' : '#ef4444'}; flex-shrink: 0;" title="${item.veg !== false ? 'Veg' : 'Non-Veg'}"></span>
              ${esc(item.name)}
            </div>
          </td>
          <td>
            <span style="font-size: 11px; font-weight: 700; background: #f1f5f9; color: #475569; border: 1px solid #e2e8f0; padding: 2px 8px; border-radius: 6px;">
              ${esc(item.categoryName)}
            </span>
          </td>
          <td style="text-align: right; font-weight: 700; color: #1e293b;">${currency}${item.price.toFixed(0)}</td>
          <td style="text-align: right; font-weight: 700; color: #b45309;">
            <div style="display: inline-flex; align-items: center; gap: 5px; justify-content: flex-end;">
              ${currency}${item.unitCost.toFixed(1)}
              ${costTypeTag}
            </div>
          </td>
          <td style="text-align: right;">
            <div style="font-weight: 800; color: #059669; font-size: 12.5px;">+${currency}${item.unitMargin.toFixed(1)}</div>
            <div style="font-size: 10px; font-weight: 700; color: #64748b;">${item.marginPct}% margin</div>
          </td>
          <td style="text-align: center;">
            <span style="font-weight: 800; color: #0284c7; background: #f0f9ff; border: 1px solid #bae6fd; padding: 2px 9px; border-radius: 8px; font-size: 11.5px;">
              ${item.unitsSold} sold
            </span>
          </td>
          <td style="text-align: right; font-weight: 800; color: #1e293b;">${currency}${Math.round(item.grossSales).toLocaleString("en-IN")}</td>
          <td style="text-align: right; font-weight: 700; color: #b45309;">${currency}${Math.round(item.estimatedCost).toLocaleString("en-IN")}</td>
          <td style="text-align: right;">
            <span style="font-weight: 900; color: #059669; font-size: 13px; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 3px 8px; border-radius: 8px; display: inline-block;">
              +${currency}${Math.round(item.profitContributed).toLocaleString("en-IN")}
            </span>
          </td>
          <td style="text-align: center;">
            ${roleHtml}
          </td>
        </tr>
      `;
    }).join("");
  },

  renderTrendChartOnly() {
    if (!this.currentData) return;

    const { validOrders, periodExpenses, currency, dailyBreakevenRevenue, netSales, grossProfit } = this.currentData;
    const cogsRate = this.cogsPercent / 100;
    const textMuted = '#64748b';
    const borderColor = 'rgba(202, 213, 226, 0.6)';

    // Date points generator
    const labels = [];
    const revenuePoints = [];
    const costPoints = [];
    const profitPoints = [];
    const cumulativeProfitPoints = [];

    const [sY, sM, sD] = this.startDate.split('-').map(Number);
    const [eY, eM, eD] = this.endDate.split('-').map(Number);
    const start = new Date(sY, sM - 1, sD);
    const end = new Date(eY, eM - 1, eD);

    let cumulativeSum = 0;
    let activeDaysCount = 0;
    let bestDayLabel = "--";
    let bestDayVal = -1;

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dateStr = this.getLocalDateStr(d);
      const shortLabel = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      labels.push(shortLabel);

      const dayOrders = validOrders.filter(o => {
        const orderDate = new Date(o.createdAt);
        const oStr = !isNaN(orderDate.getTime()) ? this.getLocalDateStr(orderDate) : o.createdAt.substring(0, 10);
        return oStr === dateStr;
      });
      const isAggDay = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
        ? window.db.isAggregatorOrder(o)
        : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
      const dayDirectOrders = dayOrders.filter(o => !isAggDay(o));

      const dayExpenses = periodExpenses.filter(e => {
        const eStr = e.date || (e.createdAt ? e.createdAt.substring(0, 10) : "");
        return eStr === dateStr;
      });

      const dayDirectRev = dayDirectOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
      const daySettle = (window.db && typeof window.db.getAggregatorSettlementsSummary === "function")
        ? (Number(window.db.getAggregatorSettlementsSummary(dateStr, dateStr).totalPayout) || 0)
        : 0;
      const dayRevenue = dayDirectRev + daySettle;
      const dayExpenseTotal = dayExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      const dayFin = (window.db && typeof window.db.calculateOrdersFinancials === "function")
        ? window.db.calculateOrdersFinancials(dayOrders)
        : null;
      const dayCOGS = dayFin ? dayFin.totalCOGS : (dayDirectRev * cogsRate);
      const dayTotalCost = dayCOGS + dayExpenseTotal;
      const dayNetProfit = dayRevenue - dayTotalCost;

      if (dayRevenue > 0) activeDaysCount++;
      if (dayRevenue > bestDayVal) {
        bestDayVal = dayRevenue;
        bestDayLabel = shortLabel;
      }

      cumulativeSum += dayNetProfit;

      revenuePoints.push(Math.round(dayRevenue));
      costPoints.push(Math.round(dayTotalCost));
      profitPoints.push(Math.round(dayNetProfit));
      cumulativeProfitPoints.push(Math.round(cumulativeSum));
    }

    // Update 4-Chip Summary Strip
    const sumTotalEl = document.getElementById("rep-chart-sum-total");
    const sumAvgEl = document.getElementById("rep-chart-sum-avg");
    const sumPeakEl = document.getElementById("rep-chart-sum-peak");
    const sumProfitEl = document.getElementById("rep-chart-sum-profit");
    if (sumTotalEl) sumTotalEl.textContent = `${currency}${Math.round(netSales || 0).toLocaleString("en-IN")}`;
    if (sumAvgEl) sumAvgEl.textContent = `${currency}${activeDaysCount > 0 ? Math.round((netSales || 0) / activeDaysCount).toLocaleString("en-IN") : 0}`;
    if (sumPeakEl) sumPeakEl.textContent = bestDayVal > 0 ? `${bestDayLabel} (${currency}${Math.round(bestDayVal).toLocaleString("en-IN")})` : "--";
    if (sumProfitEl) sumProfitEl.textContent = `+${currency}${Math.round(grossProfit || 0).toLocaleString("en-IN")}`;

    const canvas = document.getElementById("repMainTrendCanvas");
    if (!canvas || typeof Chart === "undefined") return;

    try {
      const ctx = canvas.getContext("2d");
      if (this.mainTrendChart) {
        this.mainTrendChart.destroy();
      }

    // Gradient Fills
    const blueGradient = ctx.createLinearGradient(0, 0, 0, 240);
    blueGradient.addColorStop(0, 'rgba(37, 99, 235, 0.25)');
    blueGradient.addColorStop(1, 'rgba(37, 99, 235, 0.01)');

    const greenGradient = ctx.createLinearGradient(0, 0, 0, 240);
    greenGradient.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
    greenGradient.addColorStop(1, 'rgba(16, 185, 129, 0.01)');

    let datasets = [];

    if (this.activeChartMode === "revenue") {
      datasets = [
        {
          label: "Sales Revenue (₹)",
          data: revenuePoints,
          borderColor: "#2563eb",
          backgroundColor: blueGradient,
          borderWidth: 3,
          tension: 0.25,
          fill: true,
          pointBackgroundColor: "#2563eb",
          pointRadius: 4
        }
      ];
    } else if (this.activeChartMode === "profit") {
      datasets = [
        {
          label: "Net Operating Profit (₹)",
          data: profitPoints,
          borderColor: "#10b981",
          backgroundColor: greenGradient,
          borderWidth: 3,
          tension: 0.25,
          fill: true,
          pointBackgroundColor: "#10b981",
          pointRadius: 4
        }
      ];
    } else if (this.activeChartMode === "cumulative") {
      datasets = [
        {
          label: "Cumulative Net Profit (₹)",
          data: cumulativeProfitPoints,
          borderColor: "#7c3aed",
          backgroundColor: 'rgba(124, 58, 237, 0.15)',
          borderWidth: 3,
          tension: 0.25,
          fill: true,
          pointBackgroundColor: "#7c3aed",
          pointRadius: 4
        }
      ];
    } else {
      // Default: 'both' (Multi-Stream)
      datasets = [
        {
          label: "Sales Revenue (₹)",
          data: revenuePoints,
          borderColor: "#2563eb",
          backgroundColor: blueGradient,
          borderWidth: 2.5,
          tension: 0.25,
          fill: true,
          pointBackgroundColor: "#2563eb",
          pointRadius: 3.5
        },
        {
          label: "Cost & Overheads (₹)",
          data: costPoints,
          borderColor: "#f59e0b",
          borderWidth: 2,
          borderDash: [5, 4],
          tension: 0.25,
          fill: false,
          pointBackgroundColor: "#f59e0b",
          pointRadius: 3
        },
        {
          label: "Net Profit (₹)",
          data: profitPoints,
          borderColor: "#10b981",
          backgroundColor: greenGradient,
          borderWidth: 3,
          tension: 0.25,
          fill: true,
          pointBackgroundColor: "#10b981",
          pointRadius: 4
        }
      ];
    }

    if ((this.activeChartMode === "revenue" || this.activeChartMode === "both") && dailyBreakevenRevenue > 0) {
      datasets.push({
        label: `Daily Breakeven (${currency}${Math.round(dailyBreakevenRevenue).toLocaleString("en-IN")})`,
        data: labels.map(() => Math.round(dailyBreakevenRevenue)),
        borderColor: "#dc2626",
        borderWidth: 1.5,
        borderDash: [6, 4],
        pointRadius: 0,
        fill: false
      });
    }

    this.mainTrendChart = new Chart(ctx, {
      type: "line",
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            display: true,
            labels: { color: textMuted, font: { family: "Outfit", size: 11, weight: "bold" }, boxWidth: 12 }
          },
          tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.95)',
            titleFont: { family: "Outfit", size: 12, weight: "bold" },
            bodyFont: { family: "Outfit", size: 11.5 },
            padding: 10,
            cornerRadius: 8,
            callbacks: {
              label: (context) => ` ${context.dataset.label}: ₹${context.raw.toLocaleString("en-IN")}`
            }
          }
        },
        scales: {
          x: {
            grid: { color: borderColor },
            ticks: { color: textMuted, font: { family: "Outfit", size: 10.5, weight: "600" } }
          },
          y: {
            grid: { color: borderColor },
            ticks: { color: textMuted, font: { family: "Outfit", size: 10.5, weight: "600" } }
          }
        }
      }
    });
    } catch (trendErr) {
      console.error("Error creating trend chart:", trendErr);
    }
  },

  renderDonutChartOnly() {
    if (!this.currentData) return;

    const { validOrders, directValidOrders, periodExpenses, categories, products, cashTotal, upiTotal, cardTotal, settledPayout, currency } = this.currentData;
    const textMuted = '#64748b';
    const borderColor = 'rgba(202, 213, 226, 0.6)';
    const esc = window.escapeHtml || ((s) => String(s || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));

    let labels = [];
    let data = [];
    let backgroundColors = [];
    let centerTitle = "SALES";

    if (this.activeDonutMode === "expenses") {
      centerTitle = "EXPENSES";
      const expCatMap = {};
      periodExpenses.forEach(e => {
        const cat = e.category || "Other expenses";
        expCatMap[cat] = (expCatMap[cat] || 0) + (Number(e.amount) || 0);
      });

      labels = Object.keys(expCatMap);
      data = labels.map(k => Math.round(expCatMap[k]));
      backgroundColors = ["#ef4444", "#f59e0b", "#8b5cf6", "#06b6d4", "#64748b", "#10b981"];

      if (labels.length === 0) {
        labels = ["No Operating Expenses"];
        data = [1];
        backgroundColors = [borderColor];
      }
    } else if (this.activeDonutMode === "payments") {
      centerTitle = "COLLECTIONS";
      labels = ["Cash in Till", "UPI QR Online"];
      data = [Math.round(cashTotal), Math.round(upiTotal)];
      backgroundColors = ["#10b981", "#8b5cf6"];
      if (cardTotal > 0) {
        labels.push("Card Swiped");
        data.push(Math.round(cardTotal));
        backgroundColors.push("#3b82f6");
      }
      if (settledPayout > 0) {
        labels.push("Swiggy/Zomato Payout");
        data.push(Math.round(settledPayout));
        backgroundColors.push("#ea580c");
      }
    } else {
      centerTitle = "MENU SALES";
      const catSalesMap = {};
      categories.forEach(c => { catSalesMap[c.name] = 0; });

      (directValidOrders || validOrders).forEach(o => {
        if (Array.isArray(o.items)) {
          o.items.forEach(it => {
            const prod = products.find(p => p.id === it.productId || p.name === it.name);
            if (prod) {
              const cat = categories.find(c => c.id === prod.category);
              if (cat) {
                catSalesMap[cat.name] = (catSalesMap[cat.name] || 0) + (Number(it.lineTotal) || 0);
              }
            }
          });
        }
      });

      labels = Object.keys(catSalesMap).filter(k => catSalesMap[k] > 0);
      data = labels.map(k => Math.round(catSalesMap[k]));
      backgroundColors = ["#2563eb", "#10b981", "#6366f1", "#0284c7", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6", "#64748b"];

      if (labels.length === 0) {
        labels = ["No Sales"];
        data = [1];
        backgroundColors = [borderColor];
      }
    }

    const isPlaceholder = (labels.length === 1 && (labels[0] === "No Sales" || labels[0] === "No Operating Expenses"));
    const totalSum = isPlaceholder ? 0 : data.reduce((s, v) => s + (Number(v) || 0), 0);

    const centerLblEl = document.getElementById("rep-donut-center-lbl");
    const centerValEl = document.getElementById("rep-donut-center-val");
    const breakdownEl = document.getElementById("rep-donut-breakdown");
    if (centerLblEl) centerLblEl.textContent = centerTitle;
    if (centerValEl) centerValEl.textContent = `${currency}${totalSum.toLocaleString("en-IN")}`;
    if (breakdownEl) {
      if (isPlaceholder || totalSum === 0) {
        breakdownEl.innerHTML = `<span style="font-size: 11px; color: var(--text-muted); font-weight: 600;">No entries recorded in selected period.</span>`;
      } else {
        const items = labels.map((lbl, idx) => ({
          lbl,
          val: data[idx] || 0,
          color: backgroundColors[idx % backgroundColors.length],
          pct: Math.round(((data[idx] || 0) / totalSum) * 100)
        })).sort((a, b) => b.val - a.val).slice(0, 4);
        breakdownEl.innerHTML = items.map(it => `
          <div class="rep-v2-donut-pill">
            <span style="display: inline-flex; align-items: center; gap: 5px; font-weight: 700; color: var(--text-dark);">
              <span style="width: 8px; height: 8px; border-radius: 50%; background: ${it.color};"></span>
              ${esc(it.lbl)}
            </span>
            <strong style="color: #1e293b;">${currency}${it.val.toLocaleString("en-IN")} (${it.pct}%)</strong>
          </div>
        `).join("");
      }
    }

    const canvas = document.getElementById("repDonutCanvas");
    if (!canvas || typeof Chart === "undefined") return;

    try {
      const ctx = canvas.getContext("2d");
      if (this.donutBreakdownChart) {
        this.donutBreakdownChart.destroy();
      }

    this.donutBreakdownChart = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: backgroundColors,
          borderWidth: 2,
          borderColor: "#ffffff",
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: "right",
            labels: { color: textMuted, font: { family: "Outfit", size: 11, weight: "bold" }, padding: 8, boxWidth: 10 }
          },
          tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.95)',
            titleFont: { family: "Outfit", size: 12, weight: "bold" },
            bodyFont: { family: "Outfit", size: 11.5 },
            padding: 9,
            cornerRadius: 8,
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ₹${Number(ctx.raw).toLocaleString("en-IN")}`
            }
          }
        },
        cutout: "68%"
      }
    });
    } catch (donutErr) {
      console.error("Error creating donut chart:", donutErr);
    }
  },

  renderHourlyRushChartOnly() {
    const canvas = document.getElementById("repHourlyRushCanvas");
    if (!canvas || !this.currentData || typeof Chart === "undefined") return;

    const ctx = canvas.getContext("2d");
    if (this.hourlyRushChart) {
      this.hourlyRushChart.destroy();
    }

    const { validOrders, directValidOrders } = this.currentData;
    const directRushOrders = directValidOrders || validOrders;
    const textMuted = '#64748b';
    const borderColor = 'rgba(202, 213, 226, 0.6)';

    const opHours = [14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
    const rushLabels = ["2 PM", "3 PM", "4 PM", "5 PM", "6 PM", "7 PM", "8 PM", "9 PM", "10 PM", "11 PM"];
    const rushSales = opHours.map(() => 0);
    const rushBills = opHours.map(() => 0);

    const barColors = opHours.map(h => {
      if (h >= 14 && h < 17) return "#f59e0b"; // Afternoon
      if (h >= 17 && h < 19) return "#ff7343"; // Evening
      if (h >= 19 && h < 22) return "#7c3aed"; // Dinner Rush
      return "#4f46e5"; // Late Night
    });

    directRushOrders.forEach(o => {
      const d = new Date(o.createdAt);
      if (isNaN(d.getTime())) return;
      const h = d.getHours();
      const amt = Number(o.total) || 0;
      const idx = opHours.indexOf(h);
      if (idx !== -1) {
        rushSales[idx] += amt;
        rushBills[idx]++;
      }
    });

    let peakIdx = 0;
    let maxRush = 0;
    rushSales.forEach((s, idx) => {
      if (s > maxRush) {
        maxRush = s;
        peakIdx = idx;
      }
    });

    const chip = document.getElementById("rep-peak-hour-chip");
    if (chip) {
      chip.textContent = maxRush > 0 ? `Peak Rush: ${rushLabels[peakIdx]}` : "No Rush Logged";
    }

    this.hourlyRushChart = new Chart(ctx, {
      type: "bar",
      data: {
        labels: rushLabels,
        datasets: [{
          label: "Sales (₹)",
          data: rushSales.map(Math.round),
          backgroundColor: barColors,
          borderRadius: 6,
          borderSkipped: false
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.95)',
            titleFont: { family: "Outfit", size: 12, weight: "bold" },
            bodyFont: { family: "Outfit", size: 11.5 },
            padding: 9,
            cornerRadius: 8,
            callbacks: {
              label: (ctx) => [
                ` Revenue: ₹${Number(ctx.raw).toLocaleString("en-IN")}`,
                ` Bills: ${rushBills[ctx.dataIndex]} orders`
              ]
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textMuted, font: { family: "Outfit", size: 10.5, weight: "600" } }
          },
          y: {
            grid: { color: borderColor },
            ticks: { color: textMuted, font: { family: "Outfit", size: 10.5, weight: "600" } }
          }
        }
      }
    });
  },

  renderDayOfWeekPerformance(orders, currencySymbol) {
    const container = document.getElementById("rep-day-of-week-container");
    if (!container) return;

    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const dayStats = dayNames.map((name, idx) => ({ name, dayIdx: idx, sales: 0, orders: 0 }));

    orders.forEach(o => {
      if (!o.createdAt) return;
      const d = new Date(o.createdAt);
      if (isNaN(d.getTime())) return;
      const dayIdx = d.getDay();
      dayStats[dayIdx].sales += (Number(o.total) || 0);
      dayStats[dayIdx].orders++;
    });

    let bestDayIdx = 0;
    let maxDaySales = 0;
    dayStats.forEach(ds => {
      if (ds.sales > maxDaySales) {
        maxDaySales = ds.sales;
        bestDayIdx = ds.dayIdx;
      }
    });

    const badge = document.getElementById("rep-best-day-badge");
    if (badge && maxDaySales > 0) {
      badge.textContent = `👑 Best: ${dayNames[bestDayIdx]} (${currencySymbol}${Math.round(maxDaySales).toLocaleString("en-IN")})`;
    }

    container.innerHTML = dayStats.map(ds => {
      const isTop = ds.dayIdx === bestDayIdx && maxDaySales > 0;
      const avgBill = ds.orders > 0 ? Math.round(ds.sales / ds.orders) : 0;
      const pctOfBest = maxDaySales > 0 ? Math.round((ds.sales / maxDaySales) * 100) : 0;
      return `
        <div style="background: ${isTop ? '#fffbeb' : '#f8fafc'}; border: ${isTop ? '1.5px solid #fde68a' : '1px solid var(--border-color)'}; border-radius: 12px; padding: 10px 9px; text-align: center; display: flex; flex-direction: column; justify-content: space-between; gap: 5px;">
          <div style="font-size: 11.5px; font-weight: 800; color: ${isTop ? '#b45309' : 'var(--text-dark)'};">
            ${ds.name} ${isTop ? '👑' : ''}
          </div>
          <div style="font-size: 13.5px; font-weight: 900; color: ${isTop ? '#b45309' : '#2563eb'};">
            ${currencySymbol}${Math.round(ds.sales).toLocaleString("en-IN")}
          </div>
          <div style="width: 100%; height: 4px; background: #e2e8f0; border-radius: 999px; overflow: hidden;">
            <div style="width: ${pctOfBest}%; height: 100%; background: ${isTop ? '#f59e0b' : '#2563eb'}; border-radius: 999px;"></div>
          </div>
          <div style="font-size: 10px; color: var(--text-muted); font-weight: 600;">
            ${ds.orders} bills • Avg ${currencySymbol}${avgBill}
          </div>
        </div>
      `;
    }).join("");
  },

  renderOrderChannels(orders, grossSales, currencySymbol) {
    const container = document.getElementById("rep-order-types-container");
    if (!container) return;

    let dineCount = 0, dineSales = 0;
    let takeCount = 0, takeSales = 0;

    orders.forEach(o => {
      const type = (o.type || "Dine-in").toLowerCase();
      const amt = Number(o.total) || 0;
      if (type.includes("takeaway") || type.includes("parcel")) {
        takeCount++;
        takeSales += amt;
      } else {
        dineCount++;
        dineSales += amt;
      }
    });

    const badge = document.getElementById("rep-orders-channel-badge");
    if (badge) badge.textContent = `${orders.length} Bills Total`;

    const dinePct = grossSales > 0 ? Math.round((dineSales / grossSales) * 100) : 0;
    const takePct = grossSales > 0 ? Math.round((takeSales / grossSales) * 100) : 0;

    container.innerHTML = `
      <div>
        <div style="display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 700; margin-bottom: 3px;">
          <span style="color: var(--text-dark);"><i class="fa-solid fa-chair" style="color: #2563eb;"></i> Dine-in (${dineCount} bills)</span>
          <span style="color: #2563eb;">${currencySymbol}${Math.round(dineSales).toLocaleString("en-IN")} (${dinePct}%)</span>
        </div>
        <div style="height: 6px; background: #eff6ff; border-radius: 4px; overflow: hidden;">
          <div style="width: ${dinePct}%; height: 100%; background: #2563eb; border-radius: 4px;"></div>
        </div>
      </div>

      <div>
        <div style="display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 700; margin-bottom: 3px;">
          <span style="color: var(--text-dark);"><i class="fa-solid fa-bag-shopping" style="color: #f59e0b;"></i> Takeaway & Parcel (${takeCount} bills)</span>
          <span style="color: #d97706;">${currencySymbol}${Math.round(takeSales).toLocaleString("en-IN")} (${takePct}%)</span>
        </div>
        <div style="height: 6px; background: #fffbeb; border-radius: 4px; overflow: hidden;">
          <div style="width: ${takePct}%; height: 100%; background: #f59e0b; border-radius: 4px;"></div>
        </div>
      </div>
    `;
  },

  renderCashReconciliation(cashTotal, upiTotal, cardTotal, grossRevenue, currencySymbol) {
    const container = document.getElementById("rep-cash-reconcile-container");
    const badge = document.getElementById("rep-payment-summary-badge");
    if (badge) badge.textContent = `${currencySymbol}${Math.round(grossRevenue).toLocaleString("en-IN")} Total`;
    if (!container) return;

    const cashPct = grossRevenue > 0 ? Math.round((cashTotal / grossRevenue) * 100) : 0;
    const upiPct = grossRevenue > 0 ? Math.round((upiTotal / grossRevenue) * 100) : 0;
    const cardPct = grossRevenue > 0 ? Math.round((cardTotal / grossRevenue) * 100) : 0;

    container.innerHTML = `
      <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
          <span style="font-size: 12px; font-weight: 700; color: #059669; display: flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-money-bill-wave"></i> Cash in Till:
          </span>
          <span style="font-size: 13.5px; font-weight: 900; color: #059669;">${currencySymbol}${Math.round(cashTotal).toLocaleString("en-IN")}</span>
        </div>
        <div style="height: 5px; background: #e2e8f0; border-radius: 3px; overflow: hidden;">
          <div style="width: ${cashPct}%; height: 100%; background: #10b981; border-radius: 3px;"></div>
        </div>
        <div style="font-size: 10.5px; color: var(--text-muted); text-align: right; margin-top: 2px;">${cashPct}% of collections</div>
      </div>

      <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
          <span style="font-size: 12px; font-weight: 700; color: #2563eb; display: flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-qrcode"></i> UPI Online:
          </span>
          <span style="font-size: 13.5px; font-weight: 900; color: #2563eb;">${currencySymbol}${Math.round(upiTotal).toLocaleString("en-IN")}</span>
        </div>
        <div style="height: 5px; background: #e2e8f0; border-radius: 3px; overflow: hidden;">
          <div style="width: ${upiPct}%; height: 100%; background: #2563eb; border-radius: 3px;"></div>
        </div>
        <div style="font-size: 10.5px; color: var(--text-muted); text-align: right; margin-top: 2px;">${upiPct}% of collections</div>
      </div>

      ${cardTotal > 0 ? `
        <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: 12px; font-weight: 700; color: #7c3aed; display: flex; align-items: center; gap: 6px;">
              <i class="fa-solid fa-credit-card"></i> Card Swiped:
            </span>
            <span style="font-size: 13.5px; font-weight: 900; color: #7c3aed;">${currencySymbol}${Math.round(cardTotal).toLocaleString("en-IN")}</span>
          </div>
          <div style="height: 5px; background: #e2e8f0; border-radius: 3px; overflow: hidden;">
            <div style="width: ${cardPct}%; height: 100%; background: #7c3aed; border-radius: 3px;"></div>
          </div>
          <div style="font-size: 10.5px; color: var(--text-muted); text-align: right; margin-top: 2px;">${cardPct}% of collections</div>
        </div>
      ` : ''}
    `;
  },

  renderDiscountsImpact(orders, grossSales, currencySymbol) {
    const container = document.getElementById("rep-discounts-container");
    if (!container) return;

    const flatDiscounts = orders.reduce((sum, o) => sum + (Number(o.discount) || 0), 0);
    const totalDiscounts = flatDiscounts;
    const rate = grossSales > 0 ? ((totalDiscounts / (grossSales + totalDiscounts)) * 100).toFixed(1) : 0;

    const reasonMap = {};
    orders.forEach(o => {
      const amt = Number(o.discount) || 0;
      if (amt <= 0) return;
      const reason = (o.discountReason || "Unspecified").trim();
      if (!reasonMap[reason]) reasonMap[reason] = { amt: 0, count: 0 };
      reasonMap[reason].amt += amt;
      reasonMap[reason].count += 1;
    });
    const reasonRows = Object.entries(reasonMap)
      .sort((a, b) => b[1].amt - a[1].amt)
      .map(([r, d]) => `
        <div style="display: flex; justify-content: space-between; font-size: 11px; color: #475569; padding: 3px 6px; border-radius: 6px; background: #f8fafc;">
          <span>🏷️ ${r} <strong style="color:#94a3b8;">(${d.count})</strong></span>
          <strong style="color:#0f172a;">${currencySymbol}${Math.round(d.amt).toLocaleString("en-IN")}</strong>
        </div>
      `).join("");

    const badge = document.getElementById("rep-discount-rate-badge");
    if (badge) badge.textContent = `${rate}% Discount Rate`;

    container.innerHTML = `
      <div style="display: flex; justify-content: space-between; padding: 6px 10px; border-radius: 8px; background: #f8fafc; font-size: 11.5px;">
        <span style="font-weight: 700; color: var(--text-dark);">Customer Bill Discounts:</span>
        <span style="font-weight: 800; color: #2563eb;">${currencySymbol}${Math.round(flatDiscounts).toLocaleString("en-IN")}</span>
      </div>
      <div style="display: flex; justify-content: space-between; padding: 6px 10px; border-radius: 8px; background: #fff1f2; border: 1px solid #fecdd3; font-size: 12px; font-weight: 800;">
        <span style="color: #9f1239;">Total Customer Savings:</span>
        <span style="color: #be123c;">${currencySymbol}${Math.round(totalDiscounts).toLocaleString("en-IN")}</span>
      </div>
      ${reasonRows ? `<div style="display: flex; flex-direction: column; gap: 4px; margin-top: 4px;">${reasonRows}</div>` : ""}
    `;
  },

  renderCustomerLoyalty(orders, currencySymbol) {
    const tbody = document.getElementById("rep-loyalty-tbody");
    if (!tbody) return;

    const customerMap = {};
    orders.forEach(o => {
      const rawName = (o.customerName || "").trim();
      const rawPhone = (o.customerPhone || "").trim();
      const lowerName = rawName.toLowerCase();
      if (!rawName || lowerName === "walk-in" || lowerName === "walk in" || lowerName === "walk-in guest" || lowerName === "guest") {
        if (!rawPhone) return;
      }

      const key = rawPhone || rawName.toLowerCase();
      if (!customerMap[key]) {
        customerMap[key] = {
          name: rawName || "Regular Guest",
          phone: rawPhone || "--",
          ordersCount: 0,
          totalSpent: 0
        };
      }
      customerMap[key].ordersCount++;
      customerMap[key].totalSpent += (Number(o.total) || 0);
    });

    const customerList = Object.values(customerMap).sort((a, b) => b.totalSpent - a.totalSpent);
    const totalCustomers = customerList.length;
    const repeatCustomers = customerList.filter(c => c.ordersCount >= 2).length;
    const repeatRate = totalCustomers > 0 ? Math.round((repeatCustomers / totalCustomers) * 100) : 0;

    const rateBadge = document.getElementById("rep-repeat-rate-badge");
    if (rateBadge) rateBadge.textContent = `${repeatRate}% Repeat Rate`;

    const subtextEl = document.getElementById("rep-loyalty-subtext");
    if (subtextEl) subtextEl.textContent = `${totalCustomers} unique guests • ${repeatCustomers} repeat visitors in period`;

    if (customerList.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:25px; color:var(--text-muted); font-size:12px; font-weight:600;"><i class="fa-solid fa-address-book" style="margin-right:6px;"></i> Guest details registered in POS terminal will appear here.</td></tr>`;
    } else {
      tbody.innerHTML = customerList.slice(0, 5).map(c => `
        <tr>
          <td style="font-weight: 700; color: var(--text-dark); display: flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-user-check" style="color: #10b981; font-size: 11px;"></i> ${c.name}
          </td>
          <td style="color: var(--text-muted); font-weight: 600; font-size: 12px;">${c.phone}</td>
          <td><span style="font-weight: 800; color: #10b981; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 2px 8px; border-radius: 10px; font-size: 11px;">${c.ordersCount} visits</span></td>
          <td style="text-align: right; font-weight: 800; color: #2563eb;">${currencySymbol}${Math.round(c.totalSpent).toLocaleString("en-IN")}</td>
        </tr>
      `).join("");
    }
  },

  renderLowVelocityMenu(products, categories, validOrders, currencySymbol) {
    const tbody = document.getElementById("rep-slow-items-tbody");
    if (!tbody) return;

    const itemSoldMap = {};
    validOrders.forEach(o => {
      if (Array.isArray(o.items)) {
        o.items.forEach(it => { itemSoldMap[it.name] = true; });
      }
    });

    const activeProducts = products.filter(p => p.status !== "Inactive");
    const unsoldItems = activeProducts.filter(p => !itemSoldMap[p.name]);

    const badge = document.getElementById("rep-slow-items-badge");
    if (badge) badge.textContent = `${unsoldItems.length} Unsold Items`;

    if (unsoldItems.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:25px; color:#059669; font-weight:700;"><i class="fa-solid fa-circle-check"></i> Great job! All active menu items recorded sales!</td></tr>`;
    } else {
      tbody.innerHTML = unsoldItems.slice(0, 6).map(p => {
        const cat = categories.find(c => c.id === p.category);
        const esc = typeof window.escapeHtml === "function" ? window.escapeHtml : (v) => String(v || "");
        return `
          <tr>
            <td style="font-weight: 700; color: var(--text-dark);">${esc(p.name)}</td>
            <td style="color: var(--text-muted); font-size: 11.5px;">${cat ? esc(cat.name) : '--'}</td>
            <td style="font-weight: 700; color: var(--text-dark);">${currencySymbol}${p.price}</td>
            <td style="text-align: right;"><span style="font-size: 10.5px; font-weight: 800; color: #dc2626; background: #fef2f2; border: 1px solid #fecaca; padding: 2px 7px; border-radius: 6px;">0 Sold</span></td>
          </tr>
        `;
      }).join("");
    }
  },

  showPrintSummaryModal() {
    if (!this.currentData) return;

    const {
      validOrders,
      directValidOrders,
      currency,
      grossSales,
      netSales,
      totalDiscounts,
      estimatedCOGS,
      grossProfit,
      grossMarginPct,
      totalOperatingExpenses,
      netProfit,
      netMarginPct,
      aov,
      cashTotal,
      upiTotal,
      cardTotal
    } = this.currentData;

    const settings = (window.db && window.db.get("settings")) || {};
    const restaurantName = settings.restaurantName || "Crust & Chilly";

    const summaryHtml = `
      <div id="reports-pl-printable-area" style="font-family: 'Courier New', monospace; font-size: 12.5px; color: #000; background: #fff; padding: 18px; line-height: 1.45;">
        <div style="text-align: center; margin-bottom: 14px;">
          <h2 style="font-size: 19px; font-weight: 900; margin: 0; text-transform: uppercase;">${restaurantName}</h2>
          <p style="font-size: 12px; font-weight: 700; margin: 2px 0;">EXECUTIVE PROFIT & LOSS (P&L) STATEMENT</p>
          <p style="font-size: 11px; margin: 0;">Period: ${this.startDate} to ${this.endDate}</p>
        </div>

        <div style="border-top: 1.5px dashed #000; border-bottom: 1.5px dashed #000; padding: 8px 0; margin-bottom: 10px;">
          <div style="display: flex; justify-content: space-between;">
            <span>Completed Customer Orders:</span>
            <strong>${(directValidOrders || validOrders).length} orders</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 2px;">
            <span>Gross Sales (100%):</span>
            <strong>${currency}${(grossSales + totalDiscounts).toFixed(2)}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 2px; color: #555;">
            <span>(-) Discounts Given:</span>
            <span>-${currency}${totalDiscounts.toFixed(2)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-weight: 900; border-top: 1px solid #000; margin-top: 4px; padding-top: 4px;">
            <span>NET SALES REVENUE:</span>
            <span>${currency}${netSales.toFixed(2)}</span>
          </div>
        </div>

        <div style="border-bottom: 1.5px dashed #000; padding-bottom: 8px; margin-bottom: 10px;">
          <div style="font-weight: 800; text-decoration: underline; margin-bottom: 4px;">COST OF GOODS & OPERATING EXPENSES:</div>
          <div style="display: flex; justify-content: space-between;">
            <span>(-) Cost of Goods Sold (Menu Ingredients COGS):</span>
            <span>-${currency}${estimatedCOGS.toFixed(2)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-weight: 800; margin-top: 2px;">
            <span>GROSS PROFIT (${grossMarginPct}% Margin):</span>
            <span>${currency}${grossProfit.toFixed(2)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 3px; color: #555;">
            <span>(-) Overhead Operating Expenses:</span>
            <span>-${currency}${totalOperatingExpenses.toFixed(2)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 15px; font-weight: 900; border-top: 1.5px solid #000; margin-top: 6px; padding-top: 6px;">
            <span>NET OPERATING PROFIT:</span>
            <span>${currency}${netProfit.toFixed(2)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 11px; margin-top: 2px;">
            <span>Net Profit Margin %:</span>
            <strong>${netMarginPct}%</strong>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 11px; margin-top: 2px;">
            <span>Average Order Value (AOV):</span>
            <strong>${currency}${Math.round(aov)}</strong>
          </div>
        </div>

        <div style="margin-bottom: 12px; font-size: 12px;">
          <strong style="text-decoration: underline;">PAYMENT COLLECTION BREAKDOWN:</strong>
          <div style="display: flex; justify-content: space-between; margin-top: 4px;">
            <span>Cash in Till:</span>
            <span>${currency}${cashTotal.toFixed(2)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 2px;">
            <span>UPI Online Received:</span>
            <span>${currency}${upiTotal.toFixed(2)}</span>
          </div>
          ${cardTotal > 0 ? `
            <div style="display: flex; justify-content: space-between; margin-top: 2px;">
              <span>Card Swiped:</span>
              <span>${currency}${cardTotal.toFixed(2)}</span>
            </div>
          ` : ''}
        </div>

        <div style="text-align: center; margin-top: 22px; font-size: 11px; border-top: 1px dashed #000; padding-top: 10px;">
          Authorized Manager Signature: _______________________<br><br>
          System Generated: ${new Date().toLocaleString("en-IN")}
        </div>
      </div>
    `;

    window.customModal.show({
      title: "Executive P&L Performance Report",
      bodyHtml: summaryHtml,
      confirmText: "Print P&L Summary",
      cancelText: "Close",
      onConfirm: () => {
        document.body.classList.add("printing-reports-pl");
        window.print();
        setTimeout(() => {
          document.body.classList.remove("printing-reports-pl");
        }, 1000);
        return true;
      }
    });
  },

  exportReportToCSV() {
    if (!this.currentData) return;

    const { validOrders } = this.currentData;
    const startStr = this.startDate;
    const endStr = this.endDate;
    const cogsRate = this.cogsPercent / 100;

    if (validOrders.length === 0) {
      window.showToast("No orders available to export for this period.", "error");
      return;
    }

    const costMap = (window.db && typeof window.db.getProductCostMap === "function") ? window.db.getProductCostMap() : {};

    let csv = "Order ID,Date,Customer,Phone,Order Type,Payment Method,Subtotal,Discount,Net Total,COGS,Gross Profit,Status\r\n";
    validOrders.forEach(o => {
      const net = Number(o.total) || 0;
      let cogs = 0;
      if (o.totalCOGS !== undefined && o.totalCOGS !== null) {
        cogs = Number(o.totalCOGS);
      } else if (Array.isArray(o.items)) {
        o.items.forEach(it => {
          const qty = Number(it.quantity) || 1;
          const cleanKey = String(it.name || "").trim().toLowerCase();
          const costInfo = (it.productId && costMap[it.productId]) || costMap[cleanKey];
          const uCost = (it.costPrice !== undefined && it.costPrice !== null && !isNaN(it.costPrice))
            ? Number(it.costPrice)
            : (costInfo ? costInfo.costPrice : (Number(it.price) || 0) * cogsRate);
          cogs += uCost * qty;
        });
      } else {
        cogs = net * cogsRate;
      }
      const profit = Math.max(0, net - cogs);
      csv += `ORD-${o.orderNumber || o.id},"${o.createdAt}",` +
             `"${(o.customerName || 'Walk-in').replace(/"/g, '""')}",` +
             `"${(o.customerPhone || '').replace(/"/g, '""')}",` +
             `"${o.type || 'Dine-in'}","${o.paymentMethod || 'UPI'}",` +
             `${(Number(o.subtotal) || 0).toFixed(2)},` +
             `${(Number(o.discount) || 0).toFixed(2)},${net.toFixed(2)},${cogs.toFixed(2)},${profit.toFixed(2)},"${o.status}"\r\n`;
    });

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `Crust_Chilly_Sales_Profit_${startStr}_to_${endStr}.csv`);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    window.showToast("Comprehensive P&L CSV file successfully downloaded.", "success");
  },

  // =========================================================================
  // SUB-TAB 5: SWIGGY & ZOMATO WEEKLY SETTLEMENTS & MARGIN TRACKER
  // =========================================================================
  aggregatorFilter: "all", // 'all' | 'Swiggy' | 'Zomato'

  renderAggregatorsTab(mount) {
    if (!mount) return;
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";
    const esc = window.escapeHtml || ((s) => String(s || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));

    const aggData = (window.db && typeof window.db.getAggregatorMarginDashboard === "function")
      ? window.db.getAggregatorMarginDashboard(null, null)
      : { swiggy: {}, zomato: {}, combined: {} };

    const sw = aggData.swiggy || {};
    const zm = aggData.zomato || {};
    const cb = aggData.combined || {};

    const allSettlements = (window.db && window.db.get("aggregatorSettlements")) || [];
    const filteredSettlements = allSettlements.filter(s => {
      if (!s) return false;
      if (this.aggregatorFilter === "Swiggy") return String(s.platform || "").toLowerCase() === "swiggy";
      if (this.aggregatorFilter === "Zomato") return String(s.platform || "").toLowerCase() === "zomato";
      return true;
    });

    const renderPlatCard = (m, brandColor, bgTint, borderTint, iconClass) => {
      const marginPos = (Number(m.netMarginAmount) || 0) >= 0;
      return `
        <div class="agg-margin-card" style="border-color: ${borderTint}; background: #ffffff;">
          <div class="agg-margin-card-head" style="background: ${bgTint}; border-bottom: 1px solid ${borderTint};">
            <div style="display: flex; align-items: center; gap: 10px;">
              <div style="width: 38px; height: 38px; border-radius: 11px; background: ${brandColor}; color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 17px; box-shadow: 0 3px 10px ${borderTint};">
                <i class="fa-solid ${iconClass}"></i>
              </div>
              <div>
                <div style="font-size: 15px; font-weight: 900; color: #0f172a;">${m.platform || "Platform"} Margin</div>
                <div style="font-size: 11px; font-weight: 700; color: #64748b;">
                  ${m.ordersCount || 0} Total Orders · <span style="color: ${brandColor};">${m.allUnsettledCount || 0} Unsettled (${currency}${Math.round(m.allUnsettledCOGS || 0).toLocaleString("en-IN")} Cost)</span>
                </div>
              </div>
            </div>
            <button type="button" class="btn-agg-quick-settle" data-platform="${m.platform}" style="background: ${brandColor}; color: #ffffff; border: none; border-radius: 9px; padding: 7px 12px; font-size: 11.5px; font-weight: 800; cursor: pointer;">
              + Add Payout
            </button>
          </div>

          <div class="agg-margin-metrics-grid">
            <div class="agg-metric-cell">
              <span class="agg-metric-lbl">Menu Order Value</span>
              <strong class="agg-metric-val">${currency}${Math.round(m.menuValue || 0).toLocaleString("en-IN")}</strong>
            </div>
            <div class="agg-metric-cell">
              <span class="agg-metric-lbl">Kitchen Food Cost (COGS)</span>
              <strong class="agg-metric-val" style="color: #b45309;">${currency}${Math.round(m.foodCostCOGS || 0).toLocaleString("en-IN")}</strong>
            </div>
            <div class="agg-metric-cell">
              <span class="agg-metric-lbl">Bank Payout Received</span>
              <strong class="agg-metric-val" style="color: #2563eb;">${currency}${Math.round(m.payoutReceived || 0).toLocaleString("en-IN")}</strong>
            </div>
            <div class="agg-metric-cell">
              <span class="agg-metric-lbl">Platform Comm. / Ads</span>
              <strong class="agg-metric-val" style="color: #dc2626;">-${currency}${Math.round(m.commissionAmount || 0).toLocaleString("en-IN")} <span style="font-size: 10.5px;">(${m.commissionPct || 0}%)</span></strong>
            </div>
          </div>

          <div class="agg-margin-net-bar ${marginPos ? 'pos' : 'neg'}">
            <div>
              <div style="font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; color: ${marginPos ? '#047857' : '#be123c'};">
                Actual ${m.platform} Net Margin (After COGS)
              </div>
              <div style="font-size: 11px; font-weight: 600; color: #475569;">
                ${m.settlementsCount || 0} weekly payout${(m.settlementsCount || 0) === 1 ? "" : "s"} logged · Settled Menu ${currency}${Math.round(m.settledMenuValue || 0).toLocaleString("en-IN")}
              </div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 20px; font-weight: 900; color: ${marginPos ? '#059669' : '#dc2626'};">
                ${marginPos ? '+' : '-'}${currency}${Math.abs(Math.round(m.netMarginAmount || 0)).toLocaleString("en-IN")}
              </div>
              <div style="font-size: 11px; font-weight: 800; color: ${marginPos ? '#047857' : '#be123c'};">
                ${m.netMarginOnPayoutPct || 0}% on Payout · ${m.netMarginOnMenuPct || 0}% on Menu
              </div>
            </div>
          </div>
        </div>
      `;
    };

    mount.innerHTML = `
      <div class="view-animate" style="display: flex; flex-direction: column; gap: 16px;">
        <!-- Pending Unsettled & Action Banner -->
        <div class="glass-card" style="padding: 14px 18px; border-radius: 16px; background: linear-gradient(135deg, #fff7ed 0%, #fff1f2 100%); border: 1.5px solid #fed7aa; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <div style="width: 42px; height: 42px; border-radius: 12px; background: #ffffff; color: #ea580c; border: 1px solid #fed7aa; display: flex; align-items: center; justify-content: center; font-size: 18px;">
              <i class="fa-solid fa-sack-dollar"></i>
            </div>
            <div>
              <div style="font-size: 14px; font-weight: 900; color: #0f172a;">Swiggy &amp; Zomato True Margin Console</div>
              <div style="font-size: 12px; font-weight: 600; color: #475569;">
                Orders entered via Swiggy/Zomato go to <strong>KDS</strong> &amp; add <strong>Food Cost (COGS)</strong> only — <strong>${cb.allUnsettledCount || 0} pending orders</strong> (${currency}${Math.round(cb.allUnsettledCOGS || 0).toLocaleString("en-IN")} Cost awaiting weekly payout).
              </div>
            </div>
          </div>
          <button type="button" id="btn-rep-log-weekly-payout" class="btn btn-primary" style="background: linear-gradient(135deg, #ea580c 0%, #e11d48 100%); border: none; border-radius: 11px; padding: 9px 16px; font-size: 12.5px; font-weight: 800; color: #fff; cursor: pointer; display: inline-flex; align-items: center; gap: 7px;">
            <i class="fa-solid fa-plus"></i> Log Weekly Payout
          </button>
        </div>

        <!-- Side-by-Side Swiggy Margin vs Zomato Margin Cards -->
        <div class="agg-cards-two-col">
          ${renderPlatCard(sw, "#ea580c", "#fff7ed", "#fed7aa", "fa-motorcycle")}
          ${renderPlatCard(zm, "#e11d48", "#fff1f2", "#fecdd3", "fa-utensils")}
        </div>

        <!-- Weekly Settlements Ledger -->
        <div class="glass-card" style="padding: 18px 20px; border-radius: 16px; background: #ffffff; border: 1px solid #f0f3f9; display: flex; flex-direction: column; gap: 12px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
            <div>
              <h3 style="font-size: 15px; font-weight: 900; color: #0f172a; margin: 0 0 2px 0;">
                <i class="fa-solid fa-calendar-week" style="color: #ea580c;"></i> Weekly Payout Settlement History
              </h3>
              <p style="font-size: 11.5px; color: #64748b; margin: 0; font-weight: 600;">
                Each weekly settlement records bank payout received against your exact Kitchen Cost (COGS) for that week.
              </p>
            </div>
            <div style="display: flex; gap: 6px; align-items: center;">
              <button type="button" class="counter-quick-chip agg-hist-filter ${this.aggregatorFilter === 'all' ? 'active' : ''}" data-agg-filter="all">All (${allSettlements.length})</button>
              <button type="button" class="counter-quick-chip agg-hist-filter ${this.aggregatorFilter === 'Swiggy' ? 'active' : ''}" data-agg-filter="Swiggy">Swiggy</button>
              <button type="button" class="counter-quick-chip agg-hist-filter ${this.aggregatorFilter === 'Zomato' ? 'active' : ''}" data-agg-filter="Zomato">Zomato</button>
            </div>
          </div>

          <div class="table-container" style="border-radius: 10px; border: 1px solid #e2e8f0; overflow-x: auto;">
            <table class="premium-table">
              <thead>
                <tr>
                  <th>Settled Date</th>
                  <th>Platform</th>
                  <th>Order Period</th>
                  <th style="text-align: center;">Orders</th>
                  <th style="text-align: right;">Menu Value</th>
                  <th style="text-align: right;">Food Cost (COGS)</th>
                  <th style="text-align: right;">Bank Payout</th>
                  <th style="text-align: right;">Comm. / Deduct</th>
                  <th style="text-align: right;">Net Margin</th>
                  <th>Note</th>
                  <th style="text-align: center;">Action</th>
                </tr>
              </thead>
              <tbody>
                ${filteredSettlements.length === 0 ? `
                  <tr>
                    <td colspan="11" style="text-align: center; padding: 34px; color: #64748b; font-weight: 600;">
                      No weekly Swiggy/Zomato payouts logged yet. Click <strong>+ Log Weekly Payout</strong> when payment hits your bank!
                    </td>
                  </tr>
                ` : filteredSettlements.map(s => {
                  const isZom = String(s.platform || "").toLowerCase() === "zomato";
                  const nMargin = Math.round(Number(s.netMarginAmount) || 0);
                  const mPos = nMargin >= 0;
                  return `
                    <tr>
                      <td style="font-weight: 700; color: #0f172a;">${esc(s.settledDate || s.toDate || "--")}</td>
                      <td>
                        <span style="padding: 2px 8px; border-radius: 8px; font-size: 11px; font-weight: 800; background: ${isZom ? '#fff1f2' : '#fff7ed'}; color: ${isZom ? '#e11d48' : '#ea580c'}; border: 1px solid ${isZom ? '#fecdd3' : '#fed7aa'};">
                          ${esc(s.platform || "Swiggy")}
                        </span>
                      </td>
                      <td style="font-size: 11.5px; color: #475569; font-weight: 600;">${esc(s.fromDate || "--")} → ${esc(s.toDate || "--")}</td>
                      <td style="text-align: center; font-weight: 800;">${Number(s.ordersCount) || 0}</td>
                      <td style="text-align: right; font-weight: 700;">${currency}${Math.round(Number(s.menuValue) || 0).toLocaleString("en-IN")}</td>
                      <td style="text-align: right; font-weight: 700; color: #b45309;">-${currency}${Math.round(Number(s.foodCostCOGS) || 0).toLocaleString("en-IN")}</td>
                      <td style="text-align: right; font-weight: 900; color: #2563eb;">${currency}${Math.round(Number(s.payoutAmount) || 0).toLocaleString("en-IN")}</td>
                      <td style="text-align: right; font-weight: 700; color: #dc2626;">-${currency}${Math.round(Number(s.commissionOrDeduction) || 0).toLocaleString("en-IN")} (${s.commissionPct || 0}%)</td>
                      <td style="text-align: right;">
                        <span style="padding: 3px 8px; border-radius: 8px; font-weight: 900; font-size: 12px; background: ${mPos ? '#ecfdf5' : '#fef2f2'}; color: ${mPos ? '#059669' : '#dc2626'};">
                          ${mPos ? '+' : '-'}${currency}${Math.abs(nMargin).toLocaleString("en-IN")} (${s.netMarginOnPayoutPct !== undefined ? s.netMarginOnPayoutPct : (s.netMarginPct || 0)}%)
                        </span>
                      </td>
                      <td style="font-size: 11.5px; color: #64748b;">${esc(s.notes || "—")}</td>
                      <td style="text-align: center;">
                        <button type="button" class="btn-del-agg-settlement" data-settle-id="${esc(s.id)}" title="Delete settlement entry" style="border: 1px solid #fecdd3; background: #fff1f2; color: #e11d48; border-radius: 7px; padding: 4px 8px; cursor: pointer; font-size: 11px;">
                          <i class="fa-solid fa-trash"></i>
                        </button>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    const logBtn = mount.querySelector("#btn-rep-log-weekly-payout");
    if (logBtn) logBtn.onclick = () => this.openAggregatorPayoutModal(() => this.processDataAndRender());

    mount.querySelectorAll(".btn-agg-quick-settle").forEach(b => {
      b.onclick = () => this.openAggregatorPayoutModal(() => this.processDataAndRender(), b.getAttribute("data-platform"));
    });

    mount.querySelectorAll(".agg-hist-filter").forEach(b => {
      b.onclick = () => {
        this.aggregatorFilter = b.getAttribute("data-agg-filter") || "all";
        this.renderAggregatorsTab(mount);
      };
    });

    mount.querySelectorAll(".btn-del-agg-settlement").forEach(b => {
      b.onclick = () => {
        const sid = b.getAttribute("data-settle-id");
        if (!sid || !window.db) return;
        window.customModal.confirm({
          title: "Delete Weekly Payout Entry?",
          message: "Remove this weekly settlement log? Its payout amount will be removed from P&L and those orders return to Unsettled.",
          confirmText: "Yes, Delete",
          onConfirm: () => {
            window.db.deleteAggregatorSettlement(sid);
            window.showToast("Weekly payout entry removed.", "info");
            this.processDataAndRender();
            if (window.views.dashboard && document.getElementById("dash-sales-val")) window.views.dashboard.calculateAndRenderMetrics();
            return true;
          }
        });
      };
    });
  },

  openAggregatorPayoutModal(onSavedCallback = null, defaultPlatform = "Swiggy") {
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";
    const today = this.getReferenceNow();
    const todayStr = this.getLocalDateStr(today);
    const platInit = defaultPlatform === "Zomato" ? "Zomato" : "Swiggy";
    const defRange = (window.db && typeof window.db.getAggregatorDefaultDateRange === "function")
      ? window.db.getAggregatorDefaultDateRange(platInit, today, 0)
      : (() => {
        const w = new Date(today.getTime());
        w.setDate(today.getDate() - 6);
        return { fromDate: this.getLocalDateStr(w), toDate: todayStr };
      })();
    const fromDefault = defRange.fromDate;
    const toDefault = defRange.toDate;
    this._aggModalManualDates = false;

    const bodyHtml = `
      <div style="display: flex; flex-direction: column; gap: 12px; font-size: 13px;">
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;" id="agg-modal-plat-group">
          <label style="border: 1.5px solid ${platInit === 'Swiggy' ? '#ea580c' : '#e2e8f0'}; background: ${platInit === 'Swiggy' ? '#fff7ed' : '#ffffff'}; border-radius: 10px; padding: 9px 12px; cursor: pointer; display: flex; align-items: center; gap: 8px; font-weight: 800; color: #ea580c;">
            <input type="radio" name="agg-settle-plat" value="Swiggy" ${platInit === 'Swiggy' ? 'checked' : ''} onchange="views.reports.onAggregatorModalPlatformChange()">
            <i class="fa-solid fa-motorcycle"></i> Swiggy Payout
          </label>
          <label style="border: 1.5px solid ${platInit === 'Zomato' ? '#e11d48' : '#e2e8f0'}; background: ${platInit === 'Zomato' ? '#fff1f2' : '#ffffff'}; border-radius: 10px; padding: 9px 12px; cursor: pointer; display: flex; align-items: center; gap: 8px; font-weight: 800; color: #e11d48;">
            <input type="radio" name="agg-settle-plat" value="Zomato" ${platInit === 'Zomato' ? 'checked' : ''} onchange="views.reports.onAggregatorModalPlatformChange()">
            <i class="fa-solid fa-utensils"></i> Zomato Payout
          </label>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px;">
          <div>
            <label class="form-label" style="font-size: 11px;">Week From</label>
            <input type="date" id="agg-settle-from" class="form-input" value="${fromDefault}" onchange="views.reports._aggModalManualDates = true; views.reports.refreshAggregatorModalPreview()">
          </div>
          <div>
            <label class="form-label" style="font-size: 11px;">Week To</label>
            <input type="date" id="agg-settle-to" class="form-input" value="${toDefault}" onchange="views.reports._aggModalManualDates = true; views.reports.refreshAggregatorModalPreview()">
          </div>
          <div>
            <label class="form-label" style="font-size: 11px;">Bank Payout Date</label>
            <input type="date" id="agg-settle-date" class="form-input" value="${todayStr}">
          </div>
        </div>
        <div id="agg-modal-cycle-bar" style="display: ${platInit === 'Zomato' ? 'flex' : 'none'}; justify-content: space-between; align-items: center; font-size: 11px; background: #fff1f2; border: 1px solid #fecdd3; border-radius: 8px; padding: 5px 10px; color: #be123c; font-weight: 700;">
          <span><i class="fa-solid fa-calendar-week"></i> Zomato Weekly Cycle: Monday → Sunday</span>
          <span style="display:flex; gap:6px;">
            <button type="button" onclick="views.reports.setAggregatorModalCycle(0)" style="font-size:10px; font-weight:800; padding:2px 7px; border-radius:99px; border:1px solid #fda4af; background:#ffffff; color:#be123c; cursor:pointer;">This Mon–Sun</button>
            <button type="button" onclick="views.reports.setAggregatorModalCycle(-1)" style="font-size:10px; font-weight:800; padding:2px 7px; border-radius:99px; border:1px solid #fda4af; background:#ffffff; color:#be123c; cursor:pointer;">Last Mon–Sun</button>
          </span>
        </div>

        <div id="agg-modal-orders-preview" style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 11px; padding: 10px 12px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; text-align: center;">
          <div>
            <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Orders</div>
            <strong id="agg-prev-count" style="font-size: 15px; color: #0f172a;">0</strong>
          </div>
          <div>
            <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Menu Value</div>
            <strong id="agg-prev-menu" style="font-size: 15px; color: #2563eb;">${currency}0</strong>
          </div>
          <div>
            <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Food Cost (COGS)</div>
            <strong id="agg-prev-cogs" style="font-size: 15px; color: #b45309;">${currency}0</strong>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
          <div>
            <label class="form-label" style="font-size: 11.5px; font-weight: 800;">Actual Bank Payout Received (${currency})</label>
            <input type="number" id="agg-settle-amount" class="form-input" min="0" step="1" placeholder="e.g. 4250" oninput="views.reports.refreshAggregatorModalPreview()">
          </div>
          <div>
            <label class="form-label" style="font-size: 11.5px;">Reference / Week Note</label>
            <input type="text" id="agg-settle-notes" class="form-input" placeholder="e.g. Week 1 UTR / Settlement">
          </div>
        </div>

        <div id="agg-modal-margin-preview" style="background: #ecfdf5; border: 1.5px solid #a7f3d0; border-radius: 12px; padding: 11px 14px; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <div style="font-size: 11px; font-weight: 800; color: #047857; text-transform: uppercase;">Estimated Net Margin</div>
            <div id="agg-prev-comm" style="font-size: 11.5px; font-weight: 600; color: #475569;">Enter bank payout above to calculate margin</div>
          </div>
          <strong id="agg-prev-margin" style="font-size: 18px; font-weight: 900; color: #059669;">${currency}0</strong>
        </div>
      </div>
    `;

    window.customModal.show({
      title: "Log Weekly Swiggy / Zomato Payout",
      bodyHtml,
      confirmText: "Save Weekly Payout",
      cancelText: "Cancel",
      onConfirm: () => {
        const platRadio = document.querySelector('input[name="agg-settle-plat"]:checked');
        const platform = platRadio ? platRadio.value : "Swiggy";
        const fromDate = (document.getElementById("agg-settle-from") || {}).value || fromDefault;
        const toDate = (document.getElementById("agg-settle-to") || {}).value || todayStr;
        const settledDate = (document.getElementById("agg-settle-date") || {}).value || todayStr;
        const payoutAmount = Number((document.getElementById("agg-settle-amount") || {}).value) || 0;
        const notes = (document.getElementById("agg-settle-notes") || {}).value || "";

        if (payoutAmount <= 0) {
          window.showToast("Please enter the payout amount received (> ₹0).", "warning");
          return false;
        }
        const res = window.db.saveAggregatorSettlement({
          platform,
          fromDate,
          toDate,
          settledDate,
          payoutAmount,
          notes
        });
        if (res && res.success && res.settlement) {
          const s = res.settlement;
          const sign = s.netMarginAmount >= 0 ? "+" : "-";
          window.showToast(`${s.platform} weekly payout saved! Net Margin: ${sign}${currency}${Math.abs(Math.round(s.netMarginAmount)).toLocaleString("en-IN")} (${s.netMarginPct}%)`, "success");
          if (typeof onSavedCallback === "function") onSavedCallback();
          if (window.views.dashboard && document.getElementById("dash-sales-val")) window.views.dashboard.calculateAndRenderMetrics();
          if (window.businessIntel && typeof window.businessIntel.refreshAll === "function") window.businessIntel.refreshAll();
        }
        return true;
      }
    });

    setTimeout(() => this.refreshAggregatorModalPreview(), 30);
  },

  onAggregatorModalPlatformChange() {
    this._aggModalManualDates = false;
    this.setAggregatorModalCycle(0);
  },

  setAggregatorModalCycle(weekOffset = 0) {
    const platRadio = document.querySelector('input[name="agg-settle-plat"]:checked');
    const platform = platRadio ? platRadio.value : "Swiggy";
    const today = this.getReferenceNow();
    if (window.db && typeof window.db.getAggregatorDefaultDateRange === "function") {
      const r = window.db.getAggregatorDefaultDateRange(platform, today, weekOffset);
      const fromEl = document.getElementById("agg-settle-from");
      const toEl = document.getElementById("agg-settle-to");
      if (fromEl) fromEl.value = r.fromDate;
      if (toEl) toEl.value = r.toDate;
    }
    const barEl = document.getElementById("agg-modal-cycle-bar");
    if (barEl) barEl.style.display = platform === "Zomato" ? "flex" : "none";
    this.refreshAggregatorModalPreview();
  },

  refreshAggregatorModalPreview() {
    if (!window.db || typeof window.db.previewAggregatorSettlement !== "function") return;
    const settings = window.db.get("settings") || {};
    const currency = settings.currencySymbol || "₹";
    const platRadio = document.querySelector('input[name="agg-settle-plat"]:checked');
    const platform = platRadio ? platRadio.value : "Swiggy";
    const fromDate = (document.getElementById("agg-settle-from") || {}).value || "";
    const toDate = (document.getElementById("agg-settle-to") || {}).value || "";
    const payoutInput = document.getElementById("agg-settle-amount");
    const payoutVal = Number(payoutInput ? payoutInput.value : 0) || 0;

    const prev = window.db.previewAggregatorSettlement(platform, fromDate, toDate);
    const countEl = document.getElementById("agg-prev-count");
    const menuEl = document.getElementById("agg-prev-menu");
    const cogsEl = document.getElementById("agg-prev-cogs");
    const commEl = document.getElementById("agg-prev-comm");
    const marginEl = document.getElementById("agg-prev-margin");
    const marginBox = document.getElementById("agg-modal-margin-preview");

    if (countEl) countEl.textContent = `${prev.ordersCount}${prev.alreadySettledCount > 0 ? ` (${prev.alreadySettledCount} settled)` : ""}`;
    if (menuEl) menuEl.textContent = `${currency}${Math.round(prev.menuValue).toLocaleString("en-IN")}`;
    if (cogsEl) cogsEl.textContent = `${currency}${Math.round(prev.foodCostCOGS).toLocaleString("en-IN")}`;

    if (payoutVal > 0) {
      const comm = Math.max(0, prev.menuValue - payoutVal);
      const commPct = prev.menuValue > 0 ? Math.round((comm / prev.menuValue) * 1000) / 10 : 0;
      const netMargin = payoutVal - prev.foodCostCOGS;
      const netPct = Math.round((netMargin / payoutVal) * 1000) / 10;
      const isPos = netMargin >= 0;

      if (commEl) commEl.textContent = `${platform} Comm/Deduct: ${currency}${Math.round(comm).toLocaleString("en-IN")} (${commPct}%)`;
      if (marginEl) {
        marginEl.textContent = `${isPos ? "+" : "-"}${currency}${Math.abs(Math.round(netMargin)).toLocaleString("en-IN")} (${netPct}%)`;
        marginEl.style.color = isPos ? "#059669" : "#dc2626";
      }
      if (marginBox) {
        marginBox.style.background = isPos ? "#ecfdf5" : "#fef2f2";
        marginBox.style.borderColor = isPos ? "#a7f3d0" : "#fecaca";
      }
    } else {
      if (commEl) commEl.textContent = `Enter ${platform} bank payout above to calculate deduction & net margin`;
      if (marginEl) {
        marginEl.textContent = `${currency}0`;
        marginEl.style.color = "#059669";
      }
    }
  },

  openFixedOverheadModal() {
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";
    const fixed = settings.fixedMonthlyOverheads || { rent: 0, salaries: 0, utilities: 0, other: 0 };

    const bodyHtml = `
      <div style="display: flex; flex-direction: column; gap: 12px;">
        <p style="font-size: 12px; color: var(--text-muted); margin: 0;">
          Enter your shop's fixed monthly expenses. POS automatically prorates them (÷ 30 days) into your <strong>Daily Breakeven Target</strong> and <strong>Net Profit</strong>.
        </p>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
          <div>
            <label class="form-label" style="font-size: 11.5px;">Shop Rent (${currency}/mo)</label>
            <input type="number" id="fx-rent" class="form-input" min="0" value="${Number(fixed.rent) || 0}" oninput="views.reports.updateFixedPreview()">
          </div>
          <div>
            <label class="form-label" style="font-size: 11.5px;">Staff Salaries (${currency}/mo)</label>
            <input type="number" id="fx-salaries" class="form-input" min="0" value="${Number(fixed.salaries) || 0}" oninput="views.reports.updateFixedPreview()">
          </div>
          <div>
            <label class="form-label" style="font-size: 11.5px;">Electricity, Gas & Wi-Fi (${currency}/mo)</label>
            <input type="number" id="fx-utilities" class="form-input" min="0" value="${Number(fixed.utilities) || 0}" oninput="views.reports.updateFixedPreview()">
          </div>
          <div>
            <label class="form-label" style="font-size: 11.5px;">Other Fixed Costs (${currency}/mo)</label>
            <input type="number" id="fx-other" class="form-input" min="0" value="${Number(fixed.other) || 0}" oninput="views.reports.updateFixedPreview()">
          </div>
        </div>
        <div id="fx-preview-box" style="background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 10px; padding: 10px 14px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
          <div style="font-size: 12px; font-weight: 700; color: #0369a1;">Monthly Fixed: <strong id="fx-total-lbl">${currency}0</strong></div>
          <div style="font-size: 12px; font-weight: 800; color: #0284c7;">Daily Fixed Burn: <strong id="fx-daily-lbl">${currency}0/day</strong></div>
          <div style="font-size: 12px; font-weight: 700; color: #475569;">Hourly Burn (12h): <strong id="fx-hourly-lbl">${currency}0/hr</strong></div>
          <div style="font-size: 12px; font-weight: 800; color: #059669;">Est. Breakeven Sales: <strong id="fx-breakeven-lbl">${currency}0/day</strong></div>
        </div>
      </div>
    `;

    window.customModal.show({
      title: "Fixed Monthly Overheads & Breakeven",
      bodyHtml,
      confirmText: "Save & Recalculate",
      cancelText: "Cancel",
      onConfirm: () => {
        const readFx = (id) => {
          const el = document.getElementById(id);
          return Math.max(0, Number(el ? el.value : 0) || 0);
        };
        const rent = readFx("fx-rent");
        const salaries = readFx("fx-salaries");
        const utilities = readFx("fx-utilities");
        const other = readFx("fx-other");

        const latest = (window.db && window.db.get("settings")) || {};
        latest.fixedMonthlyOverheads = { rent, salaries, utilities, other };
        if (window.db) window.db.set("settings", latest);
        if (window.showToast) window.showToast("Fixed monthly overheads saved & breakeven updated!", "success");
        if (document.getElementById("rep-breakeven-pill")) {
          this.processDataAndRender();
        }
        if (document.getElementById("dash-breakeven-card") && window.views.dashboard && typeof window.views.dashboard.calculateAndRenderMetrics === "function") {
          window.views.dashboard.calculateAndRenderMetrics();
        }
        if (window.businessIntel && typeof window.businessIntel.refreshAll === "function") {
          window.businessIntel.refreshAll();
        }
        return true;
      }
    });

    setTimeout(() => this.updateFixedPreview(), 30);
  },

  updateFixedPreview() {
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";
    const valOf = (id) => {
      const el = document.getElementById(id);
      return Number(el ? el.value : 0) || 0;
    };
    const total = valOf("fx-rent") + valOf("fx-salaries") + valOf("fx-utilities") + valOf("fx-other");
    const daily = total / 30;
    const hourly = Math.round(daily / 12);
    const marginRate = (this.currentData && this.currentData.grossMarginPct)
      ? Math.max(0.1, this.currentData.grossMarginPct / 100)
      : 0.65;
    const estBreakeven = Math.round(daily / marginRate);

    const totalEl = document.getElementById("fx-total-lbl");
    const dailyEl = document.getElementById("fx-daily-lbl");
    const hourlyEl = document.getElementById("fx-hourly-lbl");
    const beEl = document.getElementById("fx-breakeven-lbl");
    if (totalEl) totalEl.textContent = `${currency}${total.toLocaleString("en-IN")}`;
    if (dailyEl) dailyEl.textContent = `${currency}${Math.round(daily).toLocaleString("en-IN")}/day`;
    if (hourlyEl) hourlyEl.textContent = `${currency}${hourly.toLocaleString("en-IN")}/hr`;
    if (beEl) beEl.textContent = `${currency}${estBreakeven.toLocaleString("en-IN")}/day`;
  }
};
