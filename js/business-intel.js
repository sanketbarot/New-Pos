// Crust & Chilly POS - Advanced Dynamic Business Intelligence 360° & Reactive Analytics Suite
// Pure ES6+ Modular Engine: In-Place Reactive Hub, Chart.js Analytics, Monthly Carry-Forward P&L,
// Category & Item Margin Matrix, VIP CRM Filtering, Expense & Breakeven Simulator, CSV/JSON Backup & ntfy Alerts.

(function () {
  "use strict";

  const businessIntel = {
    activeModalPeriod: "today", // 'today' | 'week' | 'month' | 'all'
    activeModalTab: "overview", // 'overview' | 'categories' | 'customers' | 'expenses' | 'backup'
    isModalOpen: false,

    // Interactive view state preserved across in-place re-renders and live db-update events
    state: {
      catViewMode: "categories", // 'categories' | 'items'
      catSearch: "",
      catSort: "revenue-desc",
      custSearch: "",
      custFilter: "all", // 'all' | 'repeat' | 'high'
      simTargetRevenue: null
    },
    charts: {
      hourly: null,
      mix: null
    },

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
      const date = d instanceof Date ? d : new Date(d);
      if (isNaN(date.getTime())) return "";
      const offset = date.getTimezoneOffset() * 60000;
      return new Date(date.getTime() - offset).toISOString().substring(0, 10);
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

    formatINR(val) {
      const n = Math.round(Number(val) || 0);
      return (n < 0 ? "-₹" : "₹") + Math.abs(n).toLocaleString("en-IN");
    },

    getPeriodRange(period) {
      const today = this.getReferenceNow();
      const todayStr = this.getLocalDateStr(today);
      if (period === "today") {
        return { start: todayStr, end: todayStr, label: "Today", daysInPeriod: 1, todayStr };
      }
      if (period === "week") {
        const start = new Date(today);
        start.setDate(today.getDate() - 6);
        return { start: this.getLocalDateStr(start), end: todayStr, label: "Last 7 Days", daysInPeriod: 7, todayStr };
      }
      if (period === "month") {
        const start = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
        return {
          start,
          end: todayStr,
          label: "This Month",
          daysInPeriod: Math.max(1, today.getDate()),
          todayStr
        };
      }
      return { start: "2000-01-01", end: "2099-12-31", label: "All-Time Lifetime", daysInPeriod: 0, todayStr };
    },

    computeSnapshot(period = "today") {
      const orders = (window.db && window.db.get("orders")) || [];
      const expenses = (window.db && window.db.get("expenses")) || [];
      const products = (window.db && window.db.get("products")) || [];
      const categories = (window.db && window.db.get("categories")) || [];
      const settings = (window.db && window.db.get("settings")) || {};
      const range = this.getPeriodRange(period);
      const { start, end, label, todayStr } = range;

      const prodMap = new Map(products.map(p => [p.id, p]));
      const prodNameMap = new Map(products.map(p => [(p.name || "").toLowerCase(), p]));
      const catMap = new Map(categories.map(c => [c.id, c.name]));

      const validOrders = [];
      let cancelledCount = 0;
      const activeDates = new Set();

      orders.forEach(o => {
        if (!o) return;
        const dStr = this.getLocalDateStr(o.createdAt || o.date);
        if (dStr < start || dStr > end) return;
        if (o.status === "Cancelled") {
          cancelledCount += 1;
        } else {
          validOrders.push(o);
          if (dStr) activeDates.add(dStr);
        }
      });

      const periodExpenses = expenses.filter(ex => {
        if (!ex) return false;
        const dStr = this.getLocalDateStr(ex.date || ex.createdAt);
        if (dStr >= start && dStr <= end) {
          if (dStr) activeDates.add(dStr);
          return true;
        }
        return false;
      });

      let grossSales = 0;
      let totalDiscounts = 0;
      let totalCogs = 0;
      let directCogs = 0;
      let aggregatorCogs = 0;
      let directOrdersCount = 0;
      let swiggyOrdersCount = 0;
      let swiggyMenuValue = 0;
      let swiggyCogs = 0;
      let zomatoOrdersCount = 0;
      let zomatoMenuValue = 0;
      let zomatoCogs = 0;
      let totalItemsSold = 0;
      const payments = { Cash: 0, UPI: 0, Card: 0, Split: 0 };
      const channels = { "Dine-in": 0, Takeaway: 0, Delivery: 0 };
      const itemStats = new Map();
      const catStats = new Map();
      const hourStats = new Array(24).fill(0);
      const hourOrders = new Array(24).fill(0);
      const customerStats = new Map();

      categories.forEach(c => {
        catStats.set(c.id, { id: c.id, name: c.name, qty: 0, revenue: 0, cogs: 0, profit: 0 });
      });

      const isAggOrder = (o) => (window.db && typeof window.db.isAggregatorOrder === "function")
        ? window.db.isAggregatorOrder(o)
        : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());

      validOrders.forEach(o => {
        const isAgg = isAggOrder(o);
        const total = Number(o.total) || 0;
        const disc = Number(o.discount) || 0;
        const plat = isAgg ? ((String(o.platform || o.paymentMethod || "").toLowerCase() === "zomato") ? "Zomato" : "Swiggy") : null;

        if (isAgg) {
          if (plat === "Zomato") { zomatoOrdersCount++; zomatoMenuValue += total; }
          else { swiggyOrdersCount++; swiggyMenuValue += total; }
        } else {
          directOrdersCount++;
          grossSales += total;
          totalDiscounts += disc;

          const pm = o.paymentMethod || "Cash";
          if (pm === "Split" && o.splitDetails) {
            payments.Cash += Number(o.splitDetails.cash) || 0;
            payments.UPI += Number(o.splitDetails.upi) || 0;
            payments.Card += Number(o.splitDetails.card) || 0;
          } else if (payments[pm] !== undefined) {
            payments[pm] += total;
          } else {
            payments.Cash += total;
          }

          const ch = o.type || "Dine-in";
          channels[ch] = (channels[ch] || 0) + 1;

          const dt = new Date(o.createdAt || o.date);
          if (!isNaN(dt.getTime())) {
            const hr = dt.getHours();
            hourStats[hr] += total;
            hourOrders[hr] += 1;
          }
        }

        // Customer CRM aggregation (direct orders only)
        const phone = (o.customerPhone || "").replace(/\D/g, "");
        const cname = (o.customerName || "Walk-in Customer").trim();
        if (!isAgg && phone.length >= 10) {
          const cur = customerStats.get(phone) || {
            name: cname,
            phone,
            visits: 0,
            spent: 0,
            lastVisit: o.createdAt || o.date,
            favMap: new Map()
          };
          cur.visits += 1;
          cur.spent += total;
          if (cname && cname !== "Walk-in Customer") cur.name = cname;
          if (new Date(o.createdAt || o.date) > new Date(cur.lastVisit)) {
            cur.lastVisit = o.createdAt || o.date;
          }
          (o.items || []).forEach(it => {
            cur.favMap.set(it.name, (cur.favMap.get(it.name) || 0) + (Number(it.quantity) || 1));
          });
          customerStats.set(phone, cur);
        }

        // Items, Categories & Exact COGS (Aggregator orders add Food Cost COGS only!)
        (o.items || []).forEach(it => {
          const qty = Number(it.quantity) || 1;
          const rev = isAgg ? 0 : ((Number(it.price) || 0) * qty);
          const prod = prodMap.get(it.productId) || prodNameMap.get((it.name || "").toLowerCase());
          const unitCost = (it.costPrice !== undefined && it.costPrice !== null && Number(it.costPrice) > 0)
            ? Number(it.costPrice)
            : (prod && prod.costPrice ? Number(prod.costPrice) : (Number(it.price) || 0) * 0.32);
          const cost = unitCost * qty;
          totalCogs += cost;
          if (isAgg) {
            aggregatorCogs += cost;
            if (plat === "Zomato") zomatoCogs += cost;
            else swiggyCogs += cost;
            return;
          }

          directCogs += cost;
          totalItemsSold += qty;

          const catId = (prod && prod.category) || it.category || "other";
          const catName = catMap.get(catId) || "Other";

          const curIt = itemStats.get(it.name) || {
            name: it.name,
            category: catName,
            qty: 0,
            revenue: 0,
            cogs: 0,
            profit: 0
          };
          curIt.qty += qty;
          curIt.revenue += rev;
          curIt.cogs += cost;
          curIt.profit += (rev - cost);
          itemStats.set(it.name, curIt);

          const catEntry = catStats.get(catId) || { id: catId, name: catName, qty: 0, revenue: 0, cogs: 0, profit: 0 };
          catEntry.qty += qty;
          catEntry.revenue += rev;
          catEntry.cogs += cost;
          catEntry.profit += (rev - cost);
          catStats.set(catId, catEntry);
        });
      });

      const loggedExpenses = periodExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
      const settleSummary = (window.db && typeof window.db.getAggregatorSettlementsSummary === "function")
        ? window.db.getAggregatorSettlementsSummary(start, end)
        : { totalPayout: 0, swiggyPayout: 0, zomatoPayout: 0 };
      const settledPayout = Number(settleSummary.totalPayout) || 0;
      const avgTicket = directOrdersCount > 0 ? Math.round(grossSales / directOrdersCount) : 0;
      const periodDays = period === "all" ? activeDates.size : range.daysInPeriod;
      const dishProfit = Math.max(0, (grossSales + settledPayout) - directCogs);

      // Integrate carry-forward & fixed overhead engine from window.db when available
      let overheadMetrics = null;
      if (window.db && typeof window.db.getFixedOverheadMetrics === "function") {
        overheadMetrics = window.db.getFixedOverheadMetrics({
          grossSales,
          cogs: directCogs,
          aggregatorCOGS: aggregatorCogs,
          settledPayout,
          loggedExpenses,
          daysInPeriod: periodDays,
          avgOrderValue: avgTicket || 220,
          targetDateStr: todayStr,
          enableCarryForward: period === "today"
        });
      } else {
        const fixedCfg = settings.fixedMonthlyOverheads || {};
        const monthlyFixedTotal = (Number(fixedCfg.rent) || 0)
          + (Number(fixedCfg.salaries) || 0)
          + (Number(fixedCfg.utilities) || 0)
          + (Number(fixedCfg.other) || 0);
        const dailyFixedCost = Math.round(monthlyFixedTotal / 30);
        const periodFixedOverhead = Math.round((monthlyFixedTotal / 30) * periodDays);
        const totalCombinedExpenses = loggedExpenses + periodFixedOverhead;
        overheadMetrics = {
          monthlyFixedTotal,
          dailyFixedCost,
          carryForwardBalance: 0,
          basePeriodFixedOverhead: periodFixedOverhead,
          periodFixedOverhead,
          remainingDailyFixed: periodFixedOverhead,
          todayNetBeforeFixed: dishProfit - loggedExpenses,
          mtdNetBeforeFixed: dishProfit - loggedExpenses,
          monthlyProfitBalance: dishProfit - totalCombinedExpenses,
          totalCombinedExpenses,
          grossProfit: dishProfit,
          grossMarginRate: grossSales > 0 ? dishProfit / grossSales : 0.65,
          dailyBreakevenRevenue: 0,
          periodBreakevenTarget: Math.round(totalCombinedExpenses / (grossSales > 0 ? Math.max(0.2, dishProfit / grossSales) : 0.65)),
          breakevenOrdersDaily: 0,
          remainingToBreakeven: Math.max(0, totalCombinedExpenses - dishProfit),
          ordersLeftToBreakeven: 0,
          progressPct: totalCombinedExpenses > 0 ? Math.min(100, Math.round((dishProfit / totalCombinedExpenses) * 100)) : 100,
          netProfit: dishProfit - totalCombinedExpenses,
          status: (dishProfit - totalCombinedExpenses) >= 0 ? "profitable" : "working"
        };
      }

      const totalExpenses = overheadMetrics.totalCombinedExpenses;
      const netProfit = overheadMetrics.netProfit;
      const realizedRevenue = grossSales + settledPayout;
      const netMarginPct = realizedRevenue > 0 ? Math.round((netProfit / realizedRevenue) * 1000) / 10 : 0;
      const grossMarginPct = realizedRevenue > 0 ? Math.round((dishProfit / realizedRevenue) * 1000) / 10 : 0;

      const allItems = Array.from(itemStats.values()).map(it => Object.assign({}, it, {
        marginPct: it.revenue > 0 ? Math.round((it.profit / it.revenue) * 100) : 0
      }));
      const topItems = [...allItems].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
      const topProfitItems = [...allItems].sort((a, b) => b.profit - a.profit).slice(0, 3);

      const categoryBreakdown = Array.from(catStats.values())
        .map(c => Object.assign({}, c, {
          marginPct: c.revenue > 0 ? Math.round((c.profit / c.revenue) * 100) : 0
        }))
        .sort((a, b) => b.revenue - a.revenue);

      const allCustomers = Array.from(customerStats.values())
        .map(c => {
          let fav = "—";
          let maxQ = 0;
          c.favMap.forEach((q, n) => { if (q > maxQ) { maxQ = q; fav = n; } });
          return {
            name: c.name,
            phone: c.phone,
            visits: c.visits,
            spent: Math.round(c.spent),
            avgOrder: Math.round(c.spent / Math.max(1, c.visits)),
            lastVisit: this.getLocalDateStr(c.lastVisit),
            favorite: fav
          };
        })
        .sort((a, b) => b.spent - a.spent);

      const repeatCustomersCount = allCustomers.filter(c => c.visits > 1).length;
      const repeatRatePct = allCustomers.length > 0 ? Math.round((repeatCustomersCount / allCustomers.length) * 100) : 0;

      let peakHour = -1;
      let peakHourRev = 0;
      hourStats.forEach((rev, h) => {
        if (rev > peakHourRev) { peakHourRev = rev; peakHour = h; }
      });

      const formatHour = (h) => {
        if (h < 0) return "No rush yet";
        const ampm = h >= 12 ? "PM" : "AM";
        const h12 = h % 12 || 12;
        const nextH = (h + 1) % 12 || 12;
        const nextAmpm = (h + 1) >= 12 && (h + 1) < 24 ? "PM" : "AM";
        return `${h12} ${ampm} – ${nextH} ${nextAmpm}`;
      };

      const digitalTotal = payments.UPI + payments.Card;
      const digitalPct = grossSales > 0 ? Math.round((digitalTotal / grossSales) * 100) : 0;
      const dailyGoal = Number(settings.dailyGoal) || 5000;
      const periodGoal = period === "today" ? dailyGoal : period === "week" ? dailyGoal * 7 : period === "month" ? dailyGoal * Math.max(1, periodDays) : null;
      const goalPct = periodGoal ? Math.min(100, Math.round((grossSales / Math.max(1, periodGoal)) * 100)) : null;

      return {
        period,
        label,
        todayStr,
        periodDays,
        billsCount: directOrdersCount,
        aggregatorOrdersCount: swiggyOrdersCount + zomatoOrdersCount,
        swiggyOrdersCount,
        zomatoOrdersCount,
        aggregatorCogs: Math.round(aggregatorCogs),
        settledPayout: Math.round(settledPayout),
        cancelledCount,
        totalItemsSold,
        grossSales: Math.round(grossSales),
        totalDiscounts: Math.round(totalDiscounts),
        totalCogs: Math.round(totalCogs),
        dishProfit: Math.round(dishProfit),
        grossMarginPct,
        loggedExpenses: Math.round(loggedExpenses),
        fixedOverhead: Math.round(overheadMetrics.periodFixedOverhead || 0),
        dailyFixedCost: Math.round(overheadMetrics.dailyFixedCost || 0),
        monthlyFixedTotal: Math.round(overheadMetrics.monthlyFixedTotal || 0),
        prevBal: Math.round(overheadMetrics.carryForwardBalance || 0),
        monthlyProfitBalance: Math.round(overheadMetrics.monthlyProfitBalance || 0),
        breakevenTarget: Math.round(overheadMetrics.periodBreakevenTarget || 0),
        remainingToBreakeven: Math.round(overheadMetrics.remainingToBreakeven || 0),
        ordersLeftToBreakeven: Math.round(overheadMetrics.ordersLeftToBreakeven || 0),
        breakevenPct: Math.max(0, Math.min(100, Math.round(overheadMetrics.progressPct || 0))),
        overheadStatus: overheadMetrics.status || "working",
        fixedCfg: settings.fixedMonthlyOverheads || {},
        totalExpenses: Math.round(totalExpenses),
        netProfit: Math.round(netProfit),
        netMarginPct,
        avgTicket,
        dailyGoal,
        periodGoal,
        goalPct,
        payments,
        channels,
        digitalPct,
        hourStats,
        hourOrders,
        topItems,
        topProfitItems,
        allItems,
        categoryBreakdown,
        customers: allCustomers,
        repeatRatePct,
        peakHourLabel: formatHour(peakHour),
        peakHourShare: grossSales > 0 ? Math.round((peakHourRev / grossSales) * 100) : 0,
        periodExpenses,
        rawOrders: validOrders
      };
    },

    // Build Dynamic Insight Cards for Executive Dashboard
    getSmartInsightCards(preferredPeriod = "today") {
      const normalized = (preferredPeriod === "week" || preferredPeriod === "month" || preferredPeriod === "all") ? preferredPeriod : "today";
      const primarySnap = this.computeSnapshot(normalized);
      const fallbackSnap = normalized === "today" ? this.computeSnapshot("week") : primarySnap;
      const activeSnap = primarySnap.billsCount > 0 ? primarySnap : fallbackSnap;
      const scopeTag = activeSnap.period === "today" ? "Today" : activeSnap.period === "week" ? "7-Day" : activeSnap.period === "month" ? "Month" : "All-Time";

      const topProfit = activeSnap.topProfitItems[0];
      const expenseRatio = activeSnap.grossSales > 0 ? Math.round((activeSnap.totalExpenses / activeSnap.grossSales) * 100) : 0;
      const leftToCover = Math.max(0, activeSnap.totalExpenses - activeSnap.dishProfit);
      const marginValue = activeSnap.netProfit >= 0
        ? `${activeSnap.netMarginPct}% Net Margin`
        : (activeSnap.dishProfit > 0 ? `Left ${this.formatINR(leftToCover)} to B/E` : `Burn ${this.formatINR(activeSnap.totalExpenses)}`);
      const marginSub = activeSnap.netProfit >= 0
        ? `${activeSnap.customers.length} VIPs (${activeSnap.repeatRatePct}% repeat) • Exp ${expenseRatio}%`
        : `Earned ${this.formatINR(activeSnap.dishProfit)} • ${activeSnap.customers.length} VIPs (${activeSnap.repeatRatePct}% repeat)`;

      return [
        {
          icon: "fa-bolt",
          color: "#ea580c",
          bg: "#fff7ed",
          tab: "overview",
          title: `Peak Rush (${scopeTag})`,
          value: activeSnap.peakHourLabel,
          sub: activeSnap.peakHourShare > 0 ? `${activeSnap.peakHourShare}% of revenue • ${activeSnap.totalItemsSold} items` : "Awaiting live orders"
        },
        {
          icon: "fa-crown",
          color: "#059669",
          bg: "#ecfdf5",
          tab: "categories",
          title: `Top Profit Dish (${scopeTag})`,
          value: topProfit ? topProfit.name : "No sales yet",
          sub: topProfit ? `${this.formatINR(topProfit.profit)} margin (${topProfit.qty} sold)` : "Tap to view Category Margins"
        },
        {
          icon: "fa-qrcode",
          color: "#2563eb",
          bg: "#eff6ff",
          tab: "overview",
          title: "Digital / UPI Share",
          value: `${activeSnap.digitalPct}% Cashless`,
          sub: `UPI ${this.formatINR(activeSnap.payments.UPI)} • Cash ${this.formatINR(activeSnap.payments.Cash)}`
        },
        {
          icon: activeSnap.netProfit >= 0 ? "fa-users" : "fa-hourglass-half",
          color: activeSnap.netProfit >= 0 ? "#7c3aed" : "#c2410c",
          bg: activeSnap.netProfit >= 0 ? "#f5f3ff" : "#fff7ed",
          tab: activeSnap.netProfit >= 0 ? "customers" : "expenses",
          title: activeSnap.netProfit >= 0 ? `Customers & Margin (${scopeTag})` : `Profit Pacing (${scopeTag})`,
          value: marginValue,
          sub: marginSub
        }
      ];
    },

    destroyCharts() {
      if (this.charts.hourly) {
        try { this.charts.hourly.destroy(); } catch (e) {}
        this.charts.hourly = null;
      }
      if (this.charts.mix) {
        try { this.charts.mix.destroy(); } catch (e) {}
        this.charts.mix = null;
      }
    },

    handleModalClosed() {
      this.destroyCharts();
      this.isModalOpen = false;
    },

    refreshAll() {
      const modalEl = document.getElementById("modal-container");
      if (this.isModalOpen && modalEl && modalEl.classList.contains("active")) {
        this.updateHubView(true);
      }
    },

    // Open Multi-Tab 360° Business Overview Modal
    openBusiness360Modal(period = this.activeModalPeriod || "today", tab = this.activeModalTab || "overview") {
      this.activeModalPeriod = period;
      this.activeModalTab = tab;
      this.isModalOpen = true;

      const rootEl = document.getElementById("b360-root");
      const modalEl = document.getElementById("modal-container");
      if (rootEl && modalEl && modalEl.classList.contains("active")) {
        this.updateHubView(true);
        return;
      }

      if (window.customModal) {
        window.customModal.show({
          title: "Crust & Chilly — Business 360° Executive Hub",
          bodyHtml: `<div class="b360-container" id="b360-root"></div>`,
          hideFooter: true,
          modalClass: "modal-wide-hub",
          onCancel: () => {
            this.handleModalClosed();
          }
        });
        this.updateHubView(false);
      }
    },

    updateHubView(preserveFocus = true) {
      const rootEl = document.getElementById("b360-root");
      if (!rootEl) return;

      // Capture active input focus/selection when re-rendering in place
      let activeId = null;
      let selStart = null;
      let selEnd = null;
      if (preserveFocus && document.activeElement && rootEl.contains(document.activeElement)) {
        activeId = document.activeElement.id || null;
        if (typeof document.activeElement.selectionStart === "number") {
          selStart = document.activeElement.selectionStart;
          selEnd = document.activeElement.selectionEnd;
        }
      }

      const period = this.activeModalPeriod || "today";
      const tab = this.activeModalTab || "overview";
      const snap = this.computeSnapshot(period);
      const products = (window.db && window.db.get("products")) || [];
      const orders = (window.db && window.db.get("orders")) || [];
      const activeKds = orders.filter(o => o && (o.status === "Pending" || o.status === "Preparing")).length;
      const simulatedActive = Boolean(window.testClock && typeof window.testClock.isSimulated === "function" && window.testClock.isSimulated());

      this.destroyCharts();
      rootEl.innerHTML = this.buildHubHtml(snap, period, tab, activeKds, products.length, simulatedActive);
      this.bindHubEvents(snap);

      if (tab === "overview") {
        this.renderOverviewCharts(snap);
      }

      if (activeId) {
        const nextEl = document.getElementById(activeId);
        if (nextEl && typeof nextEl.focus === "function") {
          nextEl.focus();
          if (selStart !== null && typeof nextEl.setSelectionRange === "function") {
            try { nextEl.setSelectionRange(selStart, selEnd); } catch (e) {}
          }
        }
      }
    },

    buildHubHtml(snap, period, tab, activeKds, totalMenuItems, simulatedActive) {
      const periods = [
        { id: "today", label: "Today" },
        { id: "week", label: "Last 7 Days" },
        { id: "month", label: "This Month" },
        { id: "all", label: "All-Time" }
      ];
      const tabs = [
        { id: "overview", icon: "fa-chart-pie", label: "Overview & P&L" },
        { id: "categories", icon: "fa-layer-group", label: "Category Margins" },
        { id: "customers", icon: "fa-crown", label: `VIP Customers (${snap.customers.length})` },
        { id: "expenses", icon: "fa-scale-balanced", label: "Expenses & Goals" },
        { id: "backup", icon: "fa-database", label: "Backup & Export" }
      ];

      let tabHtml = "";
      if (tab === "overview") tabHtml = this.renderOverviewTab(snap);
      else if (tab === "categories") tabHtml = this.renderCategoriesTab(snap);
      else if (tab === "customers") tabHtml = this.renderCustomersTab(snap);
      else if (tab === "expenses") tabHtml = this.renderExpensesTab(snap);
      else tabHtml = this.renderBackupTab(snap);

      return `
        <div class="b360-toolbar">
          <div class="b360-pills" role="group" aria-label="Time Period">
            ${periods.map(p => `
              <button type="button" class="b360-pill ${period === p.id ? "active" : ""}" data-b360-period="${p.id}">
                ${p.label}
              </button>
            `).join("")}
          </div>
          <div class="b360-live-pills">
            <span class="b360-chip"><i class="fa-regular fa-calendar" style="color:#64748b;"></i> ${this.escapeHtml(snap.todayStr)}${simulatedActive ? " (Test)" : ""}</span>
            <span class="b360-chip"><i class="fa-solid fa-fire-burner" style="color:#ea580c;"></i> ${activeKds} Active KDS</span>
            <span class="b360-chip"><i class="fa-solid fa-utensils" style="color:#2563eb;"></i> ${totalMenuItems} Items</span>
            <button type="button" class="b360-icon-btn" id="b360-refresh-btn" title="Refresh Live Numbers">
              <i class="fa-solid fa-arrows-rotate"></i>
            </button>
          </div>
        </div>

        <div class="b360-tabs-bar" role="tablist">
          ${tabs.map(t => `
            <button type="button" role="tab" aria-selected="${tab === t.id}" class="b360-tab-btn ${tab === t.id ? "active" : ""}" data-b360-tab="${t.id}">
              <i class="fa-solid ${t.icon}"></i> <span>${t.label}</span>
            </button>
          `).join("")}
        </div>

        <div class="b360-tab-content" id="b360-tab-content">
          ${tabHtml}
        </div>
      `;
    },

    bindHubEvents(snap) {
      const rootEl = document.getElementById("b360-root");
      if (!rootEl) return;

      rootEl.querySelectorAll("[data-b360-period]").forEach(btn => {
        btn.addEventListener("click", () => {
          this.activeModalPeriod = btn.getAttribute("data-b360-period") || "today";
          this.updateHubView(false);
        });
      });

      rootEl.querySelectorAll("[data-b360-tab]").forEach(btn => {
        btn.addEventListener("click", () => {
          this.activeModalTab = btn.getAttribute("data-b360-tab") || "overview";
          this.updateHubView(false);
        });
      });

      const refreshBtn = document.getElementById("b360-refresh-btn");
      if (refreshBtn) {
        refreshBtn.addEventListener("click", () => {
          this.updateHubView(false);
          if (window.showToast) window.showToast("Business 360° live data refreshed", "success");
        });
      }

      // Dynamic Category / Item Matrix listeners (partial table re-render for instant typing)
      rootEl.querySelectorAll("[data-b360-catmode]").forEach(btn => {
        btn.addEventListener("click", () => {
          this.state.catViewMode = btn.getAttribute("data-b360-catmode") || "categories";
          this.refreshCategoryRowsOnly(snap);
        });
      });

      const catSearchEl = document.getElementById("b360-cat-search");
      if (catSearchEl) {
        catSearchEl.addEventListener("input", (e) => {
          this.state.catSearch = e.target.value || "";
          this.refreshCategoryRowsOnly(snap);
        });
      }

      const catSortEl = document.getElementById("b360-cat-sort");
      if (catSortEl) {
        catSortEl.addEventListener("change", (e) => {
          this.state.catSort = e.target.value || "revenue-desc";
          this.refreshCategoryRowsOnly(snap);
        });
      }

      // Dynamic VIP Customers listeners (partial table re-render for instant typing)
      const custSearchEl = document.getElementById("b360-cust-search");
      if (custSearchEl) {
        custSearchEl.addEventListener("input", (e) => {
          this.state.custSearch = e.target.value || "";
          this.refreshCustomerRowsOnly(snap);
        });
      }

      rootEl.querySelectorAll("[data-b360-custfilter]").forEach(btn => {
        btn.addEventListener("click", () => {
          this.state.custFilter = btn.getAttribute("data-b360-custfilter") || "all";
          this.refreshCustomerRowsOnly(snap);
        });
      });

      // Delegated WhatsApp Greet buttons (avoids quote injection inside onclick)
      rootEl.querySelectorAll("[data-b360-wa-phone]").forEach(btn => {
        btn.addEventListener("click", () => {
          const phone = btn.getAttribute("data-b360-wa-phone") || "";
          const name = btn.getAttribute("data-b360-wa-name") || "Guest";
          this.messageCustomerWhatsApp(phone, name);
        });
      });

      // Interactive Breakeven / Target Simulator slider on Expenses tab
      const simInput = document.getElementById("b360-sim-revenue");
      if (simInput) {
        simInput.addEventListener("input", (e) => {
          const val = Math.max(0, Number(e.target.value) || 0);
          this.state.simTargetRevenue = val;
          this.updateSimulatorReadout(snap, val);
        });
      }

      // Backup & Push buttons
      const ntfyBtn = document.getElementById("b360-ntfy-test-btn");
      if (ntfyBtn) ntfyBtn.addEventListener("click", () => this.saveAndTestNtfy());

      const waBtn = document.getElementById("b360-wa-share-btn");
      if (waBtn) waBtn.addEventListener("click", () => this.shareWhatsAppSummary(snap.period));

      const csvBtn = document.getElementById("b360-csv-btn");
      if (csvBtn) csvBtn.addEventListener("click", () => this.exportOrdersCsv(snap.period));

      const jsonBtn = document.getElementById("b360-json-btn");
      if (jsonBtn) jsonBtn.addEventListener("click", () => this.exportFullBackup());

      const restoreInput = document.getElementById("b360-restore-input");
      if (restoreInput) {
        restoreInput.addEventListener("change", (e) => this.importFullBackup(e.target));
      }
    },

    renderOverviewTab(snap) {
      const marginBadge = snap.grossSales > 0
        ? (snap.netMarginPct >= -99
          ? `${snap.netMarginPct}% Net Margin`
          : `Gap: ${this.formatINR(snap.remainingToBreakeven)} to B/E`)
        : "No Sales Yet";

      const isProfitable = snap.netProfit >= 0;
      const monthlyBalPositive = snap.monthlyProfitBalance >= 0;

      const goalBar = snap.goalPct !== null ? `
        <div class="b360-progress-card">
          <div class="b360-goal-head">
            <span><i class="fa-solid fa-bullseye" style="color:#ea580c;"></i> ${snap.label} Revenue Goal</span>
            <strong class="num-tabular">${this.formatINR(snap.grossSales)} / ${this.formatINR(snap.periodGoal)} (${snap.goalPct}%)</strong>
          </div>
          <div class="b360-progress-track">
            <div class="b360-progress-fill orange" style="width: ${snap.goalPct}%;"></div>
          </div>
        </div>
      ` : "";

      const breakevenBar = `
        <div class="b360-progress-card">
          <div class="b360-goal-head">
            <span><i class="fa-solid fa-scale-balanced" style="color:#059669;"></i> Fixed + Expense Breakeven</span>
            <strong class="num-tabular">${snap.breakevenPct}% (${snap.remainingToBreakeven <= 0 ? "Breakeven Crossed!" : `${this.formatINR(snap.remainingToBreakeven)} left`})</strong>
          </div>
          <div class="b360-progress-track">
            <div class="b360-progress-fill ${snap.breakevenPct >= 100 ? "green" : "blue"}" style="width: ${snap.breakevenPct}%;"></div>
          </div>
        </div>
      `;

      const expMeta = snap.period === "today"
        ? `Today Exp: ${this.formatINR(snap.loggedExpenses)} • Fixed: ${this.formatINR(snap.dailyFixedCost)} • Prev Bal: ${this.formatINR(snap.prevBal)}`
        : `Logged: ${this.formatINR(snap.loggedExpenses)} • Fixed (${snap.periodDays}d): ${this.formatINR(snap.fixedOverhead)}`;

      return `
        <div class="b360-kpi-row">
          <div class="b360-kpi-card">
            <div class="b360-kpi-top">
              <span class="b360-kpi-lbl">Gross Sales (${snap.label})</span>
              <span class="b360-kpi-tag orange">${snap.billsCount} Bills</span>
            </div>
            <strong class="b360-kpi-val num-tabular" style="color: #ea580c;">${this.formatINR(snap.grossSales)}</strong>
            <small class="b360-kpi-sub">Avg Bill: ${this.formatINR(snap.avgTicket)} • Peak: ${this.escapeHtml(snap.peakHourLabel)}</small>
          </div>

          <div class="b360-kpi-card">
            <div class="b360-kpi-top">
              <span class="b360-kpi-lbl">Dish Profit & Food Cost</span>
              <span class="b360-kpi-tag emerald">${snap.grossMarginPct}% Gross</span>
            </div>
            <strong class="b360-kpi-val num-tabular" style="color: #059669;">${this.formatINR(snap.dishProfit)}</strong>
            <small class="b360-kpi-sub">COGS: ${this.formatINR(snap.totalCogs)} • ${snap.totalItemsSold} Items Sold</small>
          </div>

          <div class="b360-kpi-card">
            <div class="b360-kpi-top">
              <span class="b360-kpi-lbl">Total Expenses & Fixed</span>
              <span class="b360-kpi-tag slate">Disc: ${this.formatINR(snap.totalDiscounts)}</span>
            </div>
            <strong class="b360-kpi-val num-tabular" style="color: #e11d48;">${this.formatINR(snap.totalExpenses)}</strong>
            <small class="b360-kpi-sub">${expMeta}</small>
          </div>

          <div class="b360-kpi-card highlight ${isProfitable ? "profit" : "loss"}">
            <div class="b360-kpi-top">
              <span class="b360-kpi-lbl">Estimated Net Profit</span>
              <span class="b360-kpi-tag ${isProfitable ? "emerald" : "rose"}">${marginBadge}</span>
            </div>
            <strong class="b360-kpi-val num-tabular" style="color: ${isProfitable ? "#059669" : "#e11d48"};">${this.formatINR(snap.netProfit)}</strong>
            <small class="b360-kpi-sub">
              Monthly Balance: <strong style="color:${monthlyBalPositive ? "#059669" : "#e11d48"};">${this.formatINR(snap.monthlyProfitBalance)}</strong> • Void: ${snap.cancelledCount}
            </small>
          </div>
        </div>

        <div class="b360-progress-grid">
          ${goalBar}
          ${breakevenBar}
        </div>

        <div class="b360-charts-grid">
          <div class="b360-box">
            <div class="b360-box-head">
              <h4><i class="fa-solid fa-chart-column" style="color:#ea580c;"></i> Hourly Sales Rush (${snap.label})</h4>
              <span class="b360-chip">${this.escapeHtml(snap.peakHourLabel)}</span>
            </div>
            <div class="b360-chart-wrap">
              <canvas id="b360-hourly-chart"></canvas>
            </div>
          </div>

          <div class="b360-box">
            <div class="b360-box-head">
              <h4><i class="fa-solid fa-wallet" style="color:#2563eb;"></i> Payment & Order Channels</h4>
              <span class="b360-chip">${snap.digitalPct}% Cashless</span>
            </div>
            <div class="b360-mix-layout">
              <div class="b360-doughnut-wrap">
                <canvas id="b360-mix-chart"></canvas>
              </div>
              <div class="b360-list b360-mix-list">
                <div class="b360-list-row">
                  <span><span class="b360-dot" style="background:#3b82f6;"></span> UPI Digital</span>
                  <strong class="num-tabular">${this.formatINR(snap.payments.UPI)}</strong>
                </div>
                <div class="b360-list-row">
                  <span><span class="b360-dot" style="background:#10b981;"></span> Cash Drawer</span>
                  <strong class="num-tabular">${this.formatINR(snap.payments.Cash)}</strong>
                </div>
                <div class="b360-list-row">
                  <span><span class="b360-dot" style="background:#8b5cf6;"></span> Card</span>
                  <strong class="num-tabular">${this.formatINR(snap.payments.Card)}</strong>
                </div>
                <div class="b360-channel-badges">
                  <span class="b360-ch-pill">Dine-in: <strong>${snap.channels["Dine-in"] || 0}</strong></span>
                  <span class="b360-ch-pill">Takeaway: <strong>${snap.channels.Takeaway || 0}</strong></span>
                  <span class="b360-ch-pill">Delivery: <strong>${snap.channels.Delivery || 0}</strong></span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="b360-grid-2">
          <div class="b360-box">
            <div class="b360-box-head">
              <h4><i class="fa-solid fa-trophy" style="color: #f59e0b;"></i> Top 5 Selling Dishes</h4>
              <span class="b360-chip">By Revenue</span>
            </div>
            ${snap.topItems.length === 0 ? `<div class="b360-empty">No sales recorded in this period.</div>` : `
              <div class="b360-list">
                ${snap.topItems.map((it, idx) => `
                  <div class="b360-list-row">
                    <span><strong>#${idx + 1}</strong> ${this.escapeHtml(it.name)}</span>
                    <span class="num-tabular"><strong>${it.qty}x</strong> • ${this.formatINR(it.revenue)} <small style="color:#059669;">(${it.marginPct}%)</small></span>
                  </div>
                `).join("")}
              </div>
            `}
          </div>

          <div class="b360-box">
            <div class="b360-box-head">
              <h4><i class="fa-solid fa-sack-dollar" style="color: #059669;"></i> Most Profitable Dishes</h4>
              <span class="b360-chip">Net Margin</span>
            </div>
            ${snap.topProfitItems.length === 0 ? `<div class="b360-empty">Complete orders to rank top margin items.</div>` : `
              <div class="b360-list">
                ${snap.topProfitItems.map((it, idx) => `
                  <div class="b360-list-row">
                    <span><strong>#${idx + 1}</strong> ${this.escapeHtml(it.name)}</span>
                    <span class="num-tabular" style="color:#059669; font-weight:700;">+${this.formatINR(it.profit)} <small style="color:#64748b;">(${it.qty} sold)</small></span>
                  </div>
                `).join("")}
              </div>
            `}
          </div>
        </div>
      `;
    },

    renderOverviewCharts(snap) {
      if (typeof window.Chart !== "function") return;
      const hourlyCanvas = document.getElementById("b360-hourly-chart");
      if (hourlyCanvas) {
        const labels = [];
        const values = [];
        const counts = [];
        for (let h = 9; h <= 23; h++) {
          const h12 = h % 12 || 12;
          const ampm = h >= 12 ? "p" : "a";
          labels.push(`${h12}${ampm}`);
          values.push(Math.round(snap.hourStats[h] || 0));
          counts.push(snap.hourOrders[h] || 0);
        }
        try {
          this.charts.hourly = new window.Chart(hourlyCanvas.getContext("2d"), {
            type: "bar",
            data: {
              labels,
              datasets: [{
                label: "Revenue (₹)",
                data: values,
                backgroundColor: "rgba(234, 88, 12, 0.82)",
                hoverBackgroundColor: "#ea580c",
                borderRadius: 6,
                barPercentage: 0.72
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              animation: { duration: 220 },
              plugins: {
                legend: { display: false },
                tooltip: {
                  callbacks: {
                    label: (ctx) => `₹${ctx.parsed.y.toLocaleString("en-IN")} (${counts[ctx.dataIndex] || 0} bills)`
                  }
                }
              },
              scales: {
                x: { grid: { display: false }, ticks: { font: { size: 10 }, color: "#64748b" } },
                y: {
                  beginAtZero: true,
                  grid: { color: "#f1f5f9" },
                  ticks: {
                    font: { size: 10 },
                    color: "#64748b",
                    callback: (v) => "₹" + Number(v).toLocaleString("en-IN")
                  }
                }
              }
            }
          });
        } catch (e) {}
      }

      const mixCanvas = document.getElementById("b360-mix-chart");
      if (mixCanvas) {
        const upi = Math.round(snap.payments.UPI || 0);
        const cash = Math.round(snap.payments.Cash || 0);
        const card = Math.round(snap.payments.Card || 0);
        const hasAny = upi + cash + card > 0;
        try {
          this.charts.mix = new window.Chart(mixCanvas.getContext("2d"), {
            type: "doughnut",
            data: {
              labels: hasAny ? ["UPI", "Cash", "Card"] : ["No Sales"],
              datasets: [{
                data: hasAny ? [upi, cash, card] : [1],
                backgroundColor: hasAny ? ["#3b82f6", "#10b981", "#8b5cf6"] : ["#e2e8f0"],
                borderWidth: 0
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              cutout: "66%",
              animation: { duration: 220 },
              plugins: {
                legend: { display: false },
                tooltip: {
                  enabled: hasAny,
                  callbacks: {
                    label: (ctx) => `${ctx.label}: ₹${Number(ctx.parsed).toLocaleString("en-IN")}`
                  }
                }
              }
            }
          });
        } catch (e) {}
      }
    },

    getFilteredMarginRows(snap) {
      const q = (this.state.catSearch || "").trim().toLowerCase();
      const mode = this.state.catViewMode || "categories";
      const source = mode === "items" ? snap.allItems : snap.categoryBreakdown;

      const filtered = source.filter(row => {
        if (!q) return true;
        return String(row.name || "").toLowerCase().includes(q)
          || String(row.category || "").toLowerCase().includes(q);
      });

      const sortKey = this.state.catSort || "revenue-desc";
      filtered.sort((a, b) => {
        if (sortKey === "profit-desc") return b.profit - a.profit;
        if (sortKey === "margin-desc") return b.marginPct - a.marginPct;
        if (sortKey === "margin-asc") return a.marginPct - b.marginPct;
        if (sortKey === "qty-desc") return b.qty - a.qty;
        return b.revenue - a.revenue;
      });
      return filtered;
    },

    buildCategoryRowsHtml(snap) {
      const rows = this.getFilteredMarginRows(snap);
      const mode = this.state.catViewMode || "categories";
      const maxRev = Math.max(1, ...rows.map(r => r.revenue));

      if (rows.length === 0) {
        return `<tr><td colspan="6"><div class="b360-empty">No matching ${mode === "items" ? "dishes" : "categories"} found.</div></td></tr>`;
      }

      return rows.map(r => {
        const tierClass = r.revenue === 0 ? "neutral" : r.marginPct >= 65 ? "high" : r.marginPct >= 45 ? "mid" : "low";
        const tierLabel = r.revenue === 0 ? "No Sales" : r.marginPct >= 65 ? "High" : r.marginPct >= 45 ? "Healthy" : "Watch";
        return `
          <tr>
            <td>
              <div style="font-weight:700; color:#0f172a;">${this.escapeHtml(r.name)}</div>
              ${mode === "items" && r.category ? `<div style="font-size:10.5px; color:#64748b;">${this.escapeHtml(r.category)}</div>` : ""}
              <div class="b360-mini-bar"><div style="width:${Math.round((r.revenue / maxRev) * 100)}%;"></div></div>
            </td>
            <td class="num-tabular">${r.qty}</td>
            <td class="num-tabular" style="font-weight:700;">${this.formatINR(r.revenue)}</td>
            <td class="num-tabular" style="color:#b45309;">${this.formatINR(r.cogs)}</td>
            <td class="num-tabular" style="color:${r.profit >= 0 ? "#059669" : "#e11d48"}; font-weight:700;">${this.formatINR(r.profit)} (${r.marginPct}%)</td>
            <td><span class="b360-tier-badge ${tierClass}">${tierLabel}</span></td>
          </tr>
        `;
      }).join("");
    },

    refreshCategoryRowsOnly(snap) {
      const tbody = document.getElementById("b360-cat-tbody");
      const countEl = document.getElementById("b360-cat-count");
      document.querySelectorAll("[data-b360-catmode]").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-b360-catmode") === this.state.catViewMode);
      });
      if (tbody) tbody.innerHTML = this.buildCategoryRowsHtml(snap);
      if (countEl) countEl.textContent = `${this.getFilteredMarginRows(snap).length} Shown`;
    },

    renderCategoriesTab(snap) {
      const rows = this.getFilteredMarginRows(snap);
      return `
        <div class="b360-box">
          <div class="b360-controls-row">
            <div class="b360-seg-group">
              <button type="button" class="b360-seg-btn ${this.state.catViewMode === "categories" ? "active" : ""}" data-b360-catmode="categories">Categories (${snap.categoryBreakdown.length})</button>
              <button type="button" class="b360-seg-btn ${this.state.catViewMode === "items" ? "active" : ""}" data-b360-catmode="items">Menu Items Sold (${snap.allItems.length})</button>
            </div>
            <div class="b360-filter-controls">
              <input type="text" id="b360-cat-search" class="b360-search-input" placeholder="Search category or dish..." value="${this.escapeHtml(this.state.catSearch)}">
              <select id="b360-cat-sort" class="b360-select">
                <option value="revenue-desc" ${this.state.catSort === "revenue-desc" ? "selected" : ""}>Sort: Revenue High</option>
                <option value="profit-desc" ${this.state.catSort === "profit-desc" ? "selected" : ""}>Sort: Profit High</option>
                <option value="margin-desc" ${this.state.catSort === "margin-desc" ? "selected" : ""}>Sort: Margin % High</option>
                <option value="margin-asc" ${this.state.catSort === "margin-asc" ? "selected" : ""}>Sort: Margin % Low</option>
                <option value="qty-desc" ${this.state.catSort === "qty-desc" ? "selected" : ""}>Sort: Qty Sold</option>
              </select>
              <span class="b360-chip" id="b360-cat-count">${rows.length} Shown</span>
            </div>
          </div>

          <div class="b360-table-wrap">
            <table class="b360-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Sold</th>
                  <th>Revenue</th>
                  <th>Food Cost</th>
                  <th>Dish Profit</th>
                  <th>Tier</th>
                </tr>
              </thead>
              <tbody id="b360-cat-tbody">
                ${this.buildCategoryRowsHtml(snap)}
              </tbody>
            </table>
          </div>
        </div>
      `;
    },

    getFilteredCustomers(snap) {
      const q = (this.state.custSearch || "").trim().toLowerCase();
      const filter = this.state.custFilter || "all";
      return snap.customers.filter(c => {
        if (filter === "repeat" && c.visits < 2) return false;
        if (filter === "high" && c.spent < 1000) return false;
        if (!q) return true;
        return String(c.name || "").toLowerCase().includes(q)
          || String(c.phone || "").includes(q)
          || String(c.favorite || "").toLowerCase().includes(q);
      });
    },

    buildCustomerRowsHtml(snap) {
      const list = this.getFilteredCustomers(snap);
      if (list.length === 0) {
        return `<tr><td colspan="6"><div class="b360-empty">No customers match this filter.</div></td></tr>`;
      }
      return list.slice(0, 40).map(c => `
        <tr>
          <td>
            <div style="font-weight:700; color:#0f172a;">${this.escapeHtml(c.name)}</div>
            <div style="font-size:11px; color:#64748b;">+91 ${this.escapeHtml(c.phone)}</div>
          </td>
          <td class="num-tabular"><strong>${c.visits}x</strong></td>
          <td class="num-tabular" style="font-weight:700; color:#059669;">${this.formatINR(c.spent)}</td>
          <td class="num-tabular">${this.formatINR(c.avgOrder)}</td>
          <td style="font-size:11.5px; color:#334155;">${this.escapeHtml(c.favorite)}</td>
          <td>
            <button type="button" class="btn-b360-wa-mini" data-b360-wa-phone="${this.escapeHtml(c.phone)}" data-b360-wa-name="${this.escapeHtml(c.name)}" title="Send Thank-You / Offer on WhatsApp">
              <i class="fa-brands fa-whatsapp"></i> Greet
            </button>
          </td>
        </tr>
      `).join("");
    },

    refreshCustomerRowsOnly(snap) {
      const tbody = document.getElementById("b360-cust-tbody");
      document.querySelectorAll("[data-b360-custfilter]").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-b360-custfilter") === this.state.custFilter);
      });
      if (tbody) tbody.innerHTML = this.buildCustomerRowsHtml(snap);
    },

    renderCustomersTab(snap) {
      if (snap.customers.length === 0) {
        return `<div class="b360-box"><div class="b360-empty">No customer phone numbers recorded in ${snap.label}. Enter customer phone numbers at POS billing to build your VIP CRM!</div></div>`;
      }
      const totalVipSpend = snap.customers.reduce((s, c) => s + c.spent, 0);
      const repeatCount = snap.customers.filter(c => c.visits > 1).length;

      return `
        <div class="b360-mini-kpis">
          <div class="b360-mini-kpi"><span>Tracked VIPs</span><strong>${snap.customers.length}</strong></div>
          <div class="b360-mini-kpi"><span>Repeat Guests</span><strong>${repeatCount} (${snap.repeatRatePct}%)</strong></div>
          <div class="b360-mini-kpi"><span>VIP Spend</span><strong style="color:#059669;">${this.formatINR(totalVipSpend)}</strong></div>
          <div class="b360-mini-kpi"><span>Avg VIP LTV</span><strong>${this.formatINR(Math.round(totalVipSpend / Math.max(1, snap.customers.length)))}</strong></div>
        </div>

        <div class="b360-box">
          <div class="b360-controls-row">
            <div class="b360-seg-group">
              <button type="button" class="b360-seg-btn ${this.state.custFilter === "all" ? "active" : ""}" data-b360-custfilter="all">All (${snap.customers.length})</button>
              <button type="button" class="b360-seg-btn ${this.state.custFilter === "repeat" ? "active" : ""}" data-b360-custfilter="repeat">Repeat 2+ (${repeatCount})</button>
              <button type="button" class="b360-seg-btn ${this.state.custFilter === "high" ? "active" : ""}" data-b360-custfilter="high">High Value ₹1k+</button>
            </div>
            <div class="b360-filter-controls">
              <input type="text" id="b360-cust-search" class="b360-search-input" placeholder="Search name, phone, dish..." value="${this.escapeHtml(this.state.custSearch)}">
            </div>
          </div>

          <div class="b360-table-wrap">
            <table class="b360-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Visits</th>
                  <th>Total Spent</th>
                  <th>Avg Bill</th>
                  <th>Favorite Dish</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody id="b360-cust-tbody">
                ${this.buildCustomerRowsHtml(snap)}
              </tbody>
            </table>
          </div>
        </div>
      `;
    },

    updateSimulatorReadout(snap, targetRev) {
      const marginRate = snap.grossSales > 0 ? Math.max(0.2, snap.dishProfit / snap.grossSales) : 0.65;
      const projectedDishProfit = Math.round(targetRev * marginRate);
      const projectedNet = projectedDishProfit - snap.totalExpenses;
      const avgOrder = snap.avgTicket > 0 ? snap.avgTicket : 220;
      const estBills = Math.ceil(targetRev / avgOrder);

      const valEl = document.getElementById("b360-sim-rev-val");
      const outEl = document.getElementById("b360-sim-output");
      if (valEl) valEl.textContent = this.formatINR(targetRev);
      if (outEl) {
        outEl.innerHTML = `
          <div>Est. Bills Needed: <strong>~${estBills} bills</strong> <small>(@ ${this.formatINR(avgOrder)} avg)</small></div>
          <div>Est. Dish Profit (${Math.round(marginRate * 100)}%): <strong style="color:#059669;">${this.formatINR(projectedDishProfit)}</strong></div>
          <div>Projected Net P&L: <strong style="color:${projectedNet >= 0 ? "#059669" : "#e11d48"};">${this.formatINR(projectedNet)}</strong></div>
        `;
      }
    },

    renderExpensesTab(snap) {
      const defaultSim = this.state.simTargetRevenue !== null
        ? this.state.simTargetRevenue
        : Math.max(snap.dailyGoal, snap.breakevenTarget || 5000);
      const maxSlider = Math.max(15000, defaultSim * 2);
      const fixedCfg = snap.fixedCfg || {};
      const recentExp = [...snap.periodExpenses].sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt));

      return `
        <div class="b360-grid-2" style="margin-bottom:14px;">
          <div class="b360-box">
            <div class="b360-box-head">
              <h4><i class="fa-solid fa-building-columns" style="color:#4f46e5;"></i> Overhead & Carry-Forward Ledger</h4>
              <span class="b360-chip">${snap.label}</span>
            </div>
            <div class="b360-list">
              <div class="b360-list-row"><span>Monthly Fixed Pool (Rent/Staff/Elec/Other)</span><strong class="num-tabular">${this.formatINR(snap.monthlyFixedTotal)}/mo</strong></div>
              <div class="b360-list-row"><span>Daily Fixed Burn Rate</span><strong class="num-tabular">${this.formatINR(snap.dailyFixedCost)}/day</strong></div>
              <div class="b360-list-row"><span>Fixed Cost (${snap.periodDays}d in view)</span><strong class="num-tabular">${this.formatINR(snap.fixedOverhead)}</strong></div>
              <div class="b360-list-row"><span>Logged Expenses (${snap.periodExpenses.length} entries)</span><strong class="num-tabular">${this.formatINR(snap.loggedExpenses)}</strong></div>
              ${snap.period === "today" ? `<div class="b360-list-row"><span>Previous Month Days Shortfall (Prev Bal)</span><strong class="num-tabular">${this.formatINR(snap.prevBal)}</strong></div>` : ""}
              <div class="b360-list-row" style="border-top:1px dashed #cbd5e1; padding-top:8px; margin-top:4px;">
                <strong>Total Combined Expense Deduction</strong>
                <strong class="num-tabular" style="color:#e11d48;">${this.formatINR(snap.totalExpenses)}</strong>
              </div>
              <div class="b360-list-row">
                <strong>Monthly Profit Balance (MTD)</strong>
                <strong class="num-tabular" style="color:${snap.monthlyProfitBalance >= 0 ? "#059669" : "#e11d48"};">${this.formatINR(snap.monthlyProfitBalance)}</strong>
              </div>
            </div>
            <div class="b360-mini-split">
              <span>Rent: ${this.formatINR(fixedCfg.rent || 0)}</span>
              <span>Staff: ${this.formatINR(fixedCfg.salaries || 0)}</span>
              <span>Utilities: ${this.formatINR(fixedCfg.utilities || 0)}</span>
              <span>Other: ${this.formatINR(fixedCfg.other || 0)}</span>
            </div>
          </div>

          <div class="b360-box">
            <div class="b360-box-head">
              <h4><i class="fa-solid fa-sliders" style="color:#ea580c;"></i> Live What-If Revenue Simulator</h4>
              <span class="b360-chip" id="b360-sim-rev-val">${this.formatINR(defaultSim)}</span>
            </div>
            <p style="font-size:12px; color:#64748b; margin:0 0 10px 0;">
              Slide to test how daily/period sales convert into Net Profit after covering ${this.formatINR(snap.totalExpenses)} total expenses.
            </p>
            <input type="range" id="b360-sim-revenue" min="0" max="${maxSlider}" step="100" value="${defaultSim}" class="b360-range">
            <div class="b360-sim-readout" id="b360-sim-output"></div>
          </div>
        </div>

        <div class="b360-box">
          <div class="b360-box-head">
            <h4><i class="fa-solid fa-receipt" style="color:#e11d48;"></i> Logged Expenses (${snap.label})</h4>
            <span class="b360-chip">${recentExp.length} Entries</span>
          </div>
          ${recentExp.length === 0 ? `<div class="b360-empty">No manual expenses logged in ${snap.label}.</div>` : `
            <div class="b360-table-wrap">
              <table class="b360-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Category</th>
                    <th>Description</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  ${recentExp.slice(0, 25).map(e => `
                    <tr>
                      <td class="num-tabular">${this.escapeHtml(this.getLocalDateStr(e.date || e.createdAt))}</td>
                      <td><span class="b360-tier-badge neutral">${this.escapeHtml(e.category || "Expense")}</span></td>
                      <td>${this.escapeHtml(e.description || e.notes || "—")}</td>
                      <td class="num-tabular" style="font-weight:700; color:#e11d48;">${this.formatINR(e.amount)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;
    },

    renderBackupTab(snap) {
      const settings = (window.db && window.db.get("settings")) || {};
      const ntfyTopic = this.escapeHtml(settings.ntfyTopic || "");
      const dbCounts = {
        orders: ((window.db && window.db.get("orders")) || []).length,
        products: ((window.db && window.db.get("products")) || []).length,
        expenses: ((window.db && window.db.get("expenses")) || []).length,
        purchases: ((window.db && window.db.get("purchases")) || []).length
      };

      const html = `
        <div class="b360-mini-kpis">
          <div class="b360-mini-kpi"><span>Total Stored Bills</span><strong>${dbCounts.orders}</strong></div>
          <div class="b360-mini-kpi"><span>Menu Products</span><strong>${dbCounts.products}</strong></div>
          <div class="b360-mini-kpi"><span>Expense Entries</span><strong>${dbCounts.expenses}</strong></div>
          <div class="b360-mini-kpi"><span>Stock Purchases</span><strong>${dbCounts.purchases}</strong></div>
        </div>

        <div class="b360-box" style="margin-bottom: 14px; border-color: #a7f3d0; background: #f0fdf4;">
          <div class="b360-box-head">
            <h4><i class="fa-solid fa-bell" style="color:#059669;"></i> Instant Mobile Push (ntfy App)</h4>
            <span class="b360-chip" style="background:#ecfdf5; color:#059669; border-color:#a7f3d0;">Active</span>
          </div>
          <p style="font-size:12px; color:#334155; margin:0 0 10px 0;">
            Subscribe to topic <strong style="color:#059669;">${ntfyTopic}</strong> in the ntfy app for live bill notifications.
          </p>
          <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
            <input type="text" id="b360-ntfy-topic" class="form-input" placeholder="ntfy Topic Name" value="${ntfyTopic}" style="flex:1; min-width:200px; height:36px; font-size:12.5px; padding:4px 12px; border-radius:10px;">
            <button type="button" id="b360-ntfy-test-btn" class="btn-b360 whatsapp" style="flex:0 0 auto; padding:0 16px;">
              <i class="fa-solid fa-paper-plane"></i> Save & Test ntfy
            </button>
          </div>
        </div>

        <div class="b360-box">
          <h4><i class="fa-solid fa-share-nodes" style="color:#059669;"></i> Owner Reports & Full Business Backup</h4>
          <p style="font-size:12px; color:#64748b; margin-bottom:14px;">
            Share an instant ${snap.label} summary on WhatsApp, export bills to Excel CSV, or download/restore a full JSON backup.
          </p>
          <div class="b360-actions-footer">
            <button type="button" id="b360-wa-share-btn" class="btn-b360 whatsapp">
              <i class="fa-brands fa-whatsapp"></i> Share Summary on WhatsApp
            </button>
            <button type="button" id="b360-csv-btn" class="btn-b360 csv">
              <i class="fa-solid fa-file-csv"></i> Export ${snap.label} Bills CSV
            </button>
            <button type="button" id="b360-json-btn" class="btn-b360 backup">
              <i class="fa-solid fa-download"></i> Full JSON Backup
            </button>
            <label class="btn-b360 restore" title="Restore data from a saved JSON backup">
              <i class="fa-solid fa-upload"></i> Restore Backup
              <input type="file" id="b360-restore-input" accept=".json" style="display:none;">
            </label>
          </div>
        </div>
      `;
      return html;
    },

    sendNtfyNotification(title, message, topicOverride = null) {
      const settings = (window.db && window.db.get("settings")) || {};
      const topic = (topicOverride !== null ? topicOverride : (settings.ntfyTopic || "")).trim();
      if (!topic) return Promise.resolve(false);
      return fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
        method: "POST",
        headers: {
          "Title": title.replace(/[^\x20-\x7E]/g, ""),
          "Priority": "high",
          "Tags": "hamburger,moneybag"
        },
        body: message
      }).then(res => Boolean(res && res.ok)).catch(() => false);
    },

    saveAndTestNtfy() {
      const topicEl = document.getElementById("b360-ntfy-topic");
      const topic = topicEl ? topicEl.value.trim() : "";
      if (!topic) {
        if (window.showToast) window.showToast("Please enter an ntfy topic name.", "error");
        return Promise.resolve(false);
      }
      const settings = (window.db && window.db.get("settings")) || {};
      settings.ntfyTopic = topic;
      if (window.db) window.db.set("settings", settings);

      return this.sendNtfyNotification(
        "Crust & Chilly POS Connected!",
        `Live Order Alerts are now active on topic: ${topic}`,
        topic
      ).then(ok => {
        if (window.showToast) {
          window.showToast(ok ? "Test alert sent via ntfy! Check your phone." : "Could not reach ntfy.sh", ok ? "success" : "error");
        }
        return ok;
      });
    },

    sendOrderPushAlert(order) {
      if (!order) return;
      const itemsPlain = (order.items || [])
        .map(it => `• ${Number(it.quantity) || 1}x ${it.name} (₹${Math.round((Number(it.price) || 0) * (Number(it.quantity) || 1))})`)
        .join("\n");
      const tablePlain = order.tableNumber ? ` (${order.tableNumber})` : "";
      const ntfyTitle = `New Order #${order.orderNumber || order.id} - Rs.${Math.round(Number(order.total) || 0)}`;
      const ntfyBody = `${order.type || "Dine-in"}${tablePlain} | ${order.paymentMethod || "Cash"} | ${order.customerName || "Walk-in"}\n${itemsPlain}`;
      this.sendNtfyNotification(ntfyTitle, ntfyBody);
    },

    messageCustomerWhatsApp(phone, name) {
      const cleanPhone = String(phone).replace(/\D/g, "");
      const target = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
      const msg = `Hello ${name}! Thank you for visiting *Crust & Chilly*! We truly appreciate your love for our food. Visit us again soon for fresh burgers, tikka pav & mojitos!`;
      window.open(`https://wa.me/${target}?text=${encodeURIComponent(msg)}`, "_blank");
    },

    shareWhatsAppSummary(period = "today") {
      const snap = this.computeSnapshot(period);
      const topList = snap.topItems.slice(0, 3).map((i, idx) => `${idx + 1}. ${i.name} (${i.qty}x - ₹${Math.round(i.revenue)})`).join("\n");
      const msg = [
        `*CRUST & CHILLY — BUSINESS REPORT (${snap.label.toUpperCase()})*`,
        `Date: ${snap.todayStr}`,
        `--------------------------------`,
        `*Gross Sales:* ₹${snap.grossSales.toLocaleString()} (${snap.billsCount} Bills)`,
        `*Avg Ticket:* ₹${snap.avgTicket}`,
        `*Food Cost (COGS):* ₹${snap.totalCogs.toLocaleString()}`,
        `*Dish Profit:* ₹${snap.dishProfit.toLocaleString()}`,
        `*Total Expenses (incl. Fixed):* ₹${snap.totalExpenses.toLocaleString()}`,
        `*Net Profit:* ₹${snap.netProfit.toLocaleString()} (${snap.netMarginPct}%)`,
        `--------------------------------`,
        `*Payments:* UPI ₹${Math.round(snap.payments.UPI)} | Cash ₹${Math.round(snap.payments.Cash)}${snap.payments.Card > 0 ? ` | Card ₹${Math.round(snap.payments.Card)}` : ""}`,
        (snap.aggregatorOrdersCount > 0 || snap.settledPayout > 0)
          ? `*Swiggy/Zomato:* ${snap.aggregatorOrdersCount} ord (Cost ₹${Math.round(snap.aggregatorCogs || 0)}) | Payout ₹${Math.round(snap.settledPayout || 0)}`
          : "",
        topList ? `--------------------------------\n*Top Sellers:*\n${topList}` : ""
      ].filter(Boolean).join("\n");

      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
      if (window.showToast) window.showToast("Opening WhatsApp Business Summary...", "success");
    },

    exportOrdersCsv(period = "today") {
      const snap = this.computeSnapshot(period);
      if (snap.rawOrders.length === 0) {
        if (window.showToast) window.showToast("No orders found in this period to export.", "info");
        return;
      }
      const headers = ["Bill No", "Date", "Customer", "Phone", "Type", "Payment", "Items", "Discount", "Total"];
      const rows = snap.rawOrders.map(o => [
        `"${o.orderNumber || o.id}"`,
        `"${this.getLocalDateStr(o.createdAt || o.date)}"`,
        `"${(o.customerName || "Walk-in").replace(/"/g, '""')}"`,
        `"${o.customerPhone || ""}"`,
        `"${o.type || "Dine-in"}"`,
        `"${o.paymentMethod || "Cash"}"`,
        `"${(o.items || []).map(i => `${i.name} x${i.quantity}`).join("; ").replace(/"/g, '""')}"`,
        Number(o.discount) || 0,
        Number(o.total) || 0
      ].join(","));

      const csv = [headers.join(","), ...rows].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `crust-chilly-bills-${period}-${this.getLocalDateStr()}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
      if (window.showToast) window.showToast(`Exported ${snap.rawOrders.length} bills to CSV!`, "success");
    },

    exportFullBackup() {
      if (!window.db) return;
      const keys = ["users", "categories", "ingredients", "products", "settings", "permissions", "orders", "expenses", "purchases", "aggregatorSettlements", "orderCounter"];
      const payload = {
        app: "Crust & Chilly POS",
        exportedAt: new Date().toISOString(),
        data: {}
      };
      keys.forEach(k => { payload.data[k] = window.db.get(k); });

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `crust-chilly-backup-${this.getLocalDateStr()}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      if (window.showToast) window.showToast("Full Business Backup downloaded successfully!", "success");
    },

    importFullBackup(input) {
      const file = input && input.files && input.files[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) {
        if (window.showToast) window.showToast("Backup file is too large (max 10 MB).", "error");
        return;
      }
      const allowedKeys = new Set(["categories", "ingredients", "products", "settings", "orders", "expenses", "purchases", "aggregatorSettlements", "orderCounter"]);
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const parsed = JSON.parse(e.target.result);
          if (!parsed || typeof parsed !== "object" || !parsed.data || typeof parsed.data !== "object" || !Array.isArray(parsed.data.products)) {
            throw new Error("Invalid backup format");
          }
          Object.keys(parsed.data).forEach(k => {
            if (!allowedKeys.has(k)) return;
            if (parsed.data[k] !== null && parsed.data[k] !== undefined) {
              window.db.set(k, parsed.data[k]);
            }
          });
          if (window.showToast) window.showToast("Backup restored! Refreshing view...", "success");
          if (window.customModal) window.customModal.hide();
          if (window.app && window.app.route) window.app.route();
        } catch (err) {
          if (window.showToast) window.showToast("Invalid backup file. Please select a valid .json export.", "error");
        }
      };
      reader.readAsText(file);
    }
  };

  // Initialize simulator readout cleanly whenever the Expenses tab renders
  const origUpdateHub = businessIntel.updateHubView;
  businessIntel.updateHubView = function (preserveFocus = true) {
    origUpdateHub.call(this, preserveFocus);
    if (this.activeModalTab === "expenses") {
      const snap = this.computeSnapshot(this.activeModalPeriod || "today");
      const defaultSim = this.state.simTargetRevenue !== null
        ? this.state.simTargetRevenue
        : Math.max(snap.dailyGoal, snap.breakevenTarget || 5000);
      this.updateSimulatorReadout(snap, defaultSim);
    }
  };

  // Real-time reactive listener: auto-refresh Business 360 hub in place when data updates
  window.addEventListener("db-update", () => {
    const modalEl = document.getElementById("modal-container");
    if (businessIntel.isModalOpen && modalEl && modalEl.classList.contains("active")) {
      businessIntel.updateHubView(true);
    }
  });

  window.businessIntel = businessIntel;
})();
