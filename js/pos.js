// Crust & Chilly POS - Advanced High-Performance Cashier Billing Terminal
// Features: Shift Live KPIs, Fast Movers Bestseller Bar, Cards & Speed-Tiles View Switcher,
// Custom Open Item (F2), Add-on Upgrades, Live On-Screen UPI QR, Cash Tender Assistant,
// Fullscreen Kiosk Mode (F11), Hotkeys Cheatsheet, Sequential Thermal Printing, WhatsApp Sharing.

function getProductImage(name, categoryId) {
  const n = (name || "").toLowerCase();

  // 1. BURGERS (cat1)
  if (categoryId === "cat1" || n.includes("burger")) {
    if (n.includes("schezwan") || n.includes("spicy")) {
      return "https://images.unsplash.com/photo-1525059696034-4967a8e1dca2?w=200&auto=format&fit=crop&q=80";
    }
    if (n.includes("pizzeria")) {
      return "https://images.unsplash.com/photo-1585238342024-78d387f4a707?w=200&auto=format&fit=crop&q=80";
    }
    if (n.includes("afghani") || n.includes("indian style")) {
      return "https://images.unsplash.com/photo-1550547660-d9450f859349?w=200&auto=format&fit=crop&q=80";
    }
    if (n.includes("cheese blast") || n.includes("special")) {
      return "https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=200&auto=format&fit=crop&q=80";
    }
    return "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=200&auto=format&fit=crop&q=80";
  }

  // 2. TIKKA PAV (cat2)
  if (categoryId === "cat2" || n.includes("tikka") || n.includes("pav")) {
    return "https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=200&auto=format&fit=crop&q=80";
  }

  // 3. SANDWICHES (cat3)
  if (categoryId === "cat3" || n.includes("sandwich")) {
    if (n.includes("paneer")) {
      return "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=200&auto=format&fit=crop&q=80";
    }
    if (n.includes("cheese") || n.includes("chutney")) {
      return "https://images.unsplash.com/photo-1540713786274-575b51d42137?w=200&auto=format&fit=crop&q=80";
    }
    return "https://images.unsplash.com/photo-1509722747041-616f39b57569?w=200&auto=format&fit=crop&q=80";
  }

  // 4. FRANKIE (cat4)
  if (categoryId === "cat4" || n.includes("frankie") || n.includes("wrap")) {
    return "https://images.unsplash.com/photo-1626700051175-6518c4793f4f?w=200&auto=format&fit=crop&q=80";
  }

  // 5. FRENCH FRIES (cat5)
  if (categoryId === "cat5" || n.includes("fries")) {
    return "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=200&auto=format&fit=crop&q=80";
  }

  // 6. MAGGI (cat6)
  if (categoryId === "cat6" || n.includes("maggi") || n.includes("noodle")) {
    return "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=200&auto=format&fit=crop&q=80";
  }

  // 7. SLICE (cat7)
  if (categoryId === "cat7" || n.includes("slice")) {
    if (n.includes("jam") || n.includes("chocolate")) {
      return "https://images.unsplash.com/photo-1482049016688-2d3e1b311543?w=200&auto=format&fit=crop&q=80";
    }
    return "https://images.unsplash.com/photo-1540713786274-575b51d42137?w=200&auto=format&fit=crop&q=80";
  }

  // 8. MOJITO (cat8)
  if (categoryId === "cat8" || n.includes("mojito")) {
    return "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=200&auto=format&fit=crop&q=80";
  }

  // 9. COMBO (cat9)
  if (categoryId === "cat9" || n.includes("combo")) {
    return "https://images.unsplash.com/photo-1601050690597-df056fb4ce78?w=200&auto=format&fit=crop&q=80";
  }

  // 10. COLD DRINKS & WATER (cat10)
  if (categoryId === "cat10" || n.includes("cold drink") || n.includes("water bottle")) {
    if (n.includes("water")) {
      return "https://images.unsplash.com/photo-1548839140-29a749e1cf4d?w=200&auto=format&fit=crop&q=80";
    }
    return "https://images.unsplash.com/photo-1581006852262-e4307cf6283a?w=200&auto=format&fit=crop&q=80";
  }

  return "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&auto=format&fit=crop&q=80";
}

window.views = window.views || {};
window.views.pos = {
  cart: [],
  selectedCategory: "all",
  searchQuery: "",
  selectedPayment: "UPI",
  orderType: "Dine-in",
  roundOffEnabled: localStorage.getItem("cc_pos_roundoff") === "true",
  activeFilter: "all", // 'all' | 'veg'
  activeSort: "default", // 'default' | 'fast' | 'price-asc' | 'price-desc' | 'name-asc'
  gridDensity: localStorage.getItem("cc_pos_density") || "compact", // 'compact' | 'dense'
  splitDetails: { cash: 0, upi: 0, card: 0 },
  discountMode: "percent", // 'percent' | 'flat'
  discountFlatVal: 0,
  selectedDiscountReason: "Regular VIP",

  getTodayStats() {
    const orders = window.db ? (window.db.get("orders") || []) : [];
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    const todayStr = new Date(now.getTime() - offset).toISOString().substring(0, 10);
    const todayOrders = orders.filter(o => {
      if (!o.createdAt || o.status === "Cancelled") return false;
      const d = new Date(o.createdAt);
      if (isNaN(d.getTime())) return false;
      const oOffset = d.getTimezoneOffset() * 60000;
      const oStr = new Date(d.getTime() - oOffset).toISOString().substring(0, 10);
      return oStr === todayStr;
    });
    const isAgg = (o) => window.db && typeof window.db.isAggregatorOrder === "function"
      ? window.db.isAggregatorOrder(o)
      : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
    const directOrders = todayOrders.filter(o => !isAgg(o));
    const todayRevenue = directOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const nextToken = todayOrders.length + 1;
    return {
      count: directOrders.length,
      revenue: todayRevenue,
      aggregatorCount: todayOrders.length - directOrders.length,
      nextToken: nextToken
    };
  },

  refreshHeaderShiftStats() {
    const stats = this.getTodayStats();
    const countEl = document.getElementById("pos-today-orders-count");
    const salesEl = document.getElementById("pos-today-sales");
    const tokenEl = document.getElementById("pos-next-token-label");
    if (countEl) countEl.textContent = `${stats.count} Bills`;
    if (salesEl) salesEl.textContent = `₹${Math.round(stats.revenue).toLocaleString("en-IN")}`;
    if (tokenEl) tokenEl.textContent = `Tk #${String(stats.nextToken).padStart(2, "0")}`;
  },

  getHeldOrders() {
    try {
      const data = localStorage.getItem("cc_pos_held_orders");
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  },

  saveHeldOrders(list) {
    try {
      localStorage.setItem("cc_pos_held_orders", JSON.stringify(list));
    } catch (e) { }
  },

  getOccupiedTables() {
    const orders = window.db ? (window.db.get("orders") || []) : [];
    const map = new Map();
    orders.forEach(o => {
      const isAgg = (window.db && typeof window.db.isAggregatorOrder === "function")
        ? window.db.isAggregatorOrder(o)
        : ["swiggy", "zomato"].includes(String((o && o.paymentMethod) || "").toLowerCase());
      if (!isAgg && o.type === "Dine-in" && o.status !== "Completed" && o.status !== "Cancelled" && o.tableNumber) {
        const cleanTable = o.tableNumber.trim().toUpperCase().replace("-", "");
        if (!map.has(cleanTable)) {
          map.set(cleanTable, o);
        }
      }
    });
    return map;
  },

  renderTableChips() {
    const container = document.getElementById("pos-table-chips-list");
    if (!container) return;
    const occupiedMap = this.getOccupiedTables();
    const tables = ["T1", "T2"];
    const currentTableVal = (document.getElementById("pos-table-input") ? document.getElementById("pos-table-input").value : "").toUpperCase().replace("-", "");

    container.innerHTML = tables.map(t => {
      const isOccupied = occupiedMap.has(t);
      const isActive = currentTableVal === t;
      const order = occupiedMap.get(t);
      const title = isOccupied ? `Table ${t} (Occupied by Order #${order.orderNumber} - ₹${order.total})` : `Table ${t} (Vacant)`;
      return `
        <span class="pos-table-chip ${isActive ? 'active' : ''} ${isOccupied ? 'occupied' : ''}" 
              data-table="${t}" 
              onclick="views.pos.setQuickTable('${t}')" 
              title="${title}">
          ${t}
        </span>
      `;
    }).join("");
  },

  lookupCustomerCRM(phone) {
    const crmBanner = document.getElementById("pos-cust-crm-banner");
    if (!crmBanner) return;
    const clean = (phone || "").replace(/\D/g, "");
    if (clean.length !== 10) {
      crmBanner.style.display = "none";
      return;
    }

    const orders = window.db ? (window.db.get("orders") || []) : [];
    const custOrders = orders.filter(o => (o.customerPhone || "").replace(/\D/g, "") === clean && o.status !== "Cancelled");

    if (custOrders.length > 0) {
      const latest = custOrders[0];
      const visitCount = custOrders.length;
      const custName = latest.customerName && latest.customerName.toLowerCase() !== "walk-in customer" ? latest.customerName : "Regular Guest";

      crmBanner.innerHTML = `
        <div class="pos-cust-crm-text">
          <i class="fa-solid fa-crown" style="color: #eab308; font-size: 11px;"></i>
          <span><strong>${custName}</strong> (${visitCount} visits • Last bill ₹${Number(latest.total).toFixed(0)})</span>
        </div>
        <button type="button" class="btn-crm-reorder" onclick="views.pos.reorderLastBill('${clean}')" title="Load items from their last order">
          <i class="fa-solid fa-rotate-right"></i> Re-Order Last
        </button>
      `;
      crmBanner.style.display = "flex";
    } else {
      crmBanner.innerHTML = `
        <div class="pos-cust-crm-text" style="color: #0284c7;">
          <i class="fa-solid fa-sparkles" style="color: #0284c7; font-size: 11px;"></i>
          <span>✨ New Guest! First time at Crust & Chilly</span>
        </div>
      `;
      crmBanner.style.display = "flex";
    }
  },

  reorderLastBill(phone) {
    const orders = window.db ? (window.db.get("orders") || []) : [];
    const clean = (phone || "").replace(/\D/g, "");
    const custOrder = orders.find(o => (o.customerPhone || "").replace(/\D/g, "") === clean && o.status !== "Cancelled");
    if (!custOrder || !custOrder.items || custOrder.items.length === 0) {
      window.showToast("No previous items found for this customer.", "info");
      return;
    }

    let addedCount = 0;
    custOrder.items.forEach(it => {
      const existing = this.cart.find(ci => ci.productId === it.productId);
      if (existing) {
        existing.quantity += it.quantity;
      } else {
        this.cart.push({
          productId: it.productId,
          name: it.name,
          price: it.price,
          costPrice: it.costPrice || 0,
          quantity: it.quantity,
          category: it.category || "cat1",
          note: it.note || "",
          addons: it.addons || [],
          comboChoices: it.comboChoices || null
        });
      }
      addedCount += it.quantity;
    });

    window.showToast(`Loaded ${addedCount} items from previous order!`, "success");
    this.renderCart();
  },

  updateSplitCalculations() {
    const totalEl = document.getElementById("bill-total");
    const grandTotal = parseFloat(totalEl ? totalEl.textContent.replace(/[^0-9.]/g, "") : 0) || 0;

    const cashIn = document.getElementById("split-cash-input");
    const upiIn = document.getElementById("split-upi-input");
    const cardIn = document.getElementById("split-card-input");

    const cashVal = parseFloat(cashIn ? cashIn.value : 0) || 0;
    const upiVal = parseFloat(upiIn ? upiIn.value : 0) || 0;
    const cardVal = parseFloat(cardIn ? cardIn.value : 0) || 0;

    const enteredSum = cashVal + upiVal + cardVal;
    const remaining = Math.round((grandTotal - enteredSum) * 100) / 100;

    this.splitDetails = { cash: cashVal, upi: upiVal, card: cardVal };

    const totalDisplay = document.getElementById("split-bill-total");
    const enteredDisplay = document.getElementById("split-entered-total");
    const remLabel = document.getElementById("split-remaining-val");
    const pill = document.getElementById("split-balance-pill");

    if (totalDisplay) totalDisplay.textContent = `₹${grandTotal.toFixed(2)}`;
    if (enteredDisplay) enteredDisplay.textContent = `₹${enteredSum.toFixed(2)}`;

    if (pill && remLabel) {
      if (Math.abs(remaining) < 0.01) {
        pill.className = "split-balance-pill balanced";
        pill.innerHTML = `✓ Balanced`;
        remLabel.textContent = `₹0.00`;
        remLabel.style.color = "#059669";
      } else if (remaining > 0) {
        pill.className = "split-balance-pill unbalanced";
        pill.innerHTML = `Remaining: ₹${remaining.toFixed(2)}`;
        remLabel.textContent = `₹${remaining.toFixed(2)}`;
        remLabel.style.color = "#dc2626";
      } else {
        pill.className = "split-balance-pill unbalanced";
        pill.innerHTML = `Over: ₹${Math.abs(remaining).toFixed(2)}`;
        remLabel.textContent = `-₹${Math.abs(remaining).toFixed(2)}`;
        remLabel.style.color = "#f59e0b";
      }
    }
  },

  autoBalanceSplit(targetMode) {
    const totalEl = document.getElementById("bill-total");
    const grandTotal = parseFloat(totalEl ? totalEl.textContent.replace(/[^0-9.]/g, "") : 0) || 0;

    const cashIn = document.getElementById("split-cash-input");
    const upiIn = document.getElementById("split-upi-input");
    const cardIn = document.getElementById("split-card-input");

    let cashVal = parseFloat(cashIn ? cashIn.value : 0) || 0;
    let upiVal = parseFloat(upiIn ? upiIn.value : 0) || 0;
    let cardVal = parseFloat(cardIn ? cardIn.value : 0) || 0;

    if (targetMode === "cash") {
      cashVal = Math.max(0, grandTotal - (upiVal + cardVal));
      if (cashIn) cashIn.value = cashVal > 0 ? Math.round(cashVal) : "";
    } else if (targetMode === "upi") {
      upiVal = Math.max(0, grandTotal - (cashVal + cardVal));
      if (upiIn) upiIn.value = upiVal > 0 ? Math.round(upiVal) : "";
    } else if (targetMode === "card") {
      cardVal = Math.max(0, grandTotal - (cashVal + upiVal));
      if (cardIn) cardIn.value = cardVal > 0 ? Math.round(cardVal) : "";
    }

    this.updateSplitCalculations();
  },

  init(container) {
    // Reset view variables
    this.cart = [];
    this.selectedCategory = "all";
    this.searchQuery = "";
    this.selectedPayment = "UPI";
    this.orderType = "Dine-in";
    this.currentUser = window.db.getCurrentUser() || { name: "Cashier" };

    const stats = this.getTodayStats();
    const tokenDisplay = String(stats.nextToken).padStart(2, '0');
    const heldList = this.getHeldOrders();

    container.innerHTML = `
      <div class="pos-layout view-animate">
        
        <!-- Top Custom Terminal Header -->
        <div class="pos-custom-header">
          
          <!-- Search Bar -->
          <div class="pos-header-search-area">
            <div class="pos-search-wrapper">
              <i class="fa-solid fa-magnifying-glass" style="position: absolute; left: 14px; color: var(--text-muted); pointer-events: none; z-index: 5;"></i>
              <input type="text" id="pos-search" class="pos-search-input" value="${this.searchQuery}" placeholder="Search menu (e.g. Burger, Frankie, Mojito)..." autocomplete="off">
              <button type="button" id="btn-clear-search" style="position: absolute; right: 80px; background: none; border: none; color: var(--text-muted); cursor: pointer; padding: 4px; display: ${this.searchQuery ? 'flex' : 'none'}; align-items: center; justify-content: center; outline: none; z-index: 5;" title="Clear search">
                <i class="fa-solid fa-circle-xmark" style="font-size: 14px;"></i>
              </button>
              <span class="pos-search-shortcut" style="position: absolute; right: 12px; font-size: 10px; font-weight: 700; background: #f1f5f9; border: 1px solid var(--border-color); color: #64748b; padding: 2px 6px; border-radius: 6px; pointer-events: none; z-index: 5;">Ctrl+K</span>
            </div>
          </div>

          <!-- Dine In / Takeaway / Delivery Segmented Control -->
          <div class="pos-header-type-area">
            <div style="display: inline-flex; background: #f1f5f9; border: 1px solid var(--border-color); border-radius: 16px; padding: 3px; gap: 3px;">
              <button class="pos-header-btn ${this.orderType === 'Dine-in' ? 'active' : ''}" id="type-dinein" style="border: none; border-radius: 12px; padding: 6px 14px; font-size: 11.5px;">
                <i class="fa-solid fa-utensils"></i> Dine In
              </button>
              <button class="pos-header-btn ${this.orderType === 'Takeaway' ? 'active' : ''}" id="type-takeaway" style="border: none; border-radius: 12px; padding: 6px 14px; font-size: 11.5px;">
                <i class="fa-solid fa-bag-shopping"></i> Takeaway
              </button>
              <button class="pos-header-btn ${this.orderType === 'Delivery' ? 'active' : ''}" id="type-delivery" style="border: none; border-radius: 12px; padding: 6px 14px; font-size: 11.5px;">
                <i class="fa-solid fa-motorcycle"></i> Delivery
              </button>
            </div>

            <!-- Table Input & Quick Selector Chips -->
            <div id="header-table-box" style="display: ${this.orderType === 'Dine-in' ? 'flex' : 'none'}; align-items: center; gap: 6px; background: #ffffff; border: 1px solid var(--border-color); border-radius: 14px; padding: 4px 10px; height: 38px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
              <span style="font-size: 11.5px; font-weight: 700; color: var(--text-dark); display: flex; align-items: center; gap: 4px;"><i class="fa-solid fa-chair" style="color: #ff8a5c;"></i> Table:</span>
              <input type="text" id="pos-table-input" placeholder="T-1" value="${this.orderType === 'Dine-in' ? 'T-1' : ''}" style="border: 1px solid #fed7aa; border-radius: 8px; outline: none; font-size: 12px; font-weight: 800; width: 46px; height: 26px; padding: 0 6px; text-align: center; color: #ea580c; background: #fff7ed;">
              <div class="pos-table-chips" id="pos-table-chips-list">
                <!-- Populated dynamically by renderTableChips() -->
              </div>
            </div>
          </div>

          <!-- Right side: Shift Stats, Sound, View Mode, Fullscreen -->
          <div class="pos-header-actions-area">
            <!-- Shift Live Stats Pill (Orders & Revenue) -->
            <div class="pos-shift-stats" style="display: inline-flex; align-items: center; gap: 8px; background: #f8fafc; border: 1px solid var(--border-color); padding: 5px 12px; border-radius: 14px; font-size: 11px; font-weight: 700;">
              <span style="color: #ff8a5c; display: flex; align-items: center; gap: 4px;" title="Orders completed today">
                <i class="fa-solid fa-clipboard-check"></i> <span id="pos-today-orders-count">${stats.count} Bills</span>
              </span>
              <span style="color: #cbd5e1;">|</span>
              <span style="color: #059669; display: flex; align-items: center; gap: 4px;" title="Total register sales today">
                <i class="fa-solid fa-indian-rupee-sign"></i> <span id="pos-today-sales">₹${Math.round(stats.revenue).toLocaleString("en-IN")}</span>
              </span>
              <span style="color: #cbd5e1;">|</span>
              <span style="color: #d97706; display: flex; align-items: center; gap: 4px;" title="Next Order Token">
                <i class="fa-solid fa-ticket"></i> <span id="pos-next-token-label">Tk #${tokenDisplay}</span>
              </span>
            </div>

            <!-- Custom Open Item Shortcut -->
            <button class="btn btn-secondary" onclick="views.pos.openCustomItemModal()" title="Add Custom Open Item / Charge (F2)" style="height: 36px; padding: 0 10px; font-size: 11.5px; border-radius: 12px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px;">
              <i class="fa-solid fa-plus-circle" style="color: #059669;"></i> Custom Item
            </button>

            <!-- Fullscreen Toggle Button -->
            <button id="pos-fullscreen-btn" class="btn btn-secondary" onclick="views.pos.toggleFullscreen()" title="Toggle Fullscreen POS Mode (F11)" style="height: 36px; padding: 0 9px; font-size: 12px; border-radius: 12px;">
              <i class="fa-solid fa-expand"></i>
            </button>

            <!-- Audio completely silenced -->

            <!-- Hotkeys Guide Button -->
            <button class="btn btn-secondary" onclick="views.pos.showHotkeysModal()" title="Keyboard Shortcuts Guide (?)" style="height: 36px; padding: 0 9px; font-size: 12px; border-radius: 12px; font-weight: 800; color: #64748b;">
              <i class="fa-solid fa-circle-question"></i>
            </button>
          </div>
        </div>

        <!-- Main Workspace split pane -->
        <div class="pos-main-content">
          
          <!-- Products Panel (Left) -->
          <div class="pos-products-panel">
            
            <!-- Categories Tabs -->
            <div class="pos-categories-tabs" id="pos-category-list" style="width: 100%; min-width: 0; margin-bottom: 2px;">
              <!-- Categories injected dynamically -->
            </div>

            <!-- Products Grid Scroll Container -->
            <div class="pos-products-grid-scroll">
              <div class="pos-products-grid" id="pos-grid">
                <!-- Products injected dynamically -->
              </div>
            </div>
          </div>

          <!-- Right Checkout Billing Drawer -->
          <div class="pos-cart-panel">
            
            <!-- Cart Header -->
            <div class="cart-header">
              <div class="cart-title">
                <i class="fa-solid fa-cart-shopping" style="color: #ff8a5c; font-size: 14px;"></i> Current Order 
                <span class="cart-item-count-badge" id="cart-qty-badge">0 Items</span>
              </div>
              <div style="display: flex; align-items: center; gap: 6px;">
                <!-- Held Orders Badge button (if any) -->
                <div id="btn-held-badge-container" style="display: ${heldList.length > 0 ? 'inline-flex' : 'none'};">
                  <button type="button" class="btn-held-badge" onclick="views.pos.showHeldOrdersModal()" title="View Parked Orders (F4)">
                    <i class="fa-solid fa-clock-rotate-left"></i> Held (${heldList.length})
                  </button>
                </div>
                <!-- Hold Order trigger -->
                <button type="button" class="btn-hold-cart" onclick="views.pos.holdCurrentCart()" title="Hold / Park Current Cart (F3)">
                  <i class="fa-solid fa-pause"></i> Hold
                </button>
                <!-- Clear Cart trigger -->
                <button class="btn-clear-cart" id="btn-clear-cart-trigger" title="Clear Cart (Alt+C / F1)">
                  <i class="fa-solid fa-trash-can"></i> Clear
                </button>
              </div>
            </div>

            <!-- Customer Details Block with 1-Tap Walk-in Button -->
            <div class="pos-customer-card">
              <!-- Row 1: Name + Walk-in quick button -->
              <div class="pos-cust-row">
                <i class="fa-regular fa-user cust-icon"></i>
                <input type="text" id="cust-name" class="customer-input" placeholder="Customer Name" list="customer-names-list" value="Walk-in Customer" autocomplete="off" style="border: none; outline: none; background: transparent; font-weight: 700; font-size: 12px; color: var(--text-dark); flex-grow: 1; padding: 0;">
                <datalist id="customer-names-list"></datalist>
                <button type="button" class="cust-add-btn" onclick="views.pos.setQuickCustomerWalkin()" title="1-Tap Set Walk-in Customer" style="cursor: pointer; border: none; background: #eff6ff; color: #2563eb; font-weight: 800; font-size: 10px; padding: 2px 7px; border-radius: 8px;">
                  <i class="fa-solid fa-rotate-left"></i> Walk-in
                </button>
              </div>
              <!-- Row 2: Phone -->
              <div class="pos-cust-row" style="margin-top: 4px;">
                <i class="fa-solid fa-phone cust-icon"></i>
                <span class="cust-prefix">+91</span>
                <input type="tel" id="cust-phone" class="customer-input" placeholder="Phone (10 digits)" list="customer-phones-list" autocomplete="off" style="border: none; outline: none; background: transparent; font-size: 12px; color: var(--text-dark); flex-grow: 1; padding: 0;">
                <datalist id="customer-phones-list"></datalist>
              </div>
              <!-- Row 3: Customer CRM Intelligence & 1-Tap Re-Order -->
              <div id="pos-cust-crm-banner" class="pos-cust-crm-banner" style="display: none;"></div>
            </div>

            <!-- Cart items list scrollable -->
            <div class="cart-items-scroll" id="cart-items-list" style="flex-grow: 1; overflow-y: auto; margin: 4px 0; padding-right: 4px; min-height: 90px;">
              <div class="cart-empty-box">
                <div class="cart-empty-icon-circle">
                  <i class="fa-solid fa-basket-shopping"></i>
                </div>
                <div style="font-size: 13px; font-weight: 700; color: var(--text-dark); margin-bottom: 2px;">Cart is empty</div>
                <div style="font-size: 11px; color: var(--text-muted); max-width: 180px;">Tap on items on the left to add to order</div>
              </div>
            </div>

            <!-- Cart billing summary & checkout panel -->
            <div class="cart-billing-details" style="flex-shrink: 0; background: transparent; padding: 0; border: none;">

              <!-- Invoice billing summary calculations -->
              <div class="pos-billing-card">
                <div class="billing-line">
                  <span>Subtotal</span>
                  <span id="bill-subtotal" class="bill-val">₹0.00</span>
                </div>
                <div class="billing-line" style="flex-direction: column; align-items: stretch; gap: 4px;">
                  <div style="display: flex; justify-content: space-between; align-items: center;">
                    <span class="discount-text-line">Discount</span>
                    <span id="bill-discount-amount" class="bill-val-green">-₹0.00</span>
                  </div>
                  <!-- 1-Tap Quick Discount Chips -->
                  <div class="cart-discount-pills">
                    <button type="button" class="cart-discount-chip active" data-discount="0" onclick="views.pos.setQuickDiscount(0)">0%</button>
                    <button type="button" class="cart-discount-chip" data-discount="5" onclick="views.pos.setQuickDiscount(5)">5%</button>
                    <button type="button" class="cart-discount-chip" data-discount="10" onclick="views.pos.setQuickDiscount(10)">10%</button>
                    <button type="button" class="cart-discount-chip" data-discount="15" onclick="views.pos.setQuickDiscount(15)">15%</button>
                    <button type="button" class="cart-discount-chip" data-discount="20" onclick="views.pos.setQuickDiscount(20)">20%</button>
                    <button type="button" class="cart-discount-chip" data-discount="50flat" onclick="views.pos.setQuickDiscount('50flat')">₹50 Flat</button>
                  </div>
                  <input type="number" id="bill-discount-input" value="0" min="0" max="100" style="display: none;">
                  <div id="bill-discount-reason-wrap" style="display: none; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 2px;">
                    <span style="font-size: 10px; font-weight: 800; color: #64748b;">Reason:</span>
                    ${["Regular VIP", "Friend / Family", "Promo / Offer", "Complaint Fix", "Staff"].map(r => `
                      <button type="button" class="disc-reason-chip" data-reason="${r}" onclick="views.pos.setDiscountReason('${r}')" style="padding: 2px 7px; border-radius: 6px; border: 1px solid ${r === 'Regular VIP' ? '#2563eb' : '#cbd5e1'}; background: ${r === 'Regular VIP' ? '#eff6ff' : '#f8fafc'}; color: ${r === 'Regular VIP' ? '#1d4ed8' : '#475569'}; font-size: 10px; font-weight: 700; cursor: pointer;">${r}</button>
                    `).join("")}
                  </div>
                  <div id="bill-margin-guard-banner" style="display: none; font-size: 10.5px; font-weight: 800; padding: 5px 8px; border-radius: 7px; margin-top: 2px; line-height: 1.35;"></div>
                </div>
                <div class="billing-line">
                  <span class="tax-text-line">
                    GST (5%)
                    <input type="checkbox" id="tax-enable-checkbox" checked>
                  </span>
                  <span id="bill-tax" class="bill-val">₹0.00</span>
                </div>

                <!-- Optional Round-Off Line -->
                <div class="billing-line" id="bill-roundoff-row" style="display: ${this.roundOffEnabled ? 'flex' : 'none'};">
                  <span style="color: var(--text-muted); font-size: 11.5px;">Round Off</span>
                  <span id="bill-roundoff-val" class="bill-val" style="font-size: 11.5px;">₹0.00</span>
                </div>

                <div class="billing-line total" style="display: flex; justify-content: space-between; align-items: center;">
                  <div>
                    <span style="font-size: 13px; font-weight: 900; letter-spacing: 0.5px;">TOTAL AMOUNT</span>
                    <span style="font-size: 10px; font-weight: 700; color: #2563eb; display: block;">Token #${tokenDisplay}</span>
                  </div>
                  <div style="text-align: right;">
                    <span id="bill-total" class="bill-grand-total">₹0.00</span>
                    <div id="bill-savings-badge" style="display: none; font-size: 10.5px; font-weight: 800; color: #059669; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 2px 7px; border-radius: 6px; margin-top: 3px;">🎉 Saved ₹0.00</div>
                  </div>
                </div>
              </div>

              <!-- Payment Type Selection Button Options -->
              <div class="pos-payment-grid">
                <button class="payment-btn ${this.selectedPayment === 'UPI' ? 'active' : ''}" id="pay-upi"><i class="fa-solid fa-qrcode"></i>UPI</button>
                <button class="payment-btn ${this.selectedPayment === 'Cash' ? 'active' : ''}" id="pay-cash"><i class="fa-solid fa-money-bill-wave"></i>Cash</button>
                <button class="payment-btn payment-btn-swiggy ${this.selectedPayment === 'Swiggy' ? 'active' : ''}" id="pay-swiggy"><i class="fa-solid fa-motorcycle"></i>Swiggy</button>
                <button class="payment-btn payment-btn-zomato ${this.selectedPayment === 'Zomato' ? 'active' : ''}" id="pay-zomato"><i class="fa-solid fa-utensils"></i>Zomato</button>
              </div>

              <!-- Live On-Screen UPI QR Code preview box (Shown when UPI is active) -->
              <div id="pos-onscreen-upi-box" class="pos-screen-upi-box" onclick="views.pos.openLargeCustomerQr()" style="display: ${this.selectedPayment === 'UPI' ? 'flex' : 'none'}; cursor: pointer;" title="Click to view large QR Code for customer to scan">
                <div style="flex-grow: 1;">
                  <div style="font-size: 11.5px; font-weight: 800; color: #1e40af; display: flex; align-items: center; gap: 5px;">
                    <i class="fa-solid fa-qrcode"></i> Instant Customer Scan & Pay
                  </div>
                  <div style="font-size: 10.5px; color: #64748b; margin-top: 2px;">
                    Amount: <strong id="pos-upi-screen-amt" style="color: #2563eb;">₹0.00</strong> • <span style="color: #2563eb; font-weight: 700;">Tap to Enlarge 🔍</span>
                  </div>
                </div>
                <div class="pos-screen-upi-qr" id="pos-onscreen-qr-container">
                  <i class="fa-solid fa-qrcode" style="font-size: 24px; color: #94a3b8;"></i>
                </div>
              </div>

              <!-- Cash Tender Assistant (shown when Cash is active) -->
              <div id="cash-tender-drawer" class="cash-tender-box" style="display: ${this.selectedPayment === 'Cash' ? 'block' : 'none'};">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                  <span style="font-size: 10.5px; font-weight: 700; color: var(--text-muted);">Quick Cash Tender:</span>
                  <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                    <button type="button" class="cash-chip" data-tender="exact" onclick="views.pos.setCashTender('exact', this)">Exact</button>
                    <button type="button" class="cash-chip" data-tender="50" onclick="views.pos.setCashTender(50, this)">₹50</button>
                    <button type="button" class="cash-chip" data-tender="100" onclick="views.pos.setCashTender(100, this)">₹100</button>
                    <button type="button" class="cash-chip" data-tender="200" onclick="views.pos.setCashTender(200, this)">₹200</button>
                    <button type="button" class="cash-chip" data-tender="500" onclick="views.pos.setCashTender(500, this)">₹500</button>
                    <button type="button" class="cash-chip" data-tender="1000" onclick="views.pos.setCashTender(1000, this)">₹1000</button>
                  </div>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <div style="display: flex; align-items: center; gap: 4px;">
                    <span style="font-size: 12px; font-weight: 800; color: #2563eb;">₹</span>
                    <input type="number" id="cash-received-input" placeholder="Received" style="width: 80px; border: 1.5px solid var(--border-color); border-radius: 6px; padding: 3px 6px; font-size: 12px; font-weight: 800; outline: none; background: #fff;" oninput="views.pos.calcChangeReturn()">
                  </div>
                  <span id="cash-change-return" style="font-size: 12px; font-weight: 800; color: var(--text-muted);">Change: ₹0.00</span>
                </div>
              </div>

              <!-- Aggregator Mode Info Box (shown when Swiggy or Zomato is active) -->
              <div id="pos-aggregator-info-box" class="pos-aggregator-info-box ${(this.selectedPayment === 'Zomato') ? 'zomato-mode' : 'swiggy-mode'}" style="display: ${(this.selectedPayment === 'Swiggy' || this.selectedPayment === 'Zomato') ? 'block' : 'none'};">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 3px;">
                  <span id="pos-agg-platform-title" style="font-size: 11px; font-weight: 850; color: ${this.selectedPayment === 'Zomato' ? '#be123c' : '#c2410c'}; display: flex; align-items: center; gap: 5px;">
                    <i class="fa-solid ${this.selectedPayment === 'Zomato' ? 'fa-utensils' : 'fa-motorcycle'}"></i> ${this.selectedPayment === 'Zomato' ? 'Zomato' : 'Swiggy'} Order Mode
                  </span>
                  <span id="pos-agg-cogs-pill" style="font-size: 10.5px; font-weight: 800; padding: 2px 7px; border-radius: 999px; background: rgba(255,255,255,0.9); color: #0f172a; border: 1px solid rgba(0,0,0,0.08);">
                    Cost: ₹0
                  </span>
                </div>
                <div style="font-size: 10.5px; font-weight: 600; color: #475569; line-height: 1.35;">
                  Sends to <strong>KDS</strong> &amp; adds <strong>Food Cost (COGS)</strong> only. Excluded from POS Sales &amp; Bill Count until weekly payout.
                </div>
              </div>

              <!-- Submit checkout and Save Order -->
              <div class="pos-action-group">
                <button class="btn-checkout" id="btn-checkout-trigger">
                  <i class="fa-solid fa-print"></i> Place Order & Print Bill <span class="shortcut-tag">[Ctrl+B]</span>
                </button>
                <div class="pos-secondary-actions">
                  <button class="btn-pos-secondary btn-save-action" id="btn-save-order-trigger">
                    <i class="fa-solid fa-bookmark"></i> Save Order
                  </button>
                  <button class="btn-pos-secondary btn-kot-action" id="btn-print-kot-trigger" onclick="views.pos.printKitchenKOT()">
                    <i class="fa-solid fa-fire-burner"></i> Print KOT
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Footer Shortcuts Bar -->
        <div class="pos-footer-bar">
          <div style="display: flex; gap: 14px; align-items: center;">
            <span><span style="color: #2563eb; font-weight:800; margin-right:4px;">Ctrl+K</span> Search</span>
            <span><span style="color: #2563eb; font-weight:800; margin-right:4px;">F1</span> New Bill</span>
            <span><span style="color: #059669; font-weight:800; margin-right:4px;">F2</span> Custom Item</span>
            <span><span style="color: #d97706; font-weight:800; margin-right:4px;">F3</span> Hold Cart</span>
            <span><span style="color: #d97706; font-weight:800; margin-right:4px;">F4</span> Held Orders</span>
            <span><span style="color: #2563eb; font-weight:800; margin-right:4px;">F8 / Ctrl+B</span> Print Bill</span>
          </div>
          <div style="display: flex; align-items: center; gap: 12px;">
            <label style="display: flex; align-items: center; gap: 5px; cursor: pointer; font-size: 11px; font-weight: 700; color: var(--text-dark);" title="Automatically rounds grand total to the nearest whole rupee">
              <input type="checkbox" id="pos-roundoff-chk" ${this.roundOffEnabled ? 'checked' : ''} onchange="views.pos.toggleRoundOff(this.checked)">
              Round-off (₹)
            </label>
            <span style="color: #cbd5e1;">|</span>
            <span style="display: flex; align-items: center; gap: 6px;"><i class="fa-solid fa-circle" style="color: #10b981; font-size: 8px;"></i> POS Terminal Ready</span>
            <span id="pos-footer-clock" style="font-family: monospace; font-weight: 700;">Loading...</span>
          </div>
        </div>
      </div>
    `;

    this.renderTableChips();
    this.renderCategories();
    this.renderProducts();

    // Start Clock in Footer
    const startFooterClock = () => {
      const clock = document.getElementById("pos-footer-clock");
      if (!clock) return;
      const update = () => {
        if (!clock.isConnected) return;
        const d = new Date();
        const dateStr = d.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
        const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        clock.textContent = `${dateStr} ${timeStr}`;
        setTimeout(update, 1000);
      };
      update();
    };
    startFooterClock();

    // Restore GST toggle state memory
    const taxCheck = document.getElementById("tax-enable-checkbox");
    if (taxCheck) {
      taxCheck.checked = localStorage.getItem("cc_pos_tax_enabled") === "true";
    }

    this.setupListeners();
    this.populateCustomerAutocompletes();
  },

  toggleViewMode() {
    this.tileViewMode = this.tileViewMode === "cards" ? "tiles" : "cards";
    localStorage.setItem("cc_pos_view_mode", this.tileViewMode);

    const btn = document.getElementById("pos-view-mode-toggle");
    if (btn) {
      btn.innerHTML = `<i class="fa-solid ${this.tileViewMode === 'tiles' ? 'fa-image' : 'fa-table-cells-large'}" style="color: #2563eb;"></i> <span>${this.tileViewMode === 'tiles' ? 'Photo Cards' : 'Speed Tiles'}</span>`;
    }

    const grid = document.getElementById("pos-grid");
    if (grid) {
      grid.classList.toggle("speed-tiles-mode", this.tileViewMode === "tiles");
    }
    this.renderProducts();
  },

  toggleDietFilter(type) {
    if (this.activeFilter === type) {
      this.activeFilter = "all";
    } else {
      this.activeFilter = type;
    }

    const btnVeg = document.getElementById("btn-pos-filter-veg");
    if (btnVeg) btnVeg.className = `btn ${this.activeFilter === 'veg' ? 'btn-primary' : 'btn-secondary'}`;

    this.renderProducts();
  },

  toggleRoundOff(checked) {
    this.roundOffEnabled = checked;
    localStorage.setItem("cc_pos_roundoff", checked);
    const roundoffRow = document.getElementById("bill-roundoff-row");
    if (roundoffRow) roundoffRow.style.display = checked ? "flex" : "none";
    this.calculateBillTotals();
  },

  toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => { });
      window.showToast("POS Fullscreen Mode Enabled", "info");
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => { });
        window.showToast("Exited Fullscreen", "info");
      }
    }
  },

  renderCategories() {
    const cats = window.db.get("categories") || [];
    const container = document.getElementById("pos-category-list");
    if (!container) return;

    let html = `<div class="category-tab ${this.selectedCategory === 'all' ? 'active' : ''}" data-id="all"><i class="fa-solid fa-border-all"></i> All Items</div>`;

    cats.forEach(c => {
      let icon = "fa-pizza-slice";
      if (c.icon === "hamburger") icon = "fa-hamburger";
      if (c.icon === "bread-slice") icon = "fa-bread-slice";
      if (c.icon === "hotdog") icon = "fa-hotdog";
      if (c.icon === "wrap") icon = "fa-scroll";
      if (c.icon === "box-tissue") icon = "fa-box-tissue";
      if (c.icon === "bowl-food") icon = "fa-bowl-food";
      if (c.icon === "glass-water") icon = "fa-glass-water";
      if (c.icon === "bottle-water") icon = "fa-bottle-water";
      if (c.icon === "wine-bottle") icon = "fa-wine-bottle";
      if (c.icon === "plus") icon = "fa-plus";
      if (c.icon === "utensils") icon = "fa-utensils";
      if (c.icon === "bowl-rice") icon = "fa-bowl-rice";
      if (c.icon === "leaf") icon = "fa-leaf";
      if (c.icon === "seedling") icon = "fa-seedling";

      html += `
        <div class="category-tab ${this.selectedCategory === c.id ? 'active' : ''}" data-id="${c.id}">
          <i class="fa-solid ${icon}"></i> ${c.name}
        </div>
      `;
    });
    container.innerHTML = html;

    // Attach click listeners to tabs
    const tabs = container.querySelectorAll(".category-tab");
    tabs.forEach(tab => {
      tab.onclick = () => {
        tabs.forEach(t => t.classList.remove("active"));
        tab.classList.add("active");
        this.selectedCategory = tab.getAttribute("data-id");
        try {
          tab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        } catch (e) { }
        this.renderProducts();
      };
    });

    // Enable advanced horizontal scroll via momentum inertia drag & fluid wheel
    this.enableAdvancedHorizontalScroll(container);
  },

  enableAdvancedHorizontalScroll(el) {
    if (!el || el._advScrollAttached) return;
    el._advScrollAttached = true;

    // 1. Physics-based Fluid Wheel Scroll with velocity damping
    let wheelVelocity = 0;
    let wheelRaf = null;

    const stopWheel = () => {
      if (wheelRaf) {
        cancelAnimationFrame(wheelRaf);
        wheelRaf = null;
      }
      wheelVelocity = 0;
    };

    const runSmoothWheel = () => {
      if (Math.abs(wheelVelocity) < 0.2) {
        wheelVelocity = 0;
        cancelAnimationFrame(wheelRaf);
        wheelRaf = null;
        return;
      }
      el.scrollLeft += wheelVelocity;
      wheelVelocity *= 0.85; // Natural smooth friction
      wheelRaf = requestAnimationFrame(runSmoothWheel);
    };

    el.addEventListener("wheel", (e) => {
      const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
      if (delta !== 0) {
        e.preventDefault();
        stopMomentum();
        wheelVelocity += delta * 0.4;
        wheelVelocity = Math.max(-50, Math.min(50, wheelVelocity));
        if (!wheelRaf) {
          wheelRaf = requestAnimationFrame(runSmoothWheel);
        }
      }
    }, { passive: false });

    // 2. High-performance Inertia / Momentum Flick Drag (Native App Style)
    let isDown = false;
    let startX = 0;
    let scrollStart = 0;
    let lastX = 0;
    let lastTime = 0;
    let velocity = 0;
    let momentumRaf = null;
    let hasDragged = false;

    const stopMomentum = () => {
      if (momentumRaf) {
        cancelAnimationFrame(momentumRaf);
        momentumRaf = null;
      }
    };

    const runMomentumDecel = () => {
      if (Math.abs(velocity) < 0.25) {
        velocity = 0;
        momentumRaf = null;
        return;
      }
      el.scrollLeft += velocity;
      velocity *= 0.92; // 0.92 smooth momentum decay
      momentumRaf = requestAnimationFrame(runMomentumDecel);
    };

    el.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      isDown = true;
      hasDragged = false;
      stopMomentum();
      stopWheel();
      startX = e.pageX - el.offsetLeft;
      scrollStart = el.scrollLeft;
      lastX = e.pageX;
      lastTime = performance.now();
      velocity = 0;
    });

    window.addEventListener("mousemove", (e) => {
      if (!isDown) return;
      const x = e.pageX - el.offsetLeft;
      const moveDelta = x - startX;
      if (Math.abs(moveDelta) > 4) {
        hasDragged = true;
        el.classList.add("dragging");
      }
      el.scrollLeft = scrollStart - moveDelta;

      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      const dx = lastX - e.pageX;
      velocity = (dx / dt) * 16.67;
      velocity = Math.max(-45, Math.min(45, velocity));
      lastX = e.pageX;
      lastTime = now;
    });

    const finishDrag = () => {
      if (!isDown) return;
      isDown = false;
      el.classList.remove("dragging");
      if (hasDragged && Math.abs(velocity) > 0.8) {
        momentumRaf = requestAnimationFrame(runMomentumDecel);
      }
    };

    window.addEventListener("mouseup", finishDrag);

    // Suppress child clicks if user was dragging
    el.addEventListener("click", (e) => {
      if (hasDragged) {
        e.stopPropagation();
        e.preventDefault();
        hasDragged = false;
      }
    }, true);
  },

  setSort(sortType) {
    this.activeSort = sortType;
    document.querySelectorAll(".pos-sort-chip").forEach(btn => {
      if (btn.getAttribute("data-sort") === sortType) {
        btn.classList.add("active");
      } else {
        btn.classList.remove("active");
      }
    });
    this.renderProducts();
  },

  toggleGridDensity() {
    this.gridDensity = this.gridDensity === "dense" ? "compact" : "dense";
    try {
      localStorage.setItem("cc_pos_density", this.gridDensity);
    } catch (e) { }

    const grid = document.getElementById("pos-grid");
    if (grid) {
      if (this.gridDensity === "dense") {
        grid.classList.add("dense-mode");
      } else {
        grid.classList.remove("dense-mode");
      }
    }

    const btn = document.getElementById("btn-pos-density-toggle");
    if (btn) {
      btn.className = `pos-density-toggle-btn ${this.gridDensity === 'dense' ? 'active' : ''}`;
      btn.innerHTML = `<i class="fa-solid ${this.gridDensity === 'dense' ? 'fa-table-cells' : 'fa-grip'}"></i> <span>${this.gridDensity === 'dense' ? 'Dense Grid' : 'Comfortable'}</span>`;
    }
  },

  getCategoryMeta(catId, prodName) {
    const name = (prodName || "").toLowerCase();

    // 1. BURGERS (cat1)
    if (catId === "cat1" || (!catId && name.includes("burger"))) {
      return {
        id: "cat1",
        emoji: "🍔",
        icon: "fa-burger",
        shortName: "Burger",
        color: "#d97706",
        bgColor: "#fffbeb",
        borderColor: "#fde68a",
        accent: "#f59e0b"
      };
    }
    // 2. TIKKA PAV (cat2)
    if (catId === "cat2" || (!catId && (name.includes("tikka") || name.includes("pav")))) {
      return {
        id: "cat2",
        emoji: "🥖",
        icon: "fa-hotdog",
        shortName: "Tikka Pav",
        color: "#e11d48",
        bgColor: "#fff1f2",
        borderColor: "#fecdd3",
        accent: "#f43f5e"
      };
    }
    // 3. SANDWICH (cat3)
    if (catId === "cat3" || (!catId && name.includes("sandwich"))) {
      return {
        id: "cat3",
        emoji: "🥪",
        icon: "fa-layer-group",
        shortName: "Sandwich",
        color: "#0f766e",
        bgColor: "#f0fdfa",
        borderColor: "#99f6e4",
        accent: "#14b8a6"
      };
    }
    // 4. FRANKIE (cat4)
    if (catId === "cat4" || (!catId && (name.includes("frankie") || name.includes("wrap")))) {
      return {
        id: "cat4",
        emoji: "🌯",
        icon: "fa-scroll",
        shortName: "Frankie",
        color: "#7c3aed",
        bgColor: "#f5f3ff",
        borderColor: "#ddd6fe",
        accent: "#8b5cf6"
      };
    }
    // 5. FRENCH FRIES (cat5)
    if (catId === "cat5" || (!catId && name.includes("fries"))) {
      return {
        id: "cat5",
        emoji: "🍟",
        icon: "fa-box-tissue",
        shortName: "Fries",
        color: "#ca8a04",
        bgColor: "#fefce8",
        borderColor: "#fef08a",
        accent: "#eab308"
      };
    }
    // 6. MAGGI (cat6)
    if (catId === "cat6" || (!catId && (name.includes("maggi") || name.includes("noodle")))) {
      return {
        id: "cat6",
        emoji: "🍜",
        icon: "fa-bowl-food",
        shortName: "Maggi",
        color: "#ff7343",
        bgColor: "#fff8f5",
        borderColor: "#ffe0d2",
        accent: "#ff8a5c"
      };
    }
    // 7. SLICE (cat7)
    if (catId === "cat7" || (!catId && name.includes("slice"))) {
      return {
        id: "cat7",
        emoji: "🍞",
        icon: "fa-bread-slice",
        shortName: "Slice",
        color: "#059669",
        bgColor: "#f0fdf4",
        borderColor: "#bbf7d0",
        accent: "#10b981"
      };
    }
    // 8. MOJITO (cat8)
    if (catId === "cat8" || (!catId && name.includes("mojito"))) {
      return {
        id: "cat8",
        emoji: "🍹",
        icon: "fa-glass-water",
        shortName: "Mojito",
        color: "#0284c7",
        bgColor: "#f0f9ff",
        borderColor: "#bae6fd",
        accent: "#0ea5e9"
      };
    }
    // 9. COMBO (cat9)
    if (catId === "cat9" || (!catId && name.includes("combo"))) {
      return {
        id: "cat9",
        emoji: "🎁",
        icon: "fa-utensils",
        shortName: "Combo",
        color: "#4f46e5",
        bgColor: "#eef2ff",
        borderColor: "#c7d2fe",
        accent: "#6366f1"
      };
    }
    // 10. COLD DRINKS & WATER (cat10)
    if (catId === "cat10" || (!catId && (name.includes("cold drink") || name.includes("water bottle")))) {
      return {
        id: "cat10",
        emoji: "🥤",
        icon: "fa-bottle-water",
        shortName: "Cold Drinks",
        color: "#0284c7",
        bgColor: "#f0f9ff",
        borderColor: "#bae6fd",
        accent: "#0ea5e9"
      };
    }

    return {
      id: catId || "other",
      emoji: "🍽️",
      icon: "fa-utensils",
      shortName: "Item",
      color: "#475569",
      bgColor: "#f8fafc",
      borderColor: "#e2e8f0",
      accent: "#64748b"
    };
  },

  getItemTierBadge(name) {
    const n = (name || "").toLowerCase();
    if (n.includes("cheese blast") || n.includes("cheese burst")) {
      return `<span class="pos-item-tier-badge tier-cheese"><i class="fa-solid fa-cheese"></i> Cheese Blast</span>`;
    }
    if (n.includes("signature")) {
      return `<span class="pos-item-tier-badge tier-signature"><i class="fa-solid fa-star"></i> Signature</span>`;
    }
    if (n.includes("premium")) {
      return `<span class="pos-item-tier-badge tier-premium"><i class="fa-solid fa-crown"></i> Premium</span>`;
    }
    if (n.includes("special")) {
      return `<span class="pos-item-tier-badge tier-special"><i class="fa-solid fa-fire"></i> Special</span>`;
    }
    if (n.includes("combo")) {
      return `<span class="pos-item-tier-badge tier-combo"><i class="fa-solid fa-gift"></i> Combo Meal</span>`;
    }
    return "";
  },

  getItemShortCode(id) {
    if (!id) return "";
    const num = id.replace(/[^0-9]/g, "");
    return num ? `#${num.padStart(2, '0')}` : id.toUpperCase();
  },

  renderProducts() {
    const products = window.db.get("products") || [];
    const grid = document.getElementById("pos-grid");
    if (!grid) return;

    // Filter logic
    let filtered = products.filter(p => p.available !== false);

    if (this.selectedCategory !== "all") {
      filtered = filtered.filter(p => p.category === this.selectedCategory);
    }

    if (this.activeFilter === "veg") {
      filtered = filtered.filter(p => p.veg !== false);
    }

    if (this.searchQuery.trim() !== "") {
      const q = this.searchQuery.toLowerCase().trim();
      filtered = filtered.filter(p => (p.name || "").toLowerCase().includes(q) || (p.id || "").toLowerCase().includes(q));
    }

    // Apply Sorting
    if (this.activeSort === "price-asc") {
      filtered.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    } else if (this.activeSort === "price-desc") {
      filtered.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    } else if (this.activeSort === "name-asc") {
      filtered.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    } else if (this.activeSort === "fast") {
      const fastMoversIds = ["p1", "p2", "p21", "p33", "p53", "p61", "p64", "p78", "p83"];
      filtered.sort((a, b) => {
        const aIndex = fastMoversIds.indexOf(a.id);
        const bIndex = fastMoversIds.indexOf(b.id);
        if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
        if (aIndex !== -1) return -1;
        if (bIndex !== -1) return 1;
        return 0;
      });
    }

    // Update toolbar counter text
    const countText = document.getElementById("pos-items-count-text");
    if (countText) {
      countText.textContent = `${filtered.length} Items Available`;
    }

    if (products.length === 0) {
      grid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 60px 20px;">
          <div style="width: 64px; height: 64px; border-radius: 50%; background: #eff6ff; color: #2563eb; display: flex; align-items: center; justify-content: center; font-size: 26px; margin: 0 auto 16px auto;">
            <i class="fa-solid fa-utensils"></i>
          </div>
          <h3 style="font-size: 18px; font-weight: 800; color: var(--text-dark); margin-bottom: 6px;">New Project Ready</h3>
          <p style="font-size: 13px; color: var(--text-muted); max-width: 340px; margin: 0 auto 18px auto;">
            The menu is clean and ready for your new items and prices. BOGO offers have been removed.
          </p>
          <a href="#menu" class="btn btn-primary" style="padding: 10px 20px; font-weight: 800; font-size: 13px; border-radius: 12px; display: inline-flex; align-items: center; gap: 6px; text-decoration: none;">
            <i class="fa-solid fa-plus"></i> Go to Menu to Add Items
          </a>
        </div>
      `;
      return;
    }

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 60px;">
          <i class="fa-solid fa-magnifying-glass" style="font-size: 32px; margin-bottom: 12px; display: block; opacity: 0.3;"></i>
          No products matched search or category filter.
        </div>
      `;
      return;
    }

    const cats = window.db ? (window.db.get("categories") || []) : [];
    const catMap = new Map(cats.map(c => [c.id, c.name]));

    grid.innerHTML = filtered.map((p) => {
      const isVeg = p.veg !== false;
      const catLabel = catMap.get(p.category) || "Menu";

      // Check current cart quantity of this item
      const cartItem = this.cart.find(item => item.productId === p.id);
      const cartQty = cartItem ? cartItem.quantity : 0;

      let actionButtonHtml = "";
      if (cartQty === 0) {
        actionButtonHtml = `
          <button class="pos-card-add-btn" onclick="event.stopPropagation(); views.pos.addToCart('${p.id}')">
            Add <i class="fa-solid fa-plus" style="font-size: 10px; margin-left: 2px;"></i>
          </button>
        `;
      } else {
        actionButtonHtml = `
          <div class="pos-card-qty-control" onclick="event.stopPropagation();">
            <button type="button" class="pos-card-qty-btn" onclick="event.stopPropagation(); views.pos.modifyQty('${p.id}', -1)" title="Reduce / Remove"><i class="fa-solid fa-minus"></i></button>
            <input type="number" class="pos-card-qty-val" value="${cartQty}" 
                   onchange="views.pos.setQty('${p.id}', parseInt(this.value) || 0)"
                   onclick="event.stopPropagation(); this.select();" 
                   onkeydown="if(event.key==='Enter') { event.preventDefault(); this.blur(); }">
            <button type="button" class="pos-card-qty-btn" onclick="event.stopPropagation(); views.pos.modifyQty('${p.id}', 1)" title="Add more"><i class="fa-solid fa-plus"></i></button>
          </div>
        `;
      }

      const selectedClass = cartQty > 0 ? "selected" : "";

      return `
        <div class="product-card ${selectedClass}" 
             data-id="${p.id}" 
             onclick="views.pos.addToCart('${p.id}')">
          
          <!-- Top Row: Veg indicator on left, Category tag on right -->
          <div class="card-top-row">
            <span class="pos-veg-dot-box ${isVeg ? 'veg' : 'nonveg'}" title="${isVeg ? 'Pure Veg' : 'Non-Veg'}">
              <span class="pos-veg-inner-dot"></span>
            </span>
            <span class="pos-card-cat-badge">${catLabel}</span>
          </div>

          <!-- Middle: Crisp High-Contrast Product Name -->
          <div class="card-title-wrap">
            <h4 class="product-name" title="${window.escapeHtml(p.name)}">
              ${window.escapeHtml(p.name)}
            </h4>
          </div>

          <!-- Bottom Row: Price on left, Add Button on right -->
          <div class="card-bottom-row" onclick="event.stopPropagation();">
            <span class="product-price">₹${p.price}</span>
            <div class="pos-card-action-wrap">
              ${actionButtonHtml}
            </div>
          </div>
        </div>
      `;
    }).join("");

    // Bind card clicks
    grid.querySelectorAll(".product-card").forEach(card => {
      card.onclick = () => {
        const prodId = card.getAttribute("data-id");
        this.addToCart(prodId);
      };
    });
  },

  findCartItem(id) {
    if (!id) return null;
    return this.cart.find(i => (i.cartItemId && i.cartItemId === id) || i.productId === id);
  },

  isComboProduct(p) {
    if (!p) return false;
    if (p.category === "cat9") return true;
    const name = (p.name || "").toLowerCase();
    if (name.includes("combo")) return true;
    if (name.includes("+") && (name.includes("fries") || name.includes("drink") || name.includes("mojito"))) return true;
    return false;
  },

  getComboConfig(product) {
    const name = (product.name || "").toLowerCase();

    // Standard cold drinks & mojitos
    const coldDrinks = ["Thums Up", "Coca-Cola", "Sprite", "Fanta", "7Up"];
    const mojitos = [
      { name: "Mint Mojito", icon: "🌱", badge: "Mint Fresh" },
      { name: "Blue Lagoon Mojito", icon: "🌊", badge: "Blue Curacao" },
      { name: "Blue Berry Mojito", icon: "🫐", badge: "Berry Blast" },
      { name: "Green Apple Mojito", icon: "🍏", badge: "Tangy Apple" },
      { name: "Cranberry Mojito", icon: "🍒", badge: "Cranberry Special" }
    ];

    // 1. SIGNATURE BURGER COMBO (e.g. "Signature Burger + Fries + Cold Drink")
    if (name.includes("signature") && name.includes("burger")) {
      const sigBurgers = [
        "Makhani Burger",
        "Peri Peri Burger",
        "Tandoori Burger",
        "Spicy Schezwan Burger",
        "Cheezy Jalapeno Burger",
        "Pizzeria Burger",
        "Indian Style Burger",
        "Afghani Burger",
        "Hot & Spicy Chilly Garlic Burger",
        "Crust & Chilly Special Burger"
      ];
      return {
        type: "sig_burger_combo",
        title: "Signature Burger Combo",
        subtitle: "Select 1 Signature Burger & 1 Chilled Beverage",
        slots: [
          {
            id: "mainItem",
            label: "1. Select Signature Burger",
            icon: "fa-burger",
            default: sigBurgers[0],
            options: sigBurgers.map(b => ({ name: b, icon: "🍔", badge: "Signature" }))
          },
          {
            id: "beverage",
            label: "2. Select Cold Drink",
            icon: "fa-bottle-water",
            default: coldDrinks[0],
            options: coldDrinks.map(d => ({ name: d, icon: "🥤", badge: "Cold Drink" }))
          }
        ]
      };
    }

    // 2. PREMIUM BURGER COMBO (e.g. "Premium Burger + Fries + Mojito")
    if (name.includes("premium") && name.includes("burger")) {
      const premBurgers = [
        "Cheese Blast Aloo Tikki",
        "Cheese Blast Peri Peri",
        "Cheese Blast Tandoori",
        "Cheese Blast Cheezy Jalapeno",
        "Cheese Blast Spicy Schezwan",
        "Cheese Blast Hot & Spicy Chilly Garlic",
        "Cheese Blast Crust & Chilly Special"
      ];
      return {
        type: "prem_burger_combo",
        title: "Premium Burger Combo",
        subtitle: "Select 1 Premium Cheese Blast Burger & 1 Handcrafted Mojito",
        slots: [
          {
            id: "mainItem",
            label: "1. Select Premium Burger",
            icon: "fa-burger",
            default: premBurgers[0],
            options: premBurgers.map(b => ({ name: b, icon: "🧀", badge: "Premium" }))
          },
          {
            id: "beverage",
            label: "2. Select Mojito",
            icon: "fa-martini-glass-citrus",
            default: mojitos[0].name,
            options: mojitos.map(m => ({ name: m.name, icon: m.icon, badge: m.badge }))
          }
        ]
      };
    }

    // 3. SIGNATURE SANDWICH COMBO (e.g. "Signature Sandwich + Fries + Cold Drink")
    if (name.includes("signature") && name.includes("sandwich")) {
      const sigSandwiches = [
        "Junglee",
        "Pizzeria",
        "1000 Island",
        "Peri Peri",
        "Tandoori",
        "Spicy Schezwan",
        "Afghani",
        "Cheezy Jalapeno",
        "Makhani",
        "Hot & Spicy Chilly Garlic"
      ];
      return {
        type: "sig_sandwich_combo",
        title: "Signature Sandwich Combo",
        subtitle: "Select 1 Signature Sandwich & 1 Chilled Beverage",
        slots: [
          {
            id: "mainItem",
            label: "1. Select Signature Sandwich",
            icon: "fa-bread-slice",
            default: sigSandwiches[0],
            options: sigSandwiches.map(s => ({ name: s, icon: "🥪", badge: "Signature" }))
          },
          {
            id: "beverage",
            label: "2. Select Cold Drink",
            icon: "fa-bottle-water",
            default: coldDrinks[0],
            options: coldDrinks.map(d => ({ name: d, icon: "🥤", badge: "Cold Drink" }))
          }
        ]
      };
    }

    // 4. PREMIUM SANDWICH COMBO (e.g. "Premium Sandwich + Fries + Mojito")
    if (name.includes("premium") && name.includes("sandwich")) {
      const premSandwiches = [
        "Tandoori Paneer",
        "Peri Peri Paneer",
        "Indian Style Paneer",
        "Afghani Garlic Paneer",
        "Spicy Schezwan Paneer",
        "Crust & Chilly Premium Sandwich"
      ];
      return {
        type: "prem_sandwich_combo",
        title: "Premium Sandwich Combo",
        subtitle: "Select 1 Premium Paneer Sandwich & 1 Handcrafted Mojito",
        slots: [
          {
            id: "mainItem",
            label: "1. Select Premium Sandwich",
            icon: "fa-bread-slice",
            default: premSandwiches[0],
            options: premSandwiches.map(s => ({ name: s, icon: "🥪", badge: "Premium" }))
          },
          {
            id: "beverage",
            label: "2. Select Mojito",
            icon: "fa-martini-glass-citrus",
            default: mojitos[0].name,
            options: mojitos.map(m => ({ name: m.name, icon: m.icon, badge: m.badge }))
          }
        ]
      };
    }

    // 5. SIGNATURE TIKKA PAV COMBO (e.g. "Signature Tikka Pav + Fries + Cold Drink")
    if (name.includes("signature") && (name.includes("tikka") || name.includes("pav"))) {
      const sigTikka = [
        "Pizzeria",
        "1000 Island",
        "Cheezy Jalapeno",
        "Spicy Schezwan",
        "Indian Style"
      ];
      return {
        type: "sig_tikka_combo",
        title: "Signature Tikka Pav Combo",
        subtitle: "Select 1 Signature Tikka Pav & 1 Cold Drink",
        slots: [
          {
            id: "mainItem",
            label: "1. Select Signature Tikka Pav",
            icon: "fa-hotdog",
            default: sigTikka[0],
            options: sigTikka.map(t => ({ name: t, icon: "🥖", badge: "Signature" }))
          },
          {
            id: "beverage",
            label: "2. Select Cold Drink",
            icon: "fa-bottle-water",
            default: coldDrinks[0],
            options: coldDrinks.map(d => ({ name: d, icon: "🥤", badge: "Cold Drink" }))
          }
        ]
      };
    }

    // 6. PREMIUM TIKKA PAV COMBO (e.g. "Premium Tikka Pav + Fries + Mojito")
    if (name.includes("premium") && (name.includes("tikka") || name.includes("pav"))) {
      const premTikka = [
        "Tandoori",
        "Peri Peri",
        "Hot & Spicy Chilly Garlic",
        "Afghani Garlic",
        "Crust & Chilly Special"
      ];
      return {
        type: "prem_tikka_combo",
        title: "Premium Tikka Pav Combo",
        subtitle: "Select 1 Premium Tikka Pav & 1 Handcrafted Mojito",
        slots: [
          {
            id: "mainItem",
            label: "1. Select Premium Tikka Pav",
            icon: "fa-hotdog",
            default: premTikka[0],
            options: premTikka.map(t => ({ name: t, icon: "🥖", badge: "Premium" }))
          },
          {
            id: "beverage",
            label: "2. Select Mojito",
            icon: "fa-martini-glass-citrus",
            default: mojitos[0].name,
            options: mojitos.map(m => ({ name: m.name, icon: m.icon, badge: m.badge }))
          }
        ]
      };
    }

    // Default Fallback
    return {
      type: "generic_combo",
      title: product.name,
      subtitle: "Select your combo preferences",
      slots: [
        {
          id: "mainItem",
          label: "1. Select Main Item",
          icon: "fa-utensils",
          default: "Classic Burger",
          options: [
            { name: "Classic Burger", icon: "🍔", badge: "Burger" },
            { name: "Veg Sandwich", icon: "🥪", badge: "Sandwich" },
            { name: "Veg Tikka Pav", icon: "🥖", badge: "Tikka Pav" }
          ]
        },
        {
          id: "beverage",
          label: name.includes("mojito") ? "2. Select Mojito" : "2. Select Cold Drink",
          icon: name.includes("mojito") ? "fa-martini-glass-citrus" : "fa-bottle-water",
          default: name.includes("mojito") ? mojitos[0].name : coldDrinks[0],
          options: name.includes("mojito") ? mojitos.map(m => ({ name: m.name, icon: m.icon, badge: m.badge })) : coldDrinks.map(d => ({ name: d, icon: "🥤", badge: "Cold Drink" }))
        }
      ]
    };
  },

  getAvailableAddons() {
    return [
      { id: "add_cheese", name: "Extra Cheese Slice", price: 20, costPrice: 7 },
      { id: "add_patty", name: "Extra Veg Patty", price: 20, costPrice: 10 },
      { id: "add_cheese_patty", name: "Extra Cheese Patty", price: 40, costPrice: 28 },
      { id: "add_extra_cheese", name: "Extra Cheese", price: 30, costPrice: 15 }
    ];
  },

  getAddonsCostTotal(addonsList = []) {
    const catalog = this.getAvailableAddons();
    return (addonsList || []).reduce((sum, a) => {
      if (a && a.costPrice !== undefined && a.costPrice !== null && !isNaN(a.costPrice)) {
        return sum + Number(a.costPrice);
      }
      const match = catalog.find(c => (a && a.id && c.id === a.id) || (a && a.name && c.name.toLowerCase() === a.name.toLowerCase()));
      return sum + (match ? Number(match.costPrice) : 0);
    }, 0);
  },

  openComboSelectionModal(product, existingCartItem = null) {
    const config = this.getComboConfig(product);
    const basePrice = Number(product.price) || 0;

    let selectedMain = config.slots[0].default;
    let selectedBeverage = config.slots[1].default;
    let selectedAddons = [];

    if (existingCartItem && existingCartItem.comboChoices) {
      selectedMain = existingCartItem.comboChoices.mainItem || selectedMain;
      selectedBeverage = existingCartItem.comboChoices.beverage || selectedBeverage;
      selectedAddons = existingCartItem.addons || [];
    }

    const availableAddons = this.getAvailableAddons();

    const slot1 = config.slots[0];
    const slot2 = config.slots[1];

    const bodyHtml = `
      <div class="combo-builder-container">
        
        <!-- Step 1: Main Item -->
        <div class="combo-step-block">
          <div class="combo-step-header">
            <span class="combo-step-title"><i class="fa-solid ${slot1.icon}" style="color: #2563eb;"></i> ${slot1.label}</span>
            <span class="combo-step-badge">1 Required</span>
          </div>
          <div class="combo-cards-grid" id="combo-slot1-grid">
            ${slot1.options.map(opt => {
      const isSel = opt.name === selectedMain;
      return `
                <div class="combo-choice-card ${isSel ? 'selected' : ''}" data-slot="mainItem" data-name="${opt.name}">
                  <div class="combo-card-radio"></div>
                  <span class="combo-choice-icon">${opt.icon}</span>
                  <span class="combo-choice-name">${opt.name}</span>
                </div>
              `;
    }).join("")}
          </div>
        </div>

        <!-- Step 2: Beverage (Cold Drink or Mojito) -->
        <div class="combo-step-block">
          <div class="combo-step-header">
            <span class="combo-step-title"><i class="fa-solid ${slot2.icon}" style="color: #059669;"></i> ${slot2.label}</span>
            <span class="combo-step-badge">1 Required</span>
          </div>
          <div class="combo-cards-grid" id="combo-slot2-grid">
            ${slot2.options.map(opt => {
      const isSel = opt.name === selectedBeverage;
      return `
                <div class="combo-choice-card ${isSel ? 'selected' : ''}" data-slot="beverage" data-name="${opt.name}">
                  <div class="combo-card-radio"></div>
                  <span class="combo-choice-icon">${opt.icon}</span>
                  <span class="combo-choice-name">${opt.name}</span>
                </div>
              `;
    }).join("")}
          </div>
        </div>

        <!-- Step 3: Included Side (French Fries) -->
        <div class="combo-step-block">
          <div class="combo-step-header" style="margin-bottom: 6px;">
            <span class="combo-step-title"><i class="fa-solid fa-bowl-food" style="color: #d97706;"></i> 3. Included Meal Side</span>
            <span class="combo-step-badge" style="background: #dcfce7; color: #15803d; border-color: #bbf7d0;">Included Free</span>
          </div>
          <div class="combo-fixed-side-card">
            <span><i class="fa-solid fa-check-circle" style="color: #16a34a; margin-right: 6px;"></i> <strong>French Fries</strong> (Crispy Golden & Salted)</span>
            <span>₹0 (Included)</span>
          </div>
        </div>

        <!-- Step 4: Optional Addons & Prep -->
        <div class="combo-step-block">
          <div class="combo-step-header" style="margin-bottom: 6px;">
            <span class="combo-step-title"><i class="fa-solid fa-plus-circle" style="color: #7c3aed;"></i> 4. Toppings & Prep Upgrades (Optional)</span>
            <span class="combo-step-badge" style="background: #f1f5f9; color: #64748b; border-color: #e2e8f0;">Optional</span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            ${availableAddons.map(add => {
      const isChecked = selectedAddons.some(a => a.id === add.id);
      return `
                <label style="display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 1px solid var(--border-color); padding: 7px 12px; border-radius: 10px; cursor: pointer; font-size: 12px;">
                  <span style="display: flex; align-items: center; gap: 8px; font-weight: 700; color: var(--text-dark);">
                    <input type="checkbox" class="combo-addon-chk" data-id="${add.id}" data-name="${add.name}" data-price="${add.price}" data-cost="${add.costPrice || 0}" ${isChecked ? 'checked' : ''}>
                    ${add.name}
                  </span>
                  <span style="font-weight: 800; color: #2563eb;">${add.price > 0 ? `+₹${add.price}` : 'Free'}</span>
                </label>
              `;
    }).join("")}
          </div>
        </div>

        <!-- Step 5: Live Summary & Price Box -->
        <div class="combo-summary-banner">
          <div class="combo-summary-details">
            <span class="combo-summary-label">Selected Combo</span>
            <span class="combo-summary-items" id="combo-live-summary-items">
              ${selectedMain} + ${selectedBeverage} + Fries
            </span>
          </div>
          <div class="combo-summary-price" id="combo-live-price">
            ₹${basePrice + selectedAddons.reduce((s, a) => s + (Number(a.price) || 0), 0)}
          </div>
        </div>

      </div>
    `;

    window.customModal.show({
      title: existingCartItem ? `Customize Combo - ${product.name}` : `Select Combo Choices - ${product.name}`,
      bodyHtml: bodyHtml,
      confirmText: existingCartItem ? '<i class="fa-solid fa-check"></i> Update Combo' : '<i class="fa-solid fa-cart-plus"></i> Add Combo to Cart',
      onConfirm: () => {
        const activeMainCard = document.querySelector('.combo-choice-card.selected[data-slot="mainItem"]');
        const activeBevCard = document.querySelector('.combo-choice-card.selected[data-slot="beverage"]');

        const mainName = activeMainCard ? activeMainCard.getAttribute("data-name") : slot1.default;
        const bevName = activeBevCard ? activeBevCard.getAttribute("data-name") : slot2.default;

        const finalAddons = [];
        document.querySelectorAll(".combo-addon-chk:checked").forEach(chk => {
          finalAddons.push({
            id: chk.getAttribute("data-id"),
            name: chk.getAttribute("data-name"),
            price: Number(chk.getAttribute("data-price")) || 0,
            costPrice: Number(chk.getAttribute("data-cost")) || 0
          });
        });

        if (existingCartItem) {
          existingCartItem.comboChoices = {
            mainItem: mainName,
            beverage: bevName,
            side: "French Fries"
          };
          existingCartItem.addons = finalAddons;
          this.renderCart();
          window.showToast(`Updated combo: ${mainName} + ${bevName}`, "success");
        } else {
          this.cart.push({
            cartItemId: "combo_" + Date.now() + "_" + Math.random().toString(36).substr(2, 4),
            productId: product.id,
            name: product.name,
            price: basePrice,
            quantity: 1,
            category: product.category,
            comboChoices: {
              mainItem: mainName,
              beverage: bevName,
              side: "French Fries"
            },
            addons: finalAddons,
            note: ""
          });
          this.renderCart();
          window.showToast(`Added Combo: ${mainName} + ${bevName}!`, "success");
        }
        return true;
      }
    });

    // Wire live selection interaction
    setTimeout(() => {
      const modalEl = document.getElementById("modal-body");
      if (!modalEl) return;

      const updateSummary = () => {
        const activeMain = modalEl.querySelector('.combo-choice-card.selected[data-slot="mainItem"]');
        const activeBev = modalEl.querySelector('.combo-choice-card.selected[data-slot="beverage"]');
        const mName = activeMain ? activeMain.getAttribute("data-name") : slot1.default;
        const bName = activeBev ? activeBev.getAttribute("data-name") : slot2.default;

        let extraCost = 0;
        modalEl.querySelectorAll(".combo-addon-chk:checked").forEach(chk => {
          extraCost += Number(chk.getAttribute("data-price")) || 0;
        });

        const summaryText = modalEl.querySelector("#combo-live-summary-items");
        if (summaryText) {
          summaryText.textContent = `${mName} + ${bName} + Fries`;
        }
        const summaryPrice = modalEl.querySelector("#combo-live-price");
        if (summaryPrice) {
          summaryPrice.textContent = `₹${basePrice + extraCost}`;
        }
      };

      modalEl.querySelectorAll(".combo-choice-card").forEach(card => {
        card.onclick = () => {
          const slot = card.getAttribute("data-slot");
          modalEl.querySelectorAll(`.combo-choice-card[data-slot="${slot}"]`).forEach(c => c.classList.remove("selected"));
          card.classList.add("selected");
          updateSummary();
        };
      });

      modalEl.querySelectorAll(".combo-addon-chk").forEach(chk => {
        chk.onchange = updateSummary;
      });
    }, 50);
  },

  addToCart(productId, customOptions = null) {
    const products = window.db.get("products") || [];
    const product = products.find(p => p.id === productId);
    if (!product) return;

    // If this product is a Combo Meal and not passing explicit options, prompt combo builder!
    if (this.isComboProduct(product) && !customOptions) {
      this.openComboSelectionModal(product);
      return;
    }

    // Regular item (or non-combo)
    const existing = this.cart.find(item => item.productId === productId && !item.comboChoices);
    const targetQty = existing ? existing.quantity + 1 : 1;

    if (existing) {
      existing.quantity = targetQty;
    } else {
      const unitCost = (product.costPrice !== undefined && product.costPrice !== null && !isNaN(product.costPrice))
        ? Number(product.costPrice)
        : Math.round((Number(product.price) || 0) * 0.32 * 100) / 100;

      this.cart.push({
        cartItemId: "item_" + Date.now() + "_" + Math.random().toString(36).substr(2, 4),
        productId: product.id,
        name: product.name,
        price: Number(product.price) || 0,
        costPrice: unitCost,
        quantity: 1,
        category: product.category,
        addons: [],
        note: ""
      });
    }

    this.renderCart();
  },

  modifyQty(id, delta) {
    const item = this.findCartItem(id);
    if (!item) return;

    const targetQty = item.quantity + delta;

    if (targetQty <= 0) {
      this.cart = this.cart.filter(i => i !== item && i.cartItemId !== id && i.productId !== id);
      window.showToast(`Removed ${item.name} from cart`, "info");
    } else {
      item.quantity = targetQty;
    }

    this.renderCart();
  },

  setQty(id, qty) {
    const item = this.findCartItem(id);
    if (!item) return;

    if (isNaN(qty) || qty <= 0) {
      this.removeFromCart(id);
      return;
    }

    item.quantity = qty;
    this.renderCart();
  },

  removeFromCart(id) {
    const item = this.findCartItem(id);
    if (item) {
      this.cart = this.cart.filter(i => i !== item && i.cartItemId !== id && i.productId !== id);
      window.showToast(`Removed ${item.name} from cart`, "info");
      this.renderCart();
    }
  },

  renderCart() {
    const list = document.getElementById("cart-items-list");
    const badge = document.getElementById("cart-qty-badge");
    if (!list) return;

    let totalQty = this.cart.reduce((sum, item) => sum + item.quantity, 0);
    if (badge) {
      badge.textContent = `${totalQty} ${totalQty === 1 ? 'Item' : 'Items'}`;
    }

    // Dynamically sync quantities on product grid cards
    this.renderProducts();

    if (this.cart.length === 0) {
      list.innerHTML = `
        <div class="cart-empty-box">
          <div class="cart-empty-icon-circle">
            <i class="fa-solid fa-basket-shopping"></i>
          </div>
          <div style="font-size: 13px; font-weight: 700; color: var(--text-dark); margin-bottom: 2px;">Cart is empty</div>
          <div style="font-size: 11px; color: var(--text-muted); max-width: 180px;">Tap on menu items on the left to add to order</div>
        </div>
      `;
      this.calculateBillTotals();
      return;
    }

    list.innerHTML = this.cart.map(item => {
      const itemId = item.cartItemId || item.productId;

      // Addons total
      const addonsCost = (item.addons || []).reduce((sum, a) => sum + (Number(a.price) || 0), 0);
      const unitPriceWithAddons = item.price + addonsCost;
      const lineTotal = unitPriceWithAddons * item.quantity;

      const addonsHtml = (item.addons && item.addons.length > 0) ? `
        <div style="display: flex; gap: 4px; flex-wrap: wrap; margin-top: 2px;">
          ${item.addons.map(a => `<span class="pos-addon-tag">+ ${a.name} ${a.price > 0 ? `(₹${a.price})` : ''}</span>`).join("")}
        </div>
      ` : "";

      // Combo choices pills (if combo meal)
      const comboPillsHtml = item.comboChoices ? `
        <div class="pos-combo-pill-box">
          <span class="pos-combo-choice-tag" title="Selected Main Item"><i class="fa-solid fa-utensils" style="color: #2563eb;"></i> ${item.comboChoices.mainItem}</span>
          <span class="pos-combo-choice-tag" title="Selected Beverage"><i class="fa-solid fa-glass-water" style="color: #059669;"></i> ${item.comboChoices.beverage}</span>
          <span class="pos-combo-choice-tag" title="Included Side"><i class="fa-solid fa-bowl-food" style="color: #d97706;"></i> ${item.comboChoices.side || 'Fries'}</span>
        </div>
      ` : "";

      return `
        <div class="cart-item-row" style="background: #ffffff; border: 1px solid #f0f3f9; border-radius: 14px; padding: 10px 12px; margin-bottom: 7px; display: flex; flex-direction: column; gap: 6px; box-sizing: border-box; width: 100%; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.02); transition: all 0.2s ease;">
          
          <!-- Top Row: Veg Icon + Full Item Name + Remove Button -->
          <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;">
            <div style="display: flex; align-items: flex-start; gap: 6px; flex-grow: 1; min-width: 0;">
              <!-- Veg Dot -->
              <span style="display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; border: 1.5px solid #10b981; padding: 1px; border-radius: 3px; background: #fff; flex-shrink: 0; margin-top: 2px;">
                <span style="width: 6px; height: 6px; border-radius: 50%; background: #10b981;"></span>
              </span>
              <div>
                <span style="font-size: 13px; font-weight: 750; color: #0f172a; line-height: 1.35; word-break: break-word; text-align: left;">
                  ${item.name}
                </span>
                ${comboPillsHtml}
                ${addonsHtml}
              </div>
            </div>
            <!-- Remove Item Button -->
            <button onclick="views.pos.removeFromCart('${itemId}')" style="background: #fef2f2; border: 1px solid #fecaca; color: #ef4444; width: 22px; height: 22px; border-radius: 50%; cursor: pointer; font-size: 11px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; transition: all 0.15s ease;" title="Remove Item">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <!-- Bottom Row: Addons / Note button & Controls + Line Total -->
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; border-top: 1px dashed #f1f5f9; padding-top: 6px;">
            <div style="display: flex; gap: 6px; align-items: center;">
              <button class="btn-add-note" onclick="views.pos.openItemAddonModal('${itemId}')" style="background: transparent; border: none; color: #ff8a5c; font-size: 10.5px; font-weight: 700; cursor: pointer; padding: 0; display: inline-flex; align-items: center; gap: 3px;" title="${item.comboChoices ? 'Change Combo Selections' : 'Add Cheese, Extra Patty or Toppings'}">
                <i class="fa-solid ${item.comboChoices ? 'fa-layer-group' : 'fa-sliders'}"></i> ${item.comboChoices ? 'Change Combo' : 'Customize'}
              </button>
              <button class="btn-add-note" onclick="views.pos.addItemNotePrompt('${itemId}')" style="background: transparent; border: none; color: #64748b; font-size: 10.5px; font-weight: 700; cursor: pointer; padding: 0; max-width: 100px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                <i class="fa-regular fa-comment-dots"></i> ${item.note ? `Note: ${window.escapeHtml(item.note)}` : '+ Note'}
              </button>
            </div>

            <div style="display: flex; align-items: center; gap: 7px; flex-shrink: 0;">
              <span style="font-size: 11.5px; color: #64748b; font-weight: 600;">₹${unitPriceWithAddons}</span>
              <!-- Qty Stepper Pill -->
              <div style="display: flex; align-items: center; background: #fff8f5; border: 1.5px solid #ffe0d2; border-radius: 9999px; height: 26px; padding: 0 4px;" onclick="event.stopPropagation();">
                <button onclick="views.pos.modifyQty('${itemId}', -1)" style="background: transparent; border: none; width: 20px; height: 100%; cursor: pointer; font-size: 11px; color: #ff7343; display: flex; align-items: center; justify-content: center; font-weight: bold;"><i class="fa-solid fa-minus"></i></button>
                <input type="number" class="cart-qty-input" value="${item.quantity}" 
                       onchange="views.pos.setQty('${itemId}', parseInt(this.value) || 0)"
                       onclick="this.select();" 
                       onkeydown="if(event.key==='Enter') { event.preventDefault(); this.blur(); }"
                       style="background: transparent; border: none; font-size: 12px; font-weight: 850; width: 28px; text-align: center; color: #0f172a; outline: none; padding: 0;">
                <button onclick="views.pos.modifyQty('${itemId}', 1)" style="background: transparent; border: none; width: 20px; height: 100%; cursor: pointer; font-size: 11px; color: #ff7343; display: flex; align-items: center; justify-content: center; font-weight: bold;"><i class="fa-solid fa-plus"></i></button>
              </div>
              <!-- Line Total -->
              <span style="font-size: 13.5px; font-weight: 850; color: #0f172a; min-width: 44px; text-align: right;">₹${lineTotal}</span>
            </div>
          </div>
        </div>
      `;
    }).join("");

    this.calculateBillTotals();
  },

  // Category-specific BOGO calculations (Burger on Burger, Tikka Pav on Tikka Pav)
  calculateBogoDiscount(cart = this.cart) {
    return 0;
  },

  setDiscountReason(reason) {
    this.selectedDiscountReason = reason || "Regular VIP";
    document.querySelectorAll(".disc-reason-chip").forEach(btn => {
      const active = btn.dataset.reason === this.selectedDiscountReason;
      btn.style.borderColor = active ? "#2563eb" : "#cbd5e1";
      btn.style.background = active ? "#eff6ff" : "#f8fafc";
      btn.style.color = active ? "#1d4ed8" : "#475569";
    });
  },

  getCartMarginAnalysis(subtotal, discountAmount) {
    const productsList = window.db ? (window.db.get("products") || []) : [];
    const costMap = (window.db && typeof window.db.getProductCostMap === "function") ? window.db.getProductCostMap() : {};
    let totalCost = 0;

    this.cart.forEach(item => {
      const addonsPrice = (item.addons || []).reduce((sum, a) => sum + (Number(a.price) || 0), 0);
      const addonsCostPrice = this.getAddonsCostTotal(item.addons);
      const unitPriceWithAddons = item.price + addonsPrice;
      const prod = productsList.find(p => p.id === item.productId || p.name === item.name);
      const cleanKey = String(item.name || "").trim().toLowerCase();
      const costInfo = (item.productId && costMap[item.productId]) || costMap[cleanKey];
      const baseUnitCost = (item.costPrice !== undefined && item.costPrice !== null && !isNaN(item.costPrice) && Number(item.costPrice) >= 0)
        ? Number(item.costPrice)
        : (prod && prod.costPrice !== undefined && prod.costPrice !== null ? Number(prod.costPrice) : (costInfo ? costInfo.costPrice : Math.round(item.price * 0.32 * 100) / 100));
      totalCost += (baseUnitCost + addonsCostPrice) * (Number(item.quantity) || 1);
    });

    const netAfterDiscount = Math.max(0, (Number(subtotal) || 0) - (Number(discountAmount) || 0));
    const netMargin = netAfterDiscount - totalCost;
    const marginPct = netAfterDiscount > 0 ? Math.round((netMargin / netAfterDiscount) * 100) : (netMargin < 0 ? -100 : 0);
    const maxSafeDiscount = Math.max(0, Math.floor((Number(subtotal) || 0) - totalCost));
    return { totalCost, netAfterDiscount, netMargin, marginPct, maxSafeDiscount };
  },

  calculateBillTotals() {
    let subtotal = 0;

    this.cart.forEach(item => {
      const addonsCost = (item.addons || []).reduce((sum, a) => sum + (Number(a.price) || 0), 0);
      subtotal += (item.price + addonsCost) * item.quantity;
    });

    let flatDiscountAmount = 0;
    let discountPercent = 0;
    if (this.discountMode === "flat") {
      flatDiscountAmount = Math.min(subtotal, this.discountFlatVal || 50);
    } else {
      const discountVal = Number(document.getElementById("bill-discount-input") ? document.getElementById("bill-discount-input").value : 0) || 0;
      discountPercent = Math.min(100, Math.max(0, discountVal));
      flatDiscountAmount = Math.round(subtotal * (discountPercent / 100) * 100) / 100;
    }

    const gstCheck = document.getElementById("tax-enable-checkbox");
    const gstEnabled = gstCheck ? gstCheck.checked : false;

    const settings = window.db.get("settings") || {};
    const gstRate = settings.gstPercentage || 5;

    const netBeforeTax = Math.max(0, subtotal - flatDiscountAmount);
    const taxVal = gstEnabled ? Math.round(netBeforeTax * (gstRate / 100) * 100) / 100 : 0;
    let netTotal = netBeforeTax + taxVal;

    // Handle optional round-off
    let roundOffDiff = 0;
    if (this.roundOffEnabled && netTotal > 0) {
      const rounded = Math.round(netTotal);
      roundOffDiff = Math.round((rounded - netTotal) * 100) / 100;
      netTotal = rounded;
    }

    const subEl = document.getElementById("bill-subtotal");
    const taxEl = document.getElementById("bill-tax");
    const totEl = document.getElementById("bill-total");
    const discAmtEl = document.getElementById("bill-discount-amount");
    const roundRow = document.getElementById("bill-roundoff-row");
    const roundValEl = document.getElementById("bill-roundoff-val");

    if (subEl) subEl.textContent = `₹${subtotal.toFixed(2)}`;
    if (taxEl) taxEl.textContent = `₹${taxVal.toFixed(2)}`;
    if (totEl) totEl.textContent = `₹${netTotal.toFixed(2)}`;
    if (discAmtEl) discAmtEl.textContent = `-₹${flatDiscountAmount.toFixed(2)}`;

    const savingsBadge = document.getElementById("bill-savings-badge");
    if (savingsBadge) {
      if (flatDiscountAmount > 0) {
        savingsBadge.style.display = "inline-flex";
        savingsBadge.textContent = `🎉 Saved ₹${flatDiscountAmount.toFixed(2)}`;
      } else {
        savingsBadge.style.display = "none";
      }
    }

    // Discount Reason Pills visibility
    const reasonWrap = document.getElementById("bill-discount-reason-wrap");
    if (reasonWrap) {
      reasonWrap.style.display = (this.cart.length > 0 && flatDiscountAmount > 0) ? "flex" : "none";
    }

    // Live Discount Margin Guard Banner
    const guardEl = document.getElementById("bill-margin-guard-banner");
    if (guardEl) {
      if (this.cart.length > 0 && flatDiscountAmount > 0) {
        const guard = this.getCartMarginAnalysis(subtotal, flatDiscountAmount);
        guardEl.style.display = "block";
        if (guard.netMargin < 0) {
          guardEl.style.background = "#fef2f2";
          guardEl.style.border = "1px solid #fca5a5";
          guardEl.style.color = "#b91c1c";
          guardEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Loss Alert: Net ₹${Math.round(guard.netAfterDiscount)} is below Food Cost ₹${Math.round(guard.totalCost)} (Loss: -₹${Math.abs(Math.round(guard.netMargin))}). Max safe discount: ₹${guard.maxSafeDiscount}`;
        } else if (guard.marginPct < 15) {
          guardEl.style.background = "#fffbeb";
          guardEl.style.border = "1px solid #fcd34d";
          guardEl.style.color = "#b45309";
          guardEl.innerHTML = `<i class="fa-solid fa-shield-halved"></i> Thin Margin: Only ₹${Math.round(guard.netMargin)} profit (${guard.marginPct}%) left after discount (Cost: ₹${Math.round(guard.totalCost)})`;
        } else {
          guardEl.style.background = "#ecfdf5";
          guardEl.style.border = "1px solid #a7f3d0";
          guardEl.style.color = "#047857";
          guardEl.innerHTML = `<i class="fa-solid fa-shield-check"></i> Safe Margin: ₹${Math.round(guard.netMargin)} profit (${guard.marginPct}%) after ₹${Math.round(flatDiscountAmount)} discount`;
        }
      } else {
        guardEl.style.display = "none";
      }
    }

    if (roundRow && roundValEl) {
      roundRow.style.display = this.roundOffEnabled ? "flex" : "none";
      roundValEl.textContent = `${roundOffDiff >= 0 ? '+' : ''}₹${roundOffDiff.toFixed(2)}`;
    }

    // Sync active discount chips
    const chips = document.querySelectorAll(".cart-discount-chip");
    chips.forEach(chip => {
      chip.classList.toggle("active", Number(chip.getAttribute("data-discount")) === discountPercent);
    });

    // Update screen UPI QR amount & image
    const upiScreenAmt = document.getElementById("pos-upi-screen-amt");
    if (upiScreenAmt) upiScreenAmt.textContent = `₹${netTotal.toFixed(2)}`;
    this.updateScreenUpiQr(netTotal);

    // Sync cash change calculation if open
    this.calcChangeReturn();

    // Sync split tender calculations if open
    this.updateSplitCalculations();

    // Sync Swiggy/Zomato food cost box if open
    this.updateAggregatorInfoBox(subtotal, flatDiscountAmount);
  },

  updateAggregatorInfoBox(subtotalInput = null, flatDiscInput = 0) {
    const aggBox = document.getElementById("pos-aggregator-info-box");
    if (!aggBox) return;
    const isSwiggy = this.selectedPayment === "Swiggy";
    const isZomato = this.selectedPayment === "Zomato";
    if (!isSwiggy && !isZomato) {
      aggBox.style.display = "none";
      return;
    }
    aggBox.style.display = "block";
    aggBox.className = `pos-aggregator-info-box ${isZomato ? "zomato-mode" : "swiggy-mode"}`;

    const titleEl = document.getElementById("pos-agg-platform-title");
    const cogsEl = document.getElementById("pos-agg-cogs-pill");
    if (titleEl) {
      titleEl.style.color = isZomato ? "#be123c" : "#c2410c";
      titleEl.innerHTML = isZomato
        ? `<i class="fa-solid fa-utensils"></i> Zomato Order Mode`
        : `<i class="fa-solid fa-motorcycle"></i> Swiggy Order Mode`;
    }
    const sub = subtotalInput !== null
      ? subtotalInput
      : (this.cart || []).reduce((s, c) => s + ((Number(c.price) || 0) * (Number(c.quantity) || 1)), 0);
    const guard = typeof this.getCartMarginAnalysis === "function"
      ? this.getCartMarginAnalysis(sub, flatDiscInput)
      : { totalCost: Math.round(sub * 0.32) };
    if (cogsEl) {
      cogsEl.textContent = `Cost: ₹${Math.round(guard.totalCost || 0).toLocaleString("en-IN")}`;
    }
  },

  updateScreenUpiQr(amount) {
    const qrContainer = document.getElementById("pos-onscreen-qr-container");
    const upiScreenAmt = document.getElementById("pos-upi-screen-amt");
    if (!qrContainer) return;

    const netAmount = Number(amount) || 0;
    if (upiScreenAmt) {
      upiScreenAmt.textContent = `₹${netAmount.toFixed(2)}`;
    }

    if (netAmount <= 0) {
      qrContainer.innerHTML = `<i class="fa-solid fa-qrcode" style="font-size: 24px; color: #94a3b8;"></i>`;
      return;
    }

    const settings = window.db.get("settings") || {};
    const upiId = settings.upiId || "7487980840@okbizaxis";
    const shopName = settings.restaurantName || "Crust & Chilly";
    const upiUrl = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(shopName)}&am=${netAmount.toFixed(2)}&cu=INR`;

    qrContainer.innerHTML = "";
    try {
      if (typeof QRCode !== "undefined") {
        new QRCode(qrContainer, {
          text: upiUrl,
          width: 54,
          height: 54,
          colorDark: "#0f172a",
          colorLight: "#ffffff",
          correctLevel: QRCode.CorrectLevel.M
        });

        // Ensure QR canvas or img is visible
        setTimeout(() => {
          const cvs = qrContainer.querySelector("canvas");
          const img = qrContainer.querySelector("img");
          if (img && img.getAttribute("src")) {
            img.style.display = "block";
            img.style.borderRadius = "4px";
            if (cvs) cvs.style.display = "none";
          } else if (cvs) {
            cvs.style.display = "block";
            cvs.style.borderRadius = "4px";
          }
        }, 30);
      } else {
        qrContainer.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=54x54&data=${encodeURIComponent(upiUrl)}" style="width: 54px; height: 54px; border-radius: 4px; display: block;" alt="UPI QR">`;
      }
    } catch (e) {
      console.warn("Local QR render error, using fallback API:", e);
      qrContainer.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=54x54&data=${encodeURIComponent(upiUrl)}" style="width: 54px; height: 54px; border-radius: 4px; display: block;" alt="UPI QR">`;
    }
  },

  openLargeCustomerQr() {
    const totEl = document.getElementById("bill-total");
    const netTotal = parseFloat(totEl ? totEl.textContent.replace(/[^0-9.]/g, "") : 0) || 0;
    if (netTotal <= 0) {
      app.showToast("Add items to cart before scanning QR", "warning");
      return;
    }

    const settings = window.db.get("settings") || {};
    const upiId = settings.upiId || "7487980840@okbizaxis";
    const shopName = settings.restaurantName || "Crust & Chilly";
    const upiUrl = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(shopName)}&am=${netTotal.toFixed(2)}&cu=INR`;

    app.showModal({
      title: `<i class="fa-solid fa-qrcode" style="color: #2563eb;"></i> Customer Scan & Pay`,
      bodyHtml: `
        <div style="text-align: center; padding: 12px 10px;">
          <div style="font-size: 13px; font-weight: 700; color: #64748b; margin-bottom: 4px;">${shopName}</div>
          <div style="font-size: 28px; font-weight: 900; color: #2563eb; margin-bottom: 14px; font-family: 'Outfit', sans-serif;">₹${netTotal.toFixed(2)}</div>
          
          <div id="modal-large-qr" style="width: 190px; height: 190px; margin: 0 auto; background: #fff; padding: 8px; border: 1.5px solid #bfdbfe; border-radius: 16px; box-shadow: 0 4px 16px rgba(37, 99, 235, 0.1); display: flex; align-items: center; justify-content: center;">
            <img src="https://api.qrserver.com/v1/create-qr-code/?size=174x174&data=${encodeURIComponent(upiUrl)}" style="width: 174px; height: 174px; border-radius: 8px;" alt="QR Code">
          </div>

          <div style="margin-top: 14px; font-size: 12px; font-weight: 700; color: #475569;">
            UPI ID: <span style="color: #0f172a; font-family: monospace; background: #f1f5f9; padding: 3px 8px; border-radius: 6px;">${upiId}</span>
          </div>
          <div style="font-size: 11px; color: #94a3b8; margin-top: 6px;">
            Supports Google Pay, PhonePe, Paytm, BHIM & all UPI apps
          </div>
        </div>
      `,
      confirmText: "Payment Received",
      cancelText: "Close",
      onConfirm: () => {
        app.showToast("UPI payment verified! Ready to print & place order.", "success");
      }
    });

    setTimeout(() => {
      const modalQrBox = document.getElementById("modal-large-qr");
      if (modalQrBox && typeof QRCode !== "undefined") {
        try {
          modalQrBox.innerHTML = "";
          new QRCode(modalQrBox, {
            text: upiUrl,
            width: 174,
            height: 174,
            colorDark: "#0f172a",
            colorLight: "#ffffff",
            correctLevel: QRCode.CorrectLevel.M
          });
          const img = modalQrBox.querySelector("img");
          const cvs = modalQrBox.querySelector("canvas");
          if (img) img.style.display = "block";
          if (cvs && img) cvs.style.display = "none";
        } catch (e) {
          // fallback image remains
        }
      }
    }, 50);
  },

  setupListeners() {
    // 1. Search text filter & Clear button
    const search = document.getElementById("pos-search");
    const clearSearchBtn = document.getElementById("btn-clear-search");

    if (search) {
      search.oninput = (e) => {
        const val = e.target.value;
        this.searchQuery = val;
        if (clearSearchBtn) {
          clearSearchBtn.style.display = val ? "flex" : "none";
        }
        this.renderProducts();
      };

      search.onkeydown = (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const q = (search.value || "").toLowerCase().trim();
          if (!q) return;
          const products = window.db ? (window.db.get("products") || []) : [];
          const match = products.find(p => p.available !== false && (
            (p.id || "").toLowerCase() === q ||
            (p.name || "").toLowerCase() === q ||
            (p.name || "").toLowerCase().startsWith(q) ||
            (p.name || "").toLowerCase().includes(q)
          ));
          if (match) {
            this.addToCart(match.id);
            window.showToast(`⚡ Added "${match.name}" to cart`, "success");
            search.value = "";
            this.searchQuery = "";
            if (clearSearchBtn) clearSearchBtn.style.display = "none";
            this.renderProducts();
          } else {
            window.showToast(`No product matching "${q}"`, "warning");
          }
        }
      };
    }

    if (clearSearchBtn) {
      clearSearchBtn.onclick = () => {
        if (search) {
          search.value = "";
          this.searchQuery = "";
          clearSearchBtn.style.display = "none";
          this.renderProducts();
          search.focus();
        }
      };
    }

    // 2. Clear Cart trigger
    const clearCartBtn = document.getElementById("btn-clear-cart-trigger");
    if (clearCartBtn) {
      clearCartBtn.onclick = () => {
        if (this.cart.length > 0) {
          this.cart = [];
          this.renderCart();
          const noteInput = document.getElementById("order-kitchen-note");
          if (noteInput) noteInput.value = "";
          const cashInput = document.getElementById("cash-received-input");
          if (cashInput) cashInput.value = "";
          window.showToast("Cart cleared for new bill.", "info");
        }
      };
    }

    // 3. Discount inputs recalculate
    const discInput = document.getElementById("bill-discount-input");
    if (discInput) {
      discInput.oninput = () => this.calculateBillTotals();
    }

    // 4. GST checkbox check recalculate & state memory
    const taxCheck = document.getElementById("tax-enable-checkbox");
    if (taxCheck) {
      taxCheck.onchange = () => {
        localStorage.setItem("cc_pos_tax_enabled", taxCheck.checked);
        this.calculateBillTotals();
      };
    }

    // 5. Order Type selection (Header buttons)
    const dinein = document.getElementById("type-dinein");
    const takeaway = document.getElementById("type-takeaway");
    const delivery = document.getElementById("type-delivery");
    const tableBox = document.getElementById("header-table-box");

    const setOrderType = (type) => {
      this.orderType = type;
      [dinein, takeaway, delivery].forEach(b => {
        if (b) b.classList.toggle("active", b.id === `type-${type.toLowerCase().replace(/[^a-z]/g, "")}`);
      });
      if (tableBox) {
        tableBox.style.display = type === "Dine-in" ? "flex" : "none";
        if (type === "Dine-in") {
          const tInput = document.getElementById("pos-table-input");
          if (tInput && !tInput.value.trim()) {
            this.setQuickTable("T-1");
          }
        }
      }
    };

    if (dinein) dinein.onclick = () => setOrderType("Dine-in");
    if (takeaway) takeaway.onclick = () => setOrderType("Takeaway");
    if (delivery) delivery.onclick = () => setOrderType("Delivery");

    // Table input sync with chips
    const tableInput = document.getElementById("pos-table-input");
    if (tableInput) {
      tableInput.oninput = (e) => {
        const val = e.target.value.trim().toUpperCase().replace("-", "");
        const chips = document.querySelectorAll(".pos-table-chip");
        chips.forEach(chip => {
          chip.classList.toggle("active", chip.textContent.trim().toUpperCase() === val);
        });
      };
    }

    // 5c. Keydown keyboard hotkeys shortcuts listener
    if (this.handleKeydown) {
      document.removeEventListener("keydown", this.handleKeydown);
    }

    this.handleKeydown = (e) => {
      const searchEl = document.getElementById("pos-search");
      if (!searchEl || !searchEl.isConnected) return;

      // Focus search with Ctrl+K or "/"
      if ((e.key === "/" || (e.ctrlKey && (e.key === "k" || e.key === "K"))) && document.activeElement !== searchEl && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
        e.preventDefault();
        searchEl.focus();
        searchEl.select();
      }
      // F1 for New Bill
      if (e.key === "F1") {
        e.preventDefault();
        const btn = document.getElementById("btn-clear-cart-trigger");
        if (btn) btn.click();
      }
      // F2 for Custom Open Item
      if (e.key === "F2") {
        e.preventDefault();
        this.openCustomItemModal();
      }
      // F3 to hold cart
      if (e.key === "F3") {
        e.preventDefault();
        this.holdCurrentCart();
      }
      // F4 to open held orders
      if (e.key === "F4") {
        e.preventDefault();
        this.showHeldOrdersModal();
      }
      // Ctrl+B or F8 to place order and print bill
      if (e.key === "F8" || (e.ctrlKey && (e.key === "b" || e.key === "B"))) {
        e.preventDefault();
        this.processCheckout(false);
      }
      // F9 for Kitchen KOT
      if (e.key === "F9") {
        e.preventDefault();
        this.printKitchenKOT();
      }
      // Alt + C to clear cart
      if (e.altKey && (e.key === "c" || e.key === "C")) {
        e.preventDefault();
        const btn = document.getElementById("btn-clear-cart-trigger");
        if (btn) btn.click();
      }
      // Alt + 1, 2, 3 for Order Types
      if (e.altKey && e.key === "1") {
        e.preventDefault();
        setOrderType("Dine-in");
      }
      if (e.altKey && e.key === "2") {
        e.preventDefault();
        setOrderType("Takeaway");
      }
      if (e.altKey && e.key === "3") {
        e.preventDefault();
        setOrderType("Delivery");
      }
      // ? for Hotkeys Guide
      if (e.key === "?" && document.activeElement !== searchEl && document.activeElement.tagName !== "INPUT") {
        e.preventDefault();
        this.showHotkeysModal();
      }
      // Escape to clear search query
      if (e.key === "Escape" && document.activeElement === searchEl) {
        searchEl.value = "";
        this.searchQuery = "";
        this.renderProducts();
        searchEl.blur();
      }
    };
    document.addEventListener("keydown", this.handleKeydown);

    // 6. Payment Modes click select
    const pUpi = document.getElementById("pay-upi");
    const pCash = document.getElementById("pay-cash");
    const pSwiggy = document.getElementById("pay-swiggy");
    const pZomato = document.getElementById("pay-zomato");
    const cashDrawer = document.getElementById("cash-tender-drawer");
    const upiBox = document.getElementById("pos-onscreen-upi-box");

    const selectPayment = (btn, mode) => {
      [pUpi, pCash, pSwiggy, pZomato].forEach(b => {
        if (b) b.classList.remove("active");
      });
      if (btn) btn.classList.add("active");
      const wasAgg = this.selectedPayment === "Swiggy" || this.selectedPayment === "Zomato";
      const isAgg = mode === "Swiggy" || mode === "Zomato";
      if (isAgg && !wasAgg && this.orderType !== "Delivery") {
        this._prevOrderTypeBeforeAgg = this.orderType;
        setOrderType("Delivery");
      } else if (!isAgg && wasAgg && this._prevOrderTypeBeforeAgg) {
        setOrderType(this._prevOrderTypeBeforeAgg);
        this._prevOrderTypeBeforeAgg = null;
      }
      this.selectedPayment = mode;

      if (cashDrawer) {
        cashDrawer.style.display = mode === "Cash" ? "block" : "none";
        if (mode === "Cash") this.calcChangeReturn();
      }

      if (upiBox) {
        upiBox.style.display = mode === "UPI" ? "flex" : "none";
        if (mode === "UPI") {
          const totEl = document.getElementById("bill-total");
          const net = parseFloat(totEl ? totEl.textContent.replace(/[^0-9.]/g, "") : 0) || 0;
          this.updateScreenUpiQr(net);
        }
      }

      this.updateAggregatorInfoBox();
    };

    if (pUpi) pUpi.onclick = () => selectPayment(pUpi, "UPI");
    if (pCash) pCash.onclick = () => selectPayment(pCash, "Cash");
    if (pSwiggy) pSwiggy.onclick = () => selectPayment(pSwiggy, "Swiggy");
    if (pZomato) pZomato.onclick = () => selectPayment(pZomato, "Zomato");

    // 7. Checkout Process Confirmation modal & Save Order triggers
    const checkoutBtn = document.getElementById("btn-checkout-trigger");
    if (checkoutBtn) {
      checkoutBtn.onclick = () => this.processCheckout(false);
    }

    const btnSave = document.getElementById("btn-save-order-trigger");
    if (btnSave) {
      btnSave.onclick = () => this.processCheckout(true);
    }

    // 8. Customer Autofill listeners
    const nameInput = document.getElementById("cust-name");
    const phoneInput = document.getElementById("cust-phone");

    if (nameInput) {
      nameInput.addEventListener("input", () => {
        const val = nameInput.value.trim();
        if (val.toLowerCase() === "walk-in customer" || val.length < 2) return;

        const orders = window.db.get("orders") || [];
        const match = orders.find(o => o.customerName && o.customerName.trim().toLowerCase() === val.toLowerCase() && o.customerPhone);
        if (match && phoneInput) {
          phoneInput.value = match.customerPhone;
        }
      });
    }

    if (phoneInput) {
      phoneInput.addEventListener("input", (e) => {
        let val = e.target.value.replace(/\D/g, "");
        if (val.length > 10) val = val.substring(0, 10);
        e.target.value = val;

        this.lookupCustomerCRM(val);

        if (!val || val.length < 4) return;

        const orders = window.db.get("orders") || [];
        const match = orders.find(o => o.customerPhone && o.customerPhone.trim() === val);
        if (match && nameInput && (!nameInput.value || nameInput.value === "Walk-in Customer")) {
          nameInput.value = match.customerName;
        }
      });
    }
  },

  setQuickDiscount(val) {
    const discInput = document.getElementById("bill-discount-input");
    if (val === "50flat") {
      this.discountMode = "flat";
      this.discountFlatVal = 50;
      if (discInput) discInput.value = 50;
    } else {
      this.discountMode = "percent";
      this.discountFlatVal = 0;
      this.setDiscountReason("Regular VIP");
      const num = Number(val) || 0;
      if (discInput) discInput.value = num;
    }

    const chips = document.querySelectorAll(".cart-discount-chip");
    chips.forEach(chip => {
      const d = chip.getAttribute("data-discount");
      chip.classList.toggle("active", String(d) === String(val));
    });

    this.calculateBillTotals();
  },

  setCashTender(val, btnEl) {
    const cashInput = document.getElementById("cash-received-input");
    if (!cashInput) return;
    if (val === "exact") {
      const totalEl = document.getElementById("bill-total");
      const totalNum = parseFloat(totalEl ? totalEl.textContent.replace(/[^0-9.]/g, "") : 0) || 0;
      cashInput.value = Math.ceil(totalNum);
    } else {
      cashInput.value = val;
    }
    document.querySelectorAll(".cash-chip").forEach(c => c.classList.remove("active"));
    if (btnEl) {
      btnEl.classList.add("active");
    } else {
      const match = document.querySelector(`.cash-chip[data-tender="${val}"]`);
      if (match) match.classList.add("active");
    }
    this.calcChangeReturn();
  },

  calcChangeReturn() {
    const cashInput = document.getElementById("cash-received-input");
    const changeEl = document.getElementById("cash-change-return");
    const totalEl = document.getElementById("bill-total");
    if (!cashInput || !changeEl || !totalEl) return;

    const totalNum = parseFloat(totalEl.textContent.replace(/[^0-9.]/g, "")) || 0;
    const received = parseFloat(cashInput.value) || 0;
    const change = Math.max(0, received - totalNum);

    if (received >= totalNum && totalNum > 0) {
      changeEl.textContent = `Change to Return: ₹${change.toFixed(2)}`;
      changeEl.style.color = "#059669";
      changeEl.style.fontWeight = "850";
    } else if (received > 0) {
      changeEl.textContent = `Amount Due: ₹${(totalNum - received).toFixed(2)}`;
      changeEl.style.color = "#dc2626";
      changeEl.style.fontWeight = "850";
    } else {
      changeEl.textContent = `Change: ₹0.00`;
      changeEl.style.color = "var(--text-muted)";
      changeEl.style.fontWeight = "700";
    }
  },

  // Open Custom Item Modal (F2)
  openCustomItemModal() {
    const formHtml = `
      <div style="display: flex; flex-direction: column; gap: 12px; font-size: 13px;">
        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label" for="custom-item-name" style="font-weight: 700; margin-bottom: 4px;">Item Description / Service Title *</label>
          <input type="text" id="custom-item-name" class="form-input" placeholder="e.g. Special Shake, Catering Parcel, Extra Salad" style="height: 38px; border-radius: 10px;" required>
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="custom-item-price" style="font-weight: 700; margin-bottom: 4px;">Selling Price (₹) *</label>
            <input type="number" id="custom-item-price" class="form-input" placeholder="e.g. 60" min="1" step="any" style="height: 38px; font-weight: 800; font-size: 14px; border-radius: 10px;" required>
          </div>
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="custom-item-qty" style="font-weight: 700; margin-bottom: 4px;">Quantity</label>
            <input type="number" id="custom-item-qty" class="form-input" value="1" min="1" style="height: 38px; font-weight: 800; border-radius: 10px;">
          </div>
        </div>
      </div>
    `;

    window.customModal.show({
      title: "Add Custom Open Item / Service (F2)",
      bodyHtml: formHtml,
      confirmText: "Add to Current Bill",
      onConfirm: () => {
        const name = document.getElementById("custom-item-name").value.trim();
        const price = Number(document.getElementById("custom-item-price").value);
        const qty = Number(document.getElementById("custom-item-qty").value) || 1;

        if (!name || isNaN(price) || price <= 0) {
          window.showToast("Please enter valid item description and price.", "error");
          return false;
        }

        const customId = "custom-" + Date.now();
        const estCost = Math.round(price * 0.32 * 100) / 100;
        this.cart.push({
          productId: customId,
          name: name,
          price: price,
          costPrice: estCost,
          quantity: qty,
          category: "custom",
          addons: [],
          note: ""
        });

        this.renderCart();
        window.showToast(`Added custom item "${name}" (₹${price})`, "success");
        return true;
      }
    });
  },

  // Open Toppings / Addons Modal for a Cart Item (or Combo Customizer)
  openItemAddonModal(id) {
    const item = this.findCartItem(id);
    if (!item) return;

    const products = window.db ? (window.db.get("products") || []) : [];
    const product = products.find(p => p.id === item.productId) || { id: item.productId, name: item.name, price: item.price, category: item.category };

    // If this item is a combo meal, open the full Combo Customizer Builder!
    if (this.isComboProduct(item) || this.isComboProduct(product)) {
      this.openComboSelectionModal(product, item);
      return;
    }

    item.addons = item.addons || [];

    const availableAddons = this.getAvailableAddons();

    const bodyHtml = `
      <div style="display: flex; flex-direction: column; gap: 10px; font-size: 13px;">
        <div style="font-size: 12px; color: var(--text-muted);">
          Select toppings and preparation upgrades for <strong style="color: #2563eb;">${item.name}</strong>:
        </div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${availableAddons.map(add => {
      const isChecked = item.addons.some(a => a.id === add.id);
      return `
              <label style="display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 1px solid var(--border-color); padding: 8px 12px; border-radius: 10px; cursor: pointer;">
                <span style="display: flex; align-items: center; gap: 8px; font-weight: 700; color: var(--text-dark);">
                  <input type="checkbox" class="addon-chk" data-id="${add.id}" data-name="${add.name}" data-price="${add.price}" data-cost="${add.costPrice || 0}" ${isChecked ? 'checked' : ''}>
                  ${add.name}
                </span>
                <span style="font-weight: 800; color: #2563eb;">${add.price > 0 ? `+₹${add.price}` : 'Free'}</span>
              </label>
            `;
    }).join("")}
        </div>
      </div>
    `;

    window.customModal.show({
      title: `Customize Item - ${item.name}`,
      bodyHtml: bodyHtml,
      confirmText: "Save Customization",
      onConfirm: () => {
        const selected = [];
        document.querySelectorAll(".addon-chk:checked").forEach(chk => {
          selected.push({
            id: chk.getAttribute("data-id"),
            name: chk.getAttribute("data-name"),
            price: Number(chk.getAttribute("data-price")) || 0,
            costPrice: Number(chk.getAttribute("data-cost")) || 0
          });
        });
        item.addons = selected;
        this.renderCart();
        window.showToast("Customization updated.", "success");
        return true;
      }
    });
  },

  // Show Keyboard Shortcuts Cheatsheet
  showHotkeysModal() {
    const hotkeysHtml = `
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 12.5px;">
        <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px;">
          <div style="font-weight: 800; color: #2563eb; margin-bottom: 6px;"><i class="fa-solid fa-keyboard"></i> Navigation & Search</div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>Focus Search:</span> <kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">Ctrl+K</kbd> / <kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">/</kbd></div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>Clear Search:</span> <kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">Esc</kbd></div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>Toggle Fullscreen:</span> <kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">F11</kbd></div>
        </div>
        <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px;">
          <div style="font-weight: 800; color: #059669; margin-bottom: 6px;"><i class="fa-solid fa-cart-shopping"></i> Cart & Billing</div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>New Bill / Clear:</span> <kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">F1</kbd> / <kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">Alt+C</kbd></div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>Custom Open Item:</span> <kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">F2</kbd></div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>Hold / Park Order:</span> <kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">F3</kbd></div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>View Held Orders:</span> <kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">F4</kbd></div>
        </div>
        <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: 10px; padding: 10px; grid-column: 1 / -1;">
          <div style="font-weight: 800; color: #d97706; margin-bottom: 6px;"><i class="fa-solid fa-print"></i> Order Processing</div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>Place Order & Print Bill:</span> <kbd style="background:#2563eb; color:#fff; padding:2px 8px; border-radius:4px; font-weight:800;">Ctrl+B</kbd> / <kbd style="background:#2563eb; color:#fff; padding:2px 8px; border-radius:4px; font-weight:800;">F8</kbd></div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>Print Kitchen KOT:</span> <kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">F9</kbd></div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>Order Types:</span> <span><kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">Alt+1</kbd> Dine-In • <kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">Alt+2</kbd> Takeaway • <kbd style="background:#e2e8f0; padding:2px 6px; border-radius:4px; font-weight:800;">Alt+3</kbd> Delivery</span></div>
        </div>
      </div>
    `;

    window.customModal.show({
      title: "POS Terminal Keyboard Shortcuts (Hotkeys)",
      bodyHtml: hotkeysHtml,
      confirmText: "Got It",
      hideFooter: false,
      onConfirm: () => true
    });
  },

  printKitchenKOT() {
    if (this.cart.length === 0) {
      window.showToast("Cart is empty. Add items to print KOT.", "error");
      return;
    }
    const settings = window.db.get("settings") || {};
    const tableNo = document.getElementById("pos-table-input") ? document.getElementById("pos-table-input").value.trim() : "";
    const kitchenNote = document.getElementById("order-kitchen-note") ? document.getElementById("order-kitchen-note").value.trim() : "";
    const custName = document.getElementById("cust-name") ? document.getElementById("cust-name").value.trim() : "Walk-in";

    const dateObj = new Date();
    const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const kotHtml = `
      <div class="receipt-wrapper" style="font-family: monospace; padding: 10px; max-width: 72mm; margin: 0 auto; text-align: left;">
        <div style="text-align: center; border-bottom: 2px dashed #000; padding-bottom: 6px; margin-bottom: 6px;">
          <h2 style="margin: 0; font-size: 18px; font-weight: 900;">*** KITCHEN ORDER TICKET (KOT) ***</h2>
          <div style="font-size: 13px; font-weight: bold; margin-top: 2px;">${settings.restaurantName || "Crust & Chilly"}</div>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 12px; font-weight: bold; margin-bottom: 4px;">
          <span>Type: ${this.orderType} ${tableNo ? `(Table: ${tableNo})` : ''}</span>
          <span>Time: ${timeStr}</span>
        </div>
        <div style="font-size: 11px; margin-bottom: 6px;">Customer: ${custName}</div>
        <div style="border-bottom: 1px solid #000; margin-bottom: 6px;"></div>
        <table style="width: 100%; font-size: 12px; border-collapse: collapse;">
          <thead>
            <tr style="border-bottom: 1px dashed #000;">
              <th style="text-align: left; padding: 4px 0; width: 75%;">Item Description</th>
              <th style="text-align: right; padding: 4px 0; width: 25%;">Qty</th>
            </tr>
          </thead>
          <tbody>
            ${this.cart.map(item => {
      const addonsStr = (item.addons && item.addons.length > 0) ? ` (+ ${item.addons.map(a => a.name).join(", ")})` : "";
      const comboSubStr = item.comboChoices ? `
                <div style="font-size: 11px; font-weight: normal; margin-left: 4px; color: #333;">
                  ↳ <strong>${item.comboChoices.mainItem}</strong> + <strong>${item.comboChoices.beverage}</strong> + <strong>${item.comboChoices.side || 'Fries'}</strong>
                </div>
              ` : "";
      return `
                <tr style="border-bottom: 1px dotted #ccc;">
                  <td style="padding: 5px 0; font-weight: bold;">
                    ${item.name}${addonsStr}
                    ${comboSubStr}
                    ${item.note ? `<div style="font-size: 10px; font-style: italic; color: #555;">>> Note: ${item.note}</div>` : ''}
                  </td>
                  <td style="text-align: right; padding: 5px 0; font-size: 14px; font-weight: 900;">${item.quantity}</td>
                </tr>
              `;
    }).join("")}
          </tbody>
        </table>
        ${kitchenNote ? `
          <div style="margin-top: 8px; border: 1px dashed #000; padding: 4px; font-size: 11px; font-weight: bold;">
            SPECIAL NOTE: ${kitchenNote}
          </div>
        ` : ''}
        <div style="text-align: center; border-top: 2px dashed #000; margin-top: 10px; padding-top: 6px; font-size: 11px; font-weight: bold;">
          Total Qty: ${this.cart.reduce((s, i) => s + i.quantity, 0)} Items
        </div>
      </div>
    `;

    window.customModal.show({
      title: "Kitchen Order Ticket (KOT)",
      bodyHtml: kotHtml,
      confirmText: "Print KOT",
      cancelText: "Close",
      onConfirm: () => {
        const autoClose = () => {
          window.removeEventListener("afterprint", autoClose);
          setTimeout(() => {
            if (window.customModal) window.customModal.hide();
          }, 250);
        };
        window.addEventListener("afterprint", autoClose);
        window.print();
        return false;
      }
    });
  },

  async processCheckout(skipPrint = false, bypassStockCheck = false, bypassMarginGuard = false) {
    if (this._checkoutBusy) return;
    if (this.cart.length === 0) {
      window.showToast("Cannot place order. The cart is empty.", "error");
      return;
    }

    this._checkoutBusy = true;
    const checkoutBtnEl = document.getElementById("btn-checkout-trigger");
    const saveBtnEl = document.getElementById("btn-save-order-trigger");
    if (checkoutBtnEl) checkoutBtnEl.disabled = true;
    if (saveBtnEl) saveBtnEl.disabled = true;

    try {

    const customerName = document.getElementById("cust-name").value.trim() || "Walk-in Customer";
    const customerPhone = document.getElementById("cust-phone").value.trim() || "";
    const tableNoVal = document.getElementById("pos-table-input") ? document.getElementById("pos-table-input").value.trim() : "";
    const kitchenNoteVal = document.getElementById("order-kitchen-note") ? document.getElementById("order-kitchen-note").value.trim() : "";

    if (customerPhone && customerPhone.length !== 10) {
      window.showToast("Customer phone number must be exactly 10 digits.", "error");
      return;
    }

    const discountVal = Number(document.getElementById("bill-discount-input").value) || 0;
    const gstEnabled = document.getElementById("tax-enable-checkbox").checked;

    let subtotal = 0;
    const productsList = window.db ? (window.db.get("products") || []) : [];
    const costMap = (window.db && typeof window.db.getProductCostMap === "function") ? window.db.getProductCostMap() : {};

    const formattedItems = this.cart.map(item => {
      const addonsCost = (item.addons || []).reduce((sum, a) => sum + (Number(a.price) || 0), 0);
      const unitPriceWithAddons = item.price + addonsCost;
      const lineTotal = unitPriceWithAddons * item.quantity;
      subtotal += lineTotal;

      let displayName = item.name;
      if (item.comboChoices) {
              displayName += ` [${item.comboChoices.mainItem} + ${item.comboChoices.beverage}]`;
      }
      if (item.addons && item.addons.length > 0) {
        displayName += ` (+ ${item.addons.map(a => a.name).join(", ")})`;
      }

      const prod = productsList.find(p => p.id === item.productId || p.name === item.name);
      const cleanKey = String(item.name || "").trim().toLowerCase();
      const costInfo = (item.productId && costMap[item.productId]) || costMap[cleanKey];
      const baseUnitCost = (item.costPrice !== undefined && item.costPrice !== null && !isNaN(item.costPrice) && Number(item.costPrice) >= 0)
        ? Number(item.costPrice)
        : (prod && prod.costPrice !== undefined && prod.costPrice !== null ? Number(prod.costPrice) : (costInfo ? costInfo.costPrice : Math.round(item.price * 0.32 * 100) / 100));
      const addonsCostPrice = this.getAddonsCostTotal(item.addons);
      const unitCost = Math.round((baseUnitCost + addonsCostPrice) * 100) / 100;

      return {
        productId: item.productId,
        name: displayName,
        price: unitPriceWithAddons,
        costPrice: unitCost,
        addons: item.addons || [],
        quantity: item.quantity,
        category: item.category,
        lineTotal: lineTotal,
        note: item.note || "",
        comboChoices: item.comboChoices || null
      };
    });

    const settings = window.db.get("settings") || {};
    const gstRate = settings.gstPercentage || 5;

    let flatDiscountAmount = 0;
    if (this.discountMode === "flat") {
      flatDiscountAmount = Math.min(subtotal, this.discountFlatVal || 50);
    } else {
      const discountPercent = Math.min(100, Math.max(0, discountVal));
      flatDiscountAmount = Math.round(subtotal * (discountPercent / 100) * 100) / 100;
    }

    // Discount Margin Guard: Warn before selling below food cost
    if (!bypassMarginGuard && flatDiscountAmount > 0) {
      const guard = this.getCartMarginAnalysis(subtotal, flatDiscountAmount);
      if (guard.netMargin < 0 && window.customModal) {
        window.customModal.show({
          title: "Discount Margin Guard Alert",
          bodyHtml: `
            <div style="background: #fef2f2; border: 1px solid #fca5a5; border-radius: 10px; padding: 12px; color: #991b1b; font-size: 13px; line-height: 1.5; margin-bottom: 10px;">
              <strong><i class="fa-solid fa-triangle-exclamation"></i> This discount causes a net loss!</strong><br>
              Bill Subtotal: <strong>₹${subtotal.toFixed(2)}</strong><br>
              Discount Applied: <strong>-₹${flatDiscountAmount.toFixed(2)}</strong><br>
              Item Food Cost: <strong>₹${guard.totalCost.toFixed(2)}</strong><br>
              Resulting Loss: <strong style="color: #dc2626;">-₹${Math.abs(guard.netMargin).toFixed(2)}</strong>
            </div>
            <div style="font-size: 12.5px; color: var(--text-dark); font-weight: 700;">
              Maximum break-even discount for this cart is <strong>₹${guard.maxSafeDiscount}</strong>. Do you still want to place this order?
            </div>
          `,
          confirmText: "Allow Loss & Place Order",
          cancelText: "Cancel & Adjust Discount",
          onConfirm: () => {
            this.processCheckout(skipPrint, bypassStockCheck, true);
            return true;
          }
        });
        return;
      }
    }

    const netBeforeTax = Math.max(0, subtotal - flatDiscountAmount);
    const taxVal = gstEnabled ? Math.round(netBeforeTax * (gstRate / 100) * 100) / 100 : 0;
    let netTotal = netBeforeTax + taxVal;

    if (this.roundOffEnabled && netTotal > 0) {
      netTotal = Math.round(netTotal);
    }

    const isAggOrder = this.selectedPayment === "Swiggy" || this.selectedPayment === "Zomato";

    // Reserve atomic Order & Token number BEFORE creating & printing so printed numbers never change
    const reserved = (typeof window.db.reserveOrderNumbersBeforeCreate === "function")
      ? await window.db.reserveOrderNumbersBeforeCreate()
      : { orderNumber: undefined, tokenNumber: undefined };

    // Call database create transaction
    const response = window.db.createOrder({
      customerName: customerName,
      customerPhone: customerPhone,
      items: formattedItems,
      subtotal: subtotal,
      discount: flatDiscountAmount,
      discountReason: flatDiscountAmount > 0 ? (this.selectedDiscountReason || "Regular VIP") : "",
      bogoDiscount: 0,
      tax: taxVal,
      total: netTotal,
      type: isAggOrder ? "Delivery" : this.orderType,
      tableNumber: (!isAggOrder && this.orderType === "Dine-in") ? tableNoVal : "",
      notes: kitchenNoteVal,
      paymentMethod: this.selectedPayment,
      isAggregator: isAggOrder,
      platform: isAggOrder ? this.selectedPayment : null,
      splitDetails: null,
      reservedOrderNumber: reserved && reserved.orderNumber,
      reservedTokenNumber: reserved && reserved.tokenNumber
    }, bypassStockCheck);

    if (response.success) {
      // Audio completely silenced across application
      const cogsRounded = Math.round(Number(response.order.totalCOGS) || 0);
      window.showToast(
        isAggOrder
          ? `${this.selectedPayment} #${response.order.orderNumber} sent to KDS (Food Cost ₹${cogsRounded} added; excluded from Sales/Bills)`
          : `Order #${response.order.orderNumber} successfully processed!`,
        "success"
      );
      if (window.businessIntel && typeof window.businessIntel.sendOrderPushAlert === "function") {
        window.businessIntel.sendOrderPushAlert(response.order);
      }

      // Trigger printable receipt / KOT modal (default to KOT slip for Swiggy/Zomato)
      if (!skipPrint) {
        this.showReceiptModal(response.order, true, isAggOrder ? "kot" : "both");
      }

      // Clear Cart state
      this.cart = [];
      document.getElementById("cust-name").value = "Walk-in Customer";
      document.getElementById("cust-phone").value = "";
      document.getElementById("bill-discount-input").value = "0";
      this.discountMode = "percent";
      this.discountFlatVal = 0;
      this.setDiscountReason("Regular VIP");
      const crmBanner = document.getElementById("pos-cust-crm-banner");
      if (crmBanner) crmBanner.style.display = "none";
      const noteInput = document.getElementById("order-kitchen-note");
      if (noteInput) noteInput.value = "";
      const cashInput = document.getElementById("cash-received-input");
      if (cashInput) cashInput.value = "";
      this.renderCart();
      this.renderTableChips();
      this.populateCustomerAutocompletes();
      this.refreshHeaderShiftStats();
      if (window.updateSidebarSummary) {
        window.updateSidebarSummary();
      }
    } else {
      const missingHtml = response.details.map(d => `<li><strong>${d.name}</strong>: Current stock is ${Math.round(d.current)} ${d.unit}, but order needs ${Math.round(d.needed)} ${d.unit}.</li>`).join("");

      window.customModal.show({
        title: "Stock Allocation Alert",
        bodyHtml: `
          <div style="color: #ff9f0a; margin-bottom: 12px; font-weight: 600;">
            <i class="fa-solid fa-triangle-exclamation"></i> Insufficient raw material ingredients for some items:
          </div>
          <ul style="padding-left: 20px; font-size: 13px; line-height: 1.6; color: var(--text-muted); margin-bottom: 12px;">
            ${missingHtml}
          </ul>
          <div style="font-weight: 600; font-size: 13px; color: var(--text-dark);">
            Do you want to override and place the order anyway?
          </div>
        `,
        confirmText: "Place Order Anyway",
        cancelText: "Cancel & Refill",
        onConfirm: () => {
          this.processCheckout(skipPrint, true);
        }
      });
    }
    } finally {
      this._checkoutBusy = false;
      if (checkoutBtnEl) checkoutBtnEl.disabled = false;
      if (saveBtnEl) saveBtnEl.disabled = false;
    }
  },

  currentReceiptOrder: null,
  currentReceiptTab: "bill",
  isPrintingSequence: false,

  printSeparately(shouldCloseModal = true) {
    if (this.isPrintingSequence) return;
    this.isPrintingSequence = true;

    const safetyTimer = setTimeout(() => {
      this.isPrintingSequence = false;
      if (shouldCloseModal && window.customModal) {
        window.customModal.hide();
      }
    }, 20000);

    this.switchReceiptTab("bill");

    let firstPrintCompleted = false;

    const handleFirstPrintCompleted = () => {
      window.removeEventListener("afterprint", handleFirstPrintCompleted);
      if (firstPrintCompleted) return;
      firstPrintCompleted = true;

      // Small delay before preparing KOT ticket and opening KOT print dialog
      setTimeout(() => {
        this.switchReceiptTab("kot");

        setTimeout(() => {
          let secondPrintCompleted = false;
          const handleSecondPrintCompleted = () => {
            window.removeEventListener("afterprint", handleSecondPrintCompleted);
            if (secondPrintCompleted) return;
            secondPrintCompleted = true;
            clearTimeout(safetyTimer);
            this.isPrintingSequence = false;

            // Revert tab and automatically close the receipt modal (image 3)
            setTimeout(() => {
              this.switchReceiptTab("bill");
              if (shouldCloseModal && window.customModal) {
                window.customModal.hide();
              }
            }, 300);
          };

          window.addEventListener("afterprint", handleSecondPrintCompleted);

          try {
            window.print();
          } catch (e2) {
            console.error("KOT print error:", e2);
            clearTimeout(safetyTimer);
            this.isPrintingSequence = false;
            if (shouldCloseModal && window.customModal) {
              window.customModal.hide();
            }
          }
        }, 200);
      }, 450);
    };

    window.addEventListener("afterprint", handleFirstPrintCompleted);

    setTimeout(() => {
      try {
        window.print();
      } catch (e1) {
        console.error("Customer Bill print error:", e1);
        clearTimeout(safetyTimer);
        this.isPrintingSequence = false;
        if (shouldCloseModal && window.customModal) {
          window.customModal.hide();
        }
      }
    }, 120);
  },

  switchReceiptTab(tab) {
    this.currentReceiptTab = tab;
    const billSec = document.getElementById("receipt-section-bill");
    const kotSec = document.getElementById("receipt-section-kot");
    const tearSec = document.getElementById("receipt-section-tear");
    const btnBill = document.getElementById("btn-tab-bill");
    const btnKot = document.getElementById("btn-tab-kot");
    const btnBoth = document.getElementById("btn-tab-both");
    const modalConfirmBtn = document.getElementById("modal-submit-btn");

    if (!billSec || !kotSec) return;

    [btnBill, btnKot, btnBoth].forEach(b => {
      if (b) {
        b.style.background = "#f1f5f9";
        b.style.color = "#475569";
        b.style.borderColor = "#cbd5e1";
        b.style.fontWeight = "600";
      }
    });

    if (tab === "bill") {
      billSec.style.display = "block";
      kotSec.style.display = "none";
      if (tearSec) tearSec.style.display = "none";
      if (btnBill) {
        btnBill.style.background = "#2563eb";
        btnBill.style.color = "#fff";
        btnBill.style.borderColor = "#2563eb";
        btnBill.style.fontWeight = "800";
      }
      if (modalConfirmBtn) modalConfirmBtn.innerHTML = '<i class="fa-solid fa-print"></i> Print Bill';
    } else if (tab === "kot") {
      billSec.style.display = "none";
      kotSec.style.display = "block";
      if (tearSec) tearSec.style.display = "none";
      if (btnKot) {
        btnKot.style.background = "#2563eb";
        btnKot.style.color = "#fff";
        btnKot.style.borderColor = "#2563eb";
        btnKot.style.fontWeight = "800";
      }
      if (modalConfirmBtn) modalConfirmBtn.innerHTML = '<i class="fa-solid fa-fire-burner"></i> Print Kitchen KOT';
    } else if (tab === "both") {
      billSec.style.display = "block";
      kotSec.style.display = "block";
      if (tearSec) tearSec.style.display = "block";
      if (btnBoth) {
        btnBoth.style.background = "#2563eb";
        btnBoth.style.color = "#fff";
        btnBoth.style.borderColor = "#2563eb";
        btnBoth.style.fontWeight = "800";
      }
      if (modalConfirmBtn) modalConfirmBtn.innerHTML = '<i class="fa-solid fa-copy"></i> Print Both (Separate Prints)';
    }
  },

  shareReceiptWhatsApp(order) {
    if (!order) order = this.currentReceiptOrder;
    if (!order) return;
    const settings = window.db.get("settings") || {};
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
          const allOrders = window.db.get("orders") || [];
          const idx = allOrders.findIndex(o => o.id === order.id);
          if (idx !== -1) {
            allOrders[idx].customerPhone = order.customerPhone;
            window.db.set("orders", allOrders);
          }
          this.shareReceiptWhatsApp(order);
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
      + `Thank you for visiting *${encodeURIComponent(shopName)}*! Enjoy your meal!`;

    const waUrl = `https://wa.me/${phone}?text=${message}`;
    window.open(waUrl, "_blank");
  },

  showReceiptModal(order, autoPrint = false, defaultTab = "both") {
    this.currentReceiptOrder = order;
    this.currentReceiptTab = defaultTab;
    const settings = window.db.get("settings") || {};

    const dateObj = new Date(order.createdAt);
    const dd = String(dateObj.getDate()).padStart(2, '0');
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const yy = String(dateObj.getFullYear()).slice(-2);
    const orderDate = `${dd}/${mm}/${yy}`;

    const hh = String(dateObj.getHours()).padStart(2, '0');
    const min = String(dateObj.getMinutes()).padStart(2, '0');
    const orderTime = `${hh}:${min}`;

    const currentUser = window.db.getCurrentUser() || { name: "biller" };
    const cashierName = currentUser.name.split(' ')[0];
    const tokenNo = String(order.tokenNumber || 1).padStart(2, '0');
    const totalQty = (order.items || []).reduce((sum, item) => sum + item.quantity, 0);

    const upiId = settings.upiId || "7487980840@okbizaxis";
    const upiUrl = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(settings.restaurantName || "Crust & Chilly")}&am=${Number(order.total || 0).toFixed(2)}&cu=INR&tn=Order${order.orderNumber}`;

    const modalHtml = `
      <div class="receipt-tabs-toolbar no-print" style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid var(--border-color); flex-wrap: wrap;">
        <div style="display: flex; gap: 6px;">
          <button id="btn-tab-bill" type="button" onclick="views.pos.switchReceiptTab('bill')" style="padding: 6px 12px; border-radius: 8px; border: 1.5px solid ${defaultTab === 'bill' ? '#2563eb' : '#cbd5e1'}; background: ${defaultTab === 'bill' ? '#2563eb' : '#f1f5f9'}; color: ${defaultTab === 'bill' ? '#fff' : '#475569'}; font-size: 12px; font-weight: ${defaultTab === 'bill' ? '800' : '600'}; cursor: pointer;">
            <i class="fa-solid fa-receipt"></i> Customer Bill
          </button>
          <button id="btn-tab-kot" type="button" onclick="views.pos.switchReceiptTab('kot')" style="padding: 6px 12px; border-radius: 8px; border: 1.5px solid ${defaultTab === 'kot' ? '#2563eb' : '#cbd5e1'}; background: ${defaultTab === 'kot' ? '#2563eb' : '#f1f5f9'}; color: ${defaultTab === 'kot' ? '#fff' : '#475569'}; font-size: 12px; font-weight: ${defaultTab === 'kot' ? '800' : '600'}; cursor: pointer;">
            <i class="fa-solid fa-fire-burner"></i> Kitchen KOT
          </button>
          <button id="btn-tab-both" type="button" onclick="views.pos.switchReceiptTab('both')" style="padding: 6px 12px; border-radius: 8px; border: 1.5px solid ${defaultTab === 'both' ? '#2563eb' : '#cbd5e1'}; background: ${defaultTab === 'both' ? '#2563eb' : '#f1f5f9'}; color: ${defaultTab === 'both' ? '#fff' : '#475569'}; font-size: 12px; font-weight: ${defaultTab === 'both' ? '800' : '600'}; cursor: pointer;" title="Prints Customer Bill first, then Kitchen KOT as separate prints">
            <i class="fa-solid fa-copy"></i> Both (Separate Prints)
          </button>
        </div>
        <div>
          <button type="button" onclick="views.pos.shareReceiptWhatsApp()" style="padding: 6px 12px; border-radius: 8px; border: 1.5px solid #16a34a; background: #dcfce7; color: #15803d; font-size: 12px; font-weight: 800; cursor: pointer; display: flex; align-items: center; gap: 6px;">
            <i class="fa-brands fa-whatsapp" style="font-size: 14px;"></i> WhatsApp
          </button>
        </div>
      </div>

      <div class="receipt-wrapper" id="receipt-printable-content">
        <!-- Customer Bill Section -->
        <div id="receipt-section-bill" style="display: ${defaultTab === 'kot' ? 'none' : 'block'};">
          <img src="logo.jpg" alt="Logo" class="receipt-logo" onerror="this.style.display='none'">
          
          <div class="receipt-header">
            <div class="receipt-title">${settings.restaurantName || "Crust & Chilly"}</div>
            <div class="receipt-subtitle">${settings.address || "Shop No. 09, Shree Sanidhya Flora, Near Turquoise BLU Road, Shela, Ahmedabad - 380057, Gujarat"}</div>
            <div class="receipt-subtitle">Phone: ${settings.phone || "+91 9664870840"}</div>
          </div>
          
          <div class="receipt-dotted-line"></div>
          
          <div class="receipt-meta">
            <div style="font-weight: bold; margin-bottom: 4px;">Name: ${window.escapeHtml(order.customerName || "Walk-in Customer")}</div>
            ${order.customerPhone ? `<div style="font-weight: bold; margin-bottom: 4px;">Phone: ${window.escapeHtml(order.customerPhone)}</div>` : ""}
            <div class="receipt-dotted-line" style="margin: 4px 0;"></div>
            <div class="receipt-meta-row">
              <span>Date: ${orderDate}</span>
              <span style="font-weight: bold;">${order.tableNumber ? `${window.escapeHtml(order.type)} (${window.escapeHtml(order.tableNumber)})` : window.escapeHtml(order.type)}</span>
            </div>
            <div class="receipt-meta-row">
              <span>Time: ${orderTime}</span>
              <span></span>
            </div>
            <div class="receipt-meta-row">
              <span>Cashier: ${window.escapeHtml(cashierName)}</span>
              <span>Bill No.: ${window.escapeHtml(order.orderNumber)}</span>
            </div>
            <div class="receipt-token-no">Token No.: ${tokenNo}</div>
          </div>
          
          <div class="receipt-dotted-line"></div>
          
          <table class="receipt-table">
            <thead>
              <tr>
                <th style="width: 46%; text-align: left;">Item</th>
                <th style="width: 12%; text-align: center;">Qty</th>
                <th style="width: 20%; text-align: right;">Price</th>
                <th style="width: 22%; text-align: right;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${(order.items || []).map(item => {
      const linePrice = Number(item.price || 0).toFixed(2);
      const lineAmt = Number(item.lineTotal || (item.price * item.quantity)).toFixed(2);
      return `
                  <tr>
                    <td style="text-align: left;">
                      <span class="receipt-item-name">${window.escapeHtml(item.name)}</span>
                    </td>
                    <td style="text-align: center; white-space: nowrap !important;">${item.quantity}</td>
                    <td style="text-align: right; white-space: nowrap !important;">${linePrice}</td>
                    <td style="text-align: right; white-space: nowrap !important; font-weight: 700;">${lineAmt}</td>
                  </tr>
                `;
    }).join("")}
            </tbody>
          </table>
          
          <div class="receipt-dotted-line"></div>
          
          <div class="receipt-totals">
            <div class="receipt-total-line">
              <span>Total Qty: ${totalQty}</span>
              <span>Sub Total: ₹${Number(order.subtotal || 0).toFixed(2)}</span>
            </div>
            
            ${order.discount > 0 || order.tax > 0 ? `
              <div class="receipt-dotted-line" style="margin: 4px 0;"></div>
            ` : ""}
            
            ${order.discount > 0 ? `
              <div class="receipt-total-line">
                <span>Cash Discount:</span>
                <span>-₹${Number(order.discount).toFixed(2)}</span>
              </div>
            ` : ""}
            
            ${order.tax > 0 ? `
              <div class="receipt-total-line">
                <span>GST (5%):</span>
                <span>₹${Number(order.tax).toFixed(2)}</span>
              </div>
            ` : ""}
            
            <div class="receipt-grand-total">
              <span>Grand Total</span>
              <span>₹${Number(order.total || 0).toFixed(2)}</span>
            </div>
          </div>
          
          <div class="receipt-dotted-line"></div>
          
          <div class="receipt-footer">
            <div style="font-weight: bold; margin-bottom: 6px;">For Order or More : ${settings.phone || "+91 9664870840"}</div>
            
            <div class="receipt-qr-wrapper" style="text-align: center; margin: 8px 0;">
              <div id="receipt-qrcode-box" style="display: flex; justify-content: center; align-items: center; margin: 4px auto; width: 95px; height: 95px; overflow: hidden;"></div>
              <div class="receipt-qr-text" style="font-size: 10px; font-weight: bold; margin-top: 4px;">Scan & Pay via UPI</div>
            </div>
            
            <div class="receipt-dotted-line" style="margin: 10px 0 6px 0;"></div>
            <div style="font-weight: bold; margin-top: 6px; text-transform: uppercase; font-size: 10px;">Thank you for dining with us!</div>
          </div>
        </div>

        <!-- Tear Line for Combined Bill + KOT Print -->
        <div id="receipt-section-tear" style="display: ${defaultTab === 'both' ? 'block' : 'none'}; text-align: center; margin: 16px 0 14px 0; border-top: 2px dashed #000; border-bottom: 2px dashed #000; padding: 6px 0; font-weight: 800; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;">
          ✂️ - - - - TEAR HERE FOR KITCHEN (KOT) - - - - ✂️
        </div>

        <!-- Kitchen Order Ticket (KOT) Section -->
        <div id="receipt-section-kot" style="display: ${defaultTab === 'bill' ? 'none' : 'block'};">
          <div class="receipt-header">
            <div class="receipt-title" style="font-size: 13.5px; font-weight: 900; letter-spacing: 0.2px; white-space: nowrap;">*** KITCHEN ORDER TICKET ***</div>
            <div class="receipt-subtitle" style="font-weight: 800; font-size: 14px; margin-top: 4px; color: #000;">Token No.: ${tokenNo}</div>
          </div>
          
          <div class="receipt-dotted-line"></div>
          
          <div class="receipt-meta">
            <div style="font-weight: bold; margin-bottom: 4px;">Name: ${window.escapeHtml(order.customerName || "Walk-in Customer")}</div>
            ${order.customerPhone ? `<div style="font-weight: bold; margin-bottom: 4px;">Phone: ${window.escapeHtml(order.customerPhone)}</div>` : ""}
            <div class="receipt-dotted-line" style="margin: 4px 0;"></div>
            <div class="receipt-meta-row">
              <span>Date: ${orderDate}</span>
              <span style="font-weight: bold;">${order.tableNumber ? `${window.escapeHtml(order.type)} (${window.escapeHtml(order.tableNumber)})` : window.escapeHtml(order.type)}</span>
            </div>
            <div class="receipt-meta-row">
              <span>Time: ${orderTime}</span>
              <span>Bill No.: ${window.escapeHtml(order.orderNumber)}</span>
            </div>
          </div>
          
          <div class="receipt-dotted-line"></div>
          
          <table class="receipt-table">
            <thead>
              <tr>
                <th style="width: 75%; font-weight: 800;">Item</th>
                <th style="text-align: right; width: 25%; font-weight: 800;">Qty</th>
              </tr>
            </thead>
            <tbody>
              ${(order.items || []).map(item => {
      let noteLabel = item.note ? `<br><span class="receipt-item-note" style="font-size: 10px; font-weight: bold; color: #ff7343;">* Note: ${window.escapeHtml(item.note)}</span>` : "";
      return `
                  <tr>
                    <td>
                      <span class="receipt-item-name" style="font-size: 13px; font-weight: bold;">${window.escapeHtml(item.name)}</span>
                      ${noteLabel}
                    </td>
                    <td style="text-align: right; font-size: 14px; font-weight: 900;">${item.quantity}</td>
                  </tr>
                `;
    }).join("")}
            </tbody>
          </table>

          ${order.notes ? `
            <div style="margin-top: 8px; border: 1.5px dashed #000; padding: 6px; font-size: 11px; font-weight: bold;">
              SPECIAL INSTRUCTION: ${window.escapeHtml(order.notes)}
            </div>
          ` : ""}
          
          <div class="receipt-dotted-line" style="margin-top: 10px;"></div>
          <div class="receipt-footer" style="text-align: center; font-size: 9.5px; font-weight: 800; margin-top: 8px; text-transform: uppercase; white-space: nowrap;">
            Total Qty: ${totalQty} Items | Crust & Chilly Kitchen Copy
          </div>
        </div>
      </div>
      
      <style>
        @media print {
          @page { margin: 0 !important; size: 80mm auto; }
          html, body { background: #fff !important; background-image: none !important; color: #000 !important; margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; }
          * { color: #000 !important; text-shadow: none !important; box-shadow: none !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          #app-container, .main-workspace, .sidebar, .top-header, .toast-container, .modal-header, .modal-footer, .no-print, .receipt-no-print { display: none !important; }
          #modal-container, .modal-overlay { position: static !important; left: auto !important; top: auto !important; width: 100% !important; height: auto !important; min-height: 0 !important; background: #fff !important; background-color: #fff !important; backdrop-filter: none !important; box-shadow: none !important; display: block !important; opacity: 1 !important; visibility: visible !important; padding: 0 !important; margin: 0 !important; }
          #modal-container .modal-content, .modal-content { border: none !important; box-shadow: none !important; background: #fff !important; background-color: #fff !important; width: 100% !important; max-width: 100% !important; height: auto !important; max-height: none !important; min-height: 0 !important; overflow: visible !important; padding: 0 !important; margin: 0 !important; transform: none !important; border-radius: 0 !important; }
          #modal-container .modal-body, .modal-body { padding: 0 !important; margin: 0 !important; height: auto !important; max-height: none !important; overflow: visible !important; background: #fff !important; background-color: #fff !important; }
          .receipt-wrapper { width: 72mm !important; max-width: 72mm !important; margin: 0 auto !important; padding: 2mm 3mm !important; box-sizing: border-box !important; box-shadow: none !important; border: none !important; border-radius: 0 !important; overflow: visible !important; }
          .receipt-table { width: 100% !important; table-layout: fixed !important; border-collapse: collapse !important; }
          .receipt-table th, .receipt-table td { padding: 4px 2px !important; font-size: 11px !important; background: transparent !important; color: #000 !important; max-width: none !important; }
          .receipt-table th { border-bottom: 1px dashed #000 !important; }
          .receipt-table td { border-bottom: none !important; }
          #receipt-qrcode-box canvas { display: none !important; }
          #receipt-qrcode-box img, .receipt-qr-img { display: block !important; margin: 0 auto !important; width: 95px !important; height: 95px !important; max-width: 95px !important; }
        }
      </style>
    `;

    window.customModal.show({
      title: `Bill & Receipt #${order.orderNumber} (Token #${tokenNo})`,
      bodyHtml: modalHtml,
      confirmText: defaultTab === "both" ? '<i class="fa-solid fa-copy"></i> Print Both (Separate Prints)' : (defaultTab === "kot" ? '<i class="fa-solid fa-fire-burner"></i> Print Kitchen KOT' : '<i class="fa-solid fa-print"></i> Print Bill'),
      cancelText: "Done / Close",
      onConfirm: () => {
        if (this.currentReceiptTab === "both") {
          this.printSeparately(true);
        } else {
          const autoCloseHandler = () => {
            window.removeEventListener("afterprint", autoCloseHandler);
            setTimeout(() => {
              if (window.customModal) window.customModal.hide();
            }, 300);
          };
          window.addEventListener("afterprint", autoCloseHandler);
          window.print();
        }
        return false;
      },
      onCancel: () => {
        window.customModal.hide();
      }
    });

    const qrContainer = document.getElementById("receipt-qrcode-box");
    if (qrContainer) {
      qrContainer.innerHTML = "";
      try {
        if (typeof QRCode !== "undefined") {
          new QRCode(qrContainer, {
            text: upiUrl,
            width: 95,
            height: 95,
            colorDark: "#000000",
            colorLight: "#ffffff",
            correctLevel: QRCode.CorrectLevel.M
          });

          const cvs = qrContainer.querySelector("canvas");
          if (cvs) cvs.style.display = "none";
          const img = qrContainer.querySelector("img");
          if (img) {
            img.style.display = "block";
            img.style.margin = "0 auto";
          }
        } else {
          qrContainer.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=95x95&data=${encodeURIComponent(upiUrl)}" style="width:95px;height:95px;margin:0 auto;display:block;" alt="Scan to Pay">`;
        }
      } catch (err) {
        console.warn("QR code render error:", err);
      }
    }

    if (autoPrint) {
      setTimeout(() => {
        try {
          if (defaultTab === "both") {
            this.printSeparately(true);
          } else {
            const autoCloseHandler = () => {
              window.removeEventListener("afterprint", autoCloseHandler);
              setTimeout(() => {
                if (window.customModal) window.customModal.hide();
              }, 300);
            };
            window.addEventListener("afterprint", autoCloseHandler);
            window.print();
          }
        } catch (err) {
          console.error("Print dialog error:", err);
        }
      }, 150);
    }
  },

  showKitchenReceiptModal(order) {
    if (!order) return;
    this.showReceiptModal(order, false, "kot");
  },

  populateCustomerAutocompletes() {
    const orders = window.db.get("orders") || [];

    const customersMap = new Map();
    orders.forEach(order => {
      const name = (order.customerName || "").trim();
      const phone = (order.customerPhone || "").trim();

      if (name && name.toLowerCase() !== "walk-in customer") {
        if (phone && !customersMap.has(name.toLowerCase())) {
          customersMap.set(name.toLowerCase(), { name, phone });
        }
      }
      if (phone && !customersMap.has(phone)) {
        customersMap.set(phone, { name, phone });
      }
    });

    const nameDatalist = document.getElementById("customer-names-list");
    const phoneDatalist = document.getElementById("customer-phones-list");

    if (nameDatalist && phoneDatalist) {
      const uniqueNames = new Set();
      const uniquePhones = new Set();

      customersMap.forEach(cust => {
        if (cust.name && cust.name.toLowerCase() !== "walk-in customer") {
          uniqueNames.add(cust.name);
        }
        if (cust.phone) {
          uniquePhones.add(cust.phone);
        }
      });

      nameDatalist.innerHTML = Array.from(uniqueNames).map(name => `<option value="${window.escapeHtml(name)}"></option>`).join("");
      phoneDatalist.innerHTML = Array.from(uniquePhones).map(phone => `<option value="${window.escapeHtml(phone)}"></option>`).join("");
    }
  },

  addItemNotePrompt(id) {
    const item = this.findCartItem(id);
    if (!item) return;
    const currentNote = item.note || "";
    window.customModal.prompt({
      title: `Kitchen Note — ${item.name}`,
      label: `Enter preparation instruction note for ${item.name}:`,
      value: currentNote,
      placeholder: "e.g. No Onion, Less Spicy, Extra Crispy",
      confirmText: "Save Note",
      onSubmit: (note) => {
        item.note = String(note || "").trim();
        this.renderCart();
        return true;
      }
    });
  },

  applyCouponCode() {
    const input = document.getElementById("coupon-code-input");
    if (!input) return;
    const code = input.value.trim().toUpperCase();
    if (code === "WELCOME10" || code === "CRUST10" || code === "DISCOUNT10") {
      const discountInput = document.getElementById("bill-discount-input");
      if (discountInput) {
        discountInput.value = 10;
        this.calculateBillTotals();
        window.showToast("Coupon Applied! 10% Discount applied.", "success");
      }
    } else if (code === "") {
      window.showToast("Please enter a coupon code.", "info");
    } else {
      window.showToast("Invalid coupon code! Try DISCOUNT10", "error");
    }
  },

  setQuickTable(tableNo) {
    const input = document.getElementById("pos-table-input");
    const clean = tableNo.toUpperCase().replace("-", "");
    if (input) {
      input.value = `T-${clean.replace("T", "")}`;
    }
    const chips = document.querySelectorAll(".pos-table-chip");
    chips.forEach(chip => {
      chip.classList.toggle("active", chip.getAttribute("data-table") === clean || chip.textContent.trim().toUpperCase() === clean);
    });

    const occupiedMap = this.getOccupiedTables();
    if (occupiedMap.has(clean)) {
      const order = occupiedMap.get(clean);
      window.showToast(`Table ${clean} is currently dining (Order #${order.orderNumber} • ₹${order.total})`, "warning");
    }
  },

  setQuickCustomerWalkin() {
    const nameInput = document.getElementById("cust-name");
    const phoneInput = document.getElementById("cust-phone");
    if (nameInput) nameInput.value = "Walk-in Customer";
    if (phoneInput) phoneInput.value = "";
    const crmBanner = document.getElementById("pos-cust-crm-banner");
    if (crmBanner) crmBanner.style.display = "none";
    window.showToast("Customer set to Walk-in", "info");
  },

  toggleKitchenNotePreset(noteText) {
    const input = document.getElementById("order-kitchen-note");
    if (!input) return;
    let current = input.value.trim();
    let parts = current ? current.split(",").map(s => s.trim()).filter(Boolean) : [];

    const existingIndex = parts.findIndex(p => p.toLowerCase() === noteText.toLowerCase());
    if (existingIndex > -1) {
      parts.splice(existingIndex, 1);
    } else {
      parts.push(noteText);
    }
    input.value = parts.join(", ");
    this.updateKitchenNoteChips();
  },

  updateKitchenNoteChips() {
    const input = document.getElementById("order-kitchen-note");
    const current = (input ? input.value : "").toLowerCase();
    const chips = document.querySelectorAll(".pos-preset-chip");
    chips.forEach(chip => {
      const text = (chip.getAttribute("data-text") || "").toLowerCase();
      if (text && current.includes(text)) {
        chip.classList.add("active");
      } else {
        chip.classList.remove("active");
      }
    });
  },

  holdCurrentCart() {
    if (this.cart.length === 0) {
      window.showToast("Cart is empty! Nothing to hold.", "error");
      return;
    }

    const heldList = this.getHeldOrders();
    const custName = (document.getElementById("cust-name") ? document.getElementById("cust-name").value.trim() : "") || "Walk-in";
    const custPhone = (document.getElementById("cust-phone") ? document.getElementById("cust-phone").value.trim() : "");
    const tableNo = (document.getElementById("pos-table-input") ? document.getElementById("pos-table-input").value.trim() : "");
    const note = (document.getElementById("order-kitchen-note") ? document.getElementById("order-kitchen-note").value.trim() : "");
    const discount = Number(document.getElementById("bill-discount-input") ? document.getElementById("bill-discount-input").value : 0) || 0;

    let subtotal = 0;
    this.cart.forEach(i => {
      const addonsCost = (i.addons || []).reduce((sum, a) => sum + (Number(a.price) || 0), 0);
      subtotal += ((i.price + addonsCost) * i.quantity);
    });

    const newHeld = {
      id: "HELD-" + Date.now(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      cart: JSON.parse(JSON.stringify(this.cart)),
      customerName: custName,
      customerPhone: custPhone,
      orderType: this.orderType,
      tableNumber: tableNo,
      notes: note,
      discount: discount,
      subtotal: subtotal,
      itemCount: this.cart.reduce((s, i) => s + i.quantity, 0)
    };

    heldList.unshift(newHeld);
    this.saveHeldOrders(heldList);

    this.cart = [];
    this.renderCart();

    const noteInput = document.getElementById("order-kitchen-note");
    if (noteInput) noteInput.value = "";
    this.updateKitchenNoteChips();

    this.updateHeldOrdersBadge();
    window.showToast(`Order held for ${custName} (${newHeld.itemCount} items)`, "success");
  },

  updateHeldOrdersBadge() {
    const heldList = this.getHeldOrders();
    const container = document.getElementById("btn-held-badge-container");
    if (!container) return;

    if (heldList.length > 0) {
      container.style.display = "inline-flex";
      container.innerHTML = `
        <button type="button" class="btn-held-badge" onclick="views.pos.showHeldOrdersModal()" title="View Held / Parked Orders (F4)">
          <i class="fa-solid fa-clock-rotate-left"></i> Held (${heldList.length})
        </button>
      `;
    } else {
      container.style.display = "none";
    }
  },

  showHeldOrdersModal() {
    const heldList = this.getHeldOrders();
    if (heldList.length === 0) {
      window.showToast("No orders currently held/parked.", "info");
      return;
    }

    const bodyHtml = `
      <div style="display: flex; flex-direction: column; gap: 10px; max-height: 400px; overflow-y: auto; padding: 4px;">
        ${heldList.map(h => `
          <div style="background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 12px; padding: 12px; display: flex; justify-content: space-between; align-items: center; gap: 12px;">
            <div style="flex-grow: 1;">
              <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
                <span style="font-weight: 800; font-size: 13px; color: #1e293b;">${window.escapeHtml(h.customerName)}</span>
                <span style="font-size: 10px; font-weight: 700; background: #e0f2fe; color: #0284c7; padding: 2px 6px; border-radius: 6px;">${window.escapeHtml(h.orderType)} ${h.tableNumber ? `(${window.escapeHtml(h.tableNumber)})` : ''}</span>
                <span style="font-size: 11px; color: #94a3b8; font-weight: 600;"><i class="fa-regular fa-clock"></i> ${window.escapeHtml(h.time)}</span>
              </div>
              <div style="font-size: 11.5px; color: #64748b; line-height: 1.3;">
                ${h.cart.map(i => `${i.quantity}x ${window.escapeHtml(i.name)}`).join(", ")}
              </div>
              ${h.notes ? `<div style="font-size: 10.5px; color: #d97706; font-weight: 600; margin-top: 3px;"><i class="fa-solid fa-pencil"></i> ${window.escapeHtml(h.notes)}</div>` : ''}
            </div>
            <div style="text-align: right; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 6px;">
              <div style="font-size: 14px; font-weight: 800; color: #2563eb;">₹${h.subtotal.toFixed(2)}</div>
              <div style="display: flex; gap: 6px;">
                <button onclick="views.pos.resumeHeldOrder('${h.id}')" style="background: #2563eb; color: #fff; border: none; border-radius: 8px; padding: 5px 10px; font-size: 11px; font-weight: 700; cursor: pointer;">
                  <i class="fa-solid fa-arrow-rotate-right"></i> Resume
                </button>
                <button onclick="views.pos.discardHeldOrder('${h.id}')" style="background: #fee2e2; color: #dc2626; border: none; border-radius: 8px; padding: 5px 8px; font-size: 11px; font-weight: 700; cursor: pointer;" title="Discard">
                  <i class="fa-solid fa-trash-can"></i>
                </button>
              </div>
            </div>
          </div>
        `).join("")}
      </div>
    `;

    window.customModal.show({
      title: `Held Orders (${heldList.length})`,
      bodyHtml: bodyHtml,
      confirmText: "Close",
      cancelText: null,
      onConfirm: () => {
        window.customModal.hide();
      }
    });
  },

  resumeHeldOrder(heldId, forceReplace = false) {
    const heldList = this.getHeldOrders();
    const item = heldList.find(h => h.id === heldId);
    if (!item) return;

    if (!forceReplace && this.cart.length > 0) {
      window.customModal.confirm({
        title: "Replace Current Cart?",
        message: "Your current cart is not empty. Replace it with this held order?",
        confirmText: "Replace Cart",
        danger: true,
        onConfirm: () => {
          this.resumeHeldOrder(heldId, true);
          return true;
        }
      });
      return;
    }

    this.cart = item.cart || [];
    this.orderType = item.orderType || "Dine-in";

    const dinein = document.getElementById("type-dinein");
    const takeaway = document.getElementById("type-takeaway");
    const delivery = document.getElementById("type-delivery");
    const tableBox = document.getElementById("header-table-box");
    if (dinein && takeaway && delivery) {
      [dinein, takeaway, delivery].forEach(b => {
        b.classList.toggle("active", b.id === `type-${this.orderType.toLowerCase().replace(/[^a-z]/g, "")}`);
      });
    }
    if (tableBox) {
      tableBox.style.display = this.orderType === "Dine-in" ? "flex" : "none";
    }

    const tableInput = document.getElementById("pos-table-input");
    if (tableInput) tableInput.value = item.tableNumber || "";

    const custName = document.getElementById("cust-name");
    if (custName) custName.value = item.customerName || "Walk-in Customer";

    const custPhone = document.getElementById("cust-phone");
    if (custPhone) custPhone.value = item.customerPhone || "";

    const noteInput = document.getElementById("order-kitchen-note");
    if (noteInput) {
      noteInput.value = item.notes || "";
      this.updateKitchenNoteChips();
    }

    const discInput = document.getElementById("bill-discount-input");
    if (discInput) discInput.value = item.discount || 0;

    const updated = heldList.filter(h => h.id !== heldId);
    this.saveHeldOrders(updated);

    this.renderCart();
    this.updateHeldOrdersBadge();
    window.customModal.hide();
    window.showToast("Held order restored to active cart!", "success");
  },

  discardHeldOrder(heldId) {
    const heldList = this.getHeldOrders();
    const updated = heldList.filter(h => h.id !== heldId);
    this.saveHeldOrders(updated);
    this.updateHeldOrdersBadge();
    if (updated.length > 0) {
      this.showHeldOrdersModal();
    } else {
      window.customModal.hide();
      window.showToast("All held orders cleared.", "info");
    }
  }
};