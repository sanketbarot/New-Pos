// Crust & Chilly POS - Executive Command Center & Business Intelligence
// Ultra-Modern, Clean & Advanced Real-Time Restaurant Management Dashboard
// Features: Dynamic Timeframe Filtering, Revenue Pacing & Projections, Live Shift Detection,
// Tabbed Deep Dive (Analytics, Shift Rush & Kitchen Ops, Cash Drawer & Financial Audit, Menu & Stock Watch),
// Real-Time Denomination Tally, Instant Z-Report, Live Filterable Bills Stream, and CSV Export.

window.views = window.views || {};
window.views.dashboard = {
  salesChart: null,
  paymentChart: null,
  categoryChart: null,

  // Dashboard View State
  selectedTimeframe: "today", // 'today' | 'yesterday' | 'week' | 'month' | 'custom'
  customStartDate: null,
  customEndDate: null,
  activeTab: "overview", // 'overview' | 'operations' | 'financials' | 'menu_stock'
  activeChartMode: "trend", // 'trend' | 'hourlyRush' | 'hourlyOrders' | 'monthly'
  bestSellerSort: "qty", // 'qty' | 'rev'
  breakevenViewMode: "overview", // 'overview' | 'waterfall' | 'simulator'
  beSimExtraBills: 5,
  beSimTargetProfit: 2000,
  coachCategoryFilter: "all", // 'all' | 'profit' | 'menu' | 'prep'
  heatmapScope: "period", // 'period' | 'week7'
  heatmapMetric: "rev", // 'rev' | 'count'
  heatmapSelectedHour: null,
  showChartProfitOverlay: true,
  collectionsDoughnutMode: "payments", // 'payments' | 'channels'
  bestSellerSearch: "",
  bestSellerShowAll: false,
  recentBillsSearchQuery: "",
  recentBillsFilter: "all", // 'all' | 'active' | 'completed' | 'upi' | 'cash'
  recentBillsSort: "latest", // 'latest' | 'highest'
  recentBillsShowAll: false,
  dashAggPlatform: "Swiggy", // 'Swiggy' | 'Zomato'
  dashAggFromDate: null,
  dashAggToDate: null,
  dashAggWeekOffset: 0,

  // Auto-Refresh Timers
  autoRefreshEnabled: true,
  autoRefreshTimer: null,
  autoRefreshCountdown: 30,
  countdownInterval: null,
  clockInterval: null,

  // Denomination state
  denominations: {
    500: 0,
    200: 0,
    100: 0,
    50: 0,
    20: 0,
    10: 0
  },

  getReferenceNow() {
    if (window.testClock && typeof window.testClock.getNow === "function") {
      const now = window.testClock.getNow();
      if (now instanceof Date && !isNaN(now.getTime())) return now;
    }
    return new Date();
  },

  getLocalDateStr(d = this.getReferenceNow()) {
    const dateObj = d instanceof Date ? d : new Date(d);
    if (isNaN(dateObj.getTime())) return "";
    const offset = dateObj.getTimezoneOffset() * 60000;
    return new Date(dateObj.getTime() - offset).toISOString().substring(0, 10);
  },

  getOrderLocalDateStr(orderOrDate) {
    if (!orderOrDate) return "";
    const raw = typeof orderOrDate === "object" ? (orderOrDate.createdAt || orderOrDate.date || "") : orderOrDate;
    if (!raw) return "";
    return this.getLocalDateStr(raw);
  },

  formatTime(isoOrDateStr) {
    if (!isoOrDateStr) return "--:--";
    const d = new Date(isoOrDateStr);
    return isNaN(d.getTime()) ? "--:--" : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  },

  buildSparklineSvg(values, strokeColor, fillColor) {
    const pts = (values && values.length > 1) ? values : [0, 0];
    const max = Math.max(1, ...pts);
    const min = Math.min(0, ...pts);
    const range = Math.max(1, max - min);
    const w = 120, h = 22, pad = 2;
    const coords = pts.map((v, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = h - pad - (((v - min) / range) * (h - pad * 2));
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const areaPoints = `0,${h} ${coords.join(" ")} ${w},${h}`;
    return `
      <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%; height:22px; display:block;">
        <polygon points="${areaPoints}" fill="${fillColor}" />
        <polyline points="${coords.join(" ")}" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    `;
  },

  renderKpiSparklines(orders, expenses, dailyFixedCost = 0) {
    const days = [];
    const now = this.getReferenceNow();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      days.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
    }

    const salesSeries = [];
    const profitSeries = [];
    const billsSeries = [];

    const isAggOrder = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());

    days.forEach(dStr => {
      const dayOrds = (orders || []).filter(o => o && o.status !== "Cancelled" && this.getOrderLocalDateStr(o) === dStr);
      const directDayOrds = dayOrds.filter(o => !isAggOrder(o));
      const sales = directDayOrds.reduce((s, o) => s + (Number(o.total) || 0), 0);
      const settledPayout = (window.db && typeof window.db.getAggregatorSettlementsSummary === "function")
        ? (Number(window.db.getAggregatorSettlementsSummary(dStr, dStr).totalPayout) || 0)
        : 0;
      const fin = (window.db && window.db.calculateOrdersFinancials) ? window.db.calculateOrdersFinancials(dayOrds) : null;
      const cogs = fin ? fin.totalCOGS : (sales * 0.32);
      const dayExp = (expenses || []).filter(e => this.getOrderLocalDateStr(e) === dStr).reduce((s, e) => s + (Number(e.amount) || 0), 0);
      salesSeries.push(sales);
      profitSeries.push(Math.max(0, (sales + settledPayout) - cogs - dayExp - dailyFixedCost));
      billsSeries.push(directDayOrds.length);
    });

    const sEl = document.getElementById("dash-sales-sparkline");
    const pEl = document.getElementById("dash-profit-sparkline");
    const oEl = document.getElementById("dash-orders-sparkline");
    if (sEl) sEl.innerHTML = this.buildSparklineSvg(salesSeries, "#ff7a45", "rgba(255,122,69,0.14)");
    if (pEl) pEl.innerHTML = this.buildSparklineSvg(profitSeries, "#10b981", "rgba(16,185,129,0.14)");
    if (oEl) oEl.innerHTML = this.buildSparklineSvg(billsSeries, "#f59e0b", "rgba(245,158,11,0.14)");
  },

  setCoachFilter(cat) {
    this.coachCategoryFilter = cat || "all";
    document.querySelectorAll("[data-coach-cat]").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-coach-cat") === this.coachCategoryFilter);
    });
    if (this._lastCoachContext) {
      const { allOrders, validPeriodOrders, products, beMetrics, currencySymbol } = this._lastCoachContext;
      this.renderBusinessCoachOnly(allOrders, validPeriodOrders, products, beMetrics, currencySymbol);
    }
  },

  setHeatmapOption(key, val) {
    if (key === "scope") this.heatmapScope = val || "period";
    if (key === "metric") this.heatmapMetric = val || "rev";
    document.querySelectorAll("[data-heat-scope]").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-heat-scope") === this.heatmapScope);
    });
    document.querySelectorAll("[data-heat-metric]").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-heat-metric") === this.heatmapMetric);
    });
    if (this._lastCoachContext) {
      const { allOrders, validPeriodOrders, currencySymbol } = this._lastCoachContext;
      this.renderHeatmapOnly(allOrders, validPeriodOrders, currencySymbol);
    }
  },

  selectHeatmapHour(hour) {
    this.heatmapSelectedHour = (this.heatmapSelectedHour === hour) ? null : hour;
    if (this._lastCoachContext) {
      const { allOrders, validPeriodOrders, currencySymbol } = this._lastCoachContext;
      this.renderHeatmapOnly(allOrders, validPeriodOrders, currencySymbol);
    }
  },

  adjustDailyGoal(delta) {
    if (!window.db) return;
    const settings = window.db.get("settings") || {};
    const cur = Number(settings.dailySalesTarget) || 15000;
    const next = Math.max(500, cur + Number(delta || 0));
    settings.dailySalesTarget = next;
    window.db.set("settings", settings);
    this.calculateAndRenderMetrics();
    if (typeof window.showToast === "function") {
      window.showToast(`Daily Revenue Goal updated to ${settings.currencySymbol || "₹"}${next.toLocaleString("en-IN")}`, "success");
    }
  },

  coachAllocMode: "priority",

  setCoachAllocMode(mode) {
    this.coachAllocMode = mode === "prorata" ? "prorata" : "priority";
    if (this._lastCoachContext) {
      const { allOrders, validPeriodOrders, products, beMetrics, currencySymbol } = this._lastCoachContext;
      this.renderBusinessCoachOnly(allOrders, validPeriodOrders, products, beMetrics, currencySymbol);
    }
  },

  renderBusinessCoachOnly(allOrders, validPeriodOrders, products, beMetrics, currencySymbol = "₹") {
    const coachEl = document.getElementById("dash-coach-list");
    const statusPill = document.getElementById("dash-recovery-status-pill");
    if (!coachEl || !window.db) return;

    const settings = window.db.get("settings") || {};
    const cfg = settings.fixedMonthlyOverheads || {};
    const rent = Number(cfg.rent) || 0;
    const salaries = Number(cfg.salaries) || 0;
    const utilities = Number(cfg.utilities) || 0;
    const other = Number(cfg.other) || 0;
    const monthlyFixedTotal = rent + salaries + utilities + other;

    const refNow = this.getReferenceNow();
    const todayStr = this.getLocalDateStr(refNow);
    const monthStartStr = `${refNow.getFullYear()}-${String(refNow.getMonth() + 1).padStart(2, "0")}-01`;
    const monthName = refNow.toLocaleDateString("en-IN", { month: "short", year: "numeric" });

    const monthOrders = (allOrders || []).filter(o => {
      if (!o || o.status === "Cancelled") return false;
      const dStr = this.getOrderLocalDateStr(o);
      return dStr && dStr >= monthStartStr && dStr <= todayStr;
    });
    const expenses = window.db.get("expenses") || [];
    const monthExpenses = expenses.filter(e => {
      if (!e) return false;
      const dStr = this.getOrderLocalDateStr(e);
      return dStr && dStr >= monthStartStr && dStr <= todayStr;
    });

    const fin = window.db.calculateOrdersFinancials(monthOrders);
    const mtdSettle = (typeof window.db.getAggregatorSettlementsSummary === "function")
      ? window.db.getAggregatorSettlementsSummary(monthStartStr, todayStr)
      : { totalPayout: 0 };
    const mtdGrossProfit = Math.round((fin.netSales + (Number(mtdSettle.totalPayout) || 0)) - fin.totalCOGS);
    const mtdLoggedExp = Math.round(monthExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0));
    const mtdNetBeforeFixed = mtdGrossProfit - mtdLoggedExp;

    const recoveredAmt = Math.max(0, mtdNetBeforeFixed);
    const recoveryPct = monthlyFixedTotal > 0 ? Math.min(100, Math.round((recoveredAmt / monthlyFixedTotal) * 100)) : 100;
    const remainingToRecover = Math.max(0, monthlyFixedTotal - mtdNetBeforeFixed);
    const pureProfitEarned = Math.max(0, mtdNetBeforeFixed - monthlyFixedTotal);
    const isRecovered = monthlyFixedTotal > 0 && mtdNetBeforeFixed >= monthlyFixedTotal;

    const daysInMonth = new Date(refNow.getFullYear(), refNow.getMonth() + 1, 0).getDate();
    const dayOfMonth = Math.max(1, refNow.getDate());
    const daysLeftInMonth = Math.max(0, daysInMonth - dayOfMonth);
    const monthElapsedPct = Math.min(100, Math.round((dayOfMonth / daysInMonth) * 100));
    const avgDailyNet = mtdNetBeforeFixed > 0 ? (mtdNetBeforeFixed / dayOfMonth) : 0;
    const estDaysLeft = (remainingToRecover > 0 && avgDailyNet > 0) ? Math.ceil(remainingToRecover / avgDailyNet) : null;
    const neededPerDay = remainingToRecover > 0 ? Math.round(remainingToRecover / Math.max(1, daysLeftInMonth)) : 0;
    const projMonthEndNet = Math.round(avgDailyNet * daysInMonth) - monthlyFixedTotal;
    const paceDeltaPct = recoveryPct - monthElapsedPct;

    if (statusPill) {
      if (monthlyFixedTotal <= 0) {
        statusPill.textContent = "Not Configured";
        statusPill.className = "dash-tag tag-neutral";
      } else if (isRecovered) {
        statusPill.textContent = "100% • Pure Profit";
        statusPill.className = "dash-tag tag-green";
      } else {
        statusPill.textContent = `${recoveryPct}% Recovered`;
        statusPill.className = recoveryPct >= monthElapsedPct ? "dash-tag tag-blue" : "dash-tag tag-orange";
      }
    }

    if (monthlyFixedTotal <= 0) {
      coachEl.innerHTML = `
        <div style="padding: 18px; text-align: center; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 12px;">
          <div style="font-weight: 800; font-size: 13px; color: #0f172a; margin-bottom: 4px;">Set Monthly Rent, Salaries &amp; Utilities</div>
          <div style="font-size: 11.5px; color: #64748b; margin-bottom: 10px;">Track how much of your monthly fixed overhead is recovered by ${monthName} profit.</div>
          <button type="button" onclick="views.reports && views.reports.openFixedOverheadModal()" class="btn btn-primary" style="height: 32px; font-size: 11.5px; border-radius: 999px;">
            <i class="fa-solid fa-sliders"></i> Configure Monthly Costs
          </button>
        </div>
      `;
      return;
    }

    const allocMode = this.coachAllocMode || "priority";
    let pool = recoveredAmt;
    const rawBuckets = [
      { label: "Shop Rent", icon: "fa-store", total: rent, color: "#4f46e5", bg: "#eef2ff" },
      { label: "Staff Salaries", icon: "fa-users", total: salaries, color: "#2563eb", bg: "#eff6ff" },
      { label: "Utilities / Gas", icon: "fa-bolt", total: utilities, color: "#d97706", bg: "#fffbeb" },
      { label: "Other Fixed", icon: "fa-receipt", total: other, color: "#0891b2", bg: "#ecfeff" }
    ].filter(b => b.total > 0);

    const buckets = rawBuckets.map(b => {
      let covered = 0;
      if (allocMode === "prorata") {
        covered = monthlyFixedTotal > 0 ? Math.min(b.total, Math.round(recoveredAmt * (b.total / monthlyFixedTotal))) : 0;
      } else {
        covered = Math.min(b.total, pool);
        pool = Math.max(0, pool - covered);
      }
      const pct = Math.round((covered / b.total) * 100);
      const rem = Math.max(0, b.total - covered);
      const perDay = Math.round(b.total / daysInMonth);
      const daysCovered = perDay > 0 ? (covered / perDay).toFixed(1) : "0.0";
      return { ...b, covered, pct, rem, perDay, daysCovered };
    });

    const paceMultStr = (estDaysLeft && daysLeftInMonth > 0 && estDaysLeft > daysLeftInMonth && avgDailyNet > 0)
      ? `${(neededPerDay / avgDailyNet).toFixed(1)}x pace needed`
      : (estDaysLeft ? `~${estDaysLeft}d to recover` : `Day ${dayOfMonth}/${daysInMonth}`);

    const barColor = isRecovered
      ? "linear-gradient(90deg, #10b981, #059669)"
      : recoveryPct >= monthElapsedPct
        ? "linear-gradient(90deg, #3b82f6, #2563eb)"
        : "linear-gradient(90deg, #f97316, #ea580c)";

    const pacePillHtml = isRecovered
      ? `<span style="font-size:10px; font-weight:800; padding:2px 8px; border-radius:999px; background:#dcfce7; color:#15803d;">✓ 100% Covered</span>`
      : paceDeltaPct >= 0
        ? `<span style="font-size:10px; font-weight:800; padding:2px 8px; border-radius:999px; background:#dbeafe; color:#1d4ed8;">▲ +${paceDeltaPct}% Ahead of Calendar</span>`
        : `<span style="font-size:10px; font-weight:800; padding:2px 8px; border-radius:999px; background:#ffedd5; color:#c2410c;">▼ ${Math.abs(paceDeltaPct)}% Behind Calendar</span>`;

    coachEl.innerHTML = `
      <div style="background: ${isRecovered ? "linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)" : "linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)"}; border: 1px solid ${isRecovered ? "#a7f3d0" : "#dbeafe"}; border-radius: 14px; padding: 13px 15px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap;">
          <div>
            <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
              <span style="font-size: 10.5px; font-weight: 850; color: #475569; text-transform: uppercase; letter-spacing: 0.3px;">${monthName} Recovery</span>
              ${pacePillHtml}
            </div>
            <div style="font-size: 21px; font-weight: 900; color: ${isRecovered ? "#059669" : "#0f172a"}; margin-top: 3px; font-variant-numeric: tabular-nums;">
              ${currencySymbol}${recoveredAmt.toLocaleString("en-IN")}
              <span style="font-size: 12px; font-weight: 700; color: #64748b;">/ ${currencySymbol}${monthlyFixedTotal.toLocaleString("en-IN")}</span>
            </div>
          </div>
          <div style="text-align: right;">
            ${isRecovered ? `
              <span style="display:inline-block; background:#059669; color:#fff; font-size:11px; font-weight:800; padding:4px 10px; border-radius:999px;">
                +${currencySymbol}${pureProfitEarned.toLocaleString("en-IN")} Pure Profit
              </span>
              <div style="font-size: 10.5px; color: #059669; font-weight: 700; margin-top: 3px;">Est. Month-End: +${currencySymbol}${Math.max(0, projMonthEndNet).toLocaleString("en-IN")}</div>
            ` : `
              <div style="font-size: 12.5px; font-weight: 850; color: #dc2626; font-variant-numeric: tabular-nums;">${currencySymbol}${remainingToRecover.toLocaleString("en-IN")} left</div>
              <div style="font-size: 10.5px; color: #475569; font-weight: 700;">Need ${currencySymbol}${neededPerDay.toLocaleString("en-IN")}/day (${daysLeftInMonth}d left)</div>
            `}
          </div>
        </div>

        <!-- Progress bar with Calendar Pace Marker -->
        <div style="position: relative; width: 100%; height: 10px; background: rgba(148, 163, 184, 0.25); border-radius: 999px; overflow: visible; margin-top: 10px;">
          <div style="width: ${recoveryPct}%; height: 100%; background: ${barColor}; border-radius: 999px; transition: width 0.35s ease;"></div>
          <div title="Calendar Progress: Day ${dayOfMonth}/${daysInMonth} (${monthElapsedPct}%)" style="position: absolute; left: ${monthElapsedPct}%; top: -2px; bottom: -2px; width: 2px; background: #0f172a; border-radius: 2px; opacity: 0.65;"></div>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px; font-size: 10.5px; color: #475569; font-weight: 700; margin-top: 8px;">
          <span>Dish Profit: <strong style="color:#059669;">${currencySymbol}${mtdGrossProfit.toLocaleString("en-IN")}</strong></span>
          <span>Shop Exp: <strong style="color:#dc2626;">-${currencySymbol}${mtdLoggedExp.toLocaleString("en-IN")}</strong></span>
          <span>Avg/Day: <strong style="color:#1e3a8a;">${currencySymbol}${Math.round(avgDailyNet).toLocaleString("en-IN")}/d</strong></span>
          <span style="color:${(estDaysLeft && estDaysLeft > daysLeftInMonth) ? '#c2410c' : '#475569'};">${paceMultStr}</span>
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
        <span style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:0.3px;">Cost Bucket Breakdown</span>
        <div style="display:inline-flex; background:#f1f5f9; border-radius:999px; padding:2px; gap:2px;">
          <button type="button" onclick="views.dashboard.setCoachAllocMode('priority')" style="border:none; border-radius:999px; padding:2px 9px; font-size:10px; font-weight:800; cursor:pointer; background:${allocMode === 'priority' ? '#2563eb' : 'transparent'}; color:${allocMode === 'priority' ? '#fff' : '#475569'};">Priority Fill</button>
          <button type="button" onclick="views.dashboard.setCoachAllocMode('prorata')" style="border:none; border-radius:999px; padding:2px 9px; font-size:10px; font-weight:800; cursor:pointer; background:${allocMode === 'prorata' ? '#2563eb' : 'transparent'}; color:${allocMode === 'prorata' ? '#fff' : '#475569'};">Pro-Rata Split</button>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px;">
        ${buckets.map(b => `
          <div style="padding: 9px 11px; border-radius: 11px; border: 1px solid ${b.pct >= 100 ? '#a7f3d0' : '#e2e8f0'}; background: ${b.pct >= 100 ? '#f0fdf4' : '#ffffff'}; display: flex; flex-direction: column; gap: 5px;">
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; font-weight:800; color:#334155;">
              <span style="display:inline-flex; align-items:center; gap:5px;">
                <span style="width:20px; height:20px; border-radius:6px; background:${b.bg}; color:${b.color}; display:inline-flex; align-items:center; justify-content:center; font-size:10px;"><i class="fa-solid ${b.icon}"></i></span>
                ${b.label}
              </span>
              <span style="color:${b.pct >= 100 ? "#059669" : b.color}; font-weight:850;">${b.pct >= 100 ? "✓ Paid" : `${b.pct}%`}</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:baseline; font-size: 12px; font-weight: 850; color: #0f172a; font-variant-numeric: tabular-nums;">
              <span>${currencySymbol}${Math.round(b.covered).toLocaleString("en-IN")} <span style="color:#94a3b8; font-weight:600; font-size:10.5px;">/ ${currencySymbol}${b.total.toLocaleString("en-IN")}</span></span>
              <span style="font-size:10px; font-weight:700; color:${b.rem === 0 ? '#059669' : '#64748b'};">${b.rem === 0 ? 'Done' : `${currencySymbol}${Math.round(b.rem).toLocaleString("en-IN")} left`}</span>
            </div>
            <div style="height: 4px; background: #f1f5f9; border-radius: 999px; overflow: hidden;">
              <div style="height: 100%; width: ${b.pct}%; background: ${b.pct >= 100 ? '#10b981' : b.color}; border-radius: 999px; transition: width 0.3s ease;"></div>
            </div>
            <div style="display:flex; justify-content:space-between; font-size:9.5px; font-weight:700; color:#64748b;">
              <span>${currencySymbol}${b.perDay.toLocaleString("en-IN")}/day</span>
              <span>${b.daysCovered}d covered</span>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  },

  renderHeatmapOnly(allOrders, validPeriodOrders, currencySymbol = "₹") {
    const heatEl = document.getElementById("dash-hourly-heatmap");
    const peakPillEl = document.getElementById("dash-heatmap-peak-pill");
    const inspectorEl = document.getElementById("dash-heatmap-inspector");
    if (!heatEl) return;

    // 12-slot balanced 6x2 grid: Pre-1PM (-1) + 1PM..11PM (13..23)
    const opHours = [-1, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
    const bucket = new Map(opHours.map(h => [h, { rev: 0, count: 0, items: new Map() }]));

    const isAggHeat = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());

    let sourceOrders = (validPeriodOrders || []).filter(o => o && !isAggHeat(o));
    if (this.heatmapScope === "week7") {
      const refNow = this.getReferenceNow();
      const start7 = new Date(refNow);
      start7.setDate(refNow.getDate() - 6);
      const start7Str = this.getLocalDateStr(start7);
      const end7Str = this.getLocalDateStr(refNow);
      sourceOrders = (allOrders || []).filter(o => {
        if (!o || o.status === "Cancelled" || isAggHeat(o)) return false;
        const dStr = this.getOrderLocalDateStr(o);
        return dStr && dStr >= start7Str && dStr <= end7Str;
      });
    }

    let totalRevScope = 0;
    sourceOrders.forEach(o => {
      const dt = new Date(o.createdAt || o.date);
      if (isNaN(dt.getTime())) return;
      const rawH = dt.getHours();
      const slotH = rawH < 13 ? -1 : rawH;
      const total = Number(o.total) || 0;
      totalRevScope += total;
      if (bucket.has(slotH)) {
        const cur = bucket.get(slotH);
        cur.rev += total;
        cur.count += 1;
        if (Array.isArray(o.items)) {
          o.items.forEach(it => {
            const nm = String((it && it.name) || "").trim();
            if (nm) cur.items.set(nm, (cur.items.get(nm) || 0) + (Number(it.quantity) || 1));
          });
        }
      }
    });

    const metric = this.heatmapMetric || "rev";
    let maxMetric = 0, peakH = -99;
    bucket.forEach((v, h) => {
      const mVal = metric === "count" ? v.count : v.rev;
      if (mVal > maxMetric) { maxMetric = mVal; peakH = h; }
    });

    const nowHrRaw = this.getReferenceNow().getHours();
    const curSlotH = nowHrRaw < 13 ? -1 : nowHrRaw;
    const fmtShort = (h) => h === -1 ? "Pre-1P" : `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "A" : "P"}`;
    const fmtFullHr = (h) => h === -1 ? "Before 1 PM" : `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

    if (peakPillEl) {
      if (peakH !== -99 && maxMetric > 0) {
        const peakValText = metric === "count"
          ? `${bucket.get(peakH).count} bills`
          : `${currencySymbol}${Math.round(bucket.get(peakH).rev).toLocaleString("en-IN")}`;
        peakPillEl.textContent = `🔥 Peak: ${fmtShort(peakH)} (${peakValText})`;
        peakPillEl.className = "dash-tag tag-cash";
      } else {
        peakPillEl.textContent = this.heatmapScope === "week7" ? "Peak: No 7D data" : "Peak: No sales yet";
        peakPillEl.className = "dash-tag tag-neutral";
      }
    }

    heatEl.innerHTML = opHours.map(h => {
      const d = bucket.get(h);
      const mVal = metric === "count" ? d.count : d.rev;
      const ratio = maxMetric > 0 ? (mVal / maxMetric) : 0;
      const barPct = mVal > 0 ? Math.max(12, Math.round(ratio * 100)) : 0;
      const aovHr = d.count > 0 ? Math.round(d.rev / d.count) : 0;
      let bg = "#f8fafc", border = "#e2e8f0", textCol = "#64748b", subCol = "#94a3b8", barCol = "#cbd5e1";
      if (ratio >= 0.75) { bg = "linear-gradient(135deg, #ff7a45, #ea580c)"; border = "#ea580c"; textCol = "#ffffff"; subCol = "rgba(255,255,255,0.85)"; barCol = "#fde047"; }
      else if (ratio >= 0.45) { bg = "linear-gradient(135deg, #3b82f6, #2563eb)"; border = "#2563eb"; textCol = "#ffffff"; subCol = "rgba(255,255,255,0.85)"; barCol = "#93c5fd"; }
      else if (ratio > 0) { bg = "#eff6ff"; border = "#93c5fd"; textCol = "#1e40af"; subCol = "#3b82f6"; barCol = "#3b82f6"; }
      const isSelected = this.heatmapSelectedHour === h;
      const isNow = curSlotH === h;

      return `
        <div class="dash-heat-tile ${isSelected ? "selected" : ""}" onclick="views.dashboard.selectHeatmapHour(${h})" title="${fmtFullHr(h)}: ${currencySymbol}${Math.round(d.rev).toLocaleString("en-IN")} (${d.count} bills · Avg ${currencySymbol}${aovHr})" style="background:${bg}; border:1px solid ${border}; color:${textCol}; padding: 7px 6px 5px; border-radius: 10px; display: flex; flex-direction: column; justify-content: space-between; gap: 3px; font-variant-numeric: tabular-nums; position: relative;">
          <div style="display:flex; justify-content:space-between; align-items:center; width:100%; font-size:9.5px; font-weight:800;">
            <span>${fmtShort(h)}</span>
            ${isNow ? `<span title="Current Hour" style="width:6px; height:6px; border-radius:50%; background:${ratio >= 0.45 ? '#fde047' : '#10b981'}; display:inline-block;"></span>` : (d.count > 0 ? `<span style="font-size:8.5px; color:${subCol};">${d.count}b</span>` : "")}
          </div>
          <div style="font-size:11px; font-weight:900; line-height:1.1;">${mVal > 0 ? (metric === "count" ? `${d.count} bills` : `${currencySymbol}${Math.round(d.rev).toLocaleString("en-IN")}`) : "–"}</div>
          <div style="height:3px; width:100%; background:${ratio >= 0.45 ? 'rgba(255,255,255,0.25)' : '#e2e8f0'}; border-radius:99px; overflow:hidden; margin-top:2px;">
            <div style="height:100%; width:${barPct}%; background:${barCol}; border-radius:99px;"></div>
          </div>
        </div>
      `;
    }).join("");

    if (inspectorEl) {
      const targetH = (this.heatmapSelectedHour !== null && bucket.has(this.heatmapSelectedHour))
        ? this.heatmapSelectedHour
        : (peakH !== -99 && maxMetric > 0 ? peakH : null);
      if (targetH !== null) {
        const d = bucket.get(targetH);
        const aovHr = d.count > 0 ? Math.round(d.rev / d.count) : 0;
        const sharePct = totalRevScope > 0 ? Math.round((d.rev / totalRevScope) * 100) : 0;
        const winLabel = targetH === -1 ? "Before 1:00 PM" : `${fmtFullHr(targetH)} – ${fmtFullHr((targetH + 1) % 24)}`;
        let topDishTxt = "";
        if (d.items && d.items.size > 0) {
          const topEntry = Array.from(d.items.entries()).sort((a, b) => b[1] - a[1])[0];
          if (topEntry) topDishTxt = ` · 🔥 Top: <strong>${window.escapeHtml(topEntry[0])}</strong> (${topEntry[1]}x)`;
        }
        const tagTxt = targetH === peakH && maxMetric > 0
          ? `<span style="background:#fff7ed; color:#ea580c; border:1px solid #fed7aa; padding:2px 8px; border-radius:99px; font-size:10px; font-weight:800;">Peak Rush (${sharePct}% share)</span>`
          : (d.count === 0
            ? `<span style="background:#f1f5f9; color:#64748b; padding:2px 8px; border-radius:99px; font-size:10px; font-weight:700;">Quiet Window — Combo Offer Idea</span>`
            : `<span style="background:#eff6ff; color:#2563eb; padding:2px 8px; border-radius:99px; font-size:10px; font-weight:800;">${sharePct}% of Sales</span>`);
        inspectorEl.innerHTML = `
          <span><strong style="color:#0f172a;">⏰ ${winLabel}</strong> · ${d.count} Bills · <strong style="color:#2563eb;">${currencySymbol}${Math.round(d.rev).toLocaleString("en-IN")}</strong> (Avg ${currencySymbol}${aovHr})${topDishTxt}</span>
          ${tagTxt}
        `;
      } else {
        inspectorEl.innerHTML = `<span>No orders in selected view yet — switch to <strong>7D Pattern</strong> above to see your busy hours.</span>`;
      }
    }
  },

  renderBusinessCoachAndHeatmap(allOrders, validPeriodOrders, products, beMetrics, currencySymbol = "₹") {
    this._lastCoachContext = { allOrders, validPeriodOrders, products, beMetrics, currencySymbol };
    this.renderBusinessCoachOnly(allOrders, validPeriodOrders, products, beMetrics, currencySymbol);
    this.renderHeatmapOnly(allOrders, validPeriodOrders, currencySymbol);

    // 3. Live Category Revenue & Margin Mix
    const catStripEl = document.getElementById("dash-category-profit-strip");
    if (catStripEl) {
      const categories = (window.db && window.db.get("categories")) || [];
      const catNameMap = new Map(categories.map(c => [c.id, c.name]));
      const prodById = new Map((products || []).map(p => [p.id, p]));
      const prodByName = new Map((products || []).map(p => [(p.name || "").trim().toLowerCase(), p]));
      const catAgg = new Map();

      const isAggCat = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
        ? window.db.isAggregatorOrder(o)
        : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());

      (validPeriodOrders || []).forEach(o => {
        if (!o || isAggCat(o)) return;
        (o.items || []).forEach(it => {
          const qty = Number(it.quantity) || 1;
          const rev = Number(it.lineTotal) || ((Number(it.price) || 0) * qty);
          const clean = (it.name || "").replace(/\s*\(\+.*\)$/, "").trim().toLowerCase();
          const prod = prodById.get(it.productId) || prodByName.get(clean);
          const cost = (Number(it.costPrice) || (prod && Number(prod.costPrice)) || ((Number(it.price) || 0) * 0.32)) * qty;
          const cid = (prod && prod.category) || it.category || "other";
          const cname = catNameMap.get(cid) || "Other";
          const cur = catAgg.get(cname) || { rev: 0, cost: 0 };
          cur.rev += rev;
          cur.cost += cost;
          catAgg.set(cname, cur);
        });
      });

      const topCats = Array.from(catAgg.entries())
        .sort((a, b) => b[1].rev - a[1].rev)
        .slice(0, 4);

      catStripEl.innerHTML = topCats.length > 0
        ? topCats.map(([name, d]) => {
          const mPct = d.rev > 0 ? Math.round(((d.rev - d.cost) / d.rev) * 100) : 0;
          return `<span style="font-size:10.5px; font-weight:800; padding:3px 9px; border-radius:99px; background:#f8fafc; border:1px solid #e2e8f0; color:#1e293b;">${window.escapeHtml(name)}: <strong style="color:#2563eb;">${currencySymbol}${Math.round(d.rev)}</strong> <span style="color:#059669;">(${mPct}%)</span></span>`;
        }).join("")
        : `<span style="font-size:11px; color:#94a3b8;">No category sales in this period yet.</span>`;
    }
  },

  computeProfitStreakAndBestHour(allOrders, validPeriodOrders, expenses, dailyFixedCost = 0, currencySymbol = "₹") {
    const ordersByDay = new Map();
    (allOrders || []).forEach(o => {
      if (!o || o.status === "Cancelled") return;
      const dStr = this.getOrderLocalDateStr(o);
      if (!dStr) return;
      if (!ordersByDay.has(dStr)) ordersByDay.set(dStr, []);
      ordersByDay.get(dStr).push(o);
    });

    const expByDay = new Map();
    (expenses || []).forEach(e => {
      const dStr = this.getOrderLocalDateStr(e);
      if (!dStr) return;
      expByDay.set(dStr, (expByDay.get(dStr) || 0) + (Number(e.amount) || 0));
    });

    const isAggOrdFn = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());

    const isDayProfitable = (dStr) => {
      const dayOrders = ordersByDay.get(dStr) || [];
      const daySettle = (window.db && typeof window.db.getAggregatorSettlementsSummary === "function")
        ? (Number(window.db.getAggregatorSettlementsSummary(dStr, dStr).totalPayout) || 0)
        : 0;
      if (dayOrders.length === 0 && daySettle <= 0) return false;
      const sales = dayOrders.filter(o => !isAggOrdFn(o)).reduce((s, o) => s + (Number(o.total) || 0), 0);
      const fin = (window.db && window.db.calculateOrdersFinancials) ? window.db.calculateOrdersFinancials(dayOrders) : null;
      const cogs = fin ? fin.totalCOGS : (sales * 0.32);
      const dayExp = expByDay.get(dStr) || 0;
      return ((sales + daySettle) - cogs - dayExp - dailyFixedCost) > 0;
    };

    const formatLocal = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    let streakDays = 0;
    const cursor = this.getReferenceNow();
    const todayProfitable = isDayProfitable(formatLocal(cursor));
    if (!todayProfitable) {
      cursor.setDate(cursor.getDate() - 1);
    }
    for (let i = 0; i < 60; i++) {
      if (isDayProfitable(formatLocal(cursor))) {
        streakDays++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    const isAggBh = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const hourBuckets = new Map();
    (validPeriodOrders || []).forEach(o => {
      if (!o || isAggBh(o)) return;
      const dt = new Date(o.createdAt || o.date);
      if (isNaN(dt.getTime())) return;
      const h = dt.getHours();
      const cur = hourBuckets.get(h) || { rev: 0, count: 0 };
      cur.rev += Number(o.total) || 0;
      cur.count += 1;
      hourBuckets.set(h, cur);
    });

    let bestHour = -1;
    let bestData = { rev: 0, count: 0 };
    hourBuckets.forEach((val, h) => {
      if (val.rev > bestData.rev || (val.rev === bestData.rev && val.count > bestData.count)) {
        bestHour = h;
        bestData = val;
      }
    });

    const fmtHr = (h) => {
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${h12}${h < 12 ? "AM" : "PM"}`;
    };
    const bestHourLabel = bestHour >= 0
      ? `⏰ Best Hour: ${fmtHr(bestHour)}–${fmtHr((bestHour + 1) % 24)} (${currencySymbol}${Math.round(bestData.rev).toLocaleString("en-IN")} · ${bestData.count} bills)`
      : "⏰ Best Hour: --";

    return { streakDays, bestHourLabel };
  },

  animateCounter(el, targetVal, prefix = "", duration = 380) {
    if (!el) return;
    const end = Math.round(Number(targetVal) || 0);
    const formatVal = (val) => {
      const sign = val < 0 ? "-" : "";
      return `${sign}${prefix}${Math.abs(val).toLocaleString("en-IN")}`;
    };
    const startRaw = parseInt((el.textContent || "0").replace(/[^\d-]/g, ""), 10);
    const start = isNaN(startRaw) ? 0 : startRaw;
    if (start === end) {
      el.textContent = formatVal(end);
      return;
    }
    const startTime = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(start + (end - start) * eased);
      el.textContent = formatVal(current);
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },

  monthProjBoostPerDay: 0,

  setMonthProjBoost(boostAmt) {
    this.monthProjBoostPerDay = Math.max(0, Number(boostAmt) || 0);
    if (window.db) {
      this.renderFloorTableMatrix(window.db.get("orders") || []);
    }
  },

  renderFloorTableMatrix(orders) {
    const container = document.getElementById("dash-floor-table-matrix");
    const subEl = document.getElementById("dash-month-proj-sub");
    if (!container || !window.db) return;

    const settings = window.db.get("settings") || {};
    const currency = settings.currencySymbol || "₹";
    const cfg = settings.fixedMonthlyOverheads || {};
    const monthlyFixedTotal = (Number(cfg.rent) || 0) + (Number(cfg.salaries) || 0) + (Number(cfg.utilities) || 0) + (Number(cfg.other) || 0);

    const refNow = this.getReferenceNow();
    const year = refNow.getFullYear();
    const month = refNow.getMonth();
    const dayOfMonth = Math.max(1, refNow.getDate());
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysLeft = Math.max(0, daysInMonth - dayOfMonth);
    const monthStartStr = `${year}-${String(month + 1).padStart(2, "0")}-01`;
    const todayStr = this.getLocalDateStr(refNow);
    const monthLabel = refNow.toLocaleDateString("en-IN", { month: "long", year: "numeric" });

    const monthOrders = (orders || []).filter(o => {
      if (!o || o.status === "Cancelled") return false;
      const dStr = this.getOrderLocalDateStr(o);
      return dStr && dStr >= monthStartStr && dStr <= todayStr;
    });
    const expenses = window.db.get("expenses") || [];
    const monthExpenses = expenses.filter(e => {
      if (!e) return false;
      const dStr = this.getOrderLocalDateStr(e);
      return dStr && dStr >= monthStartStr && dStr <= todayStr;
    });

    const isAggMtd = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const directMonthOrders = monthOrders.filter(o => !isAggMtd(o));
    const fin = window.db.calculateOrdersFinancials(monthOrders);
    const mtdSettle = (typeof window.db.getAggregatorSettlementsSummary === "function")
      ? window.db.getAggregatorSettlementsSummary(monthStartStr, todayStr)
      : { totalPayout: 0 };
    const mtdSales = Math.round(fin.netSales || 0);
    const mtdBills = directMonthOrders.length;
    const mtdDishProfit = Math.max(0, Math.round(((fin.netSales || 0) + (Number(mtdSettle.totalPayout) || 0)) - (fin.totalCOGS || 0)));
    const mtdShopExp = Math.round(monthExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0));
    const mtdNetBeforeFixed = mtdDishProfit - mtdShopExp;

    const avgDailySales = mtdSales / dayOfMonth;
    const avgDailyNetBeforeFixed = mtdNetBeforeFixed / dayOfMonth;

    const baseProjSales = Math.round(avgDailySales * daysInMonth);
    const baseProjNetBeforeFixed = Math.round(avgDailyNetBeforeFixed * daysInMonth);
    const marginRate = baseProjSales > 0 ? Math.max(0.1, baseProjNetBeforeFixed / baseProjSales) : 0.45;

    const boost = Math.max(0, Number(this.monthProjBoostPerDay) || 0);
    const simDailySales = avgDailySales + boost;
    const projSales = boost > 0 ? Math.round(mtdSales + (simDailySales * daysLeft)) : baseProjSales;
    const avgTicket = mtdBills > 0 ? (mtdSales / mtdBills) : 0;
    const projBills = boost > 0 && avgTicket > 0
      ? Math.round(mtdBills + ((simDailySales * daysLeft) / avgTicket))
      : Math.round((mtdBills / dayOfMonth) * daysInMonth);
    const projNetBeforeFixed = boost > 0
      ? Math.round(mtdNetBeforeFixed + (((avgDailyNetBeforeFixed) + (boost * marginRate)) * daysLeft))
      : baseProjNetBeforeFixed;
    const projNetProfit = Math.round(projNetBeforeFixed - monthlyFixedTotal);
    const projMarginPct = projSales > 0 ? Math.round((projNetBeforeFixed / projSales) * 100) : 0;

    const monthElapsedPct = Math.min(100, Math.round((dayOfMonth / daysInMonth) * 100));
    const dailyTarget = Number(settings.dailySalesTarget) || 15000;
    const monthlySalesGoal = dailyTarget * daysInMonth;
    const goalAttainPct = monthlySalesGoal > 0 ? Math.min(100, Math.round((projSales / monthlySalesGoal) * 100)) : 0;
    const fixedCovPct = monthlyFixedTotal > 0 ? Math.min(100, Math.round((Math.max(0, projNetBeforeFixed) / monthlyFixedTotal) * 100)) : 100;
    const remFixedMonth = Math.max(0, monthlyFixedTotal - mtdNetBeforeFixed);
    const reqDailyProfit = daysLeft > 0 ? Math.round(remFixedMonth / daysLeft) : remFixedMonth;
    const reqDailySales = marginRate > 0 ? Math.round(reqDailyProfit / marginRate) : 0;
    const reqDailyBills = avgTicket > 0 ? Math.ceil(reqDailySales / avgTicket) : 0;
    const breakEvenBoost = Math.max(0, Math.round(reqDailySales - avgDailySales));

    if (subEl) {
      const statusBadge = projNetProfit >= 0
        ? `<span style="background:#dcfce7; color:#15803d; padding:2px 8px; border-radius:999px; font-weight:800; font-size:10.5px; margin-left:6px;">✓ Surplus Projected</span>`
        : `<span style="background:#fee2e2; color:#b91c1c; padding:2px 8px; border-radius:999px; font-weight:800; font-size:10.5px; margin-left:6px;">⚠ Need +${currency}${reqDailyProfit.toLocaleString("en-IN")}/d</span>`;
      const boostPill = boost > 0
        ? `<span style="background:#dbeafe; color:#1d4ed8; padding:2px 8px; border-radius:999px; font-weight:800; font-size:10.5px; margin-left:4px;">Sim: +${currency}${boost.toLocaleString("en-IN")}/d</span>`
        : "";
      subEl.innerHTML = `${monthLabel} • Day ${dayOfMonth} of ${daysInMonth} (${daysLeft}d left) ${statusBadge}${boostPill}`;
    }

    container.style.display = "flex";
    container.style.flexDirection = "column";
    container.style.gap = "10px";

    const netColor = projNetProfit >= 0 ? "#059669" : "#dc2626";
    const netBg = projNetProfit >= 0 ? "linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)" : "linear-gradient(135deg, #fef2f2 0%, #fff1f2 100%)";
    const netBorder = projNetProfit >= 0 ? "#a7f3d0" : "#fecaca";
    const netSign = projNetProfit >= 0 ? "+" : "-";
    const projNetMarginPct = projSales > 0 ? Math.round((projNetProfit / projSales) * 100) : 0;

    const scenarios = [
      { label: "Current Pace", val: 0 },
      { label: `+${currency}500/d`, val: 500 },
      { label: `+${currency}1K/d`, val: 1000 },
      { label: `+${currency}2K/d`, val: 2000 }
    ];
    if (breakEvenBoost > 0 && ![0, 500, 1000, 2000].includes(breakEvenBoost)) {
      scenarios.push({ label: `Break-Even (+${currency}${breakEvenBoost.toLocaleString("en-IN")}/d)`, val: breakEvenBoost });
    }

    container.innerHTML = `
      <!-- Interactive Scenario Simulator Strip -->
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:11px; padding:7px 11px;">
        <span style="font-size:11px; font-weight:800; color:#475569; display:inline-flex; align-items:center; gap:6px;">
          <i class="fa-solid fa-sliders" style="color:#2563eb;"></i> What-If Daily Boost (${daysLeft}d left):
        </span>
        <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
          ${scenarios.map(sc => {
            const active = boost === sc.val;
            return `<button type="button" onclick="views.dashboard.setMonthProjBoost(${sc.val})" style="border:1px solid ${active ? '#2563eb' : '#cbd5e1'}; background:${active ? '#2563eb' : '#ffffff'}; color:${active ? '#ffffff' : '#334155'}; font-size:10.5px; font-weight:800; padding:3px 9px; border-radius:999px; cursor:pointer; transition:all 0.15s ease;">${sc.label}</button>`;
          }).join("")}
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(195px, 1fr)); gap: 10px;">
        <div style="padding: 12px 14px; border-radius: 13px; background: #f8fafc; border: 1px solid #e2e8f0; display: flex; flex-direction: column; gap: 6px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size: 10.5px; font-weight: 800; color: #64748b; text-transform: uppercase;">MTD Actual Sales</span>
            <span style="width:22px; height:22px; border-radius:7px; background:#e2e8f0; color:#334155; display:inline-flex; align-items:center; justify-content:center; font-size:10.5px;"><i class="fa-solid fa-calendar-day"></i></span>
          </div>
          <div style="font-size: 19px; font-weight: 900; color: #0f172a; font-variant-numeric: tabular-nums;">${currency}${mtdSales.toLocaleString("en-IN")}</div>
          <div style="height: 4px; background: #e2e8f0; border-radius: 999px; overflow: hidden;">
            <div style="height: 100%; width: ${monthElapsedPct}%; background: #475569; border-radius: 999px;"></div>
          </div>
          <div style="font-size: 11px; color: #64748b; font-weight: 600;">${mtdBills} Bills • Avg ${currency}${Math.round(avgDailySales).toLocaleString("en-IN")}/day (${monthElapsedPct}% mo)</div>
        </div>

        <div style="padding: 12px 14px; border-radius: 13px; background: linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%); border: 1px solid #bfdbfe; display: flex; flex-direction: column; gap: 6px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size: 10.5px; font-weight: 800; color: #1d4ed8; text-transform: uppercase;">Est. Month-End Sales</span>
            <span style="width:22px; height:22px; border-radius:7px; background:#dbeafe; color:#1d4ed8; display:inline-flex; align-items:center; justify-content:center; font-size:10.5px;"><i class="fa-solid fa-chart-line"></i></span>
          </div>
          <div style="font-size: 19px; font-weight: 900; color: #1e40af; font-variant-numeric: tabular-nums;">${currency}${projSales.toLocaleString("en-IN")}</div>
          <div style="height: 4px; background: #dbeafe; border-radius: 999px; overflow: hidden;">
            <div style="height: 100%; width: ${goalAttainPct}%; background: linear-gradient(90deg, #3b82f6, #1d4ed8); border-radius: 999px;"></div>
          </div>
          <div style="font-size: 11px; color: #2563eb; font-weight: 600;">~${projBills} Bills • ${goalAttainPct}% of ${currency}${monthlySalesGoal.toLocaleString("en-IN")} goal</div>
        </div>

        <div style="padding: 12px 14px; border-radius: 13px; background: linear-gradient(135deg, #fffbeb 0%, #fefce8 100%); border: 1px solid #fde68a; display: flex; flex-direction: column; gap: 6px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size: 10.5px; font-weight: 800; color: #b45309; text-transform: uppercase;">Est. Profit (Before Fixed)</span>
            <span style="width:22px; height:22px; border-radius:7px; background:#fef3c7; color:#b45309; display:inline-flex; align-items:center; justify-content:center; font-size:10.5px;"><i class="fa-solid fa-coins"></i></span>
          </div>
          <div style="font-size: 19px; font-weight: 900; color: #92400e; font-variant-numeric: tabular-nums;">${currency}${projNetBeforeFixed.toLocaleString("en-IN")}</div>
          <div style="height: 4px; background: #fef3c7; border-radius: 999px; overflow: hidden;">
            <div style="height: 100%; width: ${fixedCovPct}%; background: linear-gradient(90deg, #f59e0b, #d97706); border-radius: 999px;"></div>
          </div>
          <div style="font-size: 11px; color: #b45309; font-weight: 600;">~${projMarginPct}% Margin • Covers ${fixedCovPct}% of fixed</div>
        </div>

        <div style="padding: 12px 14px; border-radius: 13px; background: ${netBg}; border: 1px solid ${netBorder}; display: flex; flex-direction: column; gap: 6px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size: 10.5px; font-weight: 800; color: ${netColor}; text-transform: uppercase;">Est. Month-End Net Profit</span>
            <span style="width:22px; height:22px; border-radius:7px; background:${projNetProfit >= 0 ? '#dcfce7' : '#fee2e2'}; color:${netColor}; display:inline-flex; align-items:center; justify-content:center; font-size:10.5px;"><i class="fa-solid ${projNetProfit >= 0 ? 'fa-trophy' : 'fa-triangle-exclamation'}"></i></span>
          </div>
          <div style="font-size: 19px; font-weight: 900; color: ${netColor}; font-variant-numeric: tabular-nums;">${netSign}${currency}${Math.abs(projNetProfit).toLocaleString("en-IN")}</div>
          <div style="height: 4px; background: ${projNetProfit >= 0 ? '#dcfce7' : '#fee2e2'}; border-radius: 999px; overflow: hidden;">
            <div style="height: 100%; width: ${fixedCovPct}%; background: ${netColor}; border-radius: 999px;"></div>
          </div>
          <div style="font-size: 11px; color: ${netColor}; font-weight: 600;">${projNetProfit >= 0 ? `${projNetMarginPct}% Net Margin after ${currency}${monthlyFixedTotal.toLocaleString("en-IN")}` : `After ${currency}${monthlyFixedTotal.toLocaleString("en-IN")} Fixed Costs`}</div>
        </div>
      </div>

      ${monthlyFixedTotal > 0 ? `
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding: 8px 12px; border-radius: 10px; background: ${projNetProfit >= 0 ? '#f0fdf4' : '#fff7ed'}; border: 1px dashed ${projNetProfit >= 0 ? '#86efac' : '#fdba74'}; font-size: 11.5px; font-weight: 700; color: ${projNetProfit >= 0 ? '#166534' : '#9a3412'};">
          <span>
            <i class="fa-solid ${projNetProfit >= 0 ? 'fa-circle-check' : 'fa-bullseye'}" style="margin-right: 5px;"></i>
            ${projNetProfit >= 0
              ? `At ${currency}${Math.round(simDailySales).toLocaleString("en-IN")}/day pace, ${monthLabel} finishes with <strong>+${currency}${projNetProfit.toLocaleString("en-IN")}</strong> pure profit.`
              : `To break even by month-end (${daysLeft}d left), aim for <strong>${currency}${reqDailySales.toLocaleString("en-IN")}/day</strong> sales${reqDailyBills > 0 ? ` (~${reqDailyBills} bills/day)` : ""}.`
            }
          </span>
          <div style="display:inline-flex; align-items:center; gap:8px;">
            <span style="font-size: 10.5px; opacity: 0.85;">Pace: ${currency}${Math.round(simDailySales).toLocaleString("en-IN")}/day</span>
            ${reqDailySales > 0 && reqDailySales !== dailyTarget ? `<button type="button" onclick="views.dashboard.setDailyGoalPreset(${reqDailySales})" style="border:1px solid #93c5fd; background:#eff6ff; color:#1d4ed8; font-size:10.5px; font-weight:800; padding:3px 9px; border-radius:999px; cursor:pointer;">Set ${currency}${reqDailySales.toLocaleString("en-IN")} Goal</button>` : ""}
          </div>
        </div>
      ` : ""}
    `;
  },

  getTimeframeDates() {
    const today = this.getReferenceNow();
    const todayStr = this.getLocalDateStr(today);

    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const yesterdayStr = this.getLocalDateStr(yesterday);

    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - 6);
    const weekStartStr = this.getLocalDateStr(weekStart);

    const prevWeekStart = new Date(today);
    prevWeekStart.setDate(today.getDate() - 13);
    const prevWeekStartStr = this.getLocalDateStr(prevWeekStart);
    const prevWeekEndStr = this.getLocalDateStr(new Date(today.getTime() - 7 * 86400000));

    const monthStartStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;

    const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const prevMonthStartStr = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}-01`;
    const lastDayPrevMonth = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    const prevMonthEndStr = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}-${String(lastDayPrevMonth).padStart(2, '0')}`;

    return {
      todayStr,
      yesterdayStr,
      weekStartStr,
      prevWeekStartStr,
      prevWeekEndStr,
      monthStartStr,
      prevMonthStartStr,
      prevMonthEndStr
    };
  },

  setTimeframe(period) {
    this.selectedTimeframe = period;
    document.querySelectorAll(".dash-period-btn, .counter-quick-chip[data-period]").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-period") === period);
    });
    this.calculateAndRenderMetrics();
  },

  setActiveTab(tabName) {
    this.activeTab = tabName;
    document.querySelectorAll(".dash-tab-btn").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tabName);
    });
    document.querySelectorAll(".dash-tab-pane").forEach(pane => {
      pane.classList.toggle("active", pane.id === `tab-pane-${tabName}`);
    });

    // Re-render chart if switching to overview tab to ensure correct dimensions
    if (tabName === "overview") {
      const orders = window.db.get("orders") || [];
      const { todayStr } = this.getTimeframeDates();
      setTimeout(() => {
        this.renderSalesChart(orders, todayStr);
        this.renderPaymentChart(orders, todayStr);
        const validOrders = this.getFilteredOrders().filter(o => o.status !== "Cancelled");
        this.renderCategoryChart(validOrders);
      }, 50);
    }
  },

  setChartMode(mode) {
    this.activeChartMode = mode;
    document.querySelectorAll(".dash-chart-toggle-btn[data-mode]").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-mode") === mode);
    });
    const orders = window.db.get("orders") || [];
    const { todayStr } = this.getTimeframeDates();
    this.renderSalesChart(orders, todayStr);
  },

  toggleChartProfitOverlay() {
    this.showChartProfitOverlay = !this.showChartProfitOverlay;
    const btn = document.getElementById("dash-chart-profit-toggle");
    if (btn) btn.classList.toggle("active", this.showChartProfitOverlay);
    const orders = window.db.get("orders") || [];
    const { todayStr } = this.getTimeframeDates();
    this.renderSalesChart(orders, todayStr);
  },

  setCollectionsDoughnutMode(mode) {
    this.collectionsDoughnutMode = mode === "channels" ? "channels" : "payments";
    document.querySelectorAll("[data-col-mode]").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-col-mode") === this.collectionsDoughnutMode);
    });
    const orders = window.db.get("orders") || [];
    const { todayStr } = this.getTimeframeDates();
    this.renderPaymentChart(orders, todayStr);
  },

  setBestSellerSort(sortBy) {
    this.bestSellerSort = sortBy;
    document.querySelectorAll(".dash-leader-sort-btn").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-sort") === sortBy);
    });
    const filteredOrders = this.getFilteredOrders();
    const products = window.db.get("products") || [];
    const categories = window.db.get("categories") || [];
    const settings = window.db.get("settings") || {};
    this.renderBestSellers(filteredOrders, products, categories, settings.currencySymbol || "₹");
  },

  setBestSellerSearch(query) {
    this.bestSellerSearch = query || "";
    const filteredOrders = this.getFilteredOrders();
    const products = window.db.get("products") || [];
    const categories = window.db.get("categories") || [];
    const settings = window.db.get("settings") || {};
    this.renderBestSellers(filteredOrders, products, categories, settings.currencySymbol || "₹");
  },

  toggleBestSellerShowAll() {
    this.bestSellerShowAll = !this.bestSellerShowAll;
    const filteredOrders = this.getFilteredOrders();
    const products = window.db.get("products") || [];
    const categories = window.db.get("categories") || [];
    const settings = window.db.get("settings") || {};
    this.renderBestSellers(filteredOrders, products, categories, settings.currencySymbol || "₹");
  },

  scrollToSection(sectionId, btnEl) {
    if (btnEl) {
      document.querySelectorAll(".dash-jump-pill").forEach(b => b.classList.remove("active"));
      btnEl.classList.add("active");
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  },

  setDailyGoalPreset(amt) {
    const val = Math.max(500, Number(amt) || 3500);
    const curSettings = (window.db && window.db.get("settings")) || {};
    curSettings.dailySalesTarget = val;
    if (window.db) window.db.set("settings", curSettings);
    this.calculateAndRenderMetrics();
    if (typeof window.showToast === "function") {
      window.showToast(`Daily goal set to ${curSettings.currencySymbol || "₹"}${val.toLocaleString("en-IN")}`, "success");
    }
  },

  init(container) {
    // Clear any running intervals
    if (this.autoRefreshTimer) clearInterval(this.autoRefreshTimer);
    if (this.countdownInterval) clearInterval(this.countdownInterval);
    if (this.clockInterval) clearInterval(this.clockInterval);

    const today = new Date();
    const formattedDate = today.toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric"
    });

    container.innerHTML = `
      <div class="dash-container view-animate" style="display: flex; flex-direction: column; gap: 14px; max-width: 100%; width: 100%; padding-bottom: 60px;">
        
        <!-- 1. Executive Top Command Bar (Porcelain White matching Counter & Menu) -->
        <div class="glass-card counter-control-bar" style="padding: 12px 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; border-radius: 14px; background: #ffffff; border: 1px solid #f0f3f9;">
          
          <!-- Period Selector Strip -->
          <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 7px; margin-right: 4px;">
              <span style="font-size: 13.5px; font-weight: 800; color: var(--text-dark); white-space: nowrap; display: flex; align-items: center; gap: 7px;">
                <i class="fa-solid fa-chart-pie" style="color: #ff8a5c; font-size: 15px;"></i> Executive Control:
              </span>
            </div>
            <div class="dash-period-pills" id="dash-period-selector" style="display: flex; gap: 5px; align-items: center; flex-wrap: wrap; background: transparent; border: none; padding: 0;">
              <button class="counter-quick-chip ${this.selectedTimeframe === 'today' ? 'active' : ''}" data-period="today" onclick="views.dashboard.setTimeframe('today')">Today</button>
              <button class="counter-quick-chip ${this.selectedTimeframe === 'yesterday' ? 'active' : ''}" data-period="yesterday" onclick="views.dashboard.setTimeframe('yesterday')">Yesterday</button>
              <button class="counter-quick-chip ${this.selectedTimeframe === 'week' ? 'active' : ''}" data-period="week" onclick="views.dashboard.setTimeframe('week')">Last 7 Days</button>
              <button class="counter-quick-chip ${this.selectedTimeframe === 'month' ? 'active' : ''}" data-period="month" onclick="views.dashboard.setTimeframe('month')">This Month</button>
              <button class="counter-quick-chip ${this.selectedTimeframe === 'custom' ? 'active' : ''}" data-period="custom" onclick="views.dashboard.openCustomDateRangeModal()">Custom 📅</button>
            </div>
          </div>

          <!-- Actions & Live Auto-Refresh -->
          <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
            
            <!-- Live Shift Indicator -->
            <div id="dash-shift-indicator" class="dash-shift-live-pill shift-open" style="font-size: 11.5px; font-weight: 750; padding: 5px 12px; border-radius: 20px;">
              <i class="fa-solid fa-circle"></i> <span>Live Shift Active</span>
            </div>

            <!-- Auto-Refresh Toggle -->
            <button id="dash-autorefresh-btn" class="counter-quick-chip ${this.autoRefreshEnabled ? 'active' : ''}" title="Toggle 30s Real-time Auto-Refresh" onclick="views.dashboard.toggleAutoRefresh()" style="cursor: pointer; display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 12px;">
              <i class="fa-solid fa-arrows-rotate ${this.autoRefreshEnabled ? 'fa-spin' : ''}" id="dash-refresh-icon" style="font-size: 11px;"></i>
              <span id="dash-countdown-text">Auto 30s</span>
            </button>

            <!-- Fast Action Buttons -->
            <button class="btn btn-secondary" onclick="views.dashboard.openQuickExpenseModal()" title="Add Shop Expense" style="height: 36px; border-radius: 10px; padding: 0 13px; font-size: 12px; font-weight: 800; display: inline-flex; align-items: center; gap: 6px;">
              <i class="fa-solid fa-plus-circle" style="color: #dc2626;"></i> Expense
            </button>
            <button class="btn btn-secondary" onclick="views.dashboard.openCashDrawerAuditModal()" title="Audit Drawer & Denominations" style="height: 36px; border-radius: 10px; padding: 0 13px; font-size: 12px; font-weight: 800; display: inline-flex; align-items: center; gap: 6px;">
              <i class="fa-solid fa-vault" style="color: #059669;"></i> Audit Drawer
            </button>
            <button class="btn btn-secondary" onclick="views.dashboard.openDayEndReportModal()" title="Daily Z-Report Summary" style="height: 36px; border-radius: 10px; padding: 0 13px; font-size: 12px; font-weight: 800; display: inline-flex; align-items: center; gap: 6px;">
              <i class="fa-solid fa-file-invoice-dollar" style="color: #2563eb;"></i> Z-Report
            </button>
            <button class="btn btn-secondary" id="dash-btn-refresh" title="Refresh Dashboard Metrics" style="height: 36px; width: 36px; padding: 0; display: inline-flex; align-items: center; justify-content: center; border-radius: 10px; font-size: 13px; font-weight: 700;">
              <i class="fa-solid fa-rotate-right"></i>
            </button>
          </div>

        </div>

        <!-- 2. Executive 5-Metric Scorecard Grid (Pastel Executive Design) -->
        <div id="dash-sec-kpi" class="dash-kpi-grid dash-sec-anchor">
          
          <!-- Card 1: Gross Sales Revenue (Tangerine Coral Ring) -->
          <div class="rep-kpi-card dash-kpi-card" id="dash-card-sales" style="cursor: pointer;" onclick="views.dashboard.scrollToSection('dash-sec-charts')" title="Click to jump to Revenue &amp; Profit Charts">
            <div class="dash-kpi-icon-wrap rep-ring-coral">
              <i class="fa-solid fa-indian-rupee-sign"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="dash-sales-val" style="color: #ff8a5c;">₹0</div>
              <div class="rep-kpi-label">Gross Sales Realized</div>
              <div class="rep-kpi-badges">
                <span id="dash-growth-indicator"></span>
                <span class="dash-sub-pill pill-cash" id="dash-card-goal-pill"><i class="fa-solid fa-bullseye"></i> Goal Track</span>
              </div>
              <div style="width: 100%; margin-top: 6px;">
                <div style="display: flex; justify-content: space-between; font-size: 9.5px; font-weight: 800; color: #64748b; margin-bottom: 3px;">
                  <span>Daily Goal Pace</span>
                  <span id="dash-sales-goal-pct" style="color: #ea580c;">0%</span>
                </div>
                <div style="height: 5px; width: 100%; background: #e2e8f0; border-radius: 99px; overflow: hidden;">
                  <div id="dash-sales-goal-bar" style="height: 100%; width: 0%; background: linear-gradient(90deg, #ff8a5c, #10b981); border-radius: 99px; transition: width 0.35s ease;"></div>
                </div>
              </div>
              <div id="dash-sales-sparkline" style="margin-top: 6px; height: 22px; width: 100%;"></div>
            </div>
          </div>

          <!-- Card 2: Estimated Net Profit (Emerald Mint Ring) -->
          <div class="rep-kpi-card dash-kpi-card" id="dash-card-profit" style="cursor: pointer;" onclick="views.dashboard.openNetProfitBreakdownModal()" title="Click for complete P&L & Overhead Carry-Forward breakdown">
            <div class="dash-kpi-icon-wrap rep-ring-green">
              <i class="fa-solid fa-arrow-trend-up"></i>
            </div>
            <div class="dash-kpi-info">
              <div class="rep-kpi-val" id="dash-profit-val" style="color: #10b981;">₹0</div>
              <div class="rep-kpi-label">Estimated Net Profit</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-cash" id="dash-gross-profit-pill"><i class="fa-solid fa-coins"></i> Earned: ₹0</span>
                <span class="dash-sub-pill pill-neutral" id="dash-margin-pill"><i class="fa-solid fa-hourglass-half"></i> Left: ₹0</span>
              </div>
              <div id="dash-profit-coverage-wrap" style="width: 100%; margin-top: 6px;">
                <div style="display: flex; justify-content: space-between; font-size: 9.5px; font-weight: 800; color: #64748b; margin-bottom: 3px;">
                  <span>Expense Coverage</span>
                  <span id="dash-profit-coverage-pct" style="color: #059669;">0%</span>
                </div>
                <div style="height: 5px; width: 100%; background: #e2e8f0; border-radius: 99px; overflow: hidden;">
                  <div id="dash-profit-coverage-bar" style="height: 100%; width: 0%; background: linear-gradient(90deg, #f59e0b, #10b981); border-radius: 99px; transition: width 0.35s ease;"></div>
                </div>
              </div>
              <div id="dash-expense-pill" onclick="event.stopPropagation(); views.dashboard.openQuickExpenseModal()" title="Click to add, view or clear Today's Expenses" style="width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 9px; padding: 6px 10px; margin-top: 6px; font-size: 11px; font-weight: 700; color: #475569; box-sizing: border-box; cursor: pointer;">
                <span>Fixed: <strong style="color: #0f172a;">₹0</strong></span>
                <span>Total Exp: <strong style="color: #dc2626;">₹0</strong></span>
              </div>
              <div id="dash-profit-sparkline" style="margin-top: 6px; height: 22px; width: 100%;"></div>
            </div>
          </div>

          <!-- Card 3: Total Bills & AOV (Sunburst Amber Ring) -->
          <div class="rep-kpi-card dash-kpi-card" id="dash-card-orders" style="cursor: pointer;" onclick="views.dashboard.scrollToSection('dash-sec-bills')" title="Click to view Live Register Bills">
            <div class="dash-kpi-icon-wrap rep-ring-amber">
              <i class="fa-solid fa-receipt"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="dash-orders-val" style="color: #f59e0b;">0</div>
              <div class="rep-kpi-label">Bills & Avg Ticket</div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-neutral" id="dash-aov-pill"><i class="fa-solid fa-calculator"></i> Avg: ₹0</span>
                <span class="dash-sub-pill pill-cash" id="dash-fulfillment-pill"><i class="fa-solid fa-check"></i> 100% Fulfilled</span>
              </div>
              <div style="width: 100%; margin-top: 6px;">
                <div style="display: flex; justify-content: space-between; font-size: 9.5px; font-weight: 800; color: #64748b; margin-bottom: 3px;">
                  <span>Order Completion</span>
                  <span id="dash-orders-fulfill-pct" style="color: #d97706;">100%</span>
                </div>
                <div style="height: 5px; width: 100%; background: #e2e8f0; border-radius: 99px; overflow: hidden;">
                  <div id="dash-orders-fulfill-bar" style="height: 100%; width: 100%; background: linear-gradient(90deg, #f59e0b, #10b981); border-radius: 99px; transition: width 0.35s ease;"></div>
                </div>
              </div>
              <div id="dash-orders-sparkline" style="margin-top: 6px; height: 22px; width: 100%;"></div>
            </div>
          </div>

          <!-- Card 4: Kitchen Live Queue (Orchid Purple Ring) -->
          <div class="rep-kpi-card dash-kpi-card" id="dash-card-kitchen" style="cursor: pointer;" onclick="views.dashboard.setRecentBillsFilter('active'); views.dashboard.scrollToSection('dash-sec-bills');" title="Click to inspect Active Kitchen Bills">
            <div class="dash-kpi-icon-wrap rep-ring-purple">
              <i class="fa-solid fa-fire-burner"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="dash-active-val" style="color: #8b5cf6;">0</div>
              <div class="rep-kpi-label">Kitchen Live Prep</div>
              <div style="width: 100%; margin-top: 6px;">
                <div style="display: flex; justify-content: space-between; font-size: 9.5px; font-weight: 800; color: #64748b; margin-bottom: 3px;">
                  <span>On-Time SLA</span>
                  <span id="dash-kitchen-sla-pct" style="color: #059669;">100%</span>
                </div>
                <div style="height: 5px; width: 100%; background: #e2e8f0; border-radius: 99px; overflow: hidden;">
                  <div id="dash-kitchen-sla-bar" style="height: 100%; width: 100%; background: #10b981; border-radius: 99px; transition: width 0.35s ease;"></div>
                </div>
              </div>
              <div id="dash-kitchen-stage-pill" style="width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 6px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 9px; padding: 5px 9px; margin-top: 6px; font-size: 10.5px; font-weight: 700; color: #475569; box-sizing: border-box;">
                <span>Pending: <strong style="color:#0f172a;">0</strong></span>
                <span>Preparing: <strong style="color:#7c3aed;">0</strong></span>
              </div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-neutral" id="dash-queue-status"><i class="fa-solid fa-stopwatch"></i> Avg: --m</span>
                <span class="dash-sub-pill pill-cash" id="dash-delay-pill"><i class="fa-solid fa-circle-check"></i> On-Time</span>
              </div>
              <div id="dash-kitchen-action-pill" onclick="event.stopPropagation(); window.location.hash='#orders';" style="width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 6px; background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 9px; padding: 5px 9px; margin-top: 6px; font-size: 10.5px; font-weight: 800; color: #6d28d9; box-sizing: border-box; cursor: pointer;" title="Open Kitchen Display System">
                <span><i class="fa-solid fa-utensils"></i> Kitchen Display</span>
                <span>Open →</span>
              </div>
            </div>
          </div>

          <!-- Card 5: Cash Drawer & Digital (Sky Cyan Ring) -->
          <div class="rep-kpi-card dash-kpi-card" id="dash-card-drawer" style="cursor: pointer;" onclick="views.dashboard.openCashDrawerAuditModal()" title="Click to Audit Cash Drawer">
            <div class="dash-kpi-icon-wrap rep-ring-cyan">
              <i class="fa-solid fa-vault"></i>
            </div>
            <div class="rep-kpi-info">
              <div class="rep-kpi-val" id="dash-drawer-val" style="color: #0284c7;">₹0</div>
              <div class="rep-kpi-label">Cash in Till (Drawer)</div>
              <div style="width: 100%; margin-top: 6px;">
                <div style="display: flex; justify-content: space-between; font-size: 9.5px; font-weight: 800; color: #64748b; margin-bottom: 3px;">
                  <span>Collection Mix</span>
                  <span id="dash-drawer-total-lbl" style="color: #0284c7;">₹0</span>
                </div>
                <div style="height: 6px; width: 100%; background: #e2e8f0; border-radius: 99px; overflow: hidden; display: flex;">
                  <div id="dash-mix-cash-bar" style="height: 100%; width: 0%; background: #10b981; transition: width 0.35s ease;"></div>
                  <div id="dash-mix-upi-bar" style="height: 100%; width: 0%; background: #2563eb; transition: width 0.35s ease;"></div>
                  <div id="dash-mix-swiggy-bar" style="height: 100%; width: 0%; background: #ea580c; transition: width 0.35s ease;"></div>
                  <div id="dash-mix-zomato-bar" style="height: 100%; width: 0%; background: #e11d48; transition: width 0.35s ease;"></div>
                </div>
              </div>
              <div class="rep-kpi-badges">
                <span class="dash-sub-pill pill-cash" id="dash-cash-sales-pill"><i class="fa-solid fa-money-bill-wave"></i> Cash: ₹0</span>
                <span class="dash-sub-pill pill-neutral" id="dash-digital-sub" style="color: #2563eb;">UPI: ₹0</span>
                <span class="dash-sub-pill" id="dash-swiggy-pill" style="background: #fff7ed; color: #c2410c; border: 1px solid #fed7aa;"><i class="fa-solid fa-motorcycle"></i> Swiggy: ₹0</span>
                <span class="dash-sub-pill" id="dash-zomato-pill" style="background: #fff1f2; color: #be123c; border: 1px solid #fecdd3;"><i class="fa-solid fa-utensils"></i> Zomato: ₹0</span>
              </div>
              <div id="dash-drawer-audit-pill" style="width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 6px; background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 9px; padding: 5px 9px; margin-top: 6px; font-size: 10.5px; font-weight: 800; color: #0369a1; box-sizing: border-box;">
                <span><i class="fa-solid fa-calculator"></i> Drawer Audit</span>
                <span>Tap to Count →</span>
              </div>
            </div>
          </div>

        </div>

        <!-- 2B. Dynamic Live Business Intelligence Insights Strip -->
        <div id="dash-smart-insights-strip" class="dash-smart-insights-strip"></div>

        <!-- 2C. Fixed Monthly Overhead & Real Daily Breakeven Command Card -->
        <div id="dash-breakeven-card" class="glass-card dash-be-card dash-sec-anchor">
          <div class="dash-be-header">
            <div style="display: flex; align-items: center; gap: 11px; flex-wrap: wrap;">
              <div style="width: 38px; height: 38px; border-radius: 12px; background: linear-gradient(135deg, #eff6ff, #dbeafe); color: #2563eb; display: flex; align-items: center; justify-content: center; font-size: 16px; border: 1px solid #bfdbfe; flex-shrink: 0;">
                <i class="fa-solid fa-scale-balanced"></i>
              </div>
              <div>
                <div class="dash-be-title-row">
                  <span>Daily Breakeven & Fixed Overhead</span>
                  <span id="dash-be-status-badge" style="font-size: 11px; font-weight: 800; padding: 3px 10px; border-radius: 99px; background: #f1f5f9; color: #475569;">Calculating...</span>
                  <span id="dash-profit-streak-badge" style="font-size: 11px; font-weight: 800; padding: 3px 10px; border-radius: 99px; background: #fff7ed; color: #c2410c; border: 1px solid #fed7aa;">🔥 0-Day Streak</span>
                  <span id="dash-best-hour-badge" style="font-size: 11px; font-weight: 800; padding: 3px 10px; border-radius: 99px; background: #f5f3ff; color: #6d28d9; border: 1px solid #ddd6fe;">⏰ Best Hour: --</span>
                </div>
                <div id="dash-be-subtext" style="font-size: 11.5px; color: var(--text-muted); font-weight: 600; margin-top: 2px;">
                  Includes rent, staff salaries, utilities & logged expenses
                </div>
              </div>
            </div>

            <div class="dash-be-controls">
              <div class="dash-be-mode-tabs" role="tablist" aria-label="Breakeven Views">
                <button type="button" class="dash-be-mode-btn ${this.breakevenViewMode === 'overview' ? 'active' : ''}" data-be-mode="overview" onclick="views.dashboard.setBreakevenViewMode('overview')">
                  <i class="fa-solid fa-gauge-high"></i> Simple Summary
                </button>
                <button type="button" class="dash-be-mode-btn ${this.breakevenViewMode === 'waterfall' ? 'active' : ''}" data-be-mode="waterfall" onclick="views.dashboard.setBreakevenViewMode('waterfall')">
                  <i class="fa-solid fa-diagram-project"></i> Step-by-Step Math
                </button>
                <button type="button" class="dash-be-mode-btn ${this.breakevenViewMode === 'simulator' ? 'active' : ''}" data-be-mode="simulator" onclick="views.dashboard.setBreakevenViewMode('simulator')">
                  <i class="fa-solid fa-sliders"></i> Profit Calculator
                </button>
              </div>
              <button type="button" onclick="views.reports && views.reports.openFixedOverheadModal()" class="btn btn-secondary" style="height: 32px; padding: 0 12px; font-size: 11.5px; font-weight: 800; border-radius: 9px; display: inline-flex; align-items: center; gap: 6px; border: 1px solid #bae6fd; background: #f0f9ff; color: #0369a1;">
                <i class="fa-solid fa-gear"></i> Fixed Costs
              </button>
            </div>
          </div>

          <div id="dash-be-plain-summary" class="dash-be-story-banner">
            Calculating daily profit and overhead progress...
          </div>

          <!-- Mode 1: Overview Gauge + 4 Executive Metrics -->
          <div class="dash-be-pane" data-be-pane="overview" ${this.breakevenViewMode !== 'overview' ? 'hidden' : ''}>
            <div class="dash-be-grid">
              <div class="dash-be-gauge-card">
                <svg viewBox="0 0 140 80" style="width: 146px; height: 82px; overflow: visible;">
                  <defs>
                    <linearGradient id="dashBeGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stop-color="#ef4444" />
                      <stop offset="55%" stop-color="#f59e0b" />
                      <stop offset="100%" stop-color="#10b981" />
                    </linearGradient>
                  </defs>
                  <path d="M 15 70 A 55 55 0 0 1 125 70" fill="none" stroke="#e2e8f0" stroke-width="11" stroke-linecap="round" />
                  <path id="dash-be-gauge-arc" d="M 15 70 A 55 55 0 0 1 125 70" fill="none" stroke="url(#dashBeGaugeGrad)" stroke-width="11" stroke-linecap="round" stroke-dasharray="172.8" stroke-dashoffset="172.8" style="transition: stroke-dashoffset 0.65s cubic-bezier(0.22, 1, 0.36, 1);" />
                  <text id="dash-be-progress-pct" x="70" y="56" text-anchor="middle" font-size="20" font-weight="900" fill="#0f172a">0%</text>
                  <text x="70" y="71" text-anchor="middle" font-size="8.5" font-weight="800" fill="#64748b">COSTS PAID</text>
                </svg>
                <span id="dash-be-gauge-chip" class="dash-be-gauge-chip">Pacing</span>
              </div>

              <div class="dash-be-stats-grid">
                <div class="dash-be-stat">
                  <div class="dash-be-stat-head">
                    <span>Today's Rent & Staff</span>
                    <i class="fa-solid fa-fire-flame-curved" style="color:#f59e0b;"></i>
                  </div>
                  <div id="dash-be-fixed-day" class="dash-be-stat-val">₹0 Left</div>
                  <div class="dash-be-mini-track">
                    <div id="dash-be-fixed-bar" class="dash-be-mini-fill" style="width:0%; background:#f59e0b;"></div>
                  </div>
                  <div id="dash-be-carry-note" class="dash-be-stat-sub"></div>
                </div>

                <div class="dash-be-stat">
                  <div class="dash-be-stat-head">
                    <span>Zero-Loss Sales Goal</span>
                    <i class="fa-solid fa-bullseye" style="color:#0284c7;"></i>
                  </div>
                  <div id="dash-be-target-sales" class="dash-be-stat-val" style="color: #0284c7;">₹0 (0 bills)</div>
                  <div class="dash-be-mini-track">
                    <div id="dash-be-sales-bar" class="dash-be-mini-fill" style="width:0%; background:#0284c7;"></div>
                  </div>
                  <div id="dash-be-sales-delta" class="dash-be-stat-sub"></div>
                </div>

                <div class="dash-be-stat" style="cursor:pointer;" onclick="views.dashboard.openNetProfitBreakdownModal()" title="Click to see complete Sales to Pocket Profit calculation">
                  <div class="dash-be-stat-head">
                    <span>Net Profit in Pocket</span>
                    <i class="fa-solid fa-coins" style="color:#10b981;"></i>
                  </div>
                  <div id="dash-be-true-profit" class="dash-be-stat-val" style="color: #10b981;">₹0</div>
                  <div class="dash-be-mini-track">
                    <div id="dash-be-profit-bar" class="dash-be-mini-fill" style="width:0%; background:#10b981;"></div>
                  </div>
                  <div id="dash-be-net-margin-sub" class="dash-be-stat-sub">Tap for full math →</div>
                </div>

                <div class="dash-be-stat">
                  <div class="dash-be-stat-head">
                    <span>This Month's Fixed Goal</span>
                    <i class="fa-solid fa-calendar-check" style="color:#7c3aed;"></i>
                  </div>
                  <div id="dash-be-monthly-proj" class="dash-be-stat-val" style="color: #7c3aed;">₹0</div>
                  <div class="dash-be-mini-track">
                    <div id="dash-be-monthly-bar" class="dash-be-mini-fill" style="width:0%; background:linear-gradient(90deg, #8b5cf6, #10b981);"></div>
                  </div>
                  <div id="dash-be-monthly-note" class="dash-be-stat-sub"></div>
                </div>
              </div>
            </div>
          </div>

          <!-- Mode 2: Dynamic Carry-Forward Waterfall & Monthly Pool Split -->
          <div class="dash-be-pane" data-be-pane="waterfall" ${this.breakevenViewMode !== 'waterfall' ? 'hidden' : ''}>
            <div id="dash-be-waterfall-body"></div>
          </div>

          <!-- Mode 3: Interactive What-If Extra Bills Simulator -->
          <div class="dash-be-pane" data-be-pane="simulator" ${this.breakevenViewMode !== 'simulator' ? 'hidden' : ''}>
            <div id="dash-be-simulator-body" class="dash-be-sim-panel"></div>
          </div>
        </div>

        <!-- 2D. Monthly Fixed Cost Recovery Tracker + 1 PM - 11:50 PM Hourly Rush Heatmap -->
        <div id="dash-sec-recovery" class="dash-sec-anchor" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 14px;">
          <!-- Monthly Fixed Cost Recovery Tracker -->
          <div class="glass-card" style="padding: 16px 18px; border-radius: 16px; background: #ffffff; border: 1px solid #e2e8f0; display: flex; flex-direction: column; gap: 11px;">
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
              <h3 style="font-size: 13.5px; font-weight: 850; color: var(--text-dark); margin: 0; display: flex; align-items: center; gap: 7px;">
                <i class="fa-solid fa-shield-halved" style="color: #059669;"></i> Monthly Fixed Cost Recovery
              </h3>
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                <span id="dash-recovery-status-pill" class="dash-tag tag-neutral" style="font-size: 10.5px;">0% Recovered</span>
                <button type="button" onclick="views.reports && views.reports.openFixedOverheadModal()" style="border:none; background:#eff6ff; color:#2563eb; font-size:10.5px; font-weight:800; padding:4px 10px; border-radius:999px; cursor:pointer;">Edit Costs</button>
              </div>
            </div>
            <div id="dash-coach-list" style="display: flex; flex-direction: column; gap: 10px;">
              <!-- Injected dynamically -->
            </div>
          </div>

          <!-- 1 PM - 11:50 PM Hourly Rush Heatmap -->
          <div class="glass-card" style="padding: 16px 18px; border-radius: 16px; background: #ffffff; border: 1px solid #e2e8f0; display: flex; flex-direction: column; gap: 10px;">
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
              <h3 style="font-size: 13.5px; font-weight: 850; color: var(--text-dark); margin: 0; display: flex; align-items: center; gap: 7px;">
                <i class="fa-solid fa-fire" style="color: #ff7a45;"></i> 1 PM – 11:50 PM Rush Heatmap
              </h3>
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                <div class="dash-heat-controls">
                  <button type="button" class="dash-mini-seg-btn ${this.heatmapScope === 'period' ? 'active' : ''}" data-heat-scope="period" onclick="views.dashboard.setHeatmapOption('scope', 'period')">Period</button>
                  <button type="button" class="dash-mini-seg-btn ${this.heatmapScope === 'week7' ? 'active' : ''}" data-heat-scope="week7" onclick="views.dashboard.setHeatmapOption('scope', 'week7')">7D Pattern</button>
                </div>
                <div class="dash-heat-controls">
                  <button type="button" class="dash-mini-seg-btn ${this.heatmapMetric === 'rev' ? 'active' : ''}" data-heat-metric="rev" onclick="views.dashboard.setHeatmapOption('metric', 'rev')">₹ Sales</button>
                  <button type="button" class="dash-mini-seg-btn ${this.heatmapMetric === 'count' ? 'active' : ''}" data-heat-metric="count" onclick="views.dashboard.setHeatmapOption('metric', 'count')">Bills</button>
                </div>
                <span id="dash-heatmap-peak-pill" class="dash-tag tag-neutral" style="font-size: 10.5px;">Peak: --</span>
              </div>
            </div>
            <div id="dash-hourly-heatmap" style="display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 7px;">
              <!-- Injected dynamically -->
            </div>
            <div id="dash-heatmap-inspector" class="dash-heat-inspector">
              <span>Tap any hour box above to inspect bill count, ticket average & rush share.</span>
            </div>
            <div style="border-top: 1px dashed #e2e8f0; padding-top: 8px;">
              <div style="font-size: 10px; font-weight: 800; color: #64748b; text-transform: uppercase; margin-bottom: 5px;">Top Category Revenue & Margin Mix</div>
              <div id="dash-category-profit-strip" style="display: flex; flex-wrap: wrap; gap: 6px;"></div>
            </div>
          </div>
        </div>

        <!-- 3. Smart Store Pulse & Revenue Target Pacing Ribbon (Executive Pastel Suite) -->
        <div id="dash-sec-pulse" class="glass-card dash-sec-anchor" style="padding: 16px 20px; border-radius: 16px; background: #ffffff; border: 1px solid #e2e8f0; box-shadow: 0 4px 16px -2px rgba(22, 27, 46, 0.04); display: flex; flex-direction: column; gap: 12px;">
          
          <!-- Top Row: Operational Status, Shift & Badges -->
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
            
            <!-- Left: Shift Pulse Title & Operating Hours -->
            <div style="display: flex; align-items: center; gap: 11px;">
              <div style="width: 38px; height: 38px; border-radius: 12px; background: #fff5f2; color: #ff8a5c; display: flex; align-items: center; justify-content: center; font-size: 16px; border: 1px solid #ffd6cc; flex-shrink: 0; box-shadow: 0 2px 6px rgba(255, 138, 92, 0.15);">
                <i class="fa-solid fa-bolt"></i>
              </div>
              <div>
                <div style="font-size: 13.5px; font-weight: 850; color: var(--text-dark); display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <span id="dash-peak-banner-text">Continuous Service Active • All Shifts Monitored</span>
                </div>
                <div style="font-size: 11px; color: var(--text-muted); font-weight: 600; display: flex; align-items: center; gap: 6px; margin-top: 2px; flex-wrap: wrap;">
                  <span>Store Hours: 1:00 PM – 11:50 PM</span>
                  <span class="dot-sep">•</span>
                  <span id="dash-items-sold-sub" style="color: #2563eb; font-weight: 750;">0 items served across bills</span>
                </div>
              </div>
            </div>

            <!-- Right: Table Occupancy & Projected Close Pills + Actions -->
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <!-- Table Occupancy Pill -->
              <span id="dash-table-occupancy-pill" style="font-size: 11.5px; font-weight: 750; color: #166534; background: #f0fdf4; border: 1px solid #86efac; padding: 4px 12px; border-radius: 20px; display: inline-flex; align-items: center; gap: 6px;">
                <i class="fa-solid fa-chair" style="color: #16a34a;"></i> <strong>0/2</strong> Tables Active (0% Occ.)
              </span>

              <!-- Projected Closing Pill -->
              <span style="font-size: 11.5px; font-weight: 750; color: #2563eb; background: #eff6ff; border: 1px solid #bfdbfe; padding: 4px 12px; border-radius: 20px; display: inline-flex; align-items: center; gap: 5px;">
                <i class="fa-solid fa-chart-line"></i> <span id="dash-target-projected">Projected 3 AM: ₹0</span>
              </span>

              <!-- Quick Goal Stepper + Set Goal -->
              <div class="dash-pulse-stepper">
                <button type="button" class="dash-pulse-step-btn" onclick="views.dashboard.adjustDailyGoal(-500)" title="Decrease daily goal by ₹500">−₹500</button>
                <button id="dash-btn-set-target" type="button" title="Configure Daily Revenue Target" style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 20px; padding: 4px 12px; font-size: 11.5px; font-weight: 750; color: var(--text-dark); cursor: pointer; display: inline-flex; align-items: center; gap: 5px; transition: all 0.2s ease;">
                  <i class="fa-solid fa-bullseye" style="color: #ff8a5c;"></i> Set Goal
                </button>
                <button type="button" class="dash-pulse-step-btn" onclick="views.dashboard.adjustDailyGoal(500)" title="Increase daily goal by ₹500">+₹500</button>
              </div>

              <!-- 1-Click Share Today's WhatsApp Summary -->
              <button type="button" onclick="window.businessIntel && window.businessIntel.shareWhatsAppSummary('today')" title="Share Today's Business Summary on WhatsApp" style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 20px; padding: 4px 12px; font-size: 11.5px; font-weight: 750; color: #059669; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; transition: all 0.2s ease;">
                <i class="fa-brands fa-whatsapp"></i> Share Report
              </button>

              <!-- Open POS Button -->
              <a href="#pos" class="btn btn-primary" style="height: 30px; padding: 0 13px; font-size: 11.5px; font-weight: 800; border-radius: 9px; text-decoration: none; display: inline-flex; align-items: center; gap: 5px; background: linear-gradient(135deg, #ff9b73 0%, #ff784b 100%); color: #ffffff; border: none; box-shadow: 0 2px 8px rgba(255, 138, 92, 0.3);">
                <i class="fa-solid fa-receipt"></i> Open POS
              </a>
            </div>

          </div>

          <!-- Bottom Row: Milestone-Marked Daily Revenue Pacing Progress Bar -->
          <div id="dash-pulse-goal-box" class="dash-pulse-goal-box" style="background: linear-gradient(135deg, #f8fafc 0%, #fff7ed 100%); border: 1px solid #fed7aa; border-radius: 14px; padding: 13px 15px;">
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; font-weight: 850; flex-wrap: wrap; gap: 8px;">
              <span style="color: var(--text-dark); display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
                <i class="fa-solid fa-flag-checkered" style="color: #ff8a5c;"></i>
                <span id="dash-target-amounts">Today's Revenue Goal: ₹15,000</span>
                <span id="dash-pulse-pace-badge" style="font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: 999px; background: #f1f5f9; color: #475569;">Checking pace...</span>
              </span>
              <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                <div style="display: inline-flex; align-items: center; gap: 3px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 999px; padding: 2px;">
                  ${[3000, 5000, 8000, 10000, 15000].map(amt => `<button type="button" class="dash-goal-preset-btn" data-goal-amt="${amt}" onclick="views.dashboard.setDailyGoalPreset(${amt})" style="border:none; background:transparent; color:#475569; font-size:10px; font-weight:800; padding:2px 7px; border-radius:999px; cursor:pointer;">₹${amt / 1000}K</button>`).join("")}
                </div>
                <span id="dash-target-badge" style="color: #ea580c; font-weight: 850; background: #fff5f2; border: 1px solid #ffd6cc; padding: 3px 11px; border-radius: 999px; font-size: 11px;">0% Met</span>
              </div>
            </div>
            <div class="dash-pulse-track-wrap" style="margin: 10px 0 6px; position: relative;">
              <span class="dash-pulse-tick" style="left: 25%;" title="25% Milestone"></span>
              <span class="dash-pulse-tick" style="left: 50%;" title="50% Milestone"></span>
              <span class="dash-pulse-tick" style="left: 75%;" title="75% Milestone"></span>
              <span id="dash-pulse-time-marker" title="Expected Shift Time Pace" style="position: absolute; left: 0%; top: -2px; bottom: -2px; width: 2px; background: #0f172a; border-radius: 2px; z-index: 3; opacity: 0.55; display: none;"></span>
              <div id="dash-target-bar" class="dash-pacing-progress-fill" style="width: 0%; height: 100%; background: linear-gradient(90deg, #ff8a5c 0%, #10b981 100%); border-radius: 99px; transition: width 0.4s ease;"></div>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 9.5px; font-weight: 750; color: #94a3b8; margin-bottom: 8px; padding: 0 2px;">
              <span>0%</span>
              <span>25%</span>
              <span>50%</span>
              <span>75%</span>
              <span>100% Goal</span>
            </div>
            <div id="dash-pulse-meta-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 8px;">
              <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:7px 10px; font-size:11px;">Achieved: <strong>₹0</strong></div>
              <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:7px 10px; font-size:11px;">Remaining: <strong>₹0</strong></div>
            </div>
          </div>

        </div>

        <!-- 3B. Month-End Projected Sales & Profit -->
        <div class="glass-card" style="padding: 14px 18px; border-radius: 16px; background: #ffffff; border: 1px solid #f0f3f9; display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
            <span style="font-size: 13px; font-weight: 850; color: var(--text-dark); display: flex; align-items: center; gap: 7px;">
              <i class="fa-solid fa-rocket" style="color: #2563eb;"></i> Month-End Projected Sales &amp; Profit
            </span>
            <span id="dash-month-proj-sub" style="font-size: 11px; color: var(--text-muted); font-weight: 700;">Calculating month run-rate...</span>
          </div>
          <div id="dash-floor-table-matrix" class="dash-floor-table-matrix"></div>
        </div>

        <!-- 4. Performance & Collections Row (2-Column Grid: 62% / 38%) -->
        <div id="dash-sec-charts" class="dash-charts-row dash-sec-anchor" style="display: grid; grid-template-columns: 1.6fr 1fr; gap: 14px;">
          
          <!-- Main Chart: 7-Day Trend / Profit Mix / Hourly Rush -->
          <div class="glass-card dash-chart-card" style="padding: 18px 20px; border-radius: 18px; background: #ffffff; border: 1px solid #e2e8f0;">
            <div class="dash-chart-header" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
              <div class="dash-chart-title" style="font-size: 14px; font-weight: 850; color: var(--text-dark); display: flex; align-items: center; gap: 8px;">
                <i class="fa-solid fa-chart-line" style="color: #2563eb;"></i> 
                <span id="dash-chart-title-text">Revenue Trajectory</span>
              </div>
              <div class="dash-chart-toggle-group" style="display: flex; gap: 5px; align-items: center; flex-wrap: wrap;">
                <button type="button" id="dash-chart-profit-toggle" class="dash-profit-toggle-btn ${this.showChartProfitOverlay ? 'active' : ''}" onclick="views.dashboard.toggleChartProfitOverlay()" title="Show/Hide Dish Profit overlay on chart">
                  <i class="fa-solid fa-coins"></i> + Profit
                </button>
                <button class="dash-chart-toggle-btn ${this.activeChartMode === 'trend' ? 'active' : ''}" data-mode="trend" onclick="views.dashboard.setChartMode('trend')">7-Day Trend</button>
                <button class="dash-chart-toggle-btn ${this.activeChartMode === 'profitMix' ? 'active' : ''}" data-mode="profitMix" onclick="views.dashboard.setChartMode('profitMix')">Sales vs Profit</button>
                <button class="dash-chart-toggle-btn ${this.activeChartMode === 'hourlyRush' ? 'active' : ''}" data-mode="hourlyRush" onclick="views.dashboard.setChartMode('hourlyRush')">Hourly Sales</button>
                <button class="dash-chart-toggle-btn ${this.activeChartMode === 'hourlyOrders' ? 'active' : ''}" data-mode="hourlyOrders" onclick="views.dashboard.setChartMode('hourlyOrders')">Hourly Bills</button>
                <button class="dash-chart-toggle-btn ${this.activeChartMode === 'monthly' ? 'active' : ''}" data-mode="monthly" onclick="views.dashboard.setChartMode('monthly')">30-Day</button>
              </div>
            </div>
            <div id="dash-chart-summary-strip" class="dash-chart-summary-strip">
              <div class="dash-chart-stat-chip"><span>Total</span><strong>₹0</strong></div>
              <div class="dash-chart-stat-chip"><span>Average</span><strong>₹0</strong></div>
              <div class="dash-chart-stat-chip"><span>Best Peak</span><strong>--</strong></div>
              <div class="dash-chart-stat-chip"><span>Dish Profit</span><strong style="color:#059669;">₹0</strong></div>
            </div>
            <div class="dash-chart-canvas-wrap" style="height: 255px; width: 100%;">
              <canvas id="salesTrendsChartCanvas"></canvas>
            </div>
          </div>

          <!-- Payment Split & Fulfillment Channels Card -->
          <div class="glass-card dash-chart-card" style="padding: 18px 20px; border-radius: 18px; background: #ffffff; border: 1px solid #e2e8f0;">
            <div class="dash-chart-header" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
              <div class="dash-chart-title" style="font-size: 14px; font-weight: 850; color: var(--text-dark); display: flex; align-items: center; gap: 8px;">
                <i class="fa-solid fa-wallet" style="color: #10b981;"></i> Collections & Channels
              </div>
              <div class="dash-heat-controls">
                <button type="button" class="dash-mini-seg-btn ${this.collectionsDoughnutMode === 'payments' ? 'active' : ''}" data-col-mode="payments" onclick="views.dashboard.setCollectionsDoughnutMode('payments')">Payments</button>
                <button type="button" class="dash-mini-seg-btn ${this.collectionsDoughnutMode === 'channels' ? 'active' : ''}" data-col-mode="channels" onclick="views.dashboard.setCollectionsDoughnutMode('channels')">Channels</button>
              </div>
            </div>
            <div class="dash-doughnut-box">
              <canvas id="paymentPieChartCanvas"></canvas>
              <div id="dash-payment-center" class="dash-doughnut-center">
                <strong>₹0</strong>
                <span>0 Bills</span>
              </div>
            </div>
            <div id="dash-payment-pills" class="dash-pay-pills-row">
              <!-- Live payment / channel percentage pills -->
            </div>

            <!-- Fulfillment Channels Progress -->
            <div style="display: flex; flex-direction: column; gap: 10px; margin-top: 14px; padding-top: 12px; border-top: 1px solid #f0f3f9;">
              <div>
                <div style="display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 750; color: var(--text-dark);">
                  <span><i class="fa-solid fa-chair" style="color: #2563eb; margin-right: 4px;"></i> Dine-in (<span id="channel-dine-count">0 orders</span>)</span>
                  <span id="channel-dine-sales" style="color: #2563eb; font-weight: 850;">₹0</span>
                </div>
                <div class="dash-pacing-progress-bg" style="margin-top: 4px; height: 6px; background: #f1f5f9; border-radius: 6px; overflow: hidden;">
                  <div id="channel-dine-bar" class="dash-pacing-progress-fill" style="width: 0%; height: 100%; background: #2563eb; border-radius: 6px; transition: width 0.3s ease;"></div>
                </div>
              </div>
              <div>
                <div style="display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 750; color: var(--text-dark);">
                  <span><i class="fa-solid fa-bag-shopping" style="color: #10b981; margin-right: 4px;"></i> Takeaway (<span id="channel-take-count">0 orders</span>)</span>
                  <span id="channel-take-sales" style="color: #059669; font-weight: 850;">₹0</span>
                </div>
                <div class="dash-pacing-progress-bg" style="margin-top: 4px; height: 6px; background: #f1f5f9; border-radius: 6px; overflow: hidden;">
                  <div id="channel-take-bar" class="dash-pacing-progress-fill" style="width: 0%; height: 100%; background: #10b981; border-radius: 6px; transition: width 0.3s ease;"></div>
                </div>
              </div>
              <div>
                <div style="display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 750; color: var(--text-dark);">
                  <span><i class="fa-solid fa-motorcycle" style="color: #f59e0b; margin-right: 4px;"></i> Delivery (<span id="channel-del-count">0 orders</span>)</span>
                  <span id="channel-del-sales" style="color: #d97706; font-weight: 850;">₹0</span>
                </div>
                <div class="dash-pacing-progress-bg" style="margin-top: 4px; height: 6px; background: #f1f5f9; border-radius: 6px; overflow: hidden;">
                  <div id="channel-del-bar" class="dash-pacing-progress-fill" style="width: 0%; height: 100%; background: #f59e0b; border-radius: 6px; transition: width 0.3s ease;"></div>
                </div>
              </div>
            </div>
          </div>

        </div>

        <!-- 5. Operational Intelligence Row (2-Column Grid: 50% / 50%) -->
        <div id="dash-sec-ops" style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;" class="dash-menu-stock-grid dash-sec-anchor">
          
          <!-- Best Selling Menu Items Leaderboard -->
          <div class="glass-card dash-card-box" style="padding: 18px 20px; border-radius: 18px; background: #ffffff; border: 1px solid #e2e8f0;">
            <div class="dash-card-box-header" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
              <h3 style="font-size: 14px; font-weight: 850; color: var(--text-dark); margin: 0; display: flex; align-items: center; gap: 8px;">
                <i class="fa-solid fa-crown" style="color: #f59e0b;"></i> Best Selling Menu Items
              </h3>
              <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                <button class="dash-chart-toggle-btn active dash-leader-sort-btn" data-sort="qty" onclick="views.dashboard.setBestSellerSort('qty')">By Qty</button>
                <button class="dash-chart-toggle-btn dash-leader-sort-btn" data-sort="rev" onclick="views.dashboard.setBestSellerSort('rev')">By Revenue</button>
                <button class="dash-chart-toggle-btn dash-leader-sort-btn" data-sort="profit" onclick="views.dashboard.setBestSellerSort('profit')">By Profit</button>
                <button class="dash-chart-toggle-btn dash-leader-sort-btn" data-sort="lowmargin" onclick="views.dashboard.setBestSellerSort('lowmargin')">Low Margin</button>
                <button class="dash-chart-toggle-btn dash-leader-sort-btn" data-sort="category" onclick="views.dashboard.setBestSellerSort('category')">By Category</button>
                <button class="dash-chart-toggle-btn dash-leader-sort-btn" data-sort="zerosale" onclick="views.dashboard.setBestSellerSort('zerosale')">0-Sale</button>
              </div>
            </div>
            <div class="dash-bestseller-toolbar">
              <input type="text" id="dash-bestseller-search" class="dash-bestseller-search" placeholder="Search dish or category..." value="${window.escapeHtml(this.bestSellerSearch || '')}" oninput="views.dashboard.setBestSellerSearch(this.value)">
              <button type="button" id="dash-bestseller-toggle-btn" class="dash-mini-seg-btn" style="background:#f1f5f9; border:1px solid #e2e8f0; padding:6px 10px;" onclick="views.dashboard.toggleBestSellerShowAll()">${this.bestSellerShowAll ? 'Show Top 5' : 'Show All'}</button>
            </div>
            <div id="dash-bestseller-summary" class="dash-bestseller-summary"></div>
            <div id="dash-best-sellers-list" style="display: flex; flex-direction: column; gap: 8px; max-height: 410px; overflow-y: auto;">
              <!-- Injected dynamically -->
            </div>
          </div>

          <!-- Swiggy & Zomato Margin + Quick Manual Weekly Payout Hub (Merged) -->
          <div style="display: flex; flex-direction: column; height: 100%;">
            <div class="glass-card dash-card-box" id="dash-agg-hub-card" style="padding: 18px 20px; border-radius: 18px; background: #ffffff; border: 1px solid #f0f3f9; flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: 12px;">
              <div>
                <div class="dash-card-box-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; gap: 8px; flex-wrap: wrap;">
                  <h3 style="font-size: 14px; font-weight: 850; color: var(--text-dark); margin: 0; display: flex; align-items: center; gap: 8px;">
                    <i class="fa-solid fa-motorcycle" style="color: #ea580c;"></i> Swiggy &amp; Zomato Margin Hub
                  </h3>
                  <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                    <span id="dash-inventory-badge" class="dash-tag tag-neutral">0 Pending</span>
                    <button type="button" onclick="views.dashboard.openAggAnalyticsTab()" class="btn btn-secondary" style="height: 26px; padding: 0 9px; font-size: 10.5px; font-weight: 800; border-radius: 8px; background: #fff7ed; color: #c2410c; border: 1px solid #fed7aa; cursor: pointer;" title="Open full Swiggy &amp; Zomato Settlement History">
                      History →
                    </button>
                  </div>
                </div>
                <div id="dash-agg-hub-body" style="display: flex; flex-direction: column; gap: 11px;">
                  <!-- Injected dynamically by renderAggregatorDashboardHub() -->
                </div>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-top: 10px; border-top: 1px dashed #e2e8f0; flex-wrap: wrap;">
                <span id="dash-agg-last-hint" style="font-size: 11px; font-weight: 700; color: #64748b;">🛵 Cost added daily · Payout sets true margin</span>
              </div>
            </div>
          </div>

        </div>

        <!-- 6. Recent Register Bills Stream (Searchable & Filterable) -->
        <div id="dash-sec-bills" class="glass-card dash-stream-card dash-sec-anchor" style="padding: 18px 20px; border-radius: 18px; background: #ffffff; border: 1px solid #e2e8f0;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <h3 style="font-size: 14px; font-weight: 850; color: var(--text-dark); margin: 0; display: flex; align-items: center; gap: 8px;">
                <i class="fa-solid fa-clock-rotate-left" style="color: #2563eb;"></i> Live Register Bills Stream
              </h3>
              <span class="dash-tag tag-neutral" id="dash-recent-count-tag">Showing 0 Bills</span>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div style="position: relative; display: inline-flex; align-items: center;">
                <input type="text" id="dash-recent-search-input" class="dash-search-input" placeholder="Search #, dish, phone, mode..." value="${window.escapeHtml(this.recentBillsSearchQuery || '')}" oninput="views.dashboard.onSearchBills(this.value)">
                <button type="button" id="dash-search-clear-btn" onclick="document.getElementById('dash-recent-search-input').value=''; views.dashboard.onSearchBills('');" title="Clear Search" style="display: ${this.recentBillsSearchQuery ? 'inline-block' : 'none'}; position: absolute; right: 10px; background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 12px; padding: 0;">
                  <i class="fa-solid fa-circle-xmark"></i>
                </button>
              </div>
              <a href="#counter" class="btn btn-secondary" style="height: 32px; padding: 0 12px; font-size: 11.5px; font-weight: 800; border-radius: 10px; text-decoration: none; display: inline-flex; align-items: center; gap: 5px;">
                All History <i class="fa-solid fa-chevron-right" style="font-size: 10px;"></i>
              </a>
            </div>
          </div>

          <div class="dash-stream-controls">
            <div class="dash-coach-filters" role="group" aria-label="Stream Status Filter">
              <button type="button" class="dash-mini-seg-btn ${this.recentBillsFilter === 'all' ? 'active' : ''}" data-bill-filter="all" onclick="views.dashboard.setRecentBillsFilter('all')">All</button>
              <button type="button" class="dash-mini-seg-btn ${this.recentBillsFilter === 'active' ? 'active' : ''}" data-bill-filter="active" onclick="views.dashboard.setRecentBillsFilter('active')">Active KDS</button>
              <button type="button" class="dash-mini-seg-btn ${this.recentBillsFilter === 'completed' ? 'active' : ''}" data-bill-filter="completed" onclick="views.dashboard.setRecentBillsFilter('completed')">Completed</button>
              <button type="button" class="dash-mini-seg-btn ${this.recentBillsFilter === 'upi' ? 'active' : ''}" data-bill-filter="upi" onclick="views.dashboard.setRecentBillsFilter('upi')">UPI</button>
              <button type="button" class="dash-mini-seg-btn ${this.recentBillsFilter === 'cash' ? 'active' : ''}" data-bill-filter="cash" onclick="views.dashboard.setRecentBillsFilter('cash')">Cash</button>
              <button type="button" class="dash-mini-seg-btn ${this.recentBillsFilter === 'agg' ? 'active' : ''}" data-bill-filter="agg" onclick="views.dashboard.setRecentBillsFilter('agg')">Swiggy/Zomato</button>
            </div>
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <div class="dash-heat-controls">
                <button type="button" class="dash-mini-seg-btn ${this.recentBillsSort === 'latest' ? 'active' : ''}" data-bill-sort="latest" onclick="views.dashboard.setRecentBillsSort('latest')">Latest</button>
                <button type="button" class="dash-mini-seg-btn ${this.recentBillsSort === 'highest' ? 'active' : ''}" data-bill-sort="highest" onclick="views.dashboard.setRecentBillsSort('highest')">Highest ₹</button>
              </div>
              <button type="button" id="dash-recent-toggle-all-btn" class="dash-mini-seg-btn" style="background:#f1f5f9; border:1px solid #e2e8f0; padding:5px 10px;" onclick="views.dashboard.toggleRecentBillsShowAll()">${this.recentBillsShowAll ? 'Show Top 8' : 'Show All'}</button>
            </div>
          </div>

          <div id="dash-stream-summary" class="dash-stream-summary"></div>

          <div id="dash-recent-orders-list" style="display: flex; flex-direction: column; gap: 8px; width: 100%; max-height: 520px; overflow-y: auto;">
            <!-- Injected dynamically -->
          </div>
        </div>

      </div>
    `;

    // Bind Refresh button
    const btnRefresh = document.getElementById("dash-btn-refresh");
    if (btnRefresh) {
      btnRefresh.addEventListener("click", () => {
        this.calculateAndRenderMetrics();
        window.showToast("Executive metrics refreshed successfully!", "info");
      });
    }

    // Bind Set Target button
    const btnSetTarget = document.getElementById("dash-btn-set-target");
    if (btnSetTarget) {
      btnSetTarget.addEventListener("click", () => {
        const curSettings = window.db.get("settings") || {};
        const curTarget = Number(curSettings.dailySalesTarget) || 15000;
        window.customModal.prompt({
          title: "Daily Revenue Target",
          label: "Enter Daily Revenue Target (₹):",
          value: curTarget,
          type: "number",
          min: 100,
          confirmText: "Save Target",
          onSubmit: (newTarget) => {
            const num = Number(newTarget);
            if (!newTarget || isNaN(num) || num <= 0) {
              window.showToast("Please enter a valid target amount.", "warning");
              return false;
            }
            curSettings.dailySalesTarget = num;
            window.db.set("settings", curSettings);
            this.calculateAndRenderMetrics();
            window.showToast(`Daily revenue goal set to ${curSettings.currencySymbol || "₹"}${num.toLocaleString("en-IN")}`, "success");
            return true;
          }
        });
      });
    }

    // Start live clock & shifts
    this.startLiveClock();

    // Start auto-refresh
    this.startAutoRefresh();

    // Render initial denomination calculator inputs
    this.renderDenominationInputs();

    // Calculate metrics
    this.calculateAndRenderMetrics();
  },

  startLiveClock() {
    const update = () => {
      const now = new Date();
      const clockEl = document.getElementById("dash-live-clock");
      if (clockEl) {
        clockEl.innerHTML = `<i class="fa-regular fa-clock" style="color: #2563eb;"></i> ${now.toLocaleTimeString("en-IN", { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
      }

      // Check shift status (1:00 PM to 11:50 PM operational)
      const currentHour = now.getHours();
      const totalMins = currentHour * 60 + now.getMinutes();
      const shiftEl = document.getElementById("dash-shift-indicator");
      if (shiftEl) {
        if (totalMins >= 780 && totalMins <= 1430) {
          let shiftName = "Live Shift Active";
          if (currentHour >= 19 && currentHour < 22) shiftName = "🔥 Dinner Rush Active";
          else if (currentHour >= 22) shiftName = "🌙 Late Night Rush";
          else if (currentHour >= 13 && currentHour < 17) shiftName = "☀️ Lunch Shift Active";

          shiftEl.className = "dash-shift-live-pill shift-open";
          shiftEl.innerHTML = `<i class="fa-solid fa-circle"></i> <span>${shiftName} (1:00 PM – 11:50 PM)</span>`;
        } else {
          shiftEl.className = "dash-shift-live-pill shift-closed";
          shiftEl.innerHTML = `<i class="fa-solid fa-moon" style="font-size: 10px;"></i> <span>Off-Hours (1:00 PM – 11:50 PM)</span>`;
        }
      }
    };
    update();
    this.clockInterval = setInterval(update, 1000);
  },

  toggleAutoRefresh() {
    this.autoRefreshEnabled = !this.autoRefreshEnabled;
    const btn = document.getElementById("dash-autorefresh-btn");
    const icon = document.getElementById("dash-refresh-icon");
    const text = document.getElementById("dash-countdown-text");

    if (this.autoRefreshEnabled) {
      if (btn) btn.classList.add("active");
      if (icon) icon.className = "fa-solid fa-arrows-rotate fa-spin";
      if (text) text.textContent = "Auto 30s";
      this.startAutoRefresh();
      window.showToast("Real-time 30s auto-refresh enabled.", "info");
    } else {
      if (btn) btn.classList.remove("active");
      if (icon) icon.className = "fa-solid fa-pause";
      if (text) text.textContent = "Paused";
      if (this.autoRefreshTimer) clearInterval(this.autoRefreshTimer);
      if (this.countdownInterval) clearInterval(this.countdownInterval);
      window.showToast("Auto-refresh paused.", "info");
    }
  },

  startAutoRefresh() {
    if (this.autoRefreshTimer) clearInterval(this.autoRefreshTimer);
    if (this.countdownInterval) clearInterval(this.countdownInterval);
    if (!this.autoRefreshEnabled) return;

    this.autoRefreshCountdown = 30;
    this.countdownInterval = setInterval(() => {
      this.autoRefreshCountdown--;
      const text = document.getElementById("dash-countdown-text");
      if (text && this.autoRefreshEnabled) {
        text.textContent = `Auto ${this.autoRefreshCountdown}s`;
      }
      if (this.autoRefreshCountdown <= 0) {
        this.autoRefreshCountdown = 30;
        this.calculateAndRenderMetrics();
      }
    }, 1000);
  },

  getFilteredOrders() {
    const orders = window.db.get("orders") || [];
    const { todayStr, yesterdayStr, weekStartStr, monthStartStr } = this.getTimeframeDates();

    if (this.selectedTimeframe === "yesterday") {
      return orders.filter(o => this.getOrderLocalDateStr(o) === yesterdayStr);
    } else if (this.selectedTimeframe === "week") {
      return orders.filter(o => {
        const dStr = this.getOrderLocalDateStr(o);
        return dStr && dStr >= weekStartStr && dStr <= todayStr;
      });
    } else if (this.selectedTimeframe === "month") {
      return orders.filter(o => {
        const dStr = this.getOrderLocalDateStr(o);
        return dStr && dStr >= monthStartStr && dStr <= todayStr;
      });
    } else if (this.selectedTimeframe === "custom" && this.customStartDate && this.customEndDate) {
      return orders.filter(o => {
        const dStr = this.getOrderLocalDateStr(o);
        return dStr && dStr >= this.customStartDate && dStr <= this.customEndDate;
      });
    } else {
      return orders.filter(o => this.getOrderLocalDateStr(o) === todayStr);
    }
  },

  openNetProfitBreakdownModal() {
    const b = this.lastProfitBreakdown;
    if (!b) return;
    const c = b.currencySymbol || "₹";
    const fmt = (n) => `${n < 0 ? "-" : ""}${c}${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;
    const isSurplus = b.rawNetProfit >= 0;

    const bodyHtml = `
      <div style="display:flex; flex-direction:column; gap:12px;">
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:12px; padding:12px;">
            <div style="font-size:11px; font-weight:700; color:#15803d; text-transform:uppercase;">Dish Profit Earned</div>
            <div style="font-size:20px; font-weight:900; color:#059669; margin-top:2px;">${fmt(b.grossDishProfit)}</div>
            <div style="font-size:11px; color:#475569; margin-top:2px;">Direct Sales ${fmt(b.grossSales)}${b.settledPayout > 0 ? ` + Payout ${fmt(b.settledPayout)}` : ""} − Direct COGS ${fmt(b.directCOGS !== undefined ? b.directCOGS : b.actualCOGS)}</div>
          </div>
          <div style="background:${isSurplus ? "#ecfdf5" : "#fff7ed"}; border:1px solid ${isSurplus ? "#a7f3d0" : "#fed7aa"}; border-radius:12px; padding:12px;">
            <div style="font-size:11px; font-weight:700; color:${isSurplus ? "#059669" : "#c2410c"}; text-transform:uppercase;">${isSurplus ? "Pure Net Profit" : "Left to Breakeven"}</div>
            <div style="font-size:20px; font-weight:900; color:${isSurplus ? "#059669" : "#ea580c"}; margin-top:2px;">${isSurplus ? fmt(b.rawNetProfit) : fmt(b.remainingToPositive)}</div>
            <div style="font-size:11px; color:#475569; margin-top:2px;">${b.coveragePct}% of Total Exp covered</div>
          </div>
        </div>

        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:12px 14px; display:flex; flex-direction:column; gap:7px; font-size:12.5px;">
          <div style="display:flex; justify-content:space-between;"><span>1. Direct POS Sales (${window.escapeHtml(b.periodLabel)})</span><strong>${fmt(b.grossSales)}</strong></div>
          ${b.settledPayout > 0 ? `<div style="display:flex; justify-content:space-between;"><span>1b. Swiggy / Zomato Payouts Logged</span><strong style="color:#ea580c;">+${fmt(b.settledPayout)}</strong></div>` : ""}
          <div style="display:flex; justify-content:space-between;"><span>2. Less Direct POS Food Cost (COGS)</span><strong style="color:#b45309;">−${fmt(b.directCOGS !== undefined ? b.directCOGS : b.actualCOGS)}</strong></div>
          <div style="display:flex; justify-content:space-between; border-top:1px dashed #cbd5e1; padding-top:6px;"><strong>= Dish Profit (Earned)</strong><strong style="color:#059669;">${fmt(b.grossDishProfit)}</strong></div>
          <div style="display:flex; justify-content:space-between;"><span>3. Fixed Overhead (${b.dashDays}d)</span><strong>${fmt(b.fixedOverhead)}</strong></div>
          <div style="display:flex; justify-content:space-between;"><span>4. Logged Expenses</span><strong>${fmt(b.loggedExpenses)}</strong></div>
          ${b.aggregatorCOGS > 0 ? `<div style="display:flex; justify-content:space-between;"><span>4b. Swiggy / Zomato Food Cost (COGS)</span><strong style="color:#ea580c;">+${fmt(b.aggregatorCOGS)}</strong></div>` : ""}
          ${b.enableCarryForward ? `<div style="display:flex; justify-content:space-between;"><span>5. Month Prev Days Carry-Forward</span><strong style="color:${b.carryForwardBalance >= 0 ? "#059669" : "#dc2626"};">${b.carryForwardBalance >= 0 ? `−${fmt(b.carryForwardBalance)} Surplus` : `+${fmt(Math.abs(b.carryForwardBalance))} Due`}</strong></div>` : ""}
          <div style="display:flex; justify-content:space-between; border-top:1px dashed #cbd5e1; padding-top:6px;"><strong>= Total Expenses to Cover</strong><strong style="color:#dc2626;">${fmt(b.totalCombinedRounded)}</strong></div>
          <div style="display:flex; justify-content:space-between; border-top:1.5px solid #cbd5e1; padding-top:7px; font-size:13.5px;">
            <strong>True Net Profit</strong>
            <strong style="color:${isSurplus ? "#059669" : "#dc2626"};">${fmt(b.rawNetProfit)}</strong>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px; color:#475569;">
            <span>Monthly Profit Balance (vs ${fmt(b.monthlyFixedTotal)}/mo)</span>
            <strong style="color:${b.monthlyProfitBalance >= 0 ? "#059669" : "#7c3aed"};">${fmt(b.monthlyProfitBalance)}</strong>
          </div>
        </div>
      </div>
    `;

    window.customModal.show({
      title: `Net Profit & Expense Breakdown (${b.periodLabel})`,
      bodyHtml,
      confirmText: "Open Business 360°",
      cancelText: "Close",
      onConfirm: () => {
        if (window.businessIntel) {
          const p = (this.selectedTimeframe === "week" || this.selectedTimeframe === "month") ? this.selectedTimeframe : "today";
          window.businessIntel.openBusiness360Modal(p, "expenses");
        }
        return false;
      }
    });
  },

  setBreakevenViewMode(mode) {
    this.breakevenViewMode = mode || "overview";
    document.querySelectorAll(".dash-be-mode-btn").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-be-mode") === this.breakevenViewMode);
    });
    document.querySelectorAll(".dash-be-pane[data-be-pane]").forEach(pane => {
      if (pane.getAttribute("data-be-pane") === this.breakevenViewMode) {
        pane.removeAttribute("hidden");
      } else {
        pane.setAttribute("hidden", "");
      }
    });
    this.renderBreakevenWaterfallAndSimulator();
  },

  renderBreakevenWaterfallAndSimulator() {
    const b = this.lastProfitBreakdown;
    const m = this.lastBeMetrics;
    if (!b || !m) return;
    const c = b.currencySymbol || "₹";
    const fmt = (n) => `${n < 0 ? "-" : ""}${c}${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;

    // 1. Render Carry-Forward Waterfall & Monthly Pool Split
    const wfEl = document.getElementById("dash-be-waterfall-body");
    if (wfEl) {
      const bk = m.breakdown || { rent: 0, salaries: 0, utilities: 0, other: 0 };
      const poolTotal = Math.max(1, m.monthlyFixedTotal || 0);
      const segments = [
        { label: "Rent", val: Number(bk.rent) || 0, color: "#2563eb" },
        { label: "Staff Salaries", val: Number(bk.salaries) || 0, color: "#7c3aed" },
        { label: "Electricity & Gas", val: Number(bk.utilities) || 0, color: "#f59e0b" },
        { label: "Other Fixed", val: Number(bk.other) || 0, color: "#64748b" }
      ];
      const carrySub = !b.enableCarryForward
        ? "Only used in Today view"
        : (b.carryForwardBalance >= 0 ? "Saved from earlier days" : "Unpaid due from earlier days");

      wfEl.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:12px;">
          <div class="dash-be-waterfall-row">
            <div class="dash-be-wf-step">
              <span class="dash-be-wf-lbl">Step 1 · Fixed Share (${b.dashDays}d)</span>
              <strong class="dash-be-wf-val">${fmt(b.fixedOverhead)}</strong>
              <small style="font-size:10.5px; color:#64748b;">${fmt(m.dailyFixedCost)} per day</small>
            </div>
            <span class="dash-be-op">${b.enableCarryForward && b.carryForwardBalance >= 0 ? "−" : "+"}</span>
            <div class="dash-be-wf-step">
              <span class="dash-be-wf-lbl">Step 2 · Earlier Days</span>
              <strong class="dash-be-wf-val" style="color:${b.carryForwardBalance >= 0 ? "#059669" : "#dc2626"};">${b.enableCarryForward ? fmt(Math.abs(b.carryForwardBalance)) : "—"}</strong>
              <small style="font-size:10.5px; color:#64748b;">${carrySub}</small>
            </div>
            <span class="dash-be-op">+</span>
            <div class="dash-be-wf-step">
              <span class="dash-be-wf-lbl">Step 3 · Cash Expenses</span>
              <strong class="dash-be-wf-val" style="color:#dc2626;">${fmt(b.loggedExpenses)}</strong>
              <small style="font-size:10.5px; color:#64748b;">Extra shop bills</small>
            </div>
            <span class="dash-be-op">vs</span>
            <div class="dash-be-wf-step">
              <span class="dash-be-wf-lbl">Step 4 · Dish Profit Earned</span>
              <strong class="dash-be-wf-val" style="color:#059669;">${fmt(b.grossDishProfit)}</strong>
              <small style="font-size:10.5px; color:#64748b;">Sales minus food cost (${Math.round(b.grossMarginRate * 100)}%)</small>
            </div>
            <span class="dash-be-op">=</span>
            <div class="dash-be-wf-step result ${b.rawNetProfit < 0 ? "negative" : ""}">
              <span class="dash-be-wf-lbl">${b.rawNetProfit >= 0 ? "Final · Pocket Profit" : "Final · Left to Cover"}</span>
              <strong class="dash-be-wf-val" style="color:${b.rawNetProfit >= 0 ? "#059669" : "#dc2626"};">${b.rawNetProfit >= 0 ? `+${fmt(b.rawNetProfit)}` : fmt(b.remainingToPositive)}</strong>
              <small style="font-size:10.5px; color:#475569;">${b.rawNetProfit >= 0 ? "All costs paid today!" : "Needed to hit ₹0 loss"}</small>
            </div>
          </div>

          <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; padding:10px 14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:7px; flex-wrap:wrap; gap:6px;">
              <span style="font-size:11.5px; font-weight:800; color:#0f172a;">Where Your Monthly ${fmt(m.monthlyFixedTotal)} Goes (Daily Cost = ${fmt(m.dailyFixedCost)})</span>
              <button type="button" onclick="views.reports && views.reports.openFixedOverheadModal()" style="border:none; background:#eff6ff; color:#2563eb; font-size:10.5px; font-weight:800; padding:3px 9px; border-radius:7px; cursor:pointer;">Edit Monthly Split</button>
            </div>
            <div class="dash-be-pool-bar">
              ${m.monthlyFixedTotal > 0 ? segments.filter(s => s.val > 0).map(s => `
                <div title="${s.label}: ${fmt(s.val)}/mo" style="width:${((s.val / poolTotal) * 100).toFixed(1)}%; background:${s.color};"></div>
              `).join("") : `<div style="width:100%; background:#e2e8f0;"></div>`}
            </div>
            <div class="dash-be-pool-legend">
              ${segments.map(s => `
                <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${s.color};margin-right:4px;"></span>${s.label}: <strong>${fmt(s.val)}/mo</strong> (${fmt(s.val / 30)}/day)</span>
              `).join("")}
            </div>
          </div>
        </div>
      `;
    }

    // 2. Render Live Interactive Extra-Bills Simulator & Target Profit Goal Solver
    const simEl = document.getElementById("dash-be-simulator-body");
    if (simEl) {
      const extraBills = Number(this.beSimExtraBills) || 0;
      const targetProfit = Number(this.beSimTargetProfit) || 2000;
      const aov = Math.max(50, b.aov || 250);
      simEl.innerHTML = `
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; gap:8px;">
            <span style="font-size:12px; font-weight:800; color:#0f172a;">
              <i class="fa-solid fa-bolt" style="color:#ea580c;"></i> If You Get More Bills (${window.escapeHtml(b.periodLabel)})
            </span>
            <span id="dash-be-sim-bill-tag" style="font-size:11.5px; font-weight:800; color:#ea580c; background:#fff7ed; border:1px solid #fed7aa; padding:2px 9px; border-radius:99px;">
              +${extraBills} bills (@ ${fmt(aov)} avg)
            </span>
          </div>
          <input type="range" id="dash-be-sim-bills" min="0" max="40" step="1" value="${extraBills}" oninput="views.dashboard.updateBreakevenSimulator(this.value)" style="width:100%; accent-color:#ea580c; cursor:pointer; margin:4px 0;">
          <div class="dash-be-preset-row">
            <button type="button" class="dash-be-preset-btn" onclick="views.dashboard.applySimPreset(0)">Now (0)</button>
            <button type="button" class="dash-be-preset-btn" onclick="views.dashboard.applySimPreset(5)">+5 Bills</button>
            <button type="button" class="dash-be-preset-btn" onclick="views.dashboard.applySimPreset(10)">+10 Bills</button>
            <button type="button" class="dash-be-preset-btn" onclick="views.dashboard.applySimPreset(20)">+20 Bills</button>
          </div>
          <div class="dash-be-goal-solver">
            <span>Goal: Want <strong>Net Profit</strong> of ₹</span>
            <input type="number" id="dash-be-goal-profit-input" min="0" step="100" value="${targetProfit}" oninput="views.dashboard.updateGoalProfitSolver(this.value)" style="width:86px; height:30px; padding:0 8px; font-size:12px; font-weight:800; border-radius:8px;">
            <span id="dash-be-goal-profit-answer" style="color:#059669;">Calculating...</span>
          </div>
        </div>
        <div id="dash-be-sim-results" class="dash-be-sim-cards"></div>
      `;
      this.updateBreakevenSimulator(extraBills);
      this.updateGoalProfitSolver(targetProfit);
    }
  },

  applySimPreset(extraBills) {
    const slider = document.getElementById("dash-be-sim-bills");
    if (slider) slider.value = extraBills;
    this.updateBreakevenSimulator(extraBills);
  },

  updateGoalProfitSolver(targetProfitVal) {
    const targetProfit = Math.max(0, Number(targetProfitVal) || 0);
    this.beSimTargetProfit = targetProfit;
    const b = this.lastProfitBreakdown;
    const ansEl = document.getElementById("dash-be-goal-profit-answer");
    if (!b || !ansEl) return;
    const aov = Math.max(50, b.aov || 250);
    const profitPerBill = Math.max(10, aov * (b.grossMarginRate || 0.62));
    const neededProfit = Math.max(0, targetProfit - b.rawNetProfit);
    const billsNeeded = Math.ceil(neededProfit / profitPerBill);
    const salesNeeded = Math.round(billsNeeded * aov);
    const c = b.currencySymbol || "₹";
    ansEl.innerHTML = neededProfit <= 0
      ? `✅ <strong>Already reached!</strong>`
      : `→ Need <strong>+${billsNeeded} more bills</strong> (~${c}${salesNeeded.toLocaleString("en-IN")} sales)`;
  },

  updateBreakevenSimulator(extraBillsVal) {
    const extraBills = Math.max(0, Number(extraBillsVal) || 0);
    this.beSimExtraBills = extraBills;
    const b = this.lastProfitBreakdown;
    if (!b) return;
    const c = b.currencySymbol || "₹";
    const fmt = (n) => `${n < 0 ? "-" : ""}${c}${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;

    const aov = Math.max(50, b.aov || 250);
    const addedSales = Math.round(extraBills * aov);
    const addedDishProfit = Math.round(addedSales * (b.grossMarginRate || 0.62));
    const projectedNet = b.rawNetProfit + addedDishProfit;
    const projectedMonthlyBal = b.monthlyProfitBalance + addedDishProfit;

    const tagEl = document.getElementById("dash-be-sim-bill-tag");
    if (tagEl) tagEl.textContent = `+${extraBills} bills (@ ${fmt(aov)} avg)`;

    const resEl = document.getElementById("dash-be-sim-results");
    if (resEl) {
      resEl.innerHTML = `
        <div class="dash-be-sim-box">
          <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase;">Extra Sales</div>
          <div style="font-size:15px; font-weight:900; color:#0284c7; margin-top:2px;">+${fmt(addedSales)}</div>
          <div style="font-size:10px; color:#64748b;">+${fmt(addedDishProfit)} pocket gain</div>
        </div>
        <div class="dash-be-sim-box">
          <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase;">Your Net Profit</div>
          <div style="font-size:15px; font-weight:900; color:${projectedNet >= 0 ? "#059669" : "#dc2626"}; margin-top:2px;">${projectedNet > 0 ? "+" : ""}${fmt(projectedNet)}</div>
          <div style="font-size:10px; color:#64748b;">${projectedNet >= 0 ? "Pure profit!" : `${fmt(Math.abs(projectedNet))} still left`}</div>
        </div>
        <div class="dash-be-sim-box">
          <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase;">Month End Impact</div>
          <div style="font-size:15px; font-weight:900; color:${projectedMonthlyBal >= 0 ? "#059669" : "#7c3aed"}; margin-top:2px;">${projectedMonthlyBal > 0 ? "+" : ""}${fmt(projectedMonthlyBal)}</div>
          <div style="font-size:10px; color:#64748b;">Out of ${fmt(b.monthlyFixedTotal)} fixed</div>
        </div>
      `;
    }
  },

  calculateAndRenderMetrics() {
    const orders = window.db.get("orders") || [];
    const products = window.db.get("products") || [];
    const categories = window.db.get("categories") || [];
    const expenses = window.db.get("expenses") || [];
    const settings = window.db.get("settings") || {};

    const currencySymbol = settings.currencySymbol || "₹";
    const { todayStr, yesterdayStr, weekStartStr, prevWeekStartStr, prevWeekEndStr, monthStartStr, prevMonthStartStr, prevMonthEndStr } = this.getTimeframeDates();

    const filteredOrders = this.getFilteredOrders();
    const validOrders = filteredOrders.filter(o => o.status !== "Cancelled");
    const cancelledOrders = filteredOrders.filter(o => o.status === "Cancelled");

    // Populate Dynamic Smart Insights Strip synced with selected timeframe
    const insightsStrip = document.getElementById("dash-smart-insights-strip");
    if (insightsStrip && window.businessIntel && typeof window.businessIntel.getSmartInsightCards === "function") {
      const intelPeriod = (this.selectedTimeframe === "week" || this.selectedTimeframe === "month") ? this.selectedTimeframe : "today";
      const cards = window.businessIntel.getSmartInsightCards(intelPeriod);
      insightsStrip.innerHTML = cards.map(c => {
        const pctMatch = `${c.value || ""} ${c.sub || ""}`.match(/(\d{1,3})%/);
        const barPct = pctMatch ? Math.min(100, Math.max(4, Number(pctMatch[1]) || 0)) : 65;
        return `
          <div class="dash-intel-card dash-intel-pro" onclick="window.businessIntel.openBusiness360Modal('${intelPeriod}', '${c.tab || 'overview'}')" title="Click to open ${window.escapeHtml(c.title)} in Business 360°" style="--intel-accent: ${c.color};">
            <div class="dash-intel-icon" style="color: ${c.color}; background: ${c.bg}; border: 1px solid ${c.color}22;">
              <i class="fa-solid ${c.icon}"></i>
            </div>
            <div class="dash-intel-body" style="min-width: 0; flex: 1;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                <div class="dash-intel-title">${window.escapeHtml(c.title)}</div>
                <span class="dash-intel-arrow" style="color:${c.color};"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
              </div>
              <div class="dash-intel-val" style="font-variant-numeric: tabular-nums;">${window.escapeHtml(c.value)}</div>
              <div class="dash-intel-sub">${window.escapeHtml(c.sub)}</div>
              <div style="height:3px; width:100%; background:#f1f5f9; border-radius:99px; overflow:hidden; margin-top:5px;">
                <div style="height:100%; width:${barPct}%; background:${c.color}; border-radius:99px; opacity:0.85;"></div>
              </div>
            </div>
          </div>
        `;
      }).join("");
    }

    // Dynamic label for Gross Sales
    let periodLabel = "Today's";
    if (this.selectedTimeframe === "yesterday") periodLabel = "Yesterday's";
    else if (this.selectedTimeframe === "week") periodLabel = "7-Day";
    else if (this.selectedTimeframe === "month") periodLabel = "This Month's";
    else if (this.selectedTimeframe === "custom") periodLabel = "Custom Period";

    const salesLabelEl = document.getElementById("dash-sales-label");
    if (salesLabelEl) salesLabelEl.textContent = `${periodLabel} Gross Sales`;

    // Gross Sales & Payment Mode Totals (Direct POS Bills Only — Swiggy/Zomato excluded from Sales/Bills)
    const isAggOrd = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const directFilteredOrders = filteredOrders.filter(o => !isAggOrd(o));
    const directValidOrders = validOrders.filter(o => !isAggOrd(o));

    let cashTotal = 0, cashOrdersCount = 0;
    let upiTotal = 0, upiOrdersCount = 0;
    let cardTotal = 0, cardOrdersCount = 0;
    let grossSales = 0;
    let flatDiscountTotal = 0;
    let totalItemsServed = 0;

    directValidOrders.forEach(o => {
      const amt = Number(o.total) || 0;
      grossSales += amt;
      flatDiscountTotal += (Number(o.discount) || 0);

      if (Array.isArray(o.items)) {
        o.items.forEach(i => { totalItemsServed += (i.quantity || 1); });
      }

      const pm = (o.paymentMethod || "Cash");
      if (pm === "Split" && o.splitDetails) {
        cashTotal += Number(o.splitDetails.cash) || 0;
        upiTotal += Number(o.splitDetails.upi) || 0;
        cardTotal += Number(o.splitDetails.card) || 0;
      } else if (pm === "Cash") {
        cashTotal += amt;
        cashOrdersCount++;
      } else if (pm === "Card") {
        cardTotal += amt;
        cardOrdersCount++;
      } else {
        upiTotal += amt;
        upiOrdersCount++;
      }
    });

    const salesValEl = document.getElementById("dash-sales-val");
    if (salesValEl) this.animateCounter(salesValEl, grossSales, currencySymbol);

    const dailyGoal = Number(settings.dailySalesTarget) || 15000;
    const goalMetPct = dailyGoal > 0 ? Math.min(100, Math.round((grossSales / dailyGoal) * 100)) : 0;
    const salesGoalPctEl = document.getElementById("dash-sales-goal-pct");
    const salesGoalBarEl = document.getElementById("dash-sales-goal-bar");
    if (salesGoalPctEl) salesGoalPctEl.textContent = `${goalMetPct}%`;
    if (salesGoalBarEl) salesGoalBarEl.style.width = `${goalMetPct}%`;

    const itemsSoldSub = document.getElementById("dash-items-sold-sub");
    if (itemsSoldSub) itemsSoldSub.textContent = `${totalItemsServed} items served across bills`;

    // Growth indicator comparison
    const growthEl = document.getElementById("dash-growth-indicator");
    if (growthEl) {
      let prevPeriodSales = 0;
      let compLabel = "vs prev";

      if (this.selectedTimeframe === "today") {
        // True Same-Hour Pace: compare today's direct sales vs yesterday's direct sales up to same time of day
        const now = this.getReferenceNow();
        const nowMins = now.getHours() * 60 + now.getMinutes();
        prevPeriodSales = orders
          .filter(o => {
            if (isAggOrd(o) || this.getOrderLocalDateStr(o) !== yesterdayStr || o.status === "Cancelled") return false;
            const dt = new Date(o.createdAt || o.date);
            if (isNaN(dt.getTime())) return true;
            return (dt.getHours() * 60 + dt.getMinutes()) <= nowMins;
          })
          .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
        compLabel = "same-time yday";
      } else if (this.selectedTimeframe === "yesterday") {
        const dayBefore = this.getReferenceNow();
        dayBefore.setDate(dayBefore.getDate() - 2);
        const dStr = this.getLocalDateStr(dayBefore);
        prevPeriodSales = orders
          .filter(o => !isAggOrd(o) && this.getOrderLocalDateStr(o) === dStr && o.status !== "Cancelled")
          .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
        compLabel = "vs day prior";
      } else if (this.selectedTimeframe === "week") {
        prevPeriodSales = orders
          .filter(o => {
            const dStr = this.getOrderLocalDateStr(o);
            return !isAggOrd(o) && dStr && dStr >= prevWeekStartStr && dStr <= prevWeekEndStr && o.status !== "Cancelled";
          })
          .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
        compLabel = "vs prev 7D";
      } else if (this.selectedTimeframe === "month") {
        prevPeriodSales = orders
          .filter(o => {
            const dStr = this.getOrderLocalDateStr(o);
            return !isAggOrd(o) && dStr && dStr >= prevMonthStartStr && dStr <= prevMonthEndStr && o.status !== "Cancelled";
          })
          .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
        compLabel = "vs prev month";
      }

      if (prevPeriodSales > 0) {
        const diffPct = Math.round(((grossSales - prevPeriodSales) / prevPeriodSales) * 100);
        const isUp = diffPct >= 0;
        growthEl.innerHTML = `
          <span class="dash-growth-tag ${isUp ? 'growth-up' : 'growth-down'}">
            <i class="fa-solid ${isUp ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'}"></i> ${isUp ? '+' : ''}${diffPct}% ${compLabel}
          </span>
        `;
      } else {
        growthEl.innerHTML = `<span class="dash-sub-pill pill-neutral"><i class="fa-solid fa-bowl-food"></i> ${totalItemsServed} Items</span>`;
      }
    }

    // Revenue Target Pacing Tracker
    let multiplier = 1;
    if (this.selectedTimeframe === "week") multiplier = 7;
    else if (this.selectedTimeframe === "month") multiplier = 30;
    else if (this.selectedTimeframe === "custom" && this.customStartDate && this.customEndDate) {
      const d1 = new Date(this.customStartDate);
      const d2 = new Date(this.customEndDate);
      const diffDays = Math.max(1, Math.round((d2 - d1) / 86400000) + 1);
      multiplier = diffDays;
    }

    const baseTarget = Number(settings.dailySalesTarget) || 15000;
    const targetGoal = baseTarget * multiplier;
    const targetPct = targetGoal > 0 ? Math.min(100, Math.round((grossSales / targetGoal) * 100)) : 0;

    const targetBadgeEl = document.getElementById("dash-target-badge");
    const cardGoalPill = document.getElementById("dash-card-goal-pill");
    const targetAmountsEl = document.getElementById("dash-target-amounts");
    const targetBarEl = document.getElementById("dash-target-bar");
    const projectedCloseEl = document.getElementById("dash-target-projected");
    const pulseGoalBoxEl = document.getElementById("dash-pulse-goal-box");

    if (targetBadgeEl) {
      targetBadgeEl.textContent = targetPct >= 100 ? `✓ ${targetPct}% Goal Met` : `${targetPct}% Met`;
      if (targetPct >= 100) {
        targetBadgeEl.style.background = "#dcfce7";
        targetBadgeEl.style.color = "#15803d";
        targetBadgeEl.style.borderColor = "#86efac";
      } else if (targetPct >= 65) {
        targetBadgeEl.style.background = "#dbeafe";
        targetBadgeEl.style.color = "#1d4ed8";
        targetBadgeEl.style.borderColor = "#93c5fd";
      } else {
        targetBadgeEl.style.background = "#fff5f2";
        targetBadgeEl.style.color = "#ea580c";
        targetBadgeEl.style.borderColor = "#ffd6cc";
      }
    }
    if (pulseGoalBoxEl) {
      pulseGoalBoxEl.style.background = targetPct >= 100
        ? "linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)"
        : "linear-gradient(135deg, #f8fafc 0%, #fff7ed 100%)";
      pulseGoalBoxEl.style.borderColor = targetPct >= 100 ? "#a7f3d0" : "#fed7aa";
    }
    if (cardGoalPill) cardGoalPill.innerHTML = `<i class="fa-solid fa-bullseye"></i> ${targetPct}% Goal`;
    if (targetAmountsEl) targetAmountsEl.textContent = `${periodLabel} Revenue Goal: ${currencySymbol}${Math.round(targetGoal).toLocaleString("en-IN")}`;
    document.querySelectorAll(".dash-goal-preset-btn").forEach(btn => {
      const active = Number(btn.getAttribute("data-goal-amt")) === baseTarget;
      btn.style.background = active ? "#ff784b" : "transparent";
      btn.style.color = active ? "#ffffff" : "#475569";
    });
    if (targetBarEl) {
      targetBarEl.style.width = `${targetPct}%`;
      targetBarEl.style.background = targetPct >= 100 ? "linear-gradient(90deg, #10b981, #059669)" : "linear-gradient(90deg, #ff8a5c, #10b981)";
    }

    const paceBadgeEl = document.getElementById("dash-pulse-pace-badge");
    const timeMarkerEl = document.getElementById("dash-pulse-time-marker");

    // Run-rate & Projected Closing
    if (this.selectedTimeframe === "today") {
      const now = this.getReferenceNow();
      const curHour = now.getHours() + (now.getMinutes() / 60);
      const openHour = 13;
      const closingHour = 23 + (50 / 60);
      const totalShiftHours = closingHour - openHour;
      const clampedHour = Math.min(closingHour, Math.max(openHour, curHour));
      const operatingHoursElapsed = Math.max(0.5, clampedHour - openHour);
      const shiftElapsedPct = curHour < openHour ? 0 : Math.min(100, Math.round(((clampedHour - openHour) / totalShiftHours) * 100));
      const hourlyVelocity = Math.round(grossSales / operatingHoursElapsed);
      const remainingHours = Math.max(0, closingHour - clampedHour);
      const projectedClosingRevenue = Math.round(grossSales + (hourlyVelocity * remainingHours));
      const gapToGoal = Math.max(0, targetGoal - grossSales);
      const reqPerHour = (gapToGoal > 0 && remainingHours >= 0.5) ? Math.round(gapToGoal / remainingHours) : 0;
      const avgTicketNow = directValidOrders.length > 0 ? (grossSales / directValidOrders.length) : 0;
      const billsNeeded = (gapToGoal > 0 && avgTicketNow > 0) ? Math.ceil(gapToGoal / avgTicketNow) : 0;

      let etaLabel = "";
      if (gapToGoal <= 0) {
        etaLabel = "Goal Hit ✓";
      } else if (hourlyVelocity > 0) {
        const hrsToHit = gapToGoal / hourlyVelocity;
        if (hrsToHit <= remainingHours) {
          const etaDate = new Date(now.getTime() + hrsToHit * 3600000);
          etaLabel = `ETA ~${etaDate.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`;
        } else {
          etaLabel = "Needs rush boost";
        }
      }

      if (timeMarkerEl) {
        timeMarkerEl.style.display = shiftElapsedPct > 0 ? "block" : "none";
        timeMarkerEl.style.left = `${shiftElapsedPct}%`;
      }
      if (paceBadgeEl) {
        const paceDiff = targetPct - shiftElapsedPct;
        if (targetPct >= 100) {
          paceBadgeEl.textContent = "🏆 Target Achieved";
          paceBadgeEl.style.background = "#dcfce7";
          paceBadgeEl.style.color = "#15803d";
        } else if (curHour < openHour) {
          paceBadgeEl.textContent = "☀️ Pre-Shift Headstart";
          paceBadgeEl.style.background = "#eff6ff";
          paceBadgeEl.style.color = "#1d4ed8";
        } else if (paceDiff >= 0) {
          paceBadgeEl.textContent = `▲ +${paceDiff}% Ahead of Time`;
          paceBadgeEl.style.background = "#dcfce7";
          paceBadgeEl.style.color = "#15803d";
        } else {
          paceBadgeEl.textContent = `▼ ${Math.abs(paceDiff)}% Behind Time`;
          paceBadgeEl.style.background = "#ffedd5";
          paceBadgeEl.style.color = "#c2410c";
        }
      }

      if (projectedCloseEl) {
        projectedCloseEl.textContent = reqPerHour > 0
          ? `Projected 11:50 PM: ${currencySymbol}${projectedClosingRevenue.toLocaleString("en-IN")} · Need ${currencySymbol}${reqPerHour.toLocaleString("en-IN")}/hr`
          : `Projected 11:50 PM: ${currencySymbol}${projectedClosingRevenue.toLocaleString("en-IN")}`;
      }
      const pulseMetaEl = document.getElementById("dash-pulse-meta-row");
      if (pulseMetaEl) {
        pulseMetaEl.innerHTML = `
          <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:8px 10px;">
            <div style="font-size:9.5px; font-weight:800; color:#64748b; text-transform:uppercase; display:flex; justify-content:space-between;"><span>Achieved</span><i class="fa-solid fa-check-double" style="color:#059669;"></i></div>
            <div style="font-size:13.5px; font-weight:900; color:#0f172a; font-variant-numeric:tabular-nums; margin-top:2px;">${currencySymbol}${Math.round(grossSales).toLocaleString("en-IN")} <span style="font-size:10.5px; font-weight:700; color:#059669;">(${targetPct}%)</span></div>
            <div style="font-size:10px; color:#64748b; font-weight:600; margin-top:1px;">${directValidOrders.length} bills · Shift ${shiftElapsedPct}%</div>
          </div>
          <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:8px 10px;">
            <div style="font-size:9.5px; font-weight:800; color:#64748b; text-transform:uppercase; display:flex; justify-content:space-between;"><span>Current Pace</span><i class="fa-solid fa-gauge-high" style="color:#2563eb;"></i></div>
            <div style="font-size:13.5px; font-weight:900; color:#2563eb; font-variant-numeric:tabular-nums; margin-top:2px;">${currencySymbol}${hourlyVelocity.toLocaleString("en-IN")}/hr</div>
            <div style="font-size:10px; color:#64748b; font-weight:600; margin-top:1px;">${etaLabel || "Waiting for bills"}</div>
          </div>
          <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:8px 10px;">
            <div style="font-size:9.5px; font-weight:800; color:#64748b; text-transform:uppercase; display:flex; justify-content:space-between;"><span>Required Speed</span><i class="fa-solid fa-bolt" style="color:#d97706;"></i></div>
            <div style="font-size:13.5px; font-weight:900; color:${gapToGoal > 0 ? '#d97706' : '#059669'}; font-variant-numeric:tabular-nums; margin-top:2px;">${gapToGoal > 0 ? (reqPerHour > 0 ? `${currencySymbol}${reqPerHour.toLocaleString("en-IN")}/hr` : `${currencySymbol}${Math.round(gapToGoal).toLocaleString("en-IN")}`) : 'Target Hit ✓'}</div>
            <div style="font-size:10px; color:#64748b; font-weight:600; margin-top:1px;">${billsNeeded > 0 ? `~${billsNeeded} more bills needed` : "Goal reached!"}</div>
          </div>
          <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:8px 10px;">
            <div style="font-size:9.5px; font-weight:800; color:#64748b; text-transform:uppercase; display:flex; justify-content:space-between;"><span>Remaining</span><i class="fa-solid fa-hourglass-half" style="color:#ea580c;"></i></div>
            <div style="font-size:13.5px; font-weight:900; color:${gapToGoal > 0 ? '#ea580c' : '#059669'}; font-variant-numeric:tabular-nums; margin-top:2px;">${gapToGoal > 0 ? `${currencySymbol}${Math.round(gapToGoal).toLocaleString("en-IN")}` : 'Goal Achieved! 🎉'}</div>
            <div style="font-size:10px; color:#64748b; font-weight:600; margin-top:1px;">${gapToGoal > 0 ? `~${remainingHours.toFixed(1)}h left until 11:50 PM` : "Every bill = bonus!"}</div>
          </div>
        `;
      }
    } else {
      if (timeMarkerEl) timeMarkerEl.style.display = "none";
      if (paceBadgeEl) {
        paceBadgeEl.textContent = targetPct >= 100 ? "🏆 Target Achieved" : `${targetPct}% of Period Goal`;
        paceBadgeEl.style.background = targetPct >= 100 ? "#dcfce7" : "#f1f5f9";
        paceBadgeEl.style.color = targetPct >= 100 ? "#15803d" : "#475569";
      }
      if (projectedCloseEl) {
        projectedCloseEl.textContent = `${targetPct}% of ${currencySymbol}${Math.round(targetGoal).toLocaleString("en-IN")}`;
      }
      const pulseMetaEl = document.getElementById("dash-pulse-meta-row");
      if (pulseMetaEl) {
        const gapToGoal = Math.max(0, targetGoal - grossSales);
        pulseMetaEl.innerHTML = `
          <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:8px 10px;">
            <div style="font-size:9.5px; font-weight:800; color:#64748b; text-transform:uppercase;">Achieved</div>
            <div style="font-size:13.5px; font-weight:900; color:#0f172a; font-variant-numeric:tabular-nums;">${currencySymbol}${Math.round(grossSales).toLocaleString("en-IN")} <span style="font-size:10.5px; font-weight:700; color:#059669;">(${targetPct}%)</span></div>
          </div>
          <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:8px 10px;">
            <div style="font-size:9.5px; font-weight:800; color:#64748b; text-transform:uppercase;">Remaining</div>
            <div style="font-size:13.5px; font-weight:900; color:${gapToGoal > 0 ? '#ea580c' : '#059669'}; font-variant-numeric:tabular-nums;">${gapToGoal > 0 ? `${currencySymbol}${Math.round(gapToGoal).toLocaleString("en-IN")}` : 'Goal Achieved! 🎉'}</div>
          </div>
        `;
      }
    }

    // Overhead Expenses for Period
    const periodExpenses = expenses.filter(e => {
      const dStr = this.getOrderLocalDateStr(e);
      if (this.selectedTimeframe === "yesterday") return dStr === yesterdayStr;
      if (this.selectedTimeframe === "week") return dStr && dStr >= weekStartStr && dStr <= todayStr;
      if (this.selectedTimeframe === "month") return dStr && dStr >= monthStartStr && dStr <= todayStr;
      if (this.selectedTimeframe === "custom" && this.customStartDate && this.customEndDate) {
        return dStr && dStr >= this.customStartDate && dStr <= this.customEndDate;
      }
      return dStr === todayStr;
    });

    const totalPeriodExpense = periodExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const cashExpenses = periodExpenses.filter(e => (e.paymentMode || e.paymentMethod || "Cash").toLowerCase() === "cash").reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    // Dynamic item-level COGS (includes Direct + Swiggy/Zomato food costs) & Settled Weekly Payouts
    let periodStartStr = todayStr;
    let periodEndStr = todayStr;
    if (this.selectedTimeframe === "yesterday") { periodStartStr = yesterdayStr; periodEndStr = yesterdayStr; }
    else if (this.selectedTimeframe === "week") { periodStartStr = weekStartStr; periodEndStr = todayStr; }
    else if (this.selectedTimeframe === "month") { periodStartStr = monthStartStr; periodEndStr = todayStr; }
    else if (this.selectedTimeframe === "custom" && this.customStartDate && this.customEndDate) {
      periodStartStr = this.customStartDate;
      periodEndStr = this.customEndDate;
    }

    const fin = (window.db && window.db.calculateOrdersFinancials)
      ? window.db.calculateOrdersFinancials(validOrders)
      : null;
    const actualCOGS = fin ? fin.totalCOGS : (grossSales * 0.32);
    const periodSettle = (window.db && typeof window.db.getAggregatorSettlementsSummary === "function")
      ? window.db.getAggregatorSettlementsSummary(periodStartStr, periodEndStr)
      : { totalPayout: 0, swiggyPayout: 0, zomatoPayout: 0 };
    const settledPayout = Number(periodSettle.totalPayout) || 0;

    // Days in selected dashboard timeframe for prorated fixed monthly overhead
    let dashDays = 1;
    if (this.selectedTimeframe === "week") dashDays = 7;
    else if (this.selectedTimeframe === "month") dashDays = Math.max(1, this.getReferenceNow().getDate());
    else if (this.selectedTimeframe === "custom" && this.customStartDate && this.customEndDate) {
      const d1 = new Date(this.customStartDate);
      const d2 = new Date(this.customEndDate);
      dashDays = Math.max(1, Math.round((d2 - d1) / 86400000) + 1);
    }

    const validAllDirectOrders = orders.filter(o => o && o.status !== "Cancelled" && !isAggOrd(o));
    const fallbackAov = validAllDirectOrders.length > 0
      ? Math.max(100, Math.round(validAllDirectOrders.reduce((s, o) => s + (Number(o.total) || 0), 0) / validAllDirectOrders.length))
      : 220;
    const aovRaw = directValidOrders.length > 0 ? (grossSales / directValidOrders.length) : fallbackAov;
    const directCOGSVal = fin ? (fin.directCOGS !== undefined ? fin.directCOGS : actualCOGS) : (grossSales * 0.32);
    const aggFoodCostVal = Math.round(fin ? (fin.aggregatorCOGS || 0) : 0);
    const enableCarryForward = (this.selectedTimeframe === "today" || this.selectedTimeframe === "yesterday");
    const targetDateStr = this.selectedTimeframe === "yesterday" ? yesterdayStr : todayStr;
    const beMetrics = (window.db && window.db.getFixedOverheadMetrics)
      ? window.db.getFixedOverheadMetrics({
        grossSales,
        cogs: directCOGSVal,
        aggregatorCOGS: aggFoodCostVal,
        settledPayout,
        loggedExpenses: totalPeriodExpense,
        daysInPeriod: dashDays,
        avgOrderValue: aovRaw,
        targetDateStr,
        enableCarryForward
      })
      : null;

    const directCOGS = directCOGSVal;
    const aggFoodCostRounded = aggFoodCostVal;
    const totalCombinedExpense = beMetrics ? beMetrics.totalCombinedExpenses : (totalPeriodExpense + aggFoodCostRounded);
    const totalCombinedRounded = Math.round(totalCombinedExpense);
    const grossDishProfit = Math.max(0, Math.round((grossSales - directCOGS) + settledPayout));
    const carrySurplusCredit = beMetrics ? Math.round(beMetrics.carrySurplusCreditLeft || 0) : 0;
    // Exact integer rupee P&L so Earned + Left always equals Total Exp and matches True Net Profit
    const rawNetProfit = (grossDishProfit + carrySurplusCredit) - totalCombinedRounded;
    const displayNetProfit = Math.max(0, rawNetProfit);
    const profitMargin = (grossSales + settledPayout) > 0 ? Math.round((displayNetProfit / (grossSales + settledPayout)) * 100) : 0;
    const remainingToPositive = Math.max(0, totalCombinedRounded - (grossDishProfit + carrySurplusCredit));
    const coveragePct = totalCombinedRounded > 0
      ? Math.max(0, Math.min(100, Math.round(((grossDishProfit + carrySurplusCredit) / totalCombinedRounded) * 100)))
      : ((grossDishProfit + carrySurplusCredit) > 0 ? 100 : 0);

    this.lastProfitBreakdown = {
      periodLabel,
      currencySymbol,
      grossSales: Math.round(grossSales),
      settledPayout: Math.round(settledPayout),
      directCOGS: Math.round(directCOGS),
      actualCOGS: Math.round(actualCOGS),
      aggregatorCOGS: aggFoodCostRounded,
      grossDishProfit,
      loggedExpenses: Math.round(totalPeriodExpense),
      fixedOverhead: beMetrics ? (beMetrics.basePeriodFixedOverhead || Math.round(beMetrics.dailyFixedCost * dashDays)) : 0,
      carryForwardBalance: beMetrics ? Math.round(beMetrics.carryForwardBalance || 0) : 0,
      carrySurplusCredit,
      totalCombinedRounded,
      rawNetProfit,
      remainingToPositive,
      coveragePct,
      monthlyProfitBalance: beMetrics ? Math.round(beMetrics.monthlyProfitBalance || 0) : rawNetProfit,
      monthlyFixedTotal: beMetrics ? Math.round(beMetrics.monthlyFixedTotal || 0) : 0,
      mtdNetBeforeFixed: beMetrics ? Math.round(beMetrics.mtdNetBeforeFixed || 0) : grossDishProfit,
      aov: Math.round(aovRaw) || 250,
      grossMarginRate: beMetrics ? beMetrics.grossMarginRate : (grossSales > 0 ? Math.max(0.2, grossDishProfit / grossSales) : 0.65),
      enableCarryForward,
      dashDays
    };
    this.lastBeMetrics = beMetrics;

    const profitValEl = document.getElementById("dash-profit-val");
    if (profitValEl) {
      profitValEl.style.color = "#10b981";
      this.animateCounter(profitValEl, displayNetProfit, currencySymbol);
    }

    const grossProfitPillEl = document.getElementById("dash-gross-profit-pill");
    if (grossProfitPillEl) {
      grossProfitPillEl.innerHTML = `<i class="fa-solid fa-coins"></i> Earned: ${currencySymbol}${grossDishProfit.toLocaleString("en-IN")}`;
    }

    const marginPillEl = document.getElementById("dash-margin-pill");
    if (marginPillEl) {
      if (rawNetProfit >= 0) {
        marginPillEl.style.background = "#dcfce7";
        marginPillEl.style.color = "#15803d";
        marginPillEl.innerHTML = `<i class="fa-solid fa-percent"></i> ${profitMargin}% Net`;
      } else {
        marginPillEl.style.background = "#fff7ed";
        marginPillEl.style.color = "#c2410c";
        marginPillEl.innerHTML = `<i class="fa-solid fa-hourglass-half"></i> Left: ${currencySymbol}${remainingToPositive.toLocaleString("en-IN")}`;
      }
    }

    const covPctEl = document.getElementById("dash-profit-coverage-pct");
    const covBarEl = document.getElementById("dash-profit-coverage-bar");
    if (covPctEl) {
      covPctEl.textContent = rawNetProfit >= 0 ? "100% Covered" : `${coveragePct}% Covered`;
      covPctEl.style.color = rawNetProfit >= 0 ? "#059669" : "#d97706";
    }
    if (covBarEl) {
      covBarEl.style.width = `${coveragePct}%`;
      covBarEl.style.background = rawNetProfit >= 0
        ? "linear-gradient(90deg, #10b981, #059669)"
        : "linear-gradient(90deg, #f59e0b, #fb923c)";
    }

    const expensePillEl = document.getElementById("dash-expense-pill");
    if (expensePillEl) {
      const todayFixedVal = beMetrics
        ? (beMetrics.basePeriodFixedOverhead || Math.round(beMetrics.dailyFixedCost * dashDays))
        : 0;
      const szHint = aggFoodCostRounded > 0 ? ` (+${currencySymbol}${aggFoodCostRounded.toLocaleString("en-IN")} S/Z)` : "";
      expensePillEl.innerHTML = `
        <span>Fixed: <strong style="color: #0f172a;">${currencySymbol}${todayFixedVal.toLocaleString("en-IN")}</strong></span>
        <span>Total Exp: <strong style="color: #dc2626;">${currencySymbol}${totalCombinedRounded.toLocaleString("en-IN")}</strong>${szHint ? `<span style="color:#ea580c; font-size:10px; font-weight:800;">${szHint}</span>` : ""}</span>
      `;
    }

    // Update Dashboard Breakeven & Fixed Overhead Command Card
    if (beMetrics) {
      const badgeEl = document.getElementById("dash-be-status-badge");
      const subEl = document.getElementById("dash-be-subtext");
      const gaugeArcEl = document.getElementById("dash-be-gauge-arc");
      const pctEl = document.getElementById("dash-be-progress-pct");
      const fixedDayEl = document.getElementById("dash-be-fixed-day");
      const targetEl = document.getElementById("dash-be-target-sales");
      const trueProfEl = document.getElementById("dash-be-true-profit");
      const projEl = document.getElementById("dash-be-monthly-proj");

      const plainSummaryEl = document.getElementById("dash-be-plain-summary");
      if (plainSummaryEl) {
        plainSummaryEl.style.display = "flex";
        plainSummaryEl.style.justifyContent = "space-between";
        plainSummaryEl.style.alignItems = "center";
        plainSummaryEl.style.flexWrap = "wrap";
        plainSummaryEl.style.gap = "8px";
        const zeroLossTargetVal = Math.round(beMetrics.periodBreakevenTarget || 0);
        const actionBtnsHtml = `
          <div style="display:inline-flex; align-items:center; gap:6px; flex-shrink:0;">
            ${(rawNetProfit < 0 && zeroLossTargetVal > 0 && this.selectedTimeframe === "today") ? `<button type="button" onclick="views.dashboard.setDailyGoalPreset(${zeroLossTargetVal})" style="border:1px solid #93c5fd; background:#eff6ff; color:#1d4ed8; font-size:10.5px; font-weight:800; padding:4px 10px; border-radius:999px; cursor:pointer;">🎯 Set ${currencySymbol}${zeroLossTargetVal.toLocaleString("en-IN")} Goal</button>` : ""}
            <button type="button" onclick="views.dashboard.openNetProfitBreakdownModal()" style="border:1px solid #cbd5e1; background:#ffffff; color:#334155; font-size:10.5px; font-weight:800; padding:4px 10px; border-radius:999px; cursor:pointer;">Full Math →</button>
          </div>
        `;
        if (beMetrics.status === "NO_FIXED") {
          plainSummaryEl.className = "dash-be-story-banner";
          plainSummaryEl.innerHTML = `<span>💡 <strong>Quick Tip:</strong> Click <strong>Fixed Costs</strong> on the right to enter monthly Rent, Staff Salaries & Electricity — we will auto-calculate your daily break-even & pocket profit.</span>`;
        } else if (rawNetProfit >= 0) {
          plainSummaryEl.className = "dash-be-story-banner surplus";
          plainSummaryEl.innerHTML = `<span>✅ <strong>All ${window.escapeHtml(periodLabel)} Costs Covered!</strong> Rent, staff & food expenses are 100% paid. You have <strong>+${currencySymbol}${rawNetProfit.toLocaleString("en-IN")} pure pocket profit</strong> — every new ₹100 bill adds ~₹${Math.round(beMetrics.grossMarginRate * 100)} straight to profit.</span>${actionBtnsHtml}`;
        } else {
          plainSummaryEl.className = "dash-be-story-banner working";
          plainSummaryEl.innerHTML = `<span>🎯 <strong>Progress:</strong> Earned <strong>${currencySymbol}${grossDishProfit.toLocaleString("en-IN")}</strong> dish profit so far toward <strong>${currencySymbol}${totalCombinedRounded.toLocaleString("en-IN")}</strong> total costs. Need <strong>${currencySymbol}${remainingToPositive.toLocaleString("en-IN")}</strong> more profit (~${beMetrics.ordersLeftToBreakeven} bills) to reach ₹0 loss.</span>${actionBtnsHtml}`;
        }
      }

      if (badgeEl) {
        if (beMetrics.status === "NO_FIXED") {
          badgeEl.textContent = "Setup Monthly Rent & Staff to Track";
          badgeEl.style.background = "#fef3c7";
          badgeEl.style.color = "#b45309";
        } else if (beMetrics.status === "SURPLUS") {
          badgeEl.textContent = `Breakeven Crossed! +${currencySymbol}${Math.max(0, rawNetProfit).toLocaleString("en-IN")} Net Profit`;
          badgeEl.style.background = "#dcfce7";
          badgeEl.style.color = "#15803d";
        } else {
          badgeEl.textContent = `${currencySymbol}${Math.round(beMetrics.remainingToBreakeven).toLocaleString("en-IN")} left (~${beMetrics.ordersLeftToBreakeven} bills) to Breakeven`;
          badgeEl.style.background = beMetrics.status === "ON_TRACK" ? "#dbeafe" : "#fee2e2";
          badgeEl.style.color = beMetrics.status === "ON_TRACK" ? "#1d4ed8" : "#b91c1c";
        }
      }
      if (subEl) {
        let carryTxt = "";
        if (beMetrics.carryForwardBalance > 0) {
          carryTxt = ` • Saved from Earlier Days: ${currencySymbol}${Math.round(beMetrics.carryForwardBalance).toLocaleString("en-IN")}`;
        } else if (beMetrics.carryForwardBalance < 0) {
          carryTxt = ` • Earlier Unpaid Added: +${currencySymbol}${Math.abs(Math.round(beMetrics.carryForwardBalance)).toLocaleString("en-IN")}`;
        }
        subEl.textContent = beMetrics.monthlyFixedTotal > 0
          ? `Monthly Fixed: ${currencySymbol}${beMetrics.monthlyFixedTotal.toLocaleString("en-IN")} • Daily Cost: ${currencySymbol}${Math.round(beMetrics.dailyFixedCost).toLocaleString("en-IN")}${carryTxt} • Dish Margin: ${Math.round(beMetrics.grossMarginRate * 100)}%`
          : "Click 'Fixed Costs' to include Rent, Salaries & Utilities in real-time profit";
      }
      if (gaugeArcEl) {
        const clampedPct = Math.max(0, Math.min(100, Number(beMetrics.progressPct) || 0));
        const offset = 172.8 * (1 - clampedPct / 100);
        gaugeArcEl.style.strokeDashoffset = `${offset.toFixed(1)}`;
      }
      if (pctEl) pctEl.textContent = `${beMetrics.progressPct}%`;
      const gaugeChipEl = document.getElementById("dash-be-gauge-chip");
      if (gaugeChipEl) {
        if (beMetrics.status === "SURPLUS") {
          gaugeChipEl.textContent = `+${currencySymbol}${Math.max(0, rawNetProfit).toLocaleString("en-IN")} Pure Profit`;
          gaugeChipEl.style.background = "#ecfdf5";
          gaugeChipEl.style.color = "#059669";
        } else if (beMetrics.status === "ON_TRACK") {
          gaugeChipEl.textContent = `On Track · Need ${currencySymbol}${Math.round(beMetrics.remainingToBreakeven).toLocaleString("en-IN")} Sales`;
          gaugeChipEl.style.background = "#eff6ff";
          gaugeChipEl.style.color = "#1d4ed8";
        } else {
          gaugeChipEl.textContent = `Need ${currencySymbol}${Math.round(beMetrics.remainingToBreakeven).toLocaleString("en-IN")} Sales`;
          gaugeChipEl.style.background = "#fff7ed";
          gaugeChipEl.style.color = "#c2410c";
        }
      }
      const fixedBarEl = document.getElementById("dash-be-fixed-bar");
      if (fixedBarEl) {
        fixedBarEl.style.width = `${coveragePct}%`;
        fixedBarEl.style.background = (beMetrics.remainingDailyFixed === 0 || coveragePct >= 100) ? "#10b981" : "#f59e0b";
      }
      if (fixedDayEl) {
        if (enableCarryForward) {
          const remFixed = Math.max(0, Math.round(beMetrics.remainingDailyFixed || 0));
          fixedDayEl.textContent = remFixed === 0 && beMetrics.monthlyFixedTotal > 0
            ? `${currencySymbol}0 Left to Pay ✓`
            : `${currencySymbol}${remFixed.toLocaleString("en-IN")} Left`;
          fixedDayEl.style.color = (remFixed === 0 && beMetrics.monthlyFixedTotal > 0) ? "#059669" : "#0f172a";
        } else {
          fixedDayEl.textContent = `${currencySymbol}${Math.round(beMetrics.dailyFixedCost).toLocaleString("en-IN")} / day`;
          fixedDayEl.style.color = "#0f172a";
        }
      }
      const carryNoteEl = document.getElementById("dash-be-carry-note");
      if (carryNoteEl) {
        const baseDaily = beMetrics.baseDailyFixedRounded || Math.round(beMetrics.dailyFixedCost);
        const earnedToday = Math.round(beMetrics.todayNetBeforeFixed || 0);
        if (enableCarryForward && beMetrics.monthlyFixedTotal > 0) {
          const parts = [`Daily ${currencySymbol}${baseDaily.toLocaleString("en-IN")}`];
          if (beMetrics.carryForwardBalance > 0) {
            parts.push(`− ${currencySymbol}${Math.round(beMetrics.carryForwardBalance).toLocaleString("en-IN")} saved earlier`);
          } else if (beMetrics.carryForwardBalance < 0) {
            parts.push(`+ ${currencySymbol}${Math.abs(Math.round(beMetrics.carryForwardBalance)).toLocaleString("en-IN")} earlier due`);
          }
          if (earnedToday > 0) {
            parts.push(`− ${currencySymbol}${earnedToday.toLocaleString("en-IN")} earned today`);
          } else if (earnedToday < 0) {
            parts.push(`+ ${currencySymbol}${Math.abs(earnedToday).toLocaleString("en-IN")} spent today`);
          }
          const todayOnlyLeft = Math.max(0, baseDaily - earnedToday);
          const todayOnlyTxt = todayOnlyLeft === 0
            ? "Today's share covered ✓"
            : `Today-only: ${currencySymbol}${todayOnlyLeft.toLocaleString("en-IN")} left`;
          carryNoteEl.innerHTML = `${parts.join(" ")} · <strong style="color:${todayOnlyLeft === 0 ? '#059669' : '#1d4ed8'};">${todayOnlyTxt}</strong>`;
          carryNoteEl.style.color = beMetrics.remainingDailyFixed === 0 ? "#059669" : (beMetrics.carryForwardBalance < 0 ? "#dc2626" : "#64748b");
        } else if (beMetrics.monthlyFixedTotal > 0) {
          carryNoteEl.textContent = `Fixed share: ${currencySymbol}${baseDaily.toLocaleString("en-IN")}/day`;
          carryNoteEl.style.color = "#64748b";
        } else {
          carryNoteEl.textContent = "";
        }
      }
      if (targetEl) targetEl.textContent = `${currencySymbol}${Math.round(beMetrics.periodBreakevenTarget).toLocaleString("en-IN")} (~${beMetrics.breakevenOrdersDaily * dashDays} bills)`;
      const salesBarEl = document.getElementById("dash-be-sales-bar");
      const salesDeltaEl = document.getElementById("dash-be-sales-delta");
      if (salesBarEl) {
        salesBarEl.style.width = `${Math.max(0, Math.min(100, beMetrics.progressPct || 0))}%`;
        salesBarEl.style.background = beMetrics.status === "SURPLUS" ? "#10b981" : "#0284c7";
      }
      if (salesDeltaEl) {
        if (beMetrics.periodBreakevenTarget > 0) {
          const salesDelta = Math.round(grossSales - beMetrics.periodBreakevenTarget);
          let rateHint = "";
          if (salesDelta < 0 && this.selectedTimeframe === "today" && beMetrics.ordersLeftToBreakeven > 0) {
            const refNowBe = this.getReferenceNow();
            const curHrBe = refNowBe.getHours() + (refNowBe.getMinutes() / 60);
            const hrsLeftBe = Math.max(0.5, (23 + 50 / 60) - Math.max(13, curHrBe));
            const billsPerHr = (beMetrics.ordersLeftToBreakeven / hrsLeftBe).toFixed(1);
            rateHint = ` (~${billsPerHr} bills/hr)`;
          }
          salesDeltaEl.textContent = salesDelta >= 0
            ? `+${currencySymbol}${salesDelta.toLocaleString("en-IN")} extra sales above goal`
            : `${currencySymbol}${Math.abs(salesDelta).toLocaleString("en-IN")} more sales needed${rateHint}`;
          salesDeltaEl.style.color = salesDelta >= 0 ? "#059669" : "#64748b";
        } else {
          salesDeltaEl.textContent = "Goal covered by earlier savings";
          salesDeltaEl.style.color = "#059669";
        }
      }
      if (trueProfEl) {
        trueProfEl.textContent = rawNetProfit >= 0
          ? `+${currencySymbol}${Math.round(rawNetProfit).toLocaleString("en-IN")} Profit`
          : `-${currencySymbol}${Math.abs(Math.round(rawNetProfit)).toLocaleString("en-IN")} Short`;
        trueProfEl.style.color = rawNetProfit >= 0 ? "#10b981" : "#dc2626";
      }
      const profitBarEl = document.getElementById("dash-be-profit-bar");
      if (profitBarEl) {
        profitBarEl.style.width = `${rawNetProfit >= 0 ? 100 : coveragePct}%`;
        profitBarEl.style.background = rawNetProfit >= 0
          ? "linear-gradient(90deg, #10b981, #059669)"
          : (coveragePct >= 50 ? "linear-gradient(90deg, #f59e0b, #10b981)" : "linear-gradient(90deg, #ef4444, #f59e0b)");
      }
      const netMarginSubEl = document.getElementById("dash-be-net-margin-sub");
      if (netMarginSubEl) {
        const netMarginPctReal = grossSales > 0 ? Math.round((rawNetProfit / grossSales) * 1000) / 10 : 0;
        netMarginSubEl.textContent = rawNetProfit >= 0
          ? `${netMarginPctReal}% Net Margin • Tap for math →`
          : `Need ${currencySymbol}${remainingToPositive.toLocaleString("en-IN")} • Tap for math →`;
        netMarginSubEl.style.color = rawNetProfit >= 0 ? "#059669" : "#64748b";
      }
      if (projEl) {
        const mBal = Math.round(beMetrics.monthlyProfitBalance || 0);
        projEl.textContent = mBal >= 0
          ? `+${currencySymbol}${mBal.toLocaleString("en-IN")} Extra`
          : `${currencySymbol}${Math.abs(mBal).toLocaleString("en-IN")} Left`;
        projEl.style.color = mBal >= 0 ? "#10b981" : "#7c3aed";
      }
      const monthlyBarEl = document.getElementById("dash-be-monthly-bar");
      let moPaidPct = 0;
      if (monthlyBarEl && beMetrics.monthlyFixedTotal > 0) {
        const earnedMo = Math.max(0, Math.round(beMetrics.mtdNetBeforeFixed || 0));
        moPaidPct = Math.min(100, Math.round((earnedMo / beMetrics.monthlyFixedTotal) * 100));
        monthlyBarEl.style.width = `${moPaidPct}%`;
      }
      const monthlyNoteEl = document.getElementById("dash-be-monthly-note");
      if (monthlyNoteEl) {
        if (beMetrics.monthlyFixedTotal > 0) {
          const earnedMo = Math.round(beMetrics.mtdNetBeforeFixed || 0);
          const refDate = this.getReferenceNow();
          const daysInMonth = new Date(refDate.getFullYear(), refDate.getMonth() + 1, 0).getDate();
          const daysLeftMo = Math.max(1, daysInMonth - refDate.getDate());
          const remMo = Math.max(0, beMetrics.monthlyFixedTotal - earnedMo);
          const paceDay = Math.round(remMo / daysLeftMo);
          monthlyNoteEl.textContent = beMetrics.monthlyProfitBalance >= 0
            ? `100% Paid (${currencySymbol}${beMetrics.monthlyFixedTotal.toLocaleString("en-IN")}) ✓`
            : `${moPaidPct}% Paid (${currencySymbol}${earnedMo.toLocaleString("en-IN")} / ${currencySymbol}${beMetrics.monthlyFixedTotal.toLocaleString("en-IN")}) · ~${currencySymbol}${paceDay.toLocaleString("en-IN")}/day needed`;
          monthlyNoteEl.style.color = beMetrics.monthlyProfitBalance >= 0 ? "#059669" : "#64748b";
        } else {
          monthlyNoteEl.textContent = "";
        }
      }

      // Update Dynamic Waterfall & What-If Simulator panes
      this.renderBreakevenWaterfallAndSimulator();

      // Daily Profit Streak & Best Hour Badge
      const streakBadgeEl = document.getElementById("dash-profit-streak-badge");
      const bestHourBadgeEl = document.getElementById("dash-best-hour-badge");
      const { streakDays, bestHourLabel } = this.computeProfitStreakAndBestHour(orders, directValidOrders, expenses, beMetrics.dailyFixedCost, currencySymbol);
      if (streakBadgeEl) {
        streakBadgeEl.textContent = streakDays > 0 ? `🔥 ${streakDays}-Day Profit Streak` : "🔥 Start Today's Streak";
        streakBadgeEl.style.background = streakDays >= 3 ? "#ffedd5" : "#fff7ed";
        streakBadgeEl.style.color = streakDays > 0 ? "#c2410c" : "#64748b";
      }
      if (bestHourBadgeEl) {
        bestHourBadgeEl.textContent = bestHourLabel;
      }

      // Render 7-Day KPI Sparklines, Live Business Coach & 12PM-3AM Hourly Rush Heatmap
      this.renderKpiSparklines(orders, expenses, beMetrics.dailyFixedCost);
      this.renderBusinessCoachAndHeatmap(orders, directValidOrders, products, beMetrics, currencySymbol);
    }

    // Orders Count & AOV (Direct POS Bills Only — Swiggy/Zomato excluded)
    const totalOrdersCount = directFilteredOrders.length;
    const fulfillmentRate = totalOrdersCount > 0 ? Math.round((directValidOrders.length / totalOrdersCount) * 100) : 100;
    const aov = directValidOrders.length > 0 ? Math.round(grossSales / directValidOrders.length) : 0;

    const ordersValEl = document.getElementById("dash-orders-val");
    if (ordersValEl) this.animateCounter(ordersValEl, totalOrdersCount, "");

    this.renderFloorTableMatrix(orders);

    const aovPillEl = document.getElementById("dash-aov-pill");
    if (aovPillEl) aovPillEl.innerHTML = `<i class="fa-solid fa-calculator"></i> Avg: ${currencySymbol}${aov}/bill`;

    const fulfillmentPillEl = document.getElementById("dash-fulfillment-pill");
    if (fulfillmentPillEl) {
      fulfillmentPillEl.innerHTML = `<i class="fa-solid fa-check"></i> ${fulfillmentRate}% Fulfilled`;
    }
    const ordersFulfillPctEl = document.getElementById("dash-orders-fulfill-pct");
    const ordersFulfillBarEl = document.getElementById("dash-orders-fulfill-bar");
    if (ordersFulfillPctEl) ordersFulfillPctEl.textContent = `${fulfillmentRate}%`;
    if (ordersFulfillBarEl) ordersFulfillBarEl.style.width = `${fulfillmentRate}%`;

    // Active Kitchen Queue
    const activeQueueOrders = orders.filter(o => o.status === "Pending" || o.status === "Preparing");
    const activeQueueCount = activeQueueOrders.length;

    // Table Occupancy calculation (NEW ADVANCED FEATURE)
    const activeTables = new Set();
    activeQueueOrders.forEach(o => {
      if (o.type === "Dine-in" && o.table) activeTables.add(o.table);
    });
    const occEl = document.getElementById("dash-table-occupancy-pill");
    if (occEl) {
      const occCount = Math.min(2, activeTables.size);
      const occPct = Math.round((occCount / 2) * 100);
      occEl.innerHTML = `<i class="fa-solid fa-chair" style="color: ${occCount > 0 ? '#16a34a' : '#64748b'};"></i> <strong>${occCount}/2</strong> Tables Active (${occPct}% Occ.)`;
    }

    const activeValEl = document.getElementById("dash-active-val");
    if (activeValEl) activeValEl.textContent = activeQueueCount;

    const badgeActiveOrders = document.getElementById("tab-badge-active-orders");
    if (badgeActiveOrders) badgeActiveOrders.textContent = activeQueueCount;

    const prepOrders = filteredOrders.filter(o => (o.status === "Ready" || o.status === "Completed") && (o.prepDurationSeconds || (o.readyAt && o.createdAt)));
    let totalPrepSecs = 0;
    prepOrders.forEach(o => {
      const dur = o.prepDurationSeconds || Math.round((new Date(o.readyAt || o.completedAt) - new Date(o.preparingStartedAt || o.createdAt)) / 1000);
      totalPrepSecs += Math.max(0, dur);
    });
    const avgPrepSecs = prepOrders.length > 0 ? Math.round(totalPrepSecs / prepOrders.length) : 0;
    const avgPrepMins = Math.floor(avgPrepSecs / 60);

    const targetPrepMinutes = Number(settings.targetPrepMinutes) || 15;
    const targetPrepSecs = targetPrepMinutes * 60;
    const nowTs = new Date();
    const overdueCount = orders.filter(o => {
      if (o.status !== "Preparing") return false;
      const start = new Date(o.preparingStartedAt || o.createdAt);
      return Math.floor((nowTs - start) / 1000) > targetPrepSecs;
    }).length;

    const queueStatusEl = document.getElementById("dash-queue-status");
    if (queueStatusEl) {
      queueStatusEl.innerHTML = `<i class="fa-solid fa-stopwatch"></i> Avg: ${avgPrepMins > 0 ? `${avgPrepMins}m` : (prepOrders.length > 0 ? `${avgPrepSecs}s` : '--m')}`;
    }

    const delayPillEl = document.getElementById("dash-delay-pill");
    if (delayPillEl) {
      if (overdueCount > 0) {
        delayPillEl.className = "dash-sub-pill pill-neutral";
        delayPillEl.style.color = "#dc2626";
        delayPillEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> ${overdueCount} Delayed!`;
      } else {
        delayPillEl.className = "dash-sub-pill pill-cash";
        delayPillEl.style.color = "";
        delayPillEl.innerHTML = `<i class="fa-solid fa-circle-check"></i> On-Time`;
      }
    }

    const pendingQueueCnt = activeQueueOrders.filter(o => o.status === "Pending").length;
    const preparingQueueCnt = activeQueueOrders.filter(o => o.status === "Preparing").length;
    const onTimeQueueCnt = Math.max(0, activeQueueCount - overdueCount);
    const slaPct = activeQueueCount > 0 ? Math.round((onTimeQueueCnt / activeQueueCount) * 100) : 100;
    const kitchenSlaPctEl = document.getElementById("dash-kitchen-sla-pct");
    const kitchenSlaBarEl = document.getElementById("dash-kitchen-sla-bar");
    const kitchenStageEl = document.getElementById("dash-kitchen-stage-pill");
    if (kitchenSlaPctEl) {
      kitchenSlaPctEl.textContent = `${slaPct}%`;
      kitchenSlaPctEl.style.color = slaPct >= 80 ? "#059669" : (slaPct >= 40 ? "#d97706" : "#dc2626");
    }
    if (kitchenSlaBarEl) {
      kitchenSlaBarEl.style.width = `${slaPct}%`;
      kitchenSlaBarEl.style.background = slaPct >= 80 ? "#10b981" : (slaPct >= 40 ? "#f59e0b" : "#ef4444");
    }
    if (kitchenStageEl) {
      kitchenStageEl.innerHTML = `<span>Pending: <strong style="color:#0f172a;">${pendingQueueCnt}</strong></span><span>Preparing: <strong style="color:#7c3aed;">${preparingQueueCnt}</strong></span>`;
    }
    const kitchenActionEl = document.getElementById("dash-kitchen-action-pill");
    if (kitchenActionEl) {
      if (activeQueueCount > 0) {
        kitchenActionEl.innerHTML = `<span><i class="fa-solid fa-fire"></i> ${activeQueueCount} Active in KDS</span><span>Open KDS →</span>`;
        kitchenActionEl.style.background = overdueCount > 0 ? "#fef2f2" : "#f5f3ff";
        kitchenActionEl.style.borderColor = overdueCount > 0 ? "#fecaca" : "#ddd6fe";
        kitchenActionEl.style.color = overdueCount > 0 ? "#b91c1c" : "#6d28d9";
      } else {
        kitchenActionEl.innerHTML = `<span><i class="fa-solid fa-circle-check"></i> Kitchen All Clear</span><span>Open KDS →</span>`;
        kitchenActionEl.style.background = "#ecfdf5";
        kitchenActionEl.style.borderColor = "#a7f3d0";
        kitchenActionEl.style.color = "#059669";
      }
    }

    // Expected Drawer Cash
    const expectedDrawerCash = Math.max(0, cashTotal - cashExpenses);
    const drawerValEl = document.getElementById("dash-drawer-val");
    if (drawerValEl) drawerValEl.textContent = `${currencySymbol}${Math.round(expectedDrawerCash).toLocaleString("en-IN")}`;

    const drawerAuditEl = document.getElementById("dash-drawer-audit-pill");
    if (drawerAuditEl) {
      let countedSum = null;
      try {
        const rawDenom = localStorage.getItem(`crust_denom_${todayStr}`);
        if (rawDenom) {
          const dm = JSON.parse(rawDenom);
          const sum = (Number(dm[500]) || 0) * 500 + (Number(dm[200]) || 0) * 200 + (Number(dm[100]) || 0) * 100 +
            (Number(dm[50]) || 0) * 50 + (Number(dm[20]) || 0) * 20 + (Number(dm[10]) || 0) * 10 + (Number(dm.coins) || 0);
          if (sum > 0) countedSum = sum;
        }
      } catch (e) {}
      if (countedSum !== null) {
        const diff = Math.round(countedSum - expectedDrawerCash);
        if (diff === 0) {
          drawerAuditEl.innerHTML = `<span><i class="fa-solid fa-circle-check"></i> Counted: ${currencySymbol}${countedSum.toLocaleString("en-IN")}</span><span>Matched ✓</span>`;
          drawerAuditEl.style.background = "#ecfdf5";
          drawerAuditEl.style.borderColor = "#a7f3d0";
          drawerAuditEl.style.color = "#059669";
        } else {
          drawerAuditEl.innerHTML = `<span><i class="fa-solid fa-triangle-exclamation"></i> Counted: ${currencySymbol}${countedSum.toLocaleString("en-IN")}</span><span>${diff > 0 ? `+${currencySymbol}${diff}` : `-${currencySymbol}${Math.abs(diff)}`}</span>`;
          drawerAuditEl.style.background = "#fff7ed";
          drawerAuditEl.style.borderColor = "#fed7aa";
          drawerAuditEl.style.color = "#c2410c";
        }
      } else {
        drawerAuditEl.innerHTML = `<span><i class="fa-solid fa-calculator"></i> Drawer Audit</span><span>Tap to Count →</span>`;
        drawerAuditEl.style.background = "#f0f9ff";
        drawerAuditEl.style.borderColor = "#bae6fd";
        drawerAuditEl.style.color = "#0369a1";
      }
    }

    const digitalSubEl = document.getElementById("dash-digital-sub");
    if (digitalSubEl) digitalSubEl.textContent = `UPI / Online: ${currencySymbol}${Math.round(upiTotal).toLocaleString("en-IN")}`;

    const cashSalesPill = document.getElementById("dash-cash-sales-pill");
    if (cashSalesPill) cashSalesPill.innerHTML = `<i class="fa-solid fa-money-bill-wave"></i> Cash: ${currencySymbol}${Math.round(cashTotal).toLocaleString("en-IN")}`;

    let swiggySales = 0;
    let zomatoSales = 0;
    validOrders.forEach(o => {
      const pmLower = String((o && o.paymentMethod) || "").trim().toLowerCase();
      const amt = Number(o && o.total) || 0;
      if (pmLower === "swiggy") swiggySales += amt;
      else if (pmLower === "zomato") zomatoSales += amt;
    });

    const swiggyPill = document.getElementById("dash-swiggy-pill");
    if (swiggyPill) swiggyPill.innerHTML = `<i class="fa-solid fa-motorcycle"></i> Swiggy: ${currencySymbol}${Math.round(swiggySales).toLocaleString("en-IN")}`;

    const zomatoPill = document.getElementById("dash-zomato-pill");
    if (zomatoPill) zomatoPill.innerHTML = `<i class="fa-solid fa-utensils"></i> Zomato: ${currencySymbol}${Math.round(zomatoSales).toLocaleString("en-IN")}`;

    const totalCollectionAll = cashTotal + upiTotal + cardTotal + swiggySales + zomatoSales;
    const drawerTotalLbl = document.getElementById("dash-drawer-total-lbl");
    if (drawerTotalLbl) drawerTotalLbl.textContent = `Total ${currencySymbol}${Math.round(totalCollectionAll).toLocaleString("en-IN")}`;
    const setMixW = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.style.width = totalCollectionAll > 0 ? `${Math.round((val / totalCollectionAll) * 100)}%` : "0%";
    };
    setMixW("dash-mix-cash-bar", cashTotal);
    setMixW("dash-mix-upi-bar", upiTotal + cardTotal);
    setMixW("dash-mix-swiggy-bar", swiggySales);
    setMixW("dash-mix-zomato-bar", zomatoSales);

    // Customer Retention & Counts (Direct POS bills only)
    const custMap = {};
    directValidOrders.forEach(o => {
      const phone = (o.customerPhone || "").trim();
      const name = (o.customerName || "").trim() || "Walk-in";
      const key = phone ? phone : name;
      if (!custMap[key]) custMap[key] = { name, phone, count: 0, spent: 0 };
      custMap[key].count++;
      custMap[key].spent += (Number(o.total) || 0);
    });

    const totalUniqueCust = Object.keys(custMap).length;
    const repeatCustCount = Object.values(custMap).filter(c => c.count > 1).length;
    const repeatCustRate = totalUniqueCust > 0 ? Math.round((repeatCustCount / totalUniqueCust) * 100) : 0;

    // Render Subsections
    this.renderChannels(directValidOrders, grossSales, currencySymbol);
    this.renderShiftsAndPeak(directValidOrders, currencySymbol);
    this.renderLiveKitchenQueue(activeQueueOrders);
    this.renderFinancialsTab(cashTotal, cashExpenses, expectedDrawerCash, periodExpenses, currencySymbol);
    this.renderBestSellers(directFilteredOrders, products, categories, currencySymbol);
    this.renderInventoryWatch();
    this.renderCustomerInsights(custMap, totalUniqueCust, repeatCustRate, currencySymbol);
    this.renderRecentBills(filteredOrders, currencySymbol);

    // Visual Charts
    this.renderSalesChart(orders, todayStr);
    this.renderPaymentChart(orders, todayStr);
    this.renderCategoryChart(directValidOrders);
  },

  // Channels (Dine-in vs Parcel vs Delivery)
  renderChannels(validOrders, grossSales, currencySymbol) {
    let dineCount = 0, dineSales = 0;
    let takeCount = 0, takeSales = 0;
    let delCount = 0, delSales = 0;

    validOrders.forEach(o => {
      const type = (o.type || "Dine-in").toLowerCase();
      const amt = Number(o.total) || 0;
      if (type.includes("takeaway") || type.includes("parcel")) {
        takeCount++;
        takeSales += amt;
      } else if (type.includes("delivery")) {
        delCount++;
        delSales += amt;
      } else {
        dineCount++;
        dineSales += amt;
      }
    });

    const dinePct = grossSales > 0 ? Math.round((dineSales / grossSales) * 100) : 0;
    const takePct = grossSales > 0 ? Math.round((takeSales / grossSales) * 100) : 0;
    const delPct = grossSales > 0 ? Math.round((delSales / grossSales) * 100) : 0;

    const setEl = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setEl("channel-dine-sales", `${currencySymbol}${Math.round(dineSales).toLocaleString("en-IN")}`);
    setEl("channel-dine-count", `${dineCount} orders (${dinePct}%)`);
    setEl("channel-dine-avg", `Avg: ${currencySymbol}${dineCount > 0 ? Math.round(dineSales / dineCount) : 0}/table`);

    setEl("channel-take-sales", `${currencySymbol}${Math.round(takeSales).toLocaleString("en-IN")}`);
    setEl("channel-take-count", `${takeCount} orders (${takePct}%)`);
    setEl("channel-take-avg", `Avg: ${currencySymbol}${takeCount > 0 ? Math.round(takeSales / takeCount) : 0}/parcel`);

    setEl("channel-del-sales", `${currencySymbol}${Math.round(delSales).toLocaleString("en-IN")}`);
    setEl("channel-del-count", `${delCount} orders (${delPct}%)`);
    setEl("channel-del-avg", `Avg: ${currencySymbol}${delCount > 0 ? Math.round(delSales / delCount) : 0}/delivery`);

    const barDine = document.getElementById("channel-dine-bar");
    if (barDine) barDine.style.width = `${dinePct}%`;

    const barTake = document.getElementById("channel-take-bar");
    if (barTake) barTake.style.width = `${takePct}%`;

    const barDel = document.getElementById("channel-del-bar");
    if (barDel) barDel.style.width = `${delPct}%`;
  },

  // Shifts and Peak Hour
  renderShiftsAndPeak(validOrders, currencySymbol) {
    const container = document.getElementById("dash-shifts-container");
    if (!container) return;

    const shifts = [
      { name: "1 PM – 5 PM", label: "Lunch Shift", icon: "fa-sun", color: "#f59e0b", orders: 0, sales: 0, match: h => h >= 13 && h < 17 },
      { name: "5 PM – 7 PM", label: "Evening Snacks", icon: "fa-mug-hot", color: "#ff7343", orders: 0, sales: 0, match: h => h >= 17 && h < 19 },
      { name: "7 PM – 10 PM", label: "Dinner Rush", icon: "fa-utensils", color: "#7c3aed", orders: 0, sales: 0, match: h => h >= 19 && h < 22 },
      { name: "10 PM – 11:50 PM", label: "Late Night", icon: "fa-moon", color: "#4f46e5", orders: 0, sales: 0, match: h => h >= 22 && h < 24 }
    ];

    const hourFrequency = {};
    validOrders.forEach(o => {
      const d = new Date(o.createdAt);
      if (isNaN(d.getTime())) return;
      const h = d.getHours();
      const amt = Number(o.total) || 0;
      hourFrequency[h] = (hourFrequency[h] || 0) + 1;

      for (const s of shifts) {
        if (s.match(h)) {
          s.orders++;
          s.sales += amt;
          break;
        }
      }
    });

    let peakHour = null;
    let maxHourOrders = 0;
    Object.keys(hourFrequency).forEach(h => {
      if (hourFrequency[h] > maxHourOrders) {
        maxHourOrders = hourFrequency[h];
        peakHour = Number(h);
      }
    });

    const peakBannerEl = document.getElementById("dash-peak-banner-text");
    if (peakBannerEl) {
      if (peakHour !== null && maxHourOrders > 0) {
        const ampm1 = peakHour >= 12 ? 'PM' : 'AM';
        const h1 = peakHour % 12 || 12;
        const nextH = (peakHour + 1) % 24;
        const ampm2 = nextH >= 12 ? 'PM' : 'AM';
        const h2 = nextH % 12 || 12;
        peakBannerEl.textContent = `Busiest Operational Rush: ${h1} ${ampm1} – ${h2} ${ampm2} (${maxHourOrders} bills generated)`;
      } else {
        peakBannerEl.textContent = `Continuous Service Active • All Shifts Monitored`;
      }
    }

    const currentHour = new Date().getHours();
    container.innerHTML = shifts.map(s => {
      const isCurrent = s.match(currentHour);
      return `
        <div class="dash-shift-card ${isCurrent ? 'active-shift' : ''}">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 12px; font-weight: 800; color: var(--text-dark); display: flex; align-items: center; gap: 6px;">
              <i class="fa-solid ${s.icon}" style="color: ${s.color};"></i> ${s.name}
            </span>
            ${isCurrent ? `<span style="background: #2563eb; color: #fff; font-size: 9px; font-weight: 800; padding: 2px 7px; border-radius: 6px;">ACTIVE</span>` : ''}
          </div>
          <div style="font-size: 11px; font-weight: 700; color: var(--text-muted);">${s.label}</div>
          <div style="display: flex; justify-content: space-between; align-items: baseline; margin-top: 4px;">
            <span style="font-size: 16px; font-weight: 900; color: ${s.color};">${currencySymbol}${Math.round(s.sales).toLocaleString("en-IN")}</span>
            <span style="font-size: 11px; font-weight: 700; color: var(--text-muted);">${s.orders} bills</span>
          </div>
        </div>
      `;
    }).join("");
  },

  // Live Kitchen Tickets in Operations Tab
  renderLiveKitchenQueue(activeOrders) {
    const countEl = document.getElementById("dash-live-ticket-count");
    if (countEl) countEl.textContent = activeOrders.length;

    const listEl = document.getElementById("dash-live-tickets-list");
    if (!listEl) return;

    if (activeOrders.length === 0) {
      listEl.innerHTML = `
        <div style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 12px; padding: 16px; text-align: center;">
          <i class="fa-solid fa-circle-check" style="font-size: 22px; color: #16a34a; margin-bottom: 4px; display: block;"></i>
          <div style="font-weight: 800; font-size: 13px; color: #166534;">Kitchen Queue is 100% Clear!</div>
          <div style="font-size: 11px; color: #15803d; margin-top: 2px;">No orders currently pending or preparing. Ready for new tickets.</div>
        </div>
      `;
      return;
    }

    const now = new Date();
    listEl.innerHTML = activeOrders.slice(0, 5).map(o => {
      const elapsedMins = Math.max(0, Math.floor((now - new Date(o.createdAt)) / 60000));
      const isUrgent = elapsedMins >= 15;
      const isWarning = elapsedMins >= 10 && !isUrgent;
      const badgeBg = isUrgent ? "#fee2e2" : (isWarning ? "#fffbeb" : "#ecfdf5");
      const badgeColor = isUrgent ? "#dc2626" : (isWarning ? "#b45309" : "#059669");

      const itemsStr = Array.isArray(o.items) ? o.items.map(i => `${i.quantity}x ${i.name}`).join(", ") : "Items";

      return `
        <div style="padding: 10px 14px; background: #f8fafc; border: 1px solid var(--border-color); border-radius: 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px;">
          <div style="min-width: 0; flex: 1;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-weight: 850; font-size: 13px; color: var(--text-dark);">#${o.orderNumber || "Bill"}</span>
              <span class="dash-tag tag-neutral">${o.type || "Dine-in"}</span>
              <span style="font-size: 11px; font-weight: 700; color: ${badgeColor}; background: ${badgeBg}; padding: 2px 8px; border-radius: 6px;">
                <i class="fa-solid fa-clock"></i> ${elapsedMins}m in kitchen
              </span>
            </div>
            <div style="font-size: 11px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px;">
              ${itemsStr}
            </div>
          </div>
          <a href="#orders" style="font-size: 11px; font-weight: 800; color: #2563eb; text-decoration: none; background: #eff6ff; padding: 4px 10px; border-radius: 8px; flex-shrink: 0;">
            View in KDS
          </a>
        </div>
      `;
    }).join("");
  },

  // Financials Tab (Drawer Balance, Expenses, Tally)
  renderFinancialsTab(cashTotal, cashExpenses, expectedDrawerCash, periodExpenses, currencySymbol) {
    const finCashIn = document.getElementById("dash-fin-cash-in");
    if (finCashIn) finCashIn.textContent = `${currencySymbol}${Math.round(cashTotal).toLocaleString("en-IN")}`;

    const finCashOut = document.getElementById("dash-fin-cash-out");
    if (finCashOut) finCashOut.textContent = `-${currencySymbol}${Math.round(cashExpenses).toLocaleString("en-IN")}`;

    const finExpectedTotal = document.getElementById("dash-fin-expected-total");
    if (finExpectedTotal) finExpectedTotal.textContent = `${currencySymbol}${Math.round(expectedDrawerCash).toLocaleString("en-IN")}`;

    const expensesList = document.getElementById("dash-expenses-summary-list");
    if (expensesList) {
      if (periodExpenses.length === 0) {
        expensesList.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 12px; font-size: 11.5px;">No overhead expenses recorded for this period.</div>`;
      } else {
        expensesList.innerHTML = periodExpenses.slice(0, 6).map(e => {
          const esc = typeof window.escapeHtml === "function" ? window.escapeHtml : (v) => String(v || "");
          const payMode = e.paymentMode || e.paymentMethod || "Cash";
          return `
          <div style="padding: 9px 12px; background: #ffffff; border: 1px solid #f0f3f9; border-radius: 12px; display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; box-shadow: 0 2px 6px rgba(22, 27, 46, 0.02);">
            <div>
              <span style="font-weight: 800; color: var(--text-dark);">${esc(e.description)}</span>
              <span style="color: var(--text-muted); margin-left: 6px; font-size: 11px;">(${esc(e.category || 'General')}) • ${esc(payMode)}</span>
            </div>
            <span style="font-weight: 850; color: #dc2626;">-${currencySymbol}${Math.round(e.amount)}</span>
          </div>
        `;
        }).join("");
      }
    }
  },

  // Denomination Calculator
  renderDenominationInputs() {
    const container = document.getElementById("dash-denom-rows-container");
    if (!container) return;

    const notes = [500, 200, 100, 50, 20, 10];
    container.innerHTML = notes.map(note => `
      <div class="dash-denom-row">
        <span style="font-weight: 800; font-size: 12.5px; color: var(--text-dark);">₹${note} x</span>
        <input type="number" min="0" value="${this.denominations[note] || ''}" placeholder="0" class="dash-denom-input" id="dash-denom-${note}" oninput="views.dashboard.onDenomInput(${note}, this.value)">
        <span style="text-align: right; font-weight: 850; font-size: 12.5px; color: #2563eb;" id="dash-denom-sub-${note}">₹0</span>
      </div>
    `).join("");
  },

  onDenomInput(note, val) {
    const count = parseInt(val, 10) || 0;
    this.denominations[note] = Math.max(0, count);

    const subEl = document.getElementById(`dash-denom-sub-${note}`);
    if (subEl) subEl.textContent = `₹${(note * count).toLocaleString("en-IN")}`;

    this.calculateDenominationTotal();
  },

  resetDenominations() {
    [500, 200, 100, 50, 20, 10].forEach(note => {
      this.denominations[note] = 0;
      const input = document.getElementById(`dash-denom-${note}`);
      if (input) input.value = "";
      const subEl = document.getElementById(`dash-denom-sub-${note}`);
      if (subEl) subEl.textContent = "₹0";
    });
    this.calculateDenominationTotal();
  },

  calculateDenominationTotal() {
    let totalCounted = 0;
    [500, 200, 100, 50, 20, 10].forEach(note => {
      totalCounted += note * (this.denominations[note] || 0);
    });

    const totalValEl = document.getElementById("dash-denom-total-val");
    if (totalValEl) totalValEl.textContent = `₹${totalCounted.toLocaleString("en-IN")}`;

    // Compare with expected cash
    const orders = window.db.get("orders") || [];
    const expenses = window.db.get("expenses") || [];
    const { todayStr } = this.getTimeframeDates();

    const cashSales = orders
      .filter(o => this.getOrderLocalDateStr(o) === todayStr && o.status !== "Cancelled" && o.paymentMethod === "Cash")
      .reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    const cashExpenses = expenses
      .filter(e => this.getOrderLocalDateStr(e) === todayStr && (e.paymentMode || e.paymentMethod || "Cash").toLowerCase() === "cash")
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const expectedCash = Math.max(0, cashSales - cashExpenses);
    const variance = totalCounted - expectedCash;

    const alertEl = document.getElementById("dash-denom-variance-alert");
    if (alertEl) {
      if (totalCounted === 0) {
        alertEl.style.display = "none";
      } else {
        alertEl.style.display = "block";
        if (variance === 0) {
          alertEl.style.color = "#059669";
          alertEl.innerHTML = `<i class="fa-solid fa-circle-check"></i> Drawer is Perfectly Balanced (₹0 discrepancy)`;
        } else if (variance > 0) {
          alertEl.style.color = "#2563eb";
          alertEl.innerHTML = `<i class="fa-solid fa-arrow-up"></i> Cash Excess / Over by +₹${Math.round(variance).toLocaleString("en-IN")}`;
        } else {
          alertEl.style.color = "#dc2626";
          alertEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Cash Shortage of -₹${Math.round(Math.abs(variance)).toLocaleString("en-IN")}`;
        }
      }
    }
  },

  saveDrawerAuditRecord() {
    let totalCounted = 0;
    [500, 200, 100, 50, 20, 10].forEach(note => {
      totalCounted += note * (this.denominations[note] || 0);
    });

    if (totalCounted <= 0) {
      window.showToast("Please enter counted note denominations first.", "error");
      return;
    }

    const orders = window.db.get("orders") || [];
    const expenses = window.db.get("expenses") || [];
    const { todayStr } = this.getTimeframeDates();

    const cashSales = orders
      .filter(o => this.getOrderLocalDateStr(o) === todayStr && o.status !== "Cancelled" && o.paymentMethod === "Cash")
      .reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    const cashExpenses = expenses
      .filter(e => this.getOrderLocalDateStr(e) === todayStr && (e.paymentMode || e.paymentMethod || "Cash").toLowerCase() === "cash")
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const expectedCash = Math.max(0, cashSales - cashExpenses);
    const variance = totalCounted - expectedCash;

    const auditRecord = {
      date: todayStr,
      timestamp: new Date().toISOString(),
      expected: expectedCash,
      counted: totalCounted,
      variance: variance,
      denominations: { ...this.denominations },
      note: "Denomination physical tally recorded via Executive Dashboard"
    };

    const audits = window.db.get("drawer_audits") || [];
    audits.unshift(auditRecord);
    window.db.set("drawer_audits", audits);

    window.showToast(`Audit saved! Total counted: ₹${totalCounted.toLocaleString("en-IN")} (${variance >= 0 ? '+' : ''}${Math.round(variance)} variance)`, "success");
  },

  // Best Sellers Leaderboard
  renderBestSellers(orders, products, categories, currencySymbol) {
    const costMap = (window.db && typeof window.db.getProductCostMap === "function")
      ? window.db.getProductCostMap()
      : {};

    const productSoldCounter = {};
    const productRevenueCounter = {};
    const productProfitCounter = {};

    const isAggBs = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());

    orders.forEach(o => {
      if (!o || o.status === "Cancelled" || isAggBs(o) || !Array.isArray(o.items)) return;
      o.items.forEach(item => {
        const name = item.name || "Unknown Item";
        const qty = Number(item.quantity) || 1;
        const lineRev = (Number(item.price) || 0) * qty;

        const cleanKey = String(name).trim().toLowerCase();
        const costInfo = (item.productId && costMap[item.productId]) || costMap[cleanKey] || null;
        const unitCost = (item.costPrice !== undefined && item.costPrice !== null && !isNaN(item.costPrice) && Number(item.costPrice) >= 0)
          ? Number(item.costPrice)
          : (costInfo ? Number(costInfo.costPrice) : ((Number(item.price) || 0) * 0.32));
        const lineCost = unitCost * qty;
        const lineProfit = Math.max(0, lineRev - lineCost);

        productSoldCounter[name] = (productSoldCounter[name] || 0) + qty;
        productRevenueCounter[name] = (productRevenueCounter[name] || 0) + lineRev;
        productProfitCounter[name] = (productProfitCounter[name] || 0) + lineProfit;
      });
    });

    const allSortedItems = Object.keys(productSoldCounter)
      .map(name => {
        const prod = products.find(p => p.name === name || (p.name && name.startsWith(p.name)));
        const cat = prod ? categories.find(c => c.id === prod.category) : null;
        const cleanKey = String(name).trim().toLowerCase();
        const costInfo = costMap[cleanKey];
        const qty = productSoldCounter[name];
        const revenue = productRevenueCounter[name] || 0;
        const profit = productProfitCounter[name] || 0;
        const marginPct = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;

        return {
          name: name,
          category: cat ? cat.name : (costInfo ? costInfo.category : "Menu Item"),
          quantity: qty,
          revenue: revenue,
          profit: profit,
          profitPerUnit: qty > 0 ? Math.round(profit / qty) : 0,
          marginPct: marginPct
        };
      })
      .sort((a, b) => {
        if (this.bestSellerSort === "rev") return b.revenue - a.revenue;
        if (this.bestSellerSort === "profit") return b.profit - a.profit;
        if (this.bestSellerSort === "lowmargin") return a.marginPct - b.marginPct || b.revenue - a.revenue;
        return b.quantity - a.quantity;
      });

    const summaryEl = document.getElementById("dash-bestseller-summary");
    if (summaryEl) {
      const totQty = allSortedItems.reduce((s, i) => s + i.quantity, 0);
      const totRev = allSortedItems.reduce((s, i) => s + i.revenue, 0);
      const totProf = allSortedItems.reduce((s, i) => s + i.profit, 0);
      const avgMarg = totRev > 0 ? Math.round((totProf / totRev) * 100) : 0;
      summaryEl.innerHTML = `
        <div class="dash-bs-kpi"><span>Items Sold</span><strong>${totQty} pcs</strong></div>
        <div class="dash-bs-kpi"><span>Menu Sales</span><strong style="color:#2563eb;">${currencySymbol}${Math.round(totRev).toLocaleString("en-IN")}</strong></div>
        <div class="dash-bs-kpi"><span>Dish Profit</span><strong style="color:#059669;">+${currencySymbol}${Math.round(totProf).toLocaleString("en-IN")}</strong></div>
        <div class="dash-bs-kpi"><span>Avg Margin</span><strong>${avgMarg}%</strong></div>
      `;
    }

    const toggleAllBtn = document.getElementById("dash-bestseller-toggle-btn");
    if (toggleAllBtn) {
      toggleAllBtn.textContent = this.bestSellerShowAll
        ? `Top 5`
        : `All (${allSortedItems.length})`;
    }

    const q = (this.bestSellerSearch || "").trim().toLowerCase();
    const container = document.getElementById("dash-best-sellers-list");
    if (!container) return;

    if (this.bestSellerSort === "category") {
      const catMap = {};
      allSortedItems.forEach(it => {
        const cName = it.category || "Menu Item";
        if (!catMap[cName]) catMap[cName] = { name: cName, quantity: 0, revenue: 0, profit: 0, dishes: 0 };
        catMap[cName].quantity += it.quantity;
        catMap[cName].revenue += it.revenue;
        catMap[cName].profit += it.profit;
        catMap[cName].dishes += 1;
      });
      const catRows = Object.values(catMap)
        .map(c => ({ ...c, marginPct: c.revenue > 0 ? Math.round((c.profit / c.revenue) * 100) : 0 }))
        .filter(c => !q || c.name.toLowerCase().includes(q))
        .sort((a, b) => b.revenue - a.revenue);
      const showCats = this.bestSellerShowAll ? catRows : catRows.slice(0, 6);
      if (toggleAllBtn) toggleAllBtn.textContent = this.bestSellerShowAll ? `Top 6` : `All (${catRows.length})`;
      if (showCats.length === 0) {
        container.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 20px; font-size: 12px;">No matching categories found.</div>`;
        return;
      }
      const maxCatRev = showCats[0].revenue || 1;
      const totCatRev = catRows.reduce((s, c) => s + c.revenue, 0) || 1;
      container.innerHTML = showCats.map((c, idx) => {
        const barPct = Math.max(5, Math.round((c.revenue / maxCatRev) * 100));
        const sharePct = Math.round((c.revenue / totCatRev) * 100);
        return `
          <div class="dash-bs-row">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
              <div style="min-width: 0;">
                <div style="font-weight: 800; font-size: 13px; color: var(--text-dark);">#${idx + 1} ${window.escapeHtml(c.name)} <span style="font-size:10.5px; color:#64748b; font-weight:700;">(${c.dishes} dishes · ${sharePct}% share)</span></div>
                <div style="font-size: 10.5px; color: #059669; font-weight: 750; margin-top: 2px;">${c.marginPct}% Margin · +${currencySymbol}${Math.round(c.profit).toLocaleString("en-IN")} profit</div>
              </div>
              <div style="text-align: right; flex-shrink: 0;">
                <div style="font-weight: 900; color: #2563eb; font-size: 13px;">${currencySymbol}${Math.round(c.revenue).toLocaleString("en-IN")}</div>
                <div style="font-size: 11px; color: var(--text-muted); font-weight: 700;">${c.quantity} pcs sold</div>
              </div>
            </div>
            <div class="dash-pacing-progress-bg" style="height: 5px; background: #f1f5f9; border-radius: 6px; overflow: hidden;">
              <div class="dash-pacing-progress-fill" style="width: ${barPct}%; height: 100%; background: linear-gradient(90deg, #2563eb, #10b981); border-radius: 6px;"></div>
            </div>
          </div>
        `;
      }).join("");
      return;
    }

    if (this.bestSellerSort === "zerosale") {
      const soldNames = new Set(allSortedItems.map(i => i.name.trim().toLowerCase()));
      const zeroDishes = (products || [])
        .filter(p => p && p.name && !soldNames.has(p.name.trim().toLowerCase()))
        .map(p => {
          const cat = (categories || []).find(c => c.id === p.category);
          return { name: p.name, category: cat ? cat.name : "Menu Item", price: Number(p.price) || 0 };
        })
        .filter(p => !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
      const showZero = this.bestSellerShowAll ? zeroDishes : zeroDishes.slice(0, 8);
      if (toggleAllBtn) toggleAllBtn.textContent = this.bestSellerShowAll ? `Top 8` : `All (${zeroDishes.length})`;
      if (showZero.length === 0) {
        container.innerHTML = `<div style="text-align: center; color: #059669; padding: 20px; font-size: 12px; font-weight: 700;">✓ All menu items had sales in this period!</div>`;
        return;
      }
      container.innerHTML = showZero.map((d, idx) => `
        <div class="dash-bs-row" style="border-color: #fee2e2; background: #fffafa;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
            <div style="min-width: 0;">
              <div style="font-weight: 800; font-size: 12.5px; color: #0f172a;">#${idx + 1} ${window.escapeHtml(d.name)}</div>
              <div style="font-size: 10.5px; color: #64748b; font-weight: 600;">${window.escapeHtml(d.category)} · Price ${currencySymbol}${d.price.toLocaleString("en-IN")}</div>
            </div>
            <span style="font-size: 10.5px; font-weight: 800; color: #dc2626; background: #fee2e2; border: 1px solid #fecaca; padding: 2px 8px; border-radius: 999px;">0 Sold</span>
          </div>
        </div>
      `).join("");
      return;
    }

    const filteredList = q
      ? allSortedItems.filter(i => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q))
      : allSortedItems;
    const bestSellersList = this.bestSellerShowAll ? filteredList : filteredList.slice(0, 5);

    if (bestSellersList.length === 0) {
      container.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 20px; font-size: 12px;">${q ? "No matching dishes found." : "No sales recorded for this period."}</div>`;
      return;
    }

    const maxVal = this.bestSellerSort === "rev"
      ? (bestSellersList[0].revenue || 1)
      : (this.bestSellerSort === "profit"
        ? (bestSellersList[0].profit || 1)
        : (this.bestSellerSort === "lowmargin" ? 100 : (bestSellersList[0].quantity || 1)));
    const rankBadges = ["rank-1", "rank-2", "rank-3", "rank-other", "rank-other"];
    const rankIcons = ["🥇", "🥈", "🥉"];

    container.innerHTML = bestSellersList.map((item, idx) => {
      const curVal = this.bestSellerSort === "rev"
        ? item.revenue
        : (this.bestSellerSort === "profit"
          ? item.profit
          : (this.bestSellerSort === "lowmargin" ? item.marginPct : item.quantity));
      const pct = Math.max(5, Math.min(100, Math.round((curVal / (maxVal || 1)) * 100)));
      const isLowMargin = item.marginPct < 45;
      const badgeCls = rankBadges[idx] || "rank-other";
      const rankLabel = rankIcons[idx] || String(idx + 1);

      return `
        <div class="dash-bs-row">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
              <span class="rank-badge ${badgeCls}" style="font-size: 13px; font-weight: 850;">${rankLabel}</span>
              <div style="min-width: 0;">
                <div style="font-weight: 800; font-size: 13px; color: var(--text-dark); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                  ${window.escapeHtml(item.name)}
                </div>
                <div style="font-size: 10.5px; color: var(--text-muted); font-weight: 600; display: flex; align-items: center; gap: 5px; margin-top: 1px; flex-wrap: wrap;">
                  <span style="color: #2563eb; font-weight: 750;">${window.escapeHtml(item.category)}</span>
                  <span style="color: #cbd5e1;">•</span>
                  <span style="color: ${isLowMargin ? '#b91c1c' : '#059669'}; font-weight: 750; background: ${isLowMargin ? '#fff1f2' : '#ecfdf5'}; border: 1px solid ${isLowMargin ? '#fecdd3' : '#a7f3d0'}; padding: 1px 6px; border-radius: 6px;">${item.marginPct}% Margin${isLowMargin ? ' (Watch)' : ''}</span>
                  <span style="color: #64748b;">(${currencySymbol}${item.profitPerUnit}/pc)</span>
                </div>
              </div>
            </div>
            <div style="text-align: right; flex-shrink: 0;">
              <div style="font-weight: 850; color: #ff8a5c; font-size: 13px;">${item.quantity} sold</div>
              <div style="font-size: 11px; color: var(--text-muted); font-weight: 600; margin-top: 1px;">
                ${currencySymbol}${Math.round(item.revenue).toLocaleString("en-IN")} · <strong style="color: #059669;">+${currencySymbol}${Math.round(item.profit).toLocaleString("en-IN")}</strong>
              </div>
            </div>
          </div>
          <div class="dash-pacing-progress-bg" style="height: 5px; background: #f1f5f9; border-radius: 6px; overflow: hidden;">
            <div class="dash-pacing-progress-fill" style="width: ${pct}%; height: 100%; background: ${isLowMargin ? 'linear-gradient(90deg, #f43f5e, #fb923c)' : 'linear-gradient(90deg, #ff8a5c, #10b981)'}; border-radius: 6px; transition: width 0.3s ease;"></div>
          </div>
        </div>
      `;
    }).join("");
  },

  openAggAnalyticsTab() {
    if (window.views && window.views.reports) {
      window.views.reports.activeTab = "aggregators";
    }
    if (window.location.hash === "#reports") {
      if (window.app && typeof window.app.route === "function") {
        window.app.route();
      }
    } else {
      window.location.hash = "#reports";
    }
  },

  getDashAggCycleRange(plat, offset = 0) {
    const now = this.getReferenceNow();
    if (window.db && typeof window.db.getAggregatorDefaultDateRange === "function") {
      return window.db.getAggregatorDefaultDateRange(plat, now, offset);
    }
    const todayStr = this.getLocalDateStr(now);
    const start = new Date(now.getTime());
    start.setDate(now.getDate() - 6);
    return { fromDate: this.getLocalDateStr(start), toDate: todayStr, cycleLabel: "7 Days" };
  },

  setDashAggPlatform(plat) {
    this.dashAggPlatform = plat === "Zomato" ? "Zomato" : "Swiggy";
    this.dashAggWeekOffset = 0;
    const range = this.getDashAggCycleRange(this.dashAggPlatform, 0);
    this.dashAggFromDate = range.fromDate;
    this.dashAggToDate = range.toDate;
    this.renderAggregatorDashboardHub();
  },

  setDashAggWeekOffset(offset) {
    this.dashAggWeekOffset = Number(offset) || 0;
    const range = this.getDashAggCycleRange(this.dashAggPlatform, this.dashAggWeekOffset);
    this.dashAggFromDate = range.fromDate;
    this.dashAggToDate = range.toDate;
    this.renderAggregatorDashboardHub();
  },

  refreshDashAggPreview() {
    if (!window.db || typeof window.db.previewAggregatorSettlement !== "function") return;
    const settings = window.db.get("settings") || {};
    const c = settings.currencySymbol || "₹";
    const fromEl = document.getElementById("dash-agg-from");
    const toEl = document.getElementById("dash-agg-to");
    const payEl = document.getElementById("dash-agg-payout");
    const prevEl = document.getElementById("dash-agg-live-preview");
    const fromVal = fromEl ? fromEl.value : (this.dashAggFromDate || "");
    const toVal = toEl ? toEl.value : (this.dashAggToDate || "");
    this.dashAggFromDate = fromVal;
    this.dashAggToDate = toVal;
    if (!prevEl) return;

    const plat = this.dashAggPlatform === "Zomato" ? "Zomato" : "Swiggy";
    const p = window.db.previewAggregatorSettlement(plat, fromVal, toVal);
    const payoutVal = Number(payEl ? payEl.value : 0) || 0;

    if (payoutVal > 0) {
      const comm = Math.max(0, p.menuValue - payoutVal);
      const commPct = p.menuValue > 0 ? Math.round((comm / p.menuValue) * 1000) / 10 : 0;
      const netMargin = payoutVal - p.foodCostCOGS;
      const netPct = Math.round((netMargin / payoutVal) * 1000) / 10;
      const pos = netMargin >= 0;
      prevEl.innerHTML = `
        <span>${plat}: <strong>${p.ordersCount} ord</strong> · Cost <strong>${c}${Math.round(p.foodCostCOGS).toLocaleString("en-IN")}</strong> · Comm ${commPct}%</span>
        <strong style="color:${pos ? "#059669" : "#dc2626"};">Margin: ${pos ? "+" : "-"}${c}${Math.abs(Math.round(netMargin)).toLocaleString("en-IN")} (${netPct}%)</strong>
      `;
    } else {
      prevEl.innerHTML = `
        <span>${plat} (${p.ordersCount} orders): Menu <strong>${c}${Math.round(p.menuValue).toLocaleString("en-IN")}</strong> · Food Cost <strong style="color:#b45309;">${c}${Math.round(p.foodCostCOGS).toLocaleString("en-IN")}</strong></span>
        <span style="color:#64748b;">Enter payout ↑</span>
      `;
    }
  },

  saveDashAggregatorPayout() {
    if (!window.db || typeof window.db.saveAggregatorSettlement !== "function") return;
    const settings = window.db.get("settings") || {};
    const c = settings.currencySymbol || "₹";
    const plat = this.dashAggPlatform === "Zomato" ? "Zomato" : "Swiggy";
    const todayStr = this.getLocalDateStr(this.getReferenceNow());
    const fromDate = (document.getElementById("dash-agg-from") || {}).value || this.dashAggFromDate || todayStr;
    const toDate = (document.getElementById("dash-agg-to") || {}).value || this.dashAggToDate || todayStr;
    const payEl = document.getElementById("dash-agg-payout");
    const noteEl = document.getElementById("dash-agg-note");
    const payoutAmount = Number(payEl ? payEl.value : 0) || 0;
    const notes = (noteEl ? noteEl.value : "") || "";

    if (payoutAmount <= 0) {
      if (typeof window.showToast === "function") {
        window.showToast(`Please enter ${plat} bank payout amount (> ₹0).`, "warning");
      }
      if (payEl) payEl.focus();
      return;
    }

    const res = window.db.saveAggregatorSettlement({
      platform: plat,
      fromDate,
      toDate,
      settledDate: todayStr,
      payoutAmount,
      notes
    });

    if (res && res.success && res.settlement) {
      const s = res.settlement;
      const sign = s.netMarginAmount >= 0 ? "+" : "-";
      if (payEl) payEl.value = "";
      if (noteEl) noteEl.value = "";
      if (typeof window.showToast === "function") {
        window.showToast(`${s.platform} weekly payout saved! Net Margin: ${sign}${c}${Math.abs(Math.round(s.netMarginAmount)).toLocaleString("en-IN")} (${s.netMarginPct}%)`, "success");
      }
      this.calculateAndRenderMetrics();
      if (window.updateSidebarSummary) window.updateSidebarSummary();
      if (window.businessIntel && typeof window.businessIntel.refreshAll === "function") window.businessIntel.refreshAll();
    }
  },

  renderAggregatorDashboardHub() {
    const bodyEl = document.getElementById("dash-agg-hub-body");
    if (!bodyEl) return;

    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";
    const now = this.getReferenceNow();
    const activePlat = this.dashAggPlatform === "Zomato" ? "Zomato" : "Swiggy";
    const defaultRange = this.getDashAggCycleRange(activePlat, this.dashAggWeekOffset || 0);

    if (!this.dashAggFromDate) this.dashAggFromDate = defaultRange.fromDate;
    if (!this.dashAggToDate) this.dashAggToDate = defaultRange.toDate;

    const activePayEl = document.getElementById("dash-agg-payout");
    const activeNoteEl = document.getElementById("dash-agg-note");
    const preservedPayout = activePayEl ? activePayEl.value : "";
    const preservedNote = activeNoteEl ? activeNoteEl.value : "";

    const aggData = (window.db && typeof window.db.getAggregatorMarginDashboard === "function")
      ? window.db.getAggregatorMarginDashboard(null, null)
      : { swiggy: {}, zomato: {}, combined: {} };
    const sw = aggData.swiggy || {};
    const zm = aggData.zomato || {};
    const cb = aggData.combined || {};

    const badgeEl = document.getElementById("dash-inventory-badge");
    if (badgeEl) {
      const pendCnt = cb.allUnsettledCount || 0;
      const pendCost = Math.round(cb.allUnsettledCOGS || 0);
      if (pendCnt > 0) {
        badgeEl.className = "dash-tag tag-orange";
        badgeEl.textContent = `${pendCnt} Pending · ${currency}${pendCost.toLocaleString("en-IN")} Cost`;
      } else {
        badgeEl.className = "dash-tag tag-green";
        badgeEl.textContent = "All Settled ✓";
      }
    }

    const hintEl = document.getElementById("dash-agg-last-hint");
    const allSettles = (window.db && window.db.get("aggregatorSettlements")) || [];
    if (hintEl) {
      if (allSettles.length > 0) {
        const last = allSettles[0];
        const lm = Math.round(Number(last.netMarginAmount) || 0);
        const lSign = lm >= 0 ? "+" : "-";
        hintEl.innerHTML = `Last: <strong>${window.escapeHtml(last.platform)}</strong> ${currency}${Math.round(Number(last.payoutAmount) || 0).toLocaleString("en-IN")} (<span style="color:${lm >= 0 ? "#059669" : "#dc2626"}; font-weight:800;">${lSign}${currency}${Math.abs(lm).toLocaleString("en-IN")}</span> margin)`;
      } else {
        hintEl.textContent = "🛵 Item cost adds to Total Exp · Log payout weekly for margin";
      }
    }

    const renderMiniPlat = (m, accentColor, softBg, borderColor, iconClass) => {
      const isSelected = activePlat === m.platform;
      const netM = Math.round(Number(m.netMarginAmount) || 0);
      const isPos = netM >= 0;
      const hasSettle = (m.settlementsCount || 0) > 0;
      const marginBarPct = hasSettle ? Math.max(0, Math.min(100, Math.round(Number(m.netMarginOnPayoutPct) || 0))) : 0;
      return `
        <div class="dash-agg-mini-card ${isSelected ? 'selected' : ''}" onclick="views.dashboard.setDashAggPlatform('${m.platform}')" style="border-color: ${isSelected ? accentColor : borderColor}; background: ${isSelected ? softBg : '#ffffff'}; font-variant-numeric: tabular-nums;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <span style="font-size:12.5px; font-weight:900; color:${accentColor}; display:flex; align-items:center; gap:5px;">
              <i class="fa-solid ${iconClass}"></i> ${m.platform}
            </span>
            <span style="font-size:10px; font-weight:800; color:#475569; background:#ffffff; border:1px solid ${borderColor}; padding:1px 6px; border-radius:99px;">
              ${m.ordersCount || 0} ord (${m.allUnsettledCount || 0} pend)
            </span>
          </div>
          <div class="dash-agg-mini-stats">
            <div><span>Menu</span><strong>${currency}${Math.round(m.menuValue || 0).toLocaleString("en-IN")}</strong></div>
            <div><span>Cost</span><strong style="color:#b45309;">${currency}${Math.round(m.foodCostCOGS || 0).toLocaleString("en-IN")}</strong></div>
            <div><span>Payout</span><strong style="color:#2563eb;">${currency}${Math.round(m.payoutReceived || 0).toLocaleString("en-IN")}</strong></div>
            <div><span>Comm</span><strong style="color:${(Number(m.commissionPct) || 0) > 30 ? '#dc2626' : '#0f172a'};">${hasSettle ? `${m.commissionPct || 0}%` : "--"}</strong></div>
          </div>
          <div style="height:4px; background:rgba(148,163,184,0.2); border-radius:99px; overflow:hidden; margin:4px 0 2px;">
            <div style="height:100%; width:${marginBarPct}%; background:${isPos ? '#10b981' : '#ef4444'}; border-radius:99px; transition:width 0.3s ease;"></div>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; padding-top:5px; border-top:1px dashed ${borderColor}; font-size:11px;">
            <span style="font-weight:700; color:#475569;">Net Margin</span>
            <strong style="font-size:12.5px; font-weight:900; color:${hasSettle ? (isPos ? '#059669' : '#dc2626') : '#64748b'};">
              ${hasSettle ? `${isPos ? '+' : '-'}${currency}${Math.abs(netM).toLocaleString("en-IN")} (${m.netMarginOnPayoutPct || 0}%)` : "Awaiting Payout"}
            </strong>
          </div>
        </div>
      `;
    };

    const combMenu = Math.round(Number(cb.menuValue) || ((Number(sw.menuValue) || 0) + (Number(zm.menuValue) || 0)));
    const combPayout = Math.round(Number(cb.payoutReceived) || ((Number(sw.payoutReceived) || 0) + (Number(zm.payoutReceived) || 0)));
    const combMargin = Math.round(Number(cb.netMarginAmount) || ((Number(sw.netMarginAmount) || 0) + (Number(zm.netMarginAmount) || 0)));
    const combCommPct = combMenu > 0 && combPayout > 0 ? Math.round(((combMenu - combPayout) / combMenu) * 1000) / 10 : 0;

    bodyEl.innerHTML = `
      <!-- Combined Swiggy + Zomato Summary Strip -->
      <div style="display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:6px; background:linear-gradient(135deg,#f8fafc,#fff7ed); border:1px solid #fed7aa; border-radius:11px; padding:8px 10px; font-variant-numeric:tabular-nums;">
        <div><div style="font-size:9.5px; font-weight:800; color:#64748b; text-transform:uppercase;">Total Menu</div><div style="font-size:13px; font-weight:900; color:#0f172a;">${currency}${combMenu.toLocaleString("en-IN")}</div></div>
        <div><div style="font-size:9.5px; font-weight:800; color:#64748b; text-transform:uppercase;">Total Payout</div><div style="font-size:13px; font-weight:900; color:#2563eb;">${currency}${combPayout.toLocaleString("en-IN")}</div></div>
        <div><div style="font-size:9.5px; font-weight:800; color:#64748b; text-transform:uppercase;">Avg Comm</div><div style="font-size:13px; font-weight:900; color:#dc2626;">${combCommPct > 0 ? `${combCommPct}%` : '--'}</div></div>
        <div><div style="font-size:9.5px; font-weight:800; color:#64748b; text-transform:uppercase;">Net Margin</div><div style="font-size:13px; font-weight:900; color:${combMargin >= 0 ? '#059669' : '#dc2626'};">${combMargin >= 0 ? '+' : '-'}${currency}${Math.abs(combMargin).toLocaleString("en-IN")}</div></div>
      </div>

      <!-- Point 2: Side-by-Side Swiggy vs Zomato Live Margin Comparison -->
      <div class="dash-agg-plat-grid">
        ${renderMiniPlat(sw, "#ea580c", "#fff7ed", "#fed7aa", "fa-motorcycle")}
        ${renderMiniPlat(zm, "#e11d48", "#fff1f2", "#fecdd3", "fa-utensils")}
      </div>

      <!-- Point 1: Direct Manual Weekly Payout Entry Form -->
      <div class="dash-agg-form-box">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <span style="font-size:11px; font-weight:850; color:#0f172a; text-transform:uppercase; letter-spacing:0.3px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <span><i class="fa-solid fa-pen-to-square" style="color:${activePlat === 'Zomato' ? '#e11d48' : '#ea580c'};"></i> Manual Weekly Payout Entry</span>
            <button type="button" onclick="views.dashboard.setDashAggWeekOffset(${(this.dashAggWeekOffset || 0) === -1 ? 0 : -1})" style="font-size:9.5px; font-weight:800; padding:2px 8px; border-radius:99px; border:1px solid ${activePlat === 'Zomato' ? '#fecdd3' : '#fed7aa'}; background:${activePlat === 'Zomato' ? '#fff1f2' : '#fff7ed'}; color:${activePlat === 'Zomato' ? '#be123c' : '#c2410c'}; cursor:pointer;" title="Toggle This Week / Last Week Cycle">${(this.dashAggWeekOffset || 0) === -1 ? "Last Cycle ↺ This" : "This Cycle · Last?"}</button>
          </span>
          <div class="dash-agg-plat-switch">
            <button type="button" class="dash-agg-plat-pill ${activePlat === 'Swiggy' ? 'active-swiggy' : ''}" onclick="views.dashboard.setDashAggPlatform('Swiggy')">Swiggy</button>
            <button type="button" class="dash-agg-plat-pill ${activePlat === 'Zomato' ? 'active-zomato' : ''}" onclick="views.dashboard.setDashAggPlatform('Zomato')">Zomato</button>
          </div>
        </div>

        <div class="dash-agg-inputs-grid">
          <div>
            <label style="font-size:10px; font-weight:700; color:#64748b; display:block; margin-bottom:2px;">From</label>
            <input type="date" id="dash-agg-from" class="form-input" value="${window.escapeHtml(this.dashAggFromDate)}" onchange="views.dashboard.refreshDashAggPreview()" style="height:31px; font-size:11px; padding:2px 6px;">
          </div>
          <div>
            <label style="font-size:10px; font-weight:700; color:#64748b; display:block; margin-bottom:2px;">To</label>
            <input type="date" id="dash-agg-to" class="form-input" value="${window.escapeHtml(this.dashAggToDate)}" onchange="views.dashboard.refreshDashAggPreview()" style="height:31px; font-size:11px; padding:2px 6px;">
          </div>
          <div>
            <label style="font-size:10px; font-weight:800; color:#0f172a; display:block; margin-bottom:2px;">Payout (${currency})</label>
            <input type="number" id="dash-agg-payout" class="form-input" min="0" step="1" placeholder="e.g. 2500" value="${window.escapeHtml(preservedPayout)}" oninput="views.dashboard.refreshDashAggPreview()" style="height:31px; font-size:11.5px; font-weight:800; padding:2px 7px;">
          </div>
        </div>

        <div style="display:flex; gap:7px; align-items:center;">
          <input type="text" id="dash-agg-note" class="form-input" placeholder="Week / UTR Note (optional)" value="${window.escapeHtml(preservedNote)}" style="height:31px; font-size:11px; padding:2px 8px; flex:1;">
          <button type="button" id="btn-dash-agg-save" onclick="views.dashboard.saveDashAggregatorPayout()" style="height:31px; padding:0 13px; border:none; border-radius:8px; font-size:11.5px; font-weight:800; color:#fff; cursor:pointer; background:${activePlat === 'Zomato' ? 'linear-gradient(135deg,#e23744,#be123c)' : 'linear-gradient(135deg,#fc8019,#ea580c)'}; white-space:nowrap;">
            <i class="fa-solid fa-check"></i> Save Payout
          </button>
        </div>

        <div id="dash-agg-live-preview" class="dash-agg-live-preview"></div>
      </div>
    `;

    this.refreshDashAggPreview();
  },

  // Refresh Aggregator Margin Hub
  renderInventoryWatch() {
    if (document.getElementById("dash-agg-hub-body")) {
      this.renderAggregatorDashboardHub();
    }
  },

  _legacyRenderInventoryWatch_unused() {

    const ingredients = window.db.get("ingredients") || [];
    const lowItems = ingredients.filter(i => {
      const min = Number(i.minStock) || 5;
      return Number(i.stock) <= min;
    }).sort((a, b) => Number(a.stock) - Number(b.stock));

    const badgeEl = document.getElementById("dash-inventory-badge");
    const tabBadgeLow = document.getElementById("tab-badge-low-stock");

    if (badgeEl) {
      if (lowItems.length > 0) {
        badgeEl.className = "dash-tag tag-danger";
        badgeEl.textContent = `${lowItems.length} Low Stock Alert`;
      } else {
        badgeEl.className = "dash-tag tag-cash";
        badgeEl.textContent = "All Healthy 🟢";
      }
    }

    if (tabBadgeLow) {
      if (lowItems.length > 0) {
        tabBadgeLow.style.display = "inline-block";
        tabBadgeLow.textContent = `${lowItems.length} Low`;
      } else {
        tabBadgeLow.style.display = "none";
      }
    }

    if (lowItems.length === 0) {
      container.innerHTML = `
        <div style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 12px; padding: 14px; text-align: center;">
          <i class="fa-solid fa-circle-check" style="font-size: 20px; color: #16a34a; margin-bottom: 4px; display: block;"></i>
          <div style="font-weight: 800; font-size: 12.5px; color: #166534;">All ${ingredients.length} Raw Materials In Stock</div>
          <div style="font-size: 11px; color: #15803d; margin-top: 2px;">Kitchen has sufficient inventory for all prep orders.</div>
        </div>
      `;
      return;
    }

    const esc = typeof window.escapeHtml === "function" ? window.escapeHtml : (v) => String(v || "");
    container.innerHTML = lowItems.slice(0, 4).map(item => `
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 9px 12px; background: #ffffff; border: 1px solid #f0f3f9; border-radius: 12px; font-size: 11.5px; box-shadow: 0 2px 6px rgba(22, 27, 46, 0.02);">
        <div style="min-width: 0; flex: 1;">
          <div style="font-weight: 800; color: var(--text-dark); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${esc(item.name)}</div>
          <div style="font-size: 10.5px; color: var(--text-muted); margin-top: 1px;">Reorder Min: ${item.minStock || 5} ${esc(item.unit || 'units')}</div>
        </div>
        <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
          <span style="background: #fee2e2; color: #dc2626; border: 1px solid #fca5a5; font-size: 10.5px; font-weight: 800; padding: 2px 7px; border-radius: 6px;">
            ${item.stock} ${esc(item.unit || '')}
          </span>
          <button type="button" class="dash-quick-restock-btn" data-restock-id="${esc(item.id)}" data-restock-name="${esc(item.name)}" style="background: #eff6ff; border: 1px solid #bfdbfe; color: #2563eb; border-radius: 8px; padding: 4px 9px; font-size: 11px; font-weight: 800; cursor: pointer;">
            + Restock
          </button>
        </div>
      </div>
    `).join("");

    container.querySelectorAll(".dash-quick-restock-btn").forEach(btn => {
      btn.onclick = () => this.openQuickRestockModal(btn.getAttribute("data-restock-id"), btn.getAttribute("data-restock-name"));
    });
  },

  // Customer Loyalty & Regular Guests
  renderCustomerInsights(custMap, totalCustCount, repeatRate, currencySymbol) {
    const container = document.getElementById("dash-customer-insights-list");
    if (!container) return;

    const allCusts = Object.values(custMap);
    const topCusts = allCusts
      .filter(c => c.name !== "Walk-in" || c.phone)
      .sort((a, b) => b.spent - a.spent)
      .slice(0, 3);

    const badgeEl = document.getElementById("dash-cust-badge");
    if (badgeEl) badgeEl.textContent = `${totalCustCount} Guests`;

    container.innerHTML = `
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px;">
        <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 12px; padding: 10px; text-align: center;">
          <span style="font-size: 11px; color: var(--text-muted); font-weight: 700;">Repeat Guest Rate</span>
          <div style="font-size: 18px; font-weight: 900; color: #10b981; margin-top: 2px;">${repeatRate}%</div>
        </div>
        <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 12px; padding: 10px; text-align: center;">
          <span style="font-size: 11px; color: var(--text-muted); font-weight: 700;">Total Guests Served</span>
          <div style="font-size: 18px; font-weight: 900; color: #2563eb; margin-top: 2px;">${totalCustCount}</div>
        </div>
      </div>

      <div style="font-size: 11px; font-weight: 800; color: var(--text-muted); margin-bottom: 6px; text-transform: uppercase;">
        <i class="fa-solid fa-star" style="color: #f59e0b;"></i> Top Spenders & Regulars
      </div>
      <div style="display: flex; flex-direction: column; gap: 6px;">
        ${topCusts.length > 0 ? topCusts.map(c => `
          <div style="display: flex; justify-content: space-between; align-items: center; background: #ffffff; border: 1px solid var(--border-color); border-radius: 10px; padding: 7px 10px; font-size: 11.5px;">
            <div>
              <div style="font-weight: 800; color: var(--text-dark);">${c.name}</div>
              <div style="font-size: 10px; color: var(--text-muted);">${c.phone ? `+91 ${c.phone}` : 'Walk-in regular'} • ${c.count} orders</div>
            </div>
            <div style="font-weight: 900; color: #059669;">${currencySymbol}${Math.round(c.spent).toLocaleString("en-IN")}</div>
          </div>
        `).join("") : `<div style="text-align: center; color: var(--text-muted); font-size: 11.5px; padding: 8px;">Add guest numbers in POS to track loyalty!</div>`}
      </div>
    `;
  },

  // Live Register Bills Stream (Searchable, Filterable & Actionable)
  onSearchBills(query) {
    this.recentBillsSearchQuery = (query || "").trim().toLowerCase();
    const clearBtn = document.getElementById("dash-search-clear-btn");
    if (clearBtn) clearBtn.style.display = this.recentBillsSearchQuery ? "inline-block" : "none";
    const filteredOrders = this.getFilteredOrders();
    const settings = window.db.get("settings") || {};
    this.renderRecentBills(filteredOrders, settings.currencySymbol || "₹");
  },

  setRecentBillsFilter(filter) {
    this.recentBillsFilter = filter || "all";
    document.querySelectorAll("[data-bill-filter]").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-bill-filter") === this.recentBillsFilter);
    });
    const filteredOrders = this.getFilteredOrders();
    const settings = window.db.get("settings") || {};
    this.renderRecentBills(filteredOrders, settings.currencySymbol || "₹");
  },

  setRecentBillsSort(sortMode) {
    this.recentBillsSort = sortMode === "highest" ? "highest" : "latest";
    document.querySelectorAll("[data-bill-sort]").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-bill-sort") === this.recentBillsSort);
    });
    const filteredOrders = this.getFilteredOrders();
    const settings = window.db.get("settings") || {};
    this.renderRecentBills(filteredOrders, settings.currencySymbol || "₹");
  },

  toggleRecentBillsShowAll() {
    this.recentBillsShowAll = !this.recentBillsShowAll;
    const filteredOrders = this.getFilteredOrders();
    const settings = window.db.get("settings") || {};
    this.renderRecentBills(filteredOrders, settings.currencySymbol || "₹");
  },

  advanceStreamBillStatus(orderId) {
    if (!window.db) return;
    const orders = window.db.get("orders") || [];
    const idx = orders.findIndex(o => o && o.id === orderId);
    if (idx === -1) return;

    const cur = orders[idx].status || "Pending";
    let nextStatus = "Completed";
    if (cur === "Pending") nextStatus = "Preparing";
    else if (cur === "Preparing") nextStatus = "Ready";
    else if (cur === "Ready") nextStatus = "Completed";

    orders[idx].status = nextStatus;
    if (nextStatus === "Completed") orders[idx].completedAt = new Date().toISOString();
    window.db.set("orders", orders);
    if (typeof window.showToast === "function") {
      window.showToast(`Bill #${orders[idx].orderNumber || ""} updated to ${nextStatus}`, "success");
    }
    this.calculateAndRenderMetrics();
  },

  toggleStreamBillPayment(orderId) {
    if (!window.db) return;
    const orders = window.db.get("orders") || [];
    const idx = orders.findIndex(o => o && o.id === orderId);
    if (idx === -1) return;
    const curPm = String(orders[idx].paymentMethod || "UPI");
    if (["swiggy", "zomato"].includes(curPm.toLowerCase())) return;
    const nextPm = curPm === "Cash" ? "UPI" : "Cash";
    orders[idx].paymentMethod = nextPm;
    orders[idx].updatedAt = new Date().toISOString();
    window.db.set("orders", orders);
    if (typeof window.showToast === "function") {
      window.showToast(`Bill #${orders[idx].orderNumber || ""} switched to ${nextPm}`, "info");
    }
    this.calculateAndRenderMetrics();
  },

  shareStreamBillWhatsApp(orderId) {
    if (!window.db) return;
    const orders = window.db.get("orders") || [];
    const o = orders.find(ord => ord && ord.id === orderId);
    if (!o) return;
    const settings = window.db.get("settings") || {};
    const c = settings.currencySymbol || "₹";
    const itemsList = (o.items || []).map(i => `• ${Number(i.quantity) || 1}x ${i.name} (${c}${Math.round((Number(i.price) || 0) * (Number(i.quantity) || 1))})`).join("\n");
    const msg = [
      `*CRUST & CHILLY — BILL #${o.orderNumber || o.id}*`,
      `Mode: ${o.type || "Dine-in"} • Payment: ${o.paymentMethod || "UPI"}`,
      `--------------------------------`,
      itemsList,
      `--------------------------------`,
      `*TOTAL PAID:* ${c}${Math.round(Number(o.total) || 0)}`,
      `Thank you for ordering with us!`
    ].join("\n");
    const cleanPhone = String(o.customerPhone || "").replace(/\D/g, "");
    const target = cleanPhone.length >= 10 ? (cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone) : "";
    window.open(`https://wa.me/${target}?text=${encodeURIComponent(msg)}`, "_blank");
  },

  renderRecentBills(orders, currencySymbol) {
    const container = document.getElementById("dash-recent-orders-list");
    const summaryEl = document.getElementById("dash-stream-summary");
    const countTag = document.getElementById("dash-recent-count-tag");
    const toggleAllBtn = document.getElementById("dash-recent-toggle-all-btn");
    if (!container) return;

    if (!orders || orders.length === 0) {
      if (summaryEl) summaryEl.innerHTML = "";
      if (countTag) countTag.textContent = "Showing 0 Bills";
      container.innerHTML = `
        <div style="text-align: center; color: var(--text-muted); padding: 24px 10px; font-weight: 600; font-size: 12.5px;">
          <i class="fa-solid fa-receipt" style="font-size: 24px; color: #cbd5e1; margin-bottom: 6px; display: block;"></i>
          No bills recorded in this timeframe yet.
        </div>
      `;
      return;
    }

    let sorted = [...orders];

    // Apply segmented status/payment filter
    const f = this.recentBillsFilter || "all";
    if (f === "active") {
      sorted = sorted.filter(o => o.status === "Pending" || o.status === "Preparing" || o.status === "Ready");
    } else if (f === "completed") {
      sorted = sorted.filter(o => o.status === "Completed");
    } else if (f === "upi") {
      sorted = sorted.filter(o => (o.paymentMethod || "UPI") === "UPI" || (o.paymentMethod === "Split" && Number(o.splitDetails && o.splitDetails.upi) > 0));
    } else if (f === "cash") {
      sorted = sorted.filter(o => o.paymentMethod === "Cash" || (o.paymentMethod === "Split" && Number(o.splitDetails && o.splitDetails.cash) > 0));
    } else if (f === "agg") {
      sorted = sorted.filter(o => ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase()));
    }

    // Apply live text search (bill #, customer, phone, payment mode, order type, OR dish names)
    if (this.recentBillsSearchQuery) {
      sorted = sorted.filter(o => {
        const orderNo = String(o.orderNumber || "").toLowerCase();
        const custName = String(o.customerName || "").toLowerCase();
        const custPhone = String(o.customerPhone || "").toLowerCase();
        const payMode = String(o.paymentMethod || "").toLowerCase();
        const type = String(o.type || "").toLowerCase();
        const itemsText = Array.isArray(o.items) ? o.items.map(i => i.name || "").join(" ").toLowerCase() : "";
        return orderNo.includes(this.recentBillsSearchQuery) ||
          custName.includes(this.recentBillsSearchQuery) ||
          custPhone.includes(this.recentBillsSearchQuery) ||
          payMode.includes(this.recentBillsSearchQuery) ||
          type.includes(this.recentBillsSearchQuery) ||
          itemsText.includes(this.recentBillsSearchQuery);
      });
    }

    sorted.sort((a, b) => {
      if (this.recentBillsSort === "highest") {
        return (Number(b.total) || 0) - (Number(a.total) || 0) || ((b.orderNumber || 0) - (a.orderNumber || 0));
      }
      return (b.orderNumber || 0) - (a.orderNumber || 0);
    });

    const isAggStream = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const directValidSorted = sorted.filter(o => o.status !== "Cancelled" && !isAggStream(o));
    const filteredTotal = Math.round(directValidSorted.reduce((s, o) => s + (Number(o.total) || 0), 0));
    const activeKdsCount = sorted.filter(o => o.status === "Pending" || o.status === "Preparing" || o.status === "Ready").length;
    const validBillsCount = directValidSorted.length;
    const avgBillAmt = validBillsCount > 0 ? Math.round(filteredTotal / validBillsCount) : 0;

    if (summaryEl) {
      summaryEl.innerHTML = `
        <div class="dash-bs-kpi"><span>Matching Bills</span><strong>${sorted.length} Orders</strong></div>
        <div class="dash-bs-kpi"><span>Counter Total</span><strong style="color:#2563eb;">${currencySymbol}${filteredTotal.toLocaleString("en-IN")}</strong></div>
        <div class="dash-bs-kpi"><span>Active KDS</span><strong style="color:${activeKdsCount > 0 ? '#ea580c' : '#059669'};">${activeKdsCount} Live</strong></div>
        <div class="dash-bs-kpi"><span>Avg Ticket</span><strong>${currencySymbol}${avgBillAmt.toLocaleString("en-IN")}</strong></div>
      `;
    }

    const displayOrders = this.recentBillsShowAll ? sorted : sorted.slice(0, 8);
    if (countTag) countTag.textContent = `Showing ${displayOrders.length} of ${sorted.length} Bills`;
    if (toggleAllBtn) toggleAllBtn.textContent = this.recentBillsShowAll ? "Show Top 8" : `Show All (${sorted.length})`;

    if (displayOrders.length === 0) {
      container.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 18px; font-size: 12px;">No bills matching current filter${this.recentBillsSearchQuery ? ` "${window.escapeHtml(this.recentBillsSearchQuery)}"` : ""}.</div>`;
      return;
    }

    const costMap = (window.db && typeof window.db.getProductCostMap === "function") ? window.db.getProductCostMap() : {};

    container.innerHTML = displayOrders.map(o => {
      const timeStr = this.formatTime(o.createdAt);
      const isAggRow = isAggStream(o);
      const pmLower = String(o.paymentMethod || "").toLowerCase();
      const isSwiggyRow = isAggRow && pmLower === "swiggy";
      const isZomatoRow = isAggRow && pmLower === "zomato";
      const isCash = o.paymentMethod === "Cash";
      const payPillClass = isCash ? "tag-cash" : "tag-upi";
      const payIcon = isZomatoRow ? "fa-utensils" : isSwiggyRow ? "fa-motorcycle" : (isCash ? "fa-money-bill-wave" : "fa-qrcode");
      const payBadgeStyle = isZomatoRow
        ? "background:#fff1f2; color:#e11d48; border:1px solid #fecdd3; padding: 2px 7px; font-size: 10px; border-radius: 6px; font-weight:800;"
        : isSwiggyRow
          ? "background:#fff7ed; color:#ea580c; border:1px solid #fed7aa; padding: 2px 7px; font-size: 10px; border-radius: 6px; font-weight:800;"
          : "padding: 2px 7px; font-size: 10px; border-radius: 6px;";

      let statusColor = "#d97706", statusBg = "#fffbeb", statusBorder = "#fde68a";
      let nextStepLabel = "Start Prep";
      if (o.status === "Completed") { statusColor = "#059669"; statusBg = "#ecfdf5"; statusBorder = "#a7f3d0"; nextStepLabel = ""; }
      else if (o.status === "Ready") { statusColor = "#10b981"; statusBg = "#ecfdf5"; statusBorder = "#a7f3d0"; nextStepLabel = "Complete"; }
      else if (o.status === "Preparing") { statusColor = "#4361ee"; statusBg = "#eff6ff"; statusBorder = "#bfdbfe"; nextStepLabel = "Ready"; }
      else if (o.status === "Cancelled") { statusColor = "#64748b"; statusBg = "#f1f5f9"; statusBorder = "#e2e8f0"; nextStepLabel = ""; }

      const itemsList = Array.isArray(o.items) ? o.items : [];
      const totalPcs = itemsList.reduce((s, i) => s + (Number(i.quantity) || 1), 0);
      let estCogs = 0;
      itemsList.forEach(it => {
        const qty = Number(it.quantity) || 1;
        const cleanKey = String(it.name || "").trim().toLowerCase();
        const cInfo = (it.productId && costMap[it.productId]) || costMap[cleanKey] || null;
        const unitCost = (it.costPrice !== undefined && it.costPrice !== null && Number(it.costPrice) >= 0)
          ? Number(it.costPrice)
          : (cInfo ? Number(cInfo.costPrice) : ((Number(it.price) || 0) * 0.32));
        estCogs += unitCost * qty;
      });
      const billTotal = Number(o.total) || 0;
      const roundedCost = Math.round(estCogs);
      const estDishProfit = isAggRow ? 0 : Math.max(0, Math.round(billTotal - estCogs));

      const itemsSummary = itemsList.length > 0
        ? itemsList.map(i => `${Number(i.quantity) || 1}x ${window.escapeHtml(i.name || "Item")}`).join(", ")
        : "Order items";
      const safeOrderId = window.escapeHtml(o.id || "");
      const tableTag = o.tableNumber ? `<span style="font-size:10px; font-weight:800; color:#7c3aed; background:#f5f3ff; border:1px solid #ddd6fe; padding:2px 7px; border-radius:6px;">${window.escapeHtml(o.tableNumber)}</span>` : "";
      const guestTag = (o.customerName && o.customerName !== "Walk-in Customer")
        ? `<span style="font-size:10.5px; font-weight:700; color:#334155;">• ${window.escapeHtml(o.customerName)}</span>`
        : "";

      return `
        <div class="dash-bill-row">
          <div style="min-width: 0; flex: 1 1 0%; overflow: hidden;">
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span style="font-weight: 850; font-size: 13px; color: var(--text-dark);">#${window.escapeHtml(o.orderNumber || "Bill")}</span>
              <span style="font-size: 11px; color: var(--text-muted); font-weight: 600;">${window.escapeHtml(timeStr)}</span>
              <span class="dash-tag ${isAggRow ? '' : payPillClass}" style="${payBadgeStyle}">
                <i class="fa-solid ${payIcon}"></i> ${window.escapeHtml(o.paymentMethod || "UPI")}
              </span>
              <span style="font-size: 10px; font-weight: 700; color: #475569; background: #f1f5f9; border: 1px solid #e2e8f0; padding: 2px 7px; border-radius: 6px;">
                ${window.escapeHtml(o.type || "Dine-in")}
              </span>
              ${tableTag}
              <span style="font-size: 10px; font-weight: 700; color: #64748b;">${totalPcs} pcs</span>
              ${guestTag}
            </div>
            <div style="font-size: 11.5px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 3px;" title="${window.escapeHtml(itemsSummary)}">
              ${itemsSummary}
            </div>
          </div>
          <div style="text-align: right; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 5px;">
            <div style="display: flex; align-items: center; gap: 7px;">
              ${o.status !== "Cancelled" ? (isAggRow
                ? `<span style="font-size: 10.5px; font-weight: 800; color: #c2410c; background: #fff7ed; border: 1px solid #fed7aa; padding: 1px 7px; border-radius: 99px;">Cost ${currencySymbol}${roundedCost.toLocaleString("en-IN")} · Non-POS</span>`
                : `<span style="font-size: 10.5px; font-weight: 800; color: #059669; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 1px 7px; border-radius: 99px;">+${currencySymbol}${estDishProfit.toLocaleString("en-IN")} profit</span>`) : ""}
              <span style="font-weight: 900; font-size: 14px; color: var(--text-dark);">${currencySymbol}${Math.round(billTotal).toLocaleString("en-IN")}</span>
            </div>
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end;">
              <span style="display: inline-block; padding: 3px 8px; border-radius: 7px; font-size: 10px; font-weight: 750; color: ${statusColor}; background: ${statusBg}; border: 1px solid ${statusBorder}; white-space: nowrap;">
                ${window.escapeHtml(o.status || "Pending")}
              </span>
              ${nextStepLabel ? `<button type="button" class="dash-bill-act-btn advance" onclick="views.dashboard.advanceStreamBillStatus('${safeOrderId}')" title="Advance kitchen status"><i class="fa-solid fa-forward-step"></i> ${nextStepLabel}</button>` : ""}
              ${(!isAggRow && o.status !== "Cancelled" && o.paymentMethod !== "Split") ? `<button type="button" class="dash-bill-act-btn" onclick="views.dashboard.toggleStreamBillPayment('${safeOrderId}')" title="Switch between Cash and UPI"><i class="fa-solid fa-right-left"></i> ${isCash ? 'UPI' : 'Cash'}</button>` : ""}
              <button type="button" class="dash-bill-act-btn wa" onclick="views.dashboard.shareStreamBillWhatsApp('${safeOrderId}')" title="Send Bill on WhatsApp"><i class="fa-brands fa-whatsapp"></i></button>
              <button type="button" class="dash-bill-act-btn receipt" onclick="views.dashboard.openViewBillModal('${safeOrderId}')" title="View Full Bill Slip"><i class="fa-solid fa-receipt"></i> Slip</button>
            </div>
          </div>
        </div>
      `;
    }).join("");
  },

  updateChartSummaryStrip(chips) {
    const stripEl = document.getElementById("dash-chart-summary-strip");
    if (!stripEl || !Array.isArray(chips)) return;
    stripEl.innerHTML = chips.map(c => `
      <div class="dash-chart-stat-chip">
        <span>${window.escapeHtml(c.label)}</span>
        <strong style="color:${c.color || '#0f172a'};">${window.escapeHtml(c.value)}</strong>
      </div>
    `).join("");
  },

  computeDaySalesAndProfit(orders, dateStr) {
    const isAggOrd = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const dayOrders = (orders || []).filter(o => o && o.createdAt && o.status !== "Cancelled" && this.getOrderLocalDateStr(o) === dateStr);
    const directDayOrders = dayOrders.filter(o => !isAggOrd(o));
    const rev = directDayOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const daySettle = (window.db && typeof window.db.getAggregatorSettlementsSummary === "function")
      ? (Number(window.db.getAggregatorSettlementsSummary(dateStr, dateStr).totalPayout) || 0)
      : 0;
    const fin = (window.db && typeof window.db.calculateOrdersFinancials === "function")
      ? window.db.calculateOrdersFinancials(dayOrders)
      : null;
    const cogs = fin ? fin.totalCOGS : (rev * 0.32);
    return {
      rev: Math.round(rev),
      profit: Math.max(0, Math.round((rev + daySettle) - cogs)),
      count: directDayOrders.length
    };
  },

  // Interactive Visual Sales Chart (7-Day Trend / Sales vs Profit / Hourly Sales / Hourly Bills / 30-Day)
  renderSalesChart(orders, todayStr) {
    const textMuted = '#64748b';
    const borderColor = 'rgba(226, 232, 240, 0.7)';

    const trendsCanvas = document.getElementById("salesTrendsChartCanvas");
    if (!trendsCanvas) return;

    const trendsCtx = trendsCanvas.getContext("2d");
    if (this.salesChart) {
      this.salesChart.destroy();
    }

    const titleEl = document.getElementById("dash-chart-title-text");
    const profitToggleBtn = document.getElementById("dash-chart-profit-toggle");
    if (profitToggleBtn) {
      const showToggle = (this.activeChartMode === "trend" || this.activeChartMode === "monthly" || this.activeChartMode === "hourlyRush");
      profitToggleBtn.style.display = showToggle ? "inline-flex" : "none";
      profitToggleBtn.classList.toggle("active", Boolean(this.showChartProfitOverlay));
    }
    const settings = (window.db && window.db.get("settings")) || {};
    const cSym = settings.currencySymbol || "₹";

    if (this.activeChartMode === "hourlyRush" || this.activeChartMode === "hourlyOrders") {
      // HOURLY RUSH PATTERN (1 PM - 11:50 PM)
      const isRevenue = this.activeChartMode === "hourlyRush";
      if (titleEl) {
        titleEl.textContent = isRevenue ? "Today's Hourly Revenue Rush (₹)" : "Today's Hourly Bill Count";
      }

      const hours = [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
      const hourLabels = ["1 PM", "2 PM", "3 PM", "4 PM", "5 PM", "6 PM", "7 PM", "8 PM", "9 PM", "10 PM", "11 PM"];
      const hourlyBuckets = hours.map(() => []);

      const todayValid = orders.filter(o => this.getOrderLocalDateStr(o) === todayStr && o.status !== "Cancelled");
      todayValid.forEach(o => {
        const d = new Date(o.createdAt);
        if (isNaN(d.getTime())) return;
        const idx = hours.indexOf(d.getHours());
        if (idx !== -1) hourlyBuckets[idx].push(o);
      });

      const hourlySales = hourlyBuckets.map(list => Math.round(list.reduce((s, o) => s + (Number(o.total) || 0), 0)));
      const hourlyOrders = hourlyBuckets.map(list => list.length);
      const hourlyProfit = hourlyBuckets.map((list, idx) => {
        const rev = hourlySales[idx];
        const fin = (window.db && window.db.calculateOrdersFinancials) ? window.db.calculateOrdersFinancials(list) : null;
        return Math.max(0, Math.round(rev - (fin ? fin.totalCOGS : rev * 0.32)));
      });

      const datasetData = isRevenue ? hourlySales : hourlyOrders;
      const totalMetric = datasetData.reduce((a, b) => a + b, 0);
      const totalHrProfit = hourlyProfit.reduce((a, b) => a + b, 0);
      const activeHrs = datasetData.filter(v => v > 0).length;
      const bestIdx = datasetData.reduce((best, val, idx) => val > datasetData[best] ? idx : best, 0);

      this.updateChartSummaryStrip([
        { label: isRevenue ? "Day Sales" : "Day Bills", value: isRevenue ? `${cSym}${totalMetric.toLocaleString("en-IN")}` : `${totalMetric} Bills`, color: "#2563eb" },
        { label: "Avg / Active Hr", value: activeHrs > 0 ? (isRevenue ? `${cSym}${Math.round(totalMetric / activeHrs).toLocaleString("en-IN")}` : `${(totalMetric / activeHrs).toFixed(1)}`) : "—" },
        { label: "Peak Hour", value: datasetData[bestIdx] > 0 ? `${hourLabels[bestIdx]} (${isRevenue ? `${cSym}${datasetData[bestIdx]}` : `${datasetData[bestIdx]}b`})` : "No Rush Yet", color: "#ea580c" },
        { label: "Dish Profit", value: `${cSym}${totalHrProfit.toLocaleString("en-IN")}`, color: "#059669" }
      ]);

      const datasets = [{
        label: isRevenue ? "Hourly Sales (₹)" : "Bills Count",
        data: datasetData,
        backgroundColor: isRevenue ? "rgba(37, 99, 235, 0.85)" : "rgba(16, 185, 129, 0.85)",
        hoverBackgroundColor: isRevenue ? "#1d4ed8" : "#059669",
        borderRadius: 6,
        borderSkipped: false
      }];
      if (isRevenue && this.showChartProfitOverlay) {
        datasets.push({
          label: "Dish Profit (₹)",
          data: hourlyProfit,
          type: "line",
          borderColor: "#10b981",
          backgroundColor: "rgba(16, 185, 129, 0.12)",
          borderWidth: 2.5,
          tension: 0.3,
          pointRadius: 3
        });
      }

      this.salesChart = new Chart(trendsCtx, {
        type: "bar",
        data: { labels: hourLabels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: datasets.length > 1, position: "top", labels: { boxWidth: 10, font: { size: 11, weight: "700" } } },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.95)',
              titleFont: { family: "Plus Jakarta Sans, sans-serif", size: 12, weight: "bold" },
              bodyFont: { family: "Plus Jakarta Sans, sans-serif", size: 11 },
              padding: 10,
              cornerRadius: 8,
              callbacks: {
                label: (ctx) => isRevenue ? ` ${ctx.dataset.label}: ₹${ctx.raw.toLocaleString("en-IN")}` : ` Orders: ${ctx.raw} bills`
              }
            }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: textMuted, font: { family: "Plus Jakarta Sans, sans-serif", size: 10.5, weight: "600" } }
            },
            y: {
              beginAtZero: true,
              grid: { color: borderColor },
              ticks: {
                color: textMuted,
                font: { family: "Plus Jakarta Sans, sans-serif", size: 10.5, weight: "600" },
                callback: (val) => isRevenue ? `₹${val}` : `${val}`
              }
            }
          }
        }
      });

    } else if (this.activeChartMode === "monthly") {
      // 30-DAY REVENUE & PROFIT TRAJECTORY
      if (titleEl) titleEl.textContent = "30-Day Revenue Trajectory (₹)";

      const daysLabel = [];
      const salesData = [];
      const profitData = [];
      const today = this.getReferenceNow();

      for (let i = 29; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const dateStr = this.getLocalDateStr(d);
        daysLabel.push(d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }));
        const dp = this.computeDaySalesAndProfit(orders, dateStr);
        salesData.push(dp.rev);
        profitData.push(dp.profit);
      }

      const totSales = salesData.reduce((a, b) => a + b, 0);
      const totProf = profitData.reduce((a, b) => a + b, 0);
      const activeDays = Math.max(1, salesData.filter(v => v > 0).length);
      const bestIdx = salesData.reduce((b, v, idx) => v > salesData[b] ? idx : b, 0);

      this.updateChartSummaryStrip([
        { label: "30-Day Sales", value: `${cSym}${totSales.toLocaleString("en-IN")}`, color: "#ff7a45" },
        { label: "Avg / Active Day", value: `${cSym}${Math.round(totSales / activeDays).toLocaleString("en-IN")}` },
        { label: "Best Day", value: salesData[bestIdx] > 0 ? `${daysLabel[bestIdx]} · ${cSym}${salesData[bestIdx]}` : "—", color: "#2563eb" },
        { label: "30-Day Dish Profit", value: `${cSym}${totProf.toLocaleString("en-IN")}`, color: "#059669" }
      ]);

      const fillGradient = trendsCtx.createLinearGradient(0, 0, 0, 240);
      fillGradient.addColorStop(0, 'rgba(255, 138, 92, 0.22)');
      fillGradient.addColorStop(1, 'rgba(255, 138, 92, 0.01)');

      const datasets = [{
        label: "Daily Revenue (₹)",
        data: salesData,
        borderColor: "#ff8a5c",
        backgroundColor: fillGradient,
        borderWidth: 2.5,
        tension: 0.35,
        fill: true,
        pointRadius: 2,
        pointHoverRadius: 5
      }];
      if (this.showChartProfitOverlay) {
        datasets.push({
          label: "Dish Profit (₹)",
          data: profitData,
          borderColor: "#10b981",
          backgroundColor: "transparent",
          borderWidth: 2,
          borderDash: [4, 3],
          tension: 0.35,
          pointRadius: 1.5
        });
      }

      this.salesChart = new Chart(trendsCtx, {
        type: "line",
        data: { labels: daysLabel, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: datasets.length > 1, position: "top", labels: { boxWidth: 10, font: { size: 11, weight: "700" } } },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.95)',
              titleFont: { family: "Plus Jakarta Sans, sans-serif", size: 12, weight: "bold" },
              bodyFont: { family: "Plus Jakarta Sans, sans-serif", size: 11 },
              padding: 10,
              cornerRadius: 8,
              callbacks: {
                label: (ctx) => ` ${ctx.dataset.label}: ₹${ctx.raw.toLocaleString("en-IN")}`
              }
            }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: textMuted, font: { family: "Plus Jakarta Sans, sans-serif", size: 10, weight: "600" }, maxTicksLimit: 10 }
            },
            y: {
              beginAtZero: true,
              grid: { color: borderColor },
              ticks: {
                color: textMuted,
                font: { family: "Plus Jakarta Sans, sans-serif", size: 10.5, weight: "600" },
                callback: (val) => `₹${val}`
              }
            }
          }
        }
      });

    } else if (this.activeChartMode === "profitMix") {
      // 7-DAY SALES VS DISH PROFIT GROUPED BAR COMPARISON
      if (titleEl) titleEl.textContent = "7-Day Sales vs Dish Profit (₹)";

      const daysLabel = [];
      const salesData = [];
      const profitData = [];
      const today = this.getReferenceNow();

      for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const dateStr = this.getLocalDateStr(d);
        daysLabel.push(d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }));
        const dp = this.computeDaySalesAndProfit(orders, dateStr);
        salesData.push(dp.rev);
        profitData.push(dp.profit);
      }

      const totSales = salesData.reduce((a, b) => a + b, 0);
      const totProf = profitData.reduce((a, b) => a + b, 0);
      const marginPct = totSales > 0 ? Math.round((totProf / totSales) * 100) : 0;
      const bestIdx = profitData.reduce((b, v, idx) => v > profitData[b] ? idx : b, 0);

      this.updateChartSummaryStrip([
        { label: "7-Day Sales", value: `${cSym}${totSales.toLocaleString("en-IN")}`, color: "#2563eb" },
        { label: "7-Day Dish Profit", value: `${cSym}${totProf.toLocaleString("en-IN")}`, color: "#059669" },
        { label: "Dish Margin", value: `${marginPct}%` },
        { label: "Best Profit Day", value: profitData[bestIdx] > 0 ? `${daysLabel[bestIdx]} · ${cSym}${profitData[bestIdx]}` : "—", color: "#059669" }
      ]);

      this.salesChart = new Chart(trendsCtx, {
        type: "bar",
        data: {
          labels: daysLabel,
          datasets: [
            {
              label: "Gross Sales (₹)",
              data: salesData,
              backgroundColor: "rgba(37, 99, 235, 0.82)",
              borderRadius: 6
            },
            {
              label: "Dish Profit (₹)",
              data: profitData,
              backgroundColor: "rgba(16, 185, 129, 0.88)",
              borderRadius: 6
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: true, position: "top", labels: { boxWidth: 10, font: { size: 11, weight: "700" } } },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.95)',
              padding: 10,
              cornerRadius: 8,
              callbacks: {
                label: (ctx) => ` ${ctx.dataset.label}: ₹${ctx.raw.toLocaleString("en-IN")}`
              }
            }
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: textMuted, font: { size: 11, weight: "600" } } },
            y: { beginAtZero: true, grid: { color: borderColor }, ticks: { color: textMuted, font: { size: 11, weight: "600" }, callback: (v) => `₹${v}` } }
          }
        }
      });

    } else {
      // 7-DAY REVENUE TRAJECTORY (+ Optional Dish Profit Curve)
      if (titleEl) titleEl.textContent = "7-Day Revenue Trajectory (₹)";

      const daysLabel = [];
      const salesData = [];
      const profitData = [];
      const today = this.getReferenceNow();

      for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const dateStr = this.getLocalDateStr(d);
        daysLabel.push(d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }));
        const dp = this.computeDaySalesAndProfit(orders, dateStr);
        salesData.push(dp.rev);
        profitData.push(dp.profit);
      }

      const totSales = salesData.reduce((a, b) => a + b, 0);
      const totProf = profitData.reduce((a, b) => a + b, 0);
      const activeDays = Math.max(1, salesData.filter(v => v > 0).length);
      const bestIdx = salesData.reduce((b, v, idx) => v > salesData[b] ? idx : b, 0);

      this.updateChartSummaryStrip([
        { label: "7-Day Sales", value: `${cSym}${totSales.toLocaleString("en-IN")}`, color: "#2563eb" },
        { label: "Avg / Active Day", value: `${cSym}${Math.round(totSales / activeDays).toLocaleString("en-IN")}` },
        { label: "Peak Day", value: salesData[bestIdx] > 0 ? `${daysLabel[bestIdx]} · ${cSym}${salesData[bestIdx]}` : "—", color: "#ea580c" },
        { label: "Dish Profit", value: `${cSym}${totProf.toLocaleString("en-IN")}`, color: "#059669" }
      ]);

      const fillGradient = trendsCtx.createLinearGradient(0, 0, 0, 240);
      fillGradient.addColorStop(0, 'rgba(37, 99, 235, 0.25)');
      fillGradient.addColorStop(1, 'rgba(37, 99, 235, 0.01)');

      const datasets = [{
        label: "Daily Revenue (₹)",
        data: salesData,
        borderColor: "#2563eb",
        backgroundColor: fillGradient,
        borderWidth: 3,
        tension: 0.35,
        fill: true,
        pointBackgroundColor: "#2563eb",
        pointBorderColor: "#ffffff",
        pointBorderWidth: 2,
        pointRadius: 4,
        pointHoverRadius: 6
      }];
      if (this.showChartProfitOverlay) {
        datasets.push({
          label: "Dish Profit (₹)",
          data: profitData,
          borderColor: "#10b981",
          backgroundColor: "transparent",
          borderWidth: 2.5,
          tension: 0.35,
          pointBackgroundColor: "#10b981",
          pointBorderColor: "#ffffff",
          pointBorderWidth: 1.5,
          pointRadius: 3.5
        });
      }

      this.salesChart = new Chart(trendsCtx, {
        type: "line",
        data: { labels: daysLabel, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: datasets.length > 1, position: "top", labels: { boxWidth: 10, font: { size: 11, weight: "700" } } },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.95)',
              titleFont: { family: "Plus Jakarta Sans, sans-serif", size: 12, weight: "bold" },
              bodyFont: { family: "Plus Jakarta Sans, sans-serif", size: 11 },
              padding: 10,
              cornerRadius: 8,
              callbacks: {
                label: (ctx) => ` ${ctx.dataset.label}: ₹${ctx.raw.toLocaleString("en-IN")}`
              }
            }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: textMuted, font: { family: "Plus Jakarta Sans, sans-serif", size: 11, weight: "600" } }
            },
            y: {
              beginAtZero: true,
              grid: { color: borderColor },
              ticks: {
                color: textMuted,
                font: { family: "Plus Jakarta Sans, sans-serif", size: 11, weight: "600" },
                callback: (val) => `₹${val}`
              }
            }
          }
        }
      });
    }
  },

  // Payment Mode / Fulfillment Channel Doughnut with Center Total & Exact Split Pills
  renderPaymentChart(orders, todayStr) {
    const paymentCanvas = document.getElementById("paymentPieChartCanvas");
    if (!paymentCanvas) return;

    const settings = (window.db && window.db.get("settings")) || {};
    const cSym = settings.currencySymbol || "₹";
    const isAggOrd = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const filtered = this.getFilteredOrders().filter(o => o.status !== "Cancelled" && !isAggOrd(o));
    let upiSum = 0, cashSum = 0, cardSum = 0;
    let dineSum = 0, takeSum = 0, delSum = 0;

    filtered.forEach(o => {
      const amt = Number(o.total) || 0;
      if (o.paymentMethod === "Split" && o.splitDetails) {
        cashSum += Number(o.splitDetails.cash) || 0;
        upiSum += Number(o.splitDetails.upi) || 0;
        cardSum += Number(o.splitDetails.card) || 0;
      } else if (o.paymentMethod === "Cash") cashSum += amt;
      else if (o.paymentMethod === "Card") cardSum += amt;
      else upiSum += amt;

      if (o.type === "Takeaway") takeSum += amt;
      else if (o.type === "Delivery") delSum += amt;
      else dineSum += amt;
    });

    const isChannelsMode = this.collectionsDoughnutMode === "channels";
    const labels = isChannelsMode ? ["Dine-in", "Takeaway", "Delivery"] : (cardSum > 0 ? ["UPI", "Cash", "Card"] : ["UPI", "Cash"]);
    const values = isChannelsMode ? [dineSum, takeSum, delSum] : (cardSum > 0 ? [upiSum, cashSum, cardSum] : [upiSum, cashSum]);
    const colors = isChannelsMode ? ["#2563eb", "#10b981", "#f59e0b"] : (cardSum > 0 ? ["#2563eb", "#10b981", "#8b5cf6"] : ["#2563eb", "#10b981"]);

    const totalSum = Math.round(values.reduce((a, b) => a + b, 0));
    const digitalShare = (upiSum + cashSum + cardSum) > 0
      ? Math.round(((upiSum + cardSum) / (upiSum + cashSum + cardSum)) * 100)
      : 0;

    const centerEl = document.getElementById("dash-payment-center");
    if (centerEl) {
      centerEl.innerHTML = `
        <strong>${cSym}${totalSum.toLocaleString("en-IN")}</strong>
        <span>${filtered.length} Bills${!isChannelsMode ? ` · ${digitalShare}% Digital` : ""}</span>
      `;
    }

    const pillsEl = document.getElementById("dash-payment-pills");
    if (pillsEl) {
      pillsEl.innerHTML = labels.map((lbl, idx) => {
        const val = Math.round(values[idx] || 0);
        const pct = totalSum > 0 ? Math.round((val / totalSum) * 100) : 0;
        return `
          <div class="dash-pay-pill">
            <div class="dash-pay-pill-lbl">
              <span style="width:7px;height:7px;border-radius:50%;background:${colors[idx]};display:inline-block;"></span>
              ${lbl} (${pct}%)
            </div>
            <div class="dash-pay-pill-val">${cSym}${val.toLocaleString("en-IN")}</div>
          </div>
        `;
      }).join("");
    }

    const paymentCtx = paymentCanvas.getContext("2d");
    if (this.paymentChart) {
      this.paymentChart.destroy();
    }

    this.paymentChart = new Chart(paymentCtx, {
      type: "doughnut",
      data: {
        labels,
        datasets: [{
          data: totalSum === 0 ? [1] : values.map(v => Math.round(v)),
          backgroundColor: totalSum === 0 ? ["#e2e8f0"] : colors,
          borderWidth: 2,
          borderColor: "#ffffff",
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.95)',
            titleFont: { family: "Plus Jakarta Sans, sans-serif", size: 12, weight: "bold" },
            bodyFont: { family: "Plus Jakarta Sans, sans-serif", size: 11 },
            padding: 10,
            cornerRadius: 8,
            callbacks: {
              label: (context) => {
                if (totalSum === 0) return " No transactions yet";
                const val = context.raw;
                const pct = totalSum > 0 ? Math.round((val / totalSum) * 100) : 0;
                return ` ${context.label}: ₹${val.toLocaleString("en-IN")} (${pct}%)`;
              }
            }
          }
        },
        cutout: "70%"
      }
    });
  },

  // Category Revenue Share Doughnut
  renderCategoryChart(validOrders) {
    const canvas = document.getElementById("categoryChartCanvas");
    if (!canvas) return;

    const products = window.db.get("products") || [];
    const categories = window.db.get("categories") || [];

    const catTotals = {};
    categories.forEach(c => { catTotals[c.name] = 0; });
    catTotals["Other"] = 0;

    const isAggCatChart = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());

    validOrders.forEach(o => {
      if (!o || isAggCatChart(o)) return;
      if (Array.isArray(o.items)) {
        o.items.forEach(item => {
          const prod = products.find(p => p.name === item.name);
          const cat = prod ? categories.find(c => c.id === prod.category) : null;
          const catName = cat ? cat.name : "Other";
          const lineTotal = (item.price || 0) * (item.quantity || 1);
          catTotals[catName] = (catTotals[catName] || 0) + lineTotal;
        });
      }
    });

    const activeLabels = [];
    const activeValues = [];
    const palette = ["#2563eb", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4", "#64748b"];

    Object.keys(catTotals).forEach(name => {
      if (catTotals[name] > 0) {
        activeLabels.push(name);
        activeValues.push(Math.round(catTotals[name]));
      }
    });

    const totalCatRev = activeValues.reduce((a, b) => a + b, 0);
    const badgeEl = document.getElementById("dash-cat-chart-badge");
    if (badgeEl) badgeEl.textContent = `${activeLabels.length} Categories`;

    const ctx = canvas.getContext("2d");
    if (this.categoryChart) {
      this.categoryChart.destroy();
    }

    const textMuted = '#64748b';

    this.categoryChart = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: activeLabels.length === 0 ? ["No Sales"] : activeLabels,
        datasets: [{
          data: activeLabels.length === 0 ? [1] : activeValues,
          backgroundColor: activeLabels.length === 0 ? ["#e2e8f0"] : palette.slice(0, activeLabels.length),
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
            position: "bottom",
            labels: {
              color: textMuted,
              font: { family: "Plus Jakarta Sans, sans-serif", size: 11, weight: "bold" },
              padding: 10,
              boxWidth: 10
            }
          },
          tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.95)',
            titleFont: { family: "Plus Jakarta Sans, sans-serif", size: 12, weight: "bold" },
            bodyFont: { family: "Plus Jakarta Sans, sans-serif", size: 11 },
            padding: 10,
            cornerRadius: 8,
            callbacks: {
              label: (context) => {
                if (totalCatRev === 0) return " No category sales";
                const val = context.raw;
                const pct = totalCatRev > 0 ? Math.round((val / totalCatRev) * 100) : 0;
                return ` ${context.label}: ₹${val.toLocaleString("en-IN")} (${pct}%)`;
              }
            }
          }
        },
        cutout: "68%"
      }
    });
  },

  deleteQuickExpense(expId) {
    if (!expId || !window.db) return;
    window.db.deleteExpense(expId);
    window.showToast("Expense removed.", "info");
    this.calculateAndRenderMetrics();
    if (document.getElementById("dash-quick-expense-form")) {
      this.openQuickExpenseModal();
    }
  },

  clearTodayExpenses() {
    if (!window.db) return;
    const todayStr = this.getLocalDateStr();
    const expenses = window.db.get("expenses") || [];
    const removedIds = expenses.filter(e => this.getOrderLocalDateStr(e) === todayStr && e.id).map(e => e.id);
    if (removedIds.length > 0) {
      const existingDel = window.db.get("deletedExpenseIds") || [];
      const mergedDel = Array.from(new Set([...existingDel, ...removedIds])).slice(-500);
      window.db.set("deletedExpenseIds", mergedDel);
    }
    const remaining = expenses.filter(e => this.getOrderLocalDateStr(e) !== todayStr);
    window.db.set("expenses", remaining);
    window.showToast("Today's expenses cleared (₹0).", "success");
    this.calculateAndRenderMetrics();
    if (window.customModal) window.customModal.hide();
  },

  // Modal 1: Quick Shop Overhead Expense Logger & Today Expense Manager
  openQuickExpenseModal() {
    const todayStr = this.getLocalDateStr();
    const settings = (window.db && window.db.get("settings")) || {};
    const currency = settings.currencySymbol || "₹";
    const allExpenses = (window.db && window.db.get("expenses")) || [];
    const todayExpenses = allExpenses.filter(e => this.getOrderLocalDateStr(e) === todayStr);
    const todayExpTotal = todayExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const esc = typeof window.escapeHtml === "function" ? window.escapeHtml : (v) => String(v || "");

    const todayListHtml = todayExpenses.length === 0
      ? `<div style="font-size: 11.5px; color: var(--text-muted); padding: 8px 0;">No expenses logged for today (${todayStr}). Today Exp is ₹0.</div>`
      : `
        <div style="display: flex; flex-direction: column; gap: 6px; max-height: 150px; overflow-y: auto; margin-top: 6px;">
          ${todayExpenses.map(e => `
            <div style="display: flex; justify-content: space-between; align-items: center; background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 6px 10px; font-size: 12px;">
              <div>
                <strong style="color: #0f172a;">${esc(e.description || e.category || "Expense")}</strong>
                <span style="color: #64748b; font-size: 11px; margin-left: 4px;">(${esc(e.category || "General")} • ${esc(e.paymentMethod || "Cash")})</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <strong style="color: #dc2626;">${currency}${Math.round(Number(e.amount) || 0).toLocaleString("en-IN")}</strong>
                <button type="button" onclick="views.dashboard.deleteQuickExpense('${esc(e.id)}')" title="Delete expense" style="border: none; background: #fee2e2; color: #dc2626; border-radius: 6px; padding: 3px 7px; cursor: pointer; font-size: 11px;">
                  <i class="fa-solid fa-trash-can"></i>
                </button>
              </div>
            </div>
          `).join("")}
        </div>
      `;

    const bodyHtml = `
      <form id="dash-quick-expense-form" style="display: flex; flex-direction: column; gap: 12px; font-size: 13px;">
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
            <span style="font-size: 12px; font-weight: 800; color: #0f172a;">Today's Logged Expenses: <span style="color: #dc2626;">${currency}${Math.round(todayExpTotal).toLocaleString("en-IN")}</span></span>
            ${todayExpenses.length > 0 ? `
              <button type="button" onclick="views.dashboard.clearTodayExpenses()" style="border: 1px solid #fecaca; background: #fef2f2; color: #dc2626; font-size: 11px; font-weight: 800; border-radius: 7px; padding: 4px 9px; cursor: pointer;">
                <i class="fa-solid fa-eraser"></i> Reset Today to ₹0
              </button>
            ` : ""}
          </div>
          ${todayListHtml}
        </div>
        <div>
          <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 4px;">Expense Description / Item *</label>
          <input type="text" id="quick-exp-desc" placeholder="e.g. Burger Buns, Dairy / Milk, Gas Cylinder, Staff Tea" required style="width: 100%; border: 1.5px solid var(--border-color); border-radius: 10px; padding: 8px 12px; font-size: 13px; outline: none; box-sizing: border-box;">
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
          <div>
            <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 4px;">Amount (₹) *</label>
            <input type="number" id="quick-exp-amt" min="1" step="any" placeholder="₹0" required style="width: 100%; border: 1.5px solid var(--border-color); border-radius: 10px; padding: 8px 12px; font-size: 13px; outline: none; box-sizing: border-box; font-weight: 800; color: #2563eb;">
          </div>
          <div>
            <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 4px;">Category</label>
            <select id="quick-exp-cat" style="width: 100%; border: 1.5px solid var(--border-color); border-radius: 10px; padding: 8px 10px; font-size: 12.5px; outline: none; box-sizing: border-box; background: #fff;">
              <option value="Raw material">Raw material</option>
              <option value="Milk / Dairy">Milk / Dairy</option>
              <option value="Vegetables">Vegetables</option>
              <option value="Gas / Fuel">Gas / Fuel</option>
              <option value="Tea / Refreshment">Tea / Refreshment</option>
              <option value="Electricity">Electricity</option>
              <option value="Salary">Salary</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Other expenses">Other expenses</option>
            </select>
          </div>
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
          <div>
            <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 4px;">Paid From</label>
            <select id="quick-exp-mode" style="width: 100%; border: 1.5px solid var(--border-color); border-radius: 10px; padding: 8px 10px; font-size: 12.5px; outline: none; box-sizing: border-box; background: #fff;">
              <option value="Cash">Cash (Deducts from Drawer)</option>
              <option value="UPI">UPI / Bank Account</option>
            </select>
          </div>
          <div>
            <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 4px;">Date</label>
            <input type="date" id="quick-exp-date" value="${todayStr}" style="width: 100%; border: 1.5px solid var(--border-color); border-radius: 10px; padding: 8px 10px; font-size: 12.5px; outline: none; box-sizing: border-box;">
          </div>
        </div>
      </form>
    `;

    window.customModal.show({
      title: "Log Shop Overhead Expense",
      bodyHtml: bodyHtml,
      confirmText: "Save Expense",
      cancelText: "Cancel",
      onConfirm: () => {
        const desc = (document.getElementById("quick-exp-desc") ? document.getElementById("quick-exp-desc").value.trim() : "");
        const amt = Number(document.getElementById("quick-exp-amt") ? document.getElementById("quick-exp-amt").value : 0);
        const cat = document.getElementById("quick-exp-cat") ? document.getElementById("quick-exp-cat").value : "Other expenses";
        const mode = document.getElementById("quick-exp-mode") ? document.getElementById("quick-exp-mode").value : "Cash";
        const date = (document.getElementById("quick-exp-date") ? document.getElementById("quick-exp-date").value : "") || todayStr;

        if (!desc) {
          window.showToast("Please enter an expense description.", "error");
          return false;
        }
        if (!amt || amt <= 0) {
          window.showToast("Please enter a valid expense amount.", "error");
          return false;
        }

        const expenses = window.db.get("expenses") || [];
        expenses.unshift({
          id: "EXP-" + Date.now(),
          description: desc,
          amount: amt,
          category: cat,
          paymentMode: mode,
          paymentMethod: mode,
          date: date,
          createdAt: new Date().toISOString()
        });
        window.db.set("expenses", expenses);
        window.showToast(`Logged ₹${amt} expense: ${desc}`, "success");
        this.calculateAndRenderMetrics();
      }
    });
  },

  // Modal 2: Cash Drawer Audit Modal
  openCashDrawerAuditModal() {
    const orders = window.db.get("orders") || [];
    const expenses = window.db.get("expenses") || [];
    const todayStr = this.getLocalDateStr();

    const cashSales = orders
      .filter(o => this.getOrderLocalDateStr(o) === todayStr && o.status !== "Cancelled" && o.paymentMethod === "Cash")
      .reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    const cashExpenses = expenses
      .filter(e => this.getOrderLocalDateStr(e) === todayStr && (e.paymentMode || e.paymentMethod || "Cash").toLowerCase() === "cash")
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const expectedCash = Math.max(0, cashSales - cashExpenses);

    const bodyHtml = `
      <div style="display: flex; flex-direction: column; gap: 14px; font-size: 13px;">
        <div style="background: #f0fdf4; border: 1px solid #86efac; border-radius: 12px; padding: 12px 14px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 11px; font-weight: 800; color: #166534; text-transform: uppercase;">Expected In Drawer:</span>
            <span style="font-size: 18px; font-weight: 900; color: #15803d;">₹${Math.round(expectedCash).toLocaleString("en-IN")}</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 11px; color: #166534; margin-top: 4px;">
            <span>(+) Cash Sales: ₹${Math.round(cashSales)}</span>
            <span>(-) Cash Expenses: ₹${Math.round(cashExpenses)}</span>
          </div>
        </div>

        <div>
          <label style="font-weight: 800; color: var(--text-dark); display: block; margin-bottom: 6px;">
            Enter Physical Counted Cash (₹):
          </label>
          <input type="number" id="drawer-counted-input" placeholder="Enter counted amount in cash register" min="0" step="any" style="width: 100%; border: 2px solid #2563eb; border-radius: 12px; padding: 10px 14px; font-size: 16px; font-weight: 900; outline: none; box-sizing: border-box; color: #2563eb;">
        </div>

        <div id="drawer-audit-variance-box" style="display: none; border-radius: 12px; padding: 12px 14px;">
          <!-- Injected on input -->
        </div>

        <div>
          <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 4px;">Audit Note / Manager Signature:</label>
          <input type="text" id="drawer-audit-note" placeholder="e.g. Shift closing tally checked by Sanket" style="width: 100%; border: 1px solid var(--border-color); border-radius: 10px; padding: 8px 12px; font-size: 12.5px; outline: none; box-sizing: border-box;">
        </div>
      </div>
    `;

    window.customModal.show({
      title: "Cash Drawer Physical Audit & Tally",
      bodyHtml: bodyHtml,
      confirmText: "Verify & Save Audit",
      cancelText: "Close",
      onConfirm: () => {
        const countedVal = Number(document.getElementById("drawer-counted-input") ? document.getElementById("drawer-counted-input").value : null);
        if (isNaN(countedVal) || countedVal === null || document.getElementById("drawer-counted-input").value === "") {
          window.showToast("Please enter counted cash amount.", "error");
          return false;
        }

        const variance = countedVal - expectedCash;
        const note = (document.getElementById("drawer-audit-note") ? document.getElementById("drawer-audit-note").value.trim() : "") || "Verified";

        const auditRecord = {
          date: todayStr,
          timestamp: new Date().toISOString(),
          expected: expectedCash,
          counted: countedVal,
          variance: variance,
          note: note
        };

        const audits = window.db.get("drawer_audits") || [];
        audits.unshift(auditRecord);
        window.db.set("drawer_audits", audits);

        if (variance === 0) {
          window.showToast("Cash Drawer perfectly balanced! ₹0 difference.", "success");
        } else if (variance > 0) {
          window.showToast(`Drawer audited: Over by +₹${Math.round(variance)}`, "info");
        } else {
          window.showToast(`Drawer audited: Short by -₹${Math.round(Math.abs(variance))}`, "error");
        }
        this.calculateAndRenderMetrics();
      }
    });

    // Real-time variance listener
    setTimeout(() => {
      const inputEl = document.getElementById("drawer-counted-input");
      const varBox = document.getElementById("drawer-audit-variance-box");
      if (inputEl && varBox) {
        inputEl.addEventListener("input", () => {
          const val = Number(inputEl.value);
          if (isNaN(val) || inputEl.value === "") {
            varBox.style.display = "none";
            return;
          }
          varBox.style.display = "block";
          const diff = val - expectedCash;
          if (diff === 0) {
            varBox.style.background = "#f0fdf4";
            varBox.style.border = "1.5px solid #86efac";
            varBox.innerHTML = `
              <div style="display: flex; justify-content: space-between; align-items: center; font-weight: 800; color: #166534;">
                <span><i class="fa-solid fa-circle-check"></i> Drawer Balanced:</span>
                <span>₹0 Discrepancy</span>
              </div>
            `;
          } else if (diff > 0) {
            varBox.style.background = "#eff6ff";
            varBox.style.border = "1.5px solid #93c5fd";
            varBox.innerHTML = `
              <div style="display: flex; justify-content: space-between; align-items: center; font-weight: 800; color: #1e40af;">
                <span><i class="fa-solid fa-arrow-up"></i> Cash Excess / Over:</span>
                <span>+₹${Math.round(diff).toLocaleString("en-IN")}</span>
              </div>
            `;
          } else {
            varBox.style.background = "#fef2f2";
            varBox.style.border = "1.5px solid #fca5a5";
            varBox.innerHTML = `
              <div style="display: flex; justify-content: space-between; align-items: center; font-weight: 800; color: #991b1b;">
                <span><i class="fa-solid fa-triangle-exclamation"></i> Cash Shortage:</span>
                <span>-₹${Math.round(Math.abs(diff)).toLocaleString("en-IN")}</span>
              </div>
            `;
          }
        });
      }
    }, 100);
  },

  // Modal 3: Day-End Register Closing Z-Report
  openDayEndReportModal() {
    const orders = window.db.get("orders") || [];
    const expenses = window.db.get("expenses") || [];
    const settings = window.db.get("settings") || {};
    const currencySymbol = settings.currencySymbol || "₹";

    const todayStr = this.getLocalDateStr();
    const todayOrders = orders.filter(o => this.getOrderLocalDateStr(o) === todayStr);
    const todayValid = todayOrders.filter(o => o.status !== "Cancelled");

    const isAggZ = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const todayDirectValid = todayValid.filter(o => !isAggZ(o));
    const todayAggValid = todayValid.filter(o => isAggZ(o));
    const zAggFin = (todayAggValid.length > 0 && window.db && typeof window.db.calculateOrdersFinancials === "function")
      ? window.db.calculateOrdersFinancials(todayAggValid)
      : null;
    const zAggCost = zAggFin ? Math.round(zAggFin.aggregatorCOGS || 0) : 0;

    let gross = 0, cash = 0, upi = 0, card = 0, flatDisc = 0;
    let dineCount = 0, takeCount = 0, delCount = 0;

    todayDirectValid.forEach(o => {
      const amt = Number(o.total) || 0;
      gross += amt;
      if (o.paymentMethod === "Split" && o.splitDetails) {
        cash += Number(o.splitDetails.cash) || 0;
        upi += Number(o.splitDetails.upi) || 0;
        card += Number(o.splitDetails.card) || 0;
      } else if (o.paymentMethod === "Cash") cash += amt;
      else if (o.paymentMethod === "Card") card += amt;
      else upi += amt;

      flatDisc += (Number(o.discount) || 0);

      const type = (o.type || "Dine-in").toLowerCase();
      if (type.includes("takeaway") || type.includes("parcel")) takeCount++;
      else if (type.includes("delivery")) delCount++;
      else dineCount++;
    });

    const cashExpenses = expenses
      .filter(e => this.getOrderLocalDateStr(e) === todayStr && (e.paymentMode || e.paymentMethod || "Cash").toLowerCase() === "cash")
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const expectedClosingCash = Math.max(0, cash - cashExpenses);
    const nowStr = new Date().toLocaleTimeString("en-IN", { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const user = window.db.getCurrentUser();
    const cashierName = user ? user.name : "Sanket Barot";

    const bodyHtml = `
      <div id="z-report-printable-area" style="font-family: 'Courier New', monospace; font-size: 13px; color: #000; background: #fff; padding: 16px; border: 1px dashed #cbd5e1; border-radius: 12px; line-height: 1.4; max-width: 360px; margin: 0 auto;">
        <div style="text-align: center; border-bottom: 1px dashed #000; padding-bottom: 8px; margin-bottom: 8px;">
          <h2 style="margin: 0; font-size: 17px; font-weight: 900; letter-spacing: 0.5px;">CRUST & CHILLY</h2>
          <div style="font-size: 11px; font-weight: 800; margin-top: 2px;">*** DAILY CLOSING Z-REPORT ***</div>
          <div style="font-size: 11px; margin-top: 3px;">Date: ${todayStr} | Time: ${nowStr}</div>
          <div style="font-size: 11px;">Register: Main POS Terminal • Cashier: ${cashierName}</div>
        </div>

        <div style="border-bottom: 1px dashed #000; padding-bottom: 8px; margin-bottom: 8px;">
          <div style="display: flex; justify-content: space-between;"><span>Total Bills Generated:</span><strong>${todayOrders.filter(o => !isAggZ(o)).length}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span>Completed Direct Bills:</span><strong>${todayDirectValid.length}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span>Cancelled Orders:</span><strong>${todayOrders.length - todayValid.length}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span>Dine-in / Tables:</span><strong>${dineCount}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span>Takeaway / Parcel:</span><strong>${takeCount}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span>Direct Delivery:</span><strong>${delCount}</strong></div>
          ${todayAggValid.length > 0 ? `<div style="display: flex; justify-content: space-between; color: #c2410c;"><span>Swiggy/Zomato (KDS Only):</span><strong>${todayAggValid.length} ord (${currencySymbol}${zAggCost} Cost)</strong></div>` : ''}
        </div>

        <div style="border-bottom: 1px dashed #000; padding-bottom: 8px; margin-bottom: 8px;">
          <div style="font-weight: 900; margin-bottom: 4px;">COLLECTIONS & REVENUE</div>
          <div style="display: flex; justify-content: space-between; font-size: 14px; font-weight: 900;">
            <span>GROSS SALES:</span>
            <span>${currencySymbol}${Math.round(gross).toLocaleString("en-IN")}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 4px;"><span>Cash Collection:</span><span>${currencySymbol}${Math.round(cash).toLocaleString("en-IN")}</span></div>
          <div style="display: flex; justify-content: space-between;"><span>UPI / Online:</span><span>${currencySymbol}${Math.round(upi).toLocaleString("en-IN")}</span></div>
          ${card > 0 ? `<div style="display: flex; justify-content: space-between;"><span>Card:</span><span>${currencySymbol}${Math.round(card).toLocaleString("en-IN")}</span></div>` : ''}
          <div style="display: flex; justify-content: space-between; color: #475569;"><span>Discounts Given:</span><span>-${currencySymbol}${Math.round(flatDisc).toLocaleString("en-IN")}</span></div>
        </div>

        <div style="border-bottom: 1px dashed #000; padding-bottom: 8px; margin-bottom: 8px;">
          <div style="font-weight: 900; margin-bottom: 4px;">DRAWER CASH RECONCILIATION</div>
          <div style="display: flex; justify-content: space-between;"><span>(+) Cash Sales:</span><span>${currencySymbol}${Math.round(cash).toLocaleString("en-IN")}</span></div>
          <div style="display: flex; justify-content: space-between; color: #dc2626;"><span>(-) Cash Expenses Paid:</span><span>-${currencySymbol}${Math.round(cashExpenses).toLocaleString("en-IN")}</span></div>
          <div style="display: flex; justify-content: space-between; font-size: 15px; font-weight: 900; color: #15803d; margin-top: 6px; padding-top: 4px; border-top: 1px dashed #000;">
            <span>EXPECTED DRAWER CASH:</span>
            <span>${currencySymbol}${Math.round(expectedClosingCash).toLocaleString("en-IN")}</span>
          </div>
        </div>

        <div style="text-align: center; font-size: 10px; margin-top: 8px; color: #475569;">
          <div>Day-End Reconciliation Verified & Closed</div>
          <div style="margin-top: 16px; display: flex; justify-content: space-between; font-size: 10px;">
            <span>Cashier: ________________</span>
            <span>Manager: ________________</span>
          </div>
        </div>
      </div>
    `;

    window.customModal.show({
      title: "Daily Register Closing Z-Report",
      bodyHtml: bodyHtml,
      confirmText: "Print Slip",
      cancelText: "Close",
      onConfirm: () => {
        document.body.classList.add("printing-z-report");
        window.print();
        setTimeout(() => {
          document.body.classList.remove("printing-z-report");
        }, 1000);
      }
    });
  },

  // Modal 4: Custom Date Range Picker
  openCustomDateRangeModal() {
    const todayStr = this.getLocalDateStr();
    const defaultStart = this.customStartDate || todayStr;
    const defaultEnd = this.customEndDate || todayStr;

    const bodyHtml = `
      <div style="display: flex; flex-direction: column; gap: 14px; font-size: 13px;">
        <p style="margin: 0; color: var(--text-muted);">Select custom start and end date to analyze business performance:</p>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
          <div>
            <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 4px;">Start Date</label>
            <input type="date" id="dash-custom-start" value="${defaultStart}" style="width: 100%; border: 1.5px solid var(--border-color); border-radius: 10px; padding: 8px 10px; font-size: 13px; outline: none; box-sizing: border-box;">
          </div>
          <div>
            <label style="font-weight: 700; color: var(--text-dark); display: block; margin-bottom: 4px;">End Date</label>
            <input type="date" id="dash-custom-end" value="${defaultEnd}" style="width: 100%; border: 1.5px solid var(--border-color); border-radius: 10px; padding: 8px 10px; font-size: 13px; outline: none; box-sizing: border-box;">
          </div>
        </div>
      </div>
    `;

    window.customModal.show({
      title: "Select Custom Analytics Period",
      bodyHtml: bodyHtml,
      confirmText: "Apply Range",
      cancelText: "Cancel",
      onConfirm: () => {
        const startVal = document.getElementById("dash-custom-start") ? document.getElementById("dash-custom-start").value : null;
        const endVal = document.getElementById("dash-custom-end") ? document.getElementById("dash-custom-end").value : null;

        if (!startVal || !endVal) {
          window.showToast("Please choose both start and end date.", "error");
          return false;
        }

        if (startVal > endVal) {
          window.showToast("Start date cannot be after end date.", "error");
          return false;
        }

        this.customStartDate = startVal;
        this.customEndDate = endVal;
        this.setTimeframe("custom");
        window.showToast(`Showing data from ${startVal} to ${endVal}`, "success");
      }
    });
  },

  // Modal 5: Quick Restock Ingredient Prompt
  openQuickRestockModal(ingredientId, ingredientName) {
    window.customModal.prompt({
      title: `Restock: ${ingredientName}`,
      label: `Enter restock units to ADD for "${ingredientName}":`,
      value: 10,
      type: "number",
      min: 1,
      confirmText: "Add Stock",
      onSubmit: (qty) => {
        const num = Number(qty);
        if (isNaN(num) || num <= 0) {
          window.showToast("Enter a valid positive quantity.", "warning");
          return false;
        }
        const ingredients = window.db.get("ingredients") || [];
        const item = ingredients.find(i => i.id === ingredientId || i.name === ingredientName);
        if (item) {
          item.stock = (Number(item.stock) || 0) + num;
          window.db.set("ingredients", ingredients);
          window.showToast(`Added ${num} ${item.unit || 'units'} to ${ingredientName}. New stock: ${item.stock}`, "success");
          this.calculateAndRenderMetrics();
        }
        return true;
      }
    });
  },

  // Modal 6: View Full Bill Receipt
  openViewBillModal(orderId) {
    const orders = window.db.get("orders") || [];
    const order = orders.find(o => o.id === orderId);
    if (!order) {
      window.showToast("Order not found.", "error");
      return;
    }

    if (window.views && window.views.pos && typeof window.views.pos.showReceiptModal === "function") {
      window.views.pos.showReceiptModal(order, false, "bill");
      return;
    }

    const settings = window.db.get("settings") || {};
    const currencySymbol = settings.currencySymbol || "₹";
    const dateFormatted = new Date(order.createdAt).toLocaleString("en-IN");

    const itemsHtml = Array.isArray(order.items) ? order.items.map(i => `
      <tr>
        <td style="padding: 4px 0;">${i.quantity}x ${i.name}</td>
        <td style="text-align: right; padding: 4px 0;">${currencySymbol}${((i.price || 0) * (i.quantity || 1))}</td>
      </tr>
    `).join("") : "";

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
          #dashboard-receipt-print-area, #dashboard-receipt-print-area * { visibility: visible !important; }
          #dashboard-receipt-print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 76mm !important;
            max-width: 76mm !important;
            border: none !important;
            border-radius: 0 !important;
            padding: 4mm !important;
          }
        }
      </style>
      <div id="dashboard-receipt-print-area" style="font-family: 'Courier New', monospace; font-size: 13px; color: #000; background: #fff; padding: 14px; border: 1px dashed #cbd5e1; border-radius: 12px; line-height: 1.4; max-width: 320px; margin: 0 auto;">
        <div style="text-align: center; border-bottom: 1px dashed #000; padding-bottom: 8px; margin-bottom: 8px;">
          <h3 style="margin: 0; font-size: 16px; font-weight: 900;">CRUST & CHILLY</h3>
          <div style="font-size: 11px;">Bill #${order.orderNumber || "N/A"}</div>
          <div style="font-size: 10px; color: #555;">${dateFormatted}</div>
          <div style="font-size: 11px; margin-top: 3px;">Type: <strong>${order.type || "Dine-in"}</strong> • Mode: <strong>${order.paymentMethod || "UPI"}</strong></div>
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 12px; border-bottom: 1px dashed #000; padding-bottom: 6px; margin-bottom: 6px;">
          ${itemsHtml}
        </table>

        <div style="display: flex; flex-direction: column; gap: 3px; font-size: 12px; border-bottom: 1px dashed #000; padding-bottom: 6px; margin-bottom: 6px;">
          <div style="display: flex; justify-content: space-between;"><span>Subtotal:</span><span>${currencySymbol}${Math.round(order.subtotal || order.total || 0)}</span></div>
          ${order.discount ? `<div style="display: flex; justify-content: space-between; color: #166534;"><span>Discount:</span><span>-${currencySymbol}${Math.round(order.discount)}</span></div>` : ''}
          <div style="display: flex; justify-content: space-between; font-size: 14px; font-weight: 900; margin-top: 4px;">
            <span>TOTAL AMOUNT:</span>
            <span>${currencySymbol}${Math.round(order.total || 0)}</span>
          </div>
        </div>

        <div style="text-align: center; font-size: 10px; color: #555; margin-top: 6px;">
          Thank you for visiting Crust & Chilly!
        </div>
      </div>
    `;

    window.customModal.show({
      title: `Bill #${order.orderNumber || "Details"}`,
      bodyHtml: bodyHtml,
      confirmText: "Close",
      cancelText: "Print",
      onCancel: () => {
        window.print();
      }
    });
  },

  // Export Executive CSV
  exportExecutiveCSV() {
    const orders = this.getFilteredOrders();
    if (orders.length === 0) {
      window.showToast("No orders available to export for this timeframe.", "error");
      return;
    }

    let csv = "Order No,Date & Time,Type,Table,Customer,Phone,Payment Mode,Status,Items Count,Gross Total,Discounts,Net Total\n";

    orders.forEach(o => {
      const itemsCount = Array.isArray(o.items) ? o.items.reduce((sum, i) => sum + (i.quantity || 1), 0) : 0;
      const totalDisc = Number(o.discount) || 0;
      const row = [
        `"${o.orderNumber || ''}"`,
        `"${o.createdAt || ''}"`,
        `"${o.type || 'Dine-in'}"`,
        `"${o.tableNo || '-'}"`,
        `"${(o.customerName || 'Walk-in').replace(/"/g, '""')}"`,
        `"${o.customerPhone || ''}"`,
        `"${o.paymentMethod || 'UPI'}"`,
        `"${o.status || 'Completed'}"`,
        itemsCount,
        Math.round((o.total || 0) + totalDisc),
        Math.round(totalDisc),
        Math.round(o.total || 0)
      ];
      csv += row.join(",") + "\n";
    });

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Crust_Chilly_Executive_Report_${this.selectedTimeframe}_${this.getLocalDateStr()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    window.showToast("Executive CSV export downloaded!", "success");
  },

  // Print Executive Summary Briefing
  printExecutiveSummary() {
    const orders = this.getFilteredOrders();
    const isAggPrint = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const validAll = orders.filter(o => o.status !== "Cancelled");
    const validOrders = validAll.filter(o => !isAggPrint(o));
    const aggOrders = validAll.filter(o => isAggPrint(o));
    const gross = validOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    let cash = 0, upi = 0, card = 0;
    validOrders.forEach(o => {
      const amt = Number(o.total) || 0;
      if (o.paymentMethod === "Split" && o.splitDetails) {
        cash += Number(o.splitDetails.cash) || 0;
        upi += Number(o.splitDetails.upi) || 0;
        card += Number(o.splitDetails.card) || 0;
      } else if (o.paymentMethod === "Cash") cash += amt;
      else if (o.paymentMethod === "Card") card += amt;
      else upi += amt;
    });
    const aggMenu = aggOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const aggFin = (aggOrders.length > 0 && window.db && typeof window.db.calculateOrdersFinancials === "function")
      ? window.db.calculateOrdersFinancials(aggOrders)
      : null;
    const aggCost = aggFin ? Math.round(aggFin.aggregatorCOGS || 0) : 0;

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      window.print();
      return;
    }

    const todayStr = this.getLocalDateStr();
    printWindow.document.write(`
      <html>
        <head>
          <title>Executive Briefing - Crust & Chilly</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 30px; color: #1e293b; }
            h1 { font-size: 20px; font-weight: 800; margin-bottom: 4px; }
            .header { border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 20px; }
            .kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin-bottom: 24px; }
            .kpi-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
            .kpi-label { font-size: 11px; text-transform: uppercase; font-weight: 700; color: #64748b; }
            .kpi-val { font-size: 22px; font-weight: 900; color: #0f172a; margin-top: 4px; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; font-size: 12px; }
            th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
            th { background: #f1f5f9; font-weight: 800; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>CRUST & CHILLY - EXECUTIVE BUSINESS BRIEFING</h1>
            <div>Date: ${todayStr} • Timeframe: ${this.selectedTimeframe.toUpperCase()}</div>
          </div>
          <div class="kpi-grid">
            <div class="kpi-box">
              <div class="kpi-label">Gross Revenue</div>
              <div class="kpi-val">₹${Math.round(gross).toLocaleString("en-IN")}</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Total Bills</div>
              <div class="kpi-val">${validOrders.length}</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Average Order Value</div>
              <div class="kpi-val">₹${validOrders.length > 0 ? Math.round(gross / validOrders.length) : 0}</div>
            </div>
          </div>
          <h3>Collections Summary</h3>
          <table>
            <tr><th>Payment Channel</th><th>Amount (₹)</th><th>Share (%)</th></tr>
            <tr><td>UPI / Online</td><td>₹${Math.round(upi).toLocaleString("en-IN")}</td><td>${gross > 0 ? Math.round((upi / gross) * 100) : 0}%</td></tr>
            <tr><td>Cash Drawer</td><td>₹${Math.round(cash).toLocaleString("en-IN")}</td><td>${gross > 0 ? Math.round((cash / gross) * 100) : 0}%</td></tr>
            ${card > 0 ? `<tr><td>Card</td><td>₹${Math.round(card).toLocaleString("en-IN")}</td><td>${gross > 0 ? Math.round((card / gross) * 100) : 0}%</td></tr>` : ""}
            ${aggOrders.length > 0 ? `<tr><td>Swiggy / Zomato (Non-POS · ${aggOrders.length} ord)</td><td>Menu ₹${Math.round(aggMenu).toLocaleString("en-IN")} (Cost ₹${aggCost.toLocaleString("en-IN")})</td><td>Awaits Payout</td></tr>` : ""}
          </table>
          <script>
            window.onload = function() { window.print(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  }
};
