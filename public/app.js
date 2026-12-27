const STORAGE_KEY = "money_journal_fb_v1";
const I18N = {
  id: { greeting: "Halo", balance: "Saldo Normal", savings: "Saldo Tabungan", income: "Pemasukan", expense: "Pengeluaran", lineChartTitle: "Pemasukan vs Pengeluaran", donutChartTitle: "Alokasi Pengeluaran", recentActivity: "Aktivitas Terakhir", addExpense: "Catat Pengeluaran", note: "Keterangan", amount: "Nominal", category: "Kategori", source: "Sumber Dana", normalBalance: "Saldo Normal", savingsBalance: "Saldo Tabungan", save: "Simpan", expenseHistory: "Riwayat Pengeluaran", addIncome: "Catat Pemasukan", allocation: "Alokasi Dana", incomeHistory: "Riwayat Pemasukan", savingsMutation: "Mutasi Tabungan", day: "Hari", date: "Tanggal", flow: "Masuk / Keluar", settings: "Pengaturan", name: "Nama", themeMode: "Mode Tampilan", widgetTheme: "Tema Widget (Catatan: Web)", fontChoice: "Pilihan Font", language: "Bahasa", currency: "Mata Uang", categories: "Kategori (pisahkan dengan koma)", saveSettings: "Simpan Pengaturan", navDashboard: "Dashboard", navExpense: "Pengeluaran", navIncome: "Pemasukan", navSavings: "Tabungan", navSettings: "Pengaturan", flowIn: "Masuk", flowOut: "Keluar", days: ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] },
  en: { greeting: "Hello", balance: "Normal Balance", savings: "Savings Balance", income: "Income", expense: "Expense", lineChartTitle: "Income vs Expense", donutChartTitle: "Expense Allocation", recentActivity: "Recent Activity", addExpense: "Add Expense", note: "Description", amount: "Amount", category: "Category", source: "Funding Source", normalBalance: "Normal Balance", savingsBalance: "Savings Balance", save: "Save", expenseHistory: "Expense History", addIncome: "Add Income", allocation: "Allocation", incomeHistory: "Income History", savingsMutation: "Savings Ledger", day: "Day", date: "Date", flow: "In / Out", settings: "Settings", name: "Name", themeMode: "Appearance Mode", widgetTheme: "Widget Theme (Note: Web)", fontChoice: "Font Choice", language: "Language", currency: "Currency", categories: "Categories (comma separated)", saveSettings: "Save Settings", navDashboard: "Dashboard", navExpense: "Expense", navIncome: "Income", navSavings: "Savings", navSettings: "Settings", flowIn: "In", flowOut: "Out", days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] }
};
const defaultState = { settings: { name: "User", theme: "light", widgetTheme: "light", font: "sans", lang: "id", currency: "IDR", categories: ["Makan", "Transport", "Tagihan", "Hiburan"], roomId: "default-room" }, transactions: [] };
function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return JSON.parse(JSON.stringify(defaultState));
    const p = JSON.parse(raw);
    return { settings: { ...defaultState.settings, ...(p.settings || {}) }, transactions: Array.isArray(p.transactions) ? p.transactions : [] };
  } catch { return JSON.parse(JSON.stringify(defaultState)); }
}
let state = loadLocal(), dbRef = null;
function initFirebaseRealtime() {
  const cfg = window.FIREBASE_CONFIG, statusEl = document.getElementById("syncStatus");
  if (!cfg || !cfg.apiKey || cfg.apiKey.startsWith("ISI_")) { statusEl.textContent = "Local"; return; }
  if (!firebase.apps.length) firebase.initializeApp(cfg);
  const room = (state.settings.roomId || "default-room").replace(/[^a-zA-Z0-9_-]/g, "_");
  dbRef = firebase.database().ref(`money_journal/${room}`);
  statusEl.textContent = "Firebase Live";
  dbRef.on("value", (snap) => {
    const val = snap.val();
    if (val && typeof val === "object") {
      state = { settings: { ...defaultState.settings, ...(val.settings || {}) }, transactions: Array.isArray(val.transactions) ? val.transactions : Object.values(val.transactions || {}) };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      renderAll();
    }
  });
}
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); if (dbRef) dbRef.set(state).catch(() => {}); }
function escapeHtml(str) { return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }
function formatMoney(num) { const c = state.settings.currency || "IDR"; return `${c} ${Number(num || 0).toLocaleString(state.settings.lang === "en" ? "en-US" : "id-ID")}`; }
function computeTotals() {
  let normalBalance = 0, savingsBalance = 0, totalIncome = 0, totalExpense = 0;
  const savingsLedger = [];
  for (const tx of state.transactions) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === "income") { totalIncome += amt; if (tx.target === "savings") { savingsBalance += amt; savingsLedger.push({ ...tx, flow: "in" }); } else { normalBalance += amt; } }
    else if (tx.type === "expense") { totalExpense += amt; if (tx.source === "savings") { savingsBalance -= amt; savingsLedger.push({ ...tx, flow: "out" }); } else { normalBalance -= amt; } }
  }
  return { normalBalance, savingsBalance, totalIncome, totalExpense, savingsLedger };
}
function applySettingsUI() {
  const s = state.settings;
  document.documentElement.setAttribute("data-theme", s.theme);
  document.documentElement.setAttribute("data-font", s.font);
  document.getElementById("currencyBadge").textContent = s.currency;
  const dict = I18N[s.lang] || I18N.id;
  document.getElementById("greetingText").textContent = `${dict.greeting}, ${s.name}`;
  document.querySelectorAll("[data-i18n]").forEach((el) => { const key = el.getAttribute("data-i18n"); if (dict[key]) el.textContent = dict[key]; });
  document.getElementById("expCategory").innerHTML = s.categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  document.getElementById("setName").value = s.name; document.getElementById("setTheme").value = s.theme; document.getElementById("setWidgetTheme").value = s.widgetTheme;
  document.getElementById("setFont").value = s.font; document.getElementById("setLang").value = s.lang; document.getElementById("setCurrency").value = s.currency;
  document.getElementById("setCategories").value = s.categories.join(", "); document.getElementById("setRoomId").value = s.roomId || "default-room";
}
function getFilteredExpenses(from, to) { return state.transactions.filter((t) => t.type === "expense").filter((t) => (!from || t.date >= from) && (!to || t.date <= to)).reverse(); }
function renderAll() {
  applySettingsUI();
  const totals = computeTotals(), dict = I18N[state.settings.lang] || I18N.id;
  document.getElementById("statBalance").textContent = formatMoney(totals.normalBalance);
  document.getElementById("statSavings").textContent = formatMoney(totals.savingsBalance);
  document.getElementById("statIncome").textContent = formatMoney(totals.totalIncome);
  document.getElementById("statExpense").textContent = formatMoney(totals.totalExpense);
  document.getElementById("savingsBalanceBig").textContent = formatMoney(totals.savingsBalance);
  document.getElementById("txCount").textContent = String(state.transactions.length);
  document.getElementById("recentList").innerHTML = [...state.transactions].reverse().slice(0, 8).map((tx) => `<li><div><strong>${escapeHtml(tx.note)}</strong><div class="muted">${tx.type === "expense" ? escapeHtml(tx.category || "-") : dict.navIncome} · ${tx.date}</div></div><strong>${tx.type === "expense" ? "-" : "+"}${formatMoney(tx.amount)}</strong></li>`).join("") || `<li class="muted">-</li>`;
  document.getElementById("expenseList").innerHTML = getFilteredExpenses(document.getElementById("expFrom").value, document.getElementById("expTo").value).map((tx) => `<li><div><strong>${escapeHtml(tx.note)}</strong><div class="muted">${escapeHtml(tx.category || "-")} · ${tx.source === "savings" ? dict.savingsBalance : dict.normalBalance} · ${tx.date}</div></div><strong>-${formatMoney(tx.amount)}</strong></li>`).join("") || `<li class="muted">-</li>`;
  document.getElementById("incomeList").innerHTML = state.transactions.filter((t) => t.type === "income").reverse().map((tx) => `<li><div><strong>${escapeHtml(tx.note)}</strong><div class="muted">${tx.target === "savings" ? dict.savingsBalance : dict.normalBalance} · ${tx.date}</div></div><strong>+${formatMoney(tx.amount)}</strong></li>`).join("") || `<li class="muted">-</li>`;
  document.getElementById("savingsTableBody").innerHTML = totals.savingsLedger.reverse().map((tx) => { const d = new Date(tx.createdAt || Date.now()); return `<tr><td>${dict.days[d.getDay()] || ""}</td><td>${tx.date}</td><td>${escapeHtml(tx.note)}</td><td>${formatMoney(tx.amount)}</td><td>${tx.flow === "in" ? dict.flowIn : dict.flowOut}</td></tr>`; }).join("");
  drawLineChart(); drawDonutChart();
}
function drawLineChart() {
  const canvas = document.getElementById("lineChart"), ctx = canvas.getContext("2d"), w = canvas.width = canvas.clientWidth || 400, h = canvas.height = 190;
  ctx.clearRect(0, 0, w, h);
  const byDate = {};
  for (const t of state.transactions) { byDate[t.date] = byDate[t.date] || { inc: 0, exp: 0 }; if (t.type === "income") byDate[t.date].inc += Number(t.amount) || 0; if (t.type === "expense") byDate[t.date].exp += Number(t.amount) || 0; }
  const keys = Object.keys(byDate).sort().slice(-7); if (!keys.length) return;
  const maxVal = Math.max(1, ...keys.flatMap((k) => [byDate[k].inc, byDate[k].exp])), pad = 24, plotW = w - pad * 2, plotH = h - pad * 2;
  const color = getComputedStyle(document.documentElement).getPropertyValue("--text").trim();
  const drawSeries = (getter, dash) => { ctx.save(); ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); keys.forEach((k, i) => { const x = pad + (keys.length === 1 ? plotW / 2 : (i / (keys.length - 1)) * plotW); const y = pad + plotH - (getter(byDate[k]) / maxVal) * plotH; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }); ctx.stroke(); ctx.restore(); };
  drawSeries((d) => d.inc, []); drawSeries((d) => d.exp, [5, 4]);
}
function drawDonutChart() {
  const canvas = document.getElementById("donutChart"), ctx = canvas.getContext("2d"), w = canvas.width = canvas.clientWidth || 260, h = canvas.height = 190;
  ctx.clearRect(0, 0, w, h);
  const map = {};
  for (const t of state.transactions) if (t.type === "expense") map[t.category || "Other"] = (map[t.category || "Other"] || 0) + (Number(t.amount) || 0);
  const entries = Object.entries(map), total = entries.reduce((a, [, v]) => a + v, 0), legend = document.getElementById("donutLegend");
  if (!total) { legend.innerHTML = ""; return; }
  const shades = ["#111111", "#4b5563", "#71717a", "#9ca3af", "#d4d4d8"];
  let start = -Math.PI / 2; const cx = w / 2, cy = h / 2, r = Math.min(cx, cy) - 14;
  entries.forEach(([, val], idx) => { const slice = (val / total) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, start, start + slice); ctx.closePath(); ctx.fillStyle = shades[idx % shades.length]; ctx.fill(); start += slice; });
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.58, 0, Math.PI * 2); ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim(); ctx.fill();
  legend.innerHTML = entries.map(([label, val], idx) => `<span><i style="background:${shades[idx % shades.length]}"></i>${escapeHtml(label)} (${Math.round((val / total) * 100)}%)</span>`).join("");
}
function downloadSpreadsheetXls(filename, headers, rows) {
  const xmlRows = ["<Row>" + headers.map((h) => `<Cell><Data ss:Type="String">${escapeHtml(h)}</Data></Cell>`).join("") + "</Row>", ...rows.map((r) => "<Row>" + r.map((c) => `<Cell><Data ss:Type="String">${escapeHtml(c)}</Data></Cell>`).join("") + "</Row>")].join("");
  const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Sheet1"><Table>${xmlRows}</Table></Worksheet></Workbook>`;
  const blob = new Blob([xml], { type: "application/vnd.ms-excel" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}
document.querySelectorAll(".nav-btn").forEach((btn) => { btn.addEventListener("click", () => { document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active")); document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active")); btn.classList.add("active"); document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active"); renderAll(); }); });
document.getElementById("expenseForm").addEventListener("submit", (e) => { e.preventDefault(); const now = new Date(); state.transactions.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), type: "expense", note: document.getElementById("expNote").value.trim(), amount: Number(document.getElementById("expAmount").value), category: document.getElementById("expCategory").value, source: document.getElementById("expSource").value, date: now.toISOString().slice(0, 10), createdAt: now.toISOString() }); saveState(); e.target.reset(); renderAll(); });
document.getElementById("incomeForm").addEventListener("submit", (e) => { e.preventDefault(); const now = new Date(); state.transactions.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), type: "income", note: document.getElementById("incNote").value.trim(), amount: Number(document.getElementById("incAmount").value), target: document.getElementById("incTarget").value, date: now.toISOString().slice(0, 10), createdAt: now.toISOString() }); saveState(); e.target.reset(); renderAll(); });
document.getElementById("saveSettings").addEventListener("click", () => {
  const cats = document.getElementById("setCategories").value.split(",").map((s) => s.trim()).filter(Boolean);
  state.settings = { name: document.getElementById("setName").value.trim() || "User", theme: document.getElementById("setTheme").value, widgetTheme: document.getElementById("setWidgetTheme").value, font: document.getElementById("setFont").value, lang: document.getElementById("setLang").value, currency: document.getElementById("setCurrency").value.trim() || "IDR", categories: cats.length ? cats : defaultState.settings.categories, roomId: document.getElementById("setRoomId").value.trim() || "default-room" };
  saveState(); initFirebaseRealtime(); renderAll();
});
document.getElementById("exportExpenseXls").addEventListener("click", () => { downloadSpreadsheetXls("pengeluaran.xls", ["Tanggal", "Keterangan", "Kategori", "Sumber Dana", "Nominal"], getFilteredExpenses(document.getElementById("expFrom").value, document.getElementById("expTo").value).map((t) => [t.date, t.note, t.category || "", t.source || "normal", t.amount])); });
document.getElementById("exportSavingsXls").addEventListener("click", () => { const dict = I18N[state.settings.lang] || I18N.id; downloadSpreadsheetXls("tabungan.xls", ["Hari", "Tanggal", "Keterangan", "Nominal", "Masuk atau Keluar"], computeTotals().savingsLedger.map((t) => { const d = new Date(t.createdAt || Date.now()); return [dict.days[d.getDay()] || "", t.date, t.note, t.amount, t.flow === "in" ? dict.flowIn : dict.flowOut]; })); });
renderAll(); initFirebaseRealtime();
