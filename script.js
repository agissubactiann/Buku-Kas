const CATEGORIES = {
  income: ["Gaji", "Bonus", "Usaha", "Investasi", "Lainnya"],
  expense: ["Makanan", "Transportasi", "Belanja", "Tagihan", "Hiburan", "Kesehatan", "Pendidikan", "Lainnya"],
};
const DAY_LABELS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const MONTH_LABELS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const STORAGE_KEY = "buku-kas-transactions";
const NAME_KEY = "buku-kas-username";
const BALANCE_KEY = "buku-kas-saldo-awal";
const BALANCE_SET_KEY = "buku-kas-saldo-set";
const PRIVACY_KEY = "buku-kas-privacy";

let userName = "";
let startingBalance = 0;
let balanceSet = false;
let privacyHidden = false;
let transactions = [];

let activeTab = "harian"; // harian | mingguan | bulanan | history
let pendingSource = "harian";
let editingId = null;
let editingSource = null;
let confirmDeleteId = null;
let formType = "expense";

let historySubView = "calendar";
let historyCalAnchor = new Date();
let historySelectedDate = null;
let historyMonthsYear = new Date().getFullYear();
let historySelectedMonth = null; // {year, month(0-11)}

/* ---------- kalkulator alokasi ---------- */
let lainnyaView = "menu"; // menu | kalkulator
let calcSource = "gaji"; // gaji | bisnis
let calcPeriod = "bulanan"; // mingguan | 2mingguan | bulanan
let calcIncome = 0;
let calcRows = [
  { id: uid(), name: "Tagihan", pct: 30 },
  { id: uid(), name: "Makan", pct: 25 },
  { id: uid(), name: "Tabungan", pct: 20 },
  { id: uid(), name: "Liburan", pct: 15 },
  { id: uid(), name: "Lainnya", pct: 10 },
];

/* ---------- helpers ---------- */
function toISO(d) {
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 10);
}
function todayISO() {
  return toISO(new Date());
}
function addDays(d, n) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
function pad2(n) {
  return String(n).padStart(2, "0");
}
function formatIDR(n) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Math.round(n || 0));
}
function formatShort(n) {
  const abs = Math.abs(n);
  if (abs >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "jt";
  if (abs >= 1000) return (n / 1000).toFixed(0) + "rb";
  return String(Math.round(n));
}
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function escapeHtml(s) {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML;
}
function animateNumberText(el, toValue, duration = 600) {
  const fromValue = parseFloat(el.dataset.rawValue || "0");
  const start = performance.now();
  function step(now) {
    const p = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = formatIDR(fromValue + (toValue - fromValue) * eased);
    if (p < 1) requestAnimationFrame(step);
    else {
      el.textContent = formatIDR(toValue);
      el.dataset.rawValue = toValue;
    }
  }
  requestAnimationFrame(step);
}
function shakeEl(el) {
  el.classList.remove("shake");
  void el.offsetWidth;
  el.classList.add("shake");
}

/* ---------- privasi saldo ---------- */
function loadPrivacy() {
  try {
    privacyHidden = localStorage.getItem(PRIVACY_KEY) === "true";
  } catch (e) {
    privacyHidden = false;
  }
}
function togglePrivacy() {
  privacyHidden = !privacyHidden;
  try {
    localStorage.setItem(PRIVACY_KEY, String(privacyHidden));
  } catch (e) {
    console.error("Gagal menyimpan preferensi privasi", e);
  }
  updateEyeIcon();
  renderTotalBalance();
}
function updateEyeIcon() {
  const btn = document.getElementById("privacyToggleBtn");
  if (!btn) return;
  btn.setAttribute("aria-label", privacyHidden ? "Tampilkan saldo" : "Sembunyikan saldo");
  btn.setAttribute("title", privacyHidden ? "Tampilkan saldo" : "Sembunyikan saldo");
  btn.innerHTML = privacyHidden
    ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-10-8-10-8a18.34 18.34 0 0 1 4.22-5.94M9.9 4.24A10.4 10.4 0 0 1 12 4c7 0 10 8 10 8a18.28 18.28 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
    : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M1 12s3-8 11-8 11 8 11 8-3 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
}

/* ---------- nama pengguna ---------- */
function loadName() {
  try {
    userName = localStorage.getItem(NAME_KEY) || "";
  } catch (e) {
    userName = "";
  }
}
function saveName(name) {
  userName = name;
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch (e) {
    console.error("Gagal menyimpan nama", e);
  }
  updateBrandTitle();
}
function updateBrandTitle() {
  document.getElementById("brandTitle").textContent = userName ? `Buku Kas ${userName}` : "Buku Kas";
}
function openNameForm(isRename) {
  document.getElementById("fName").value = isRename ? userName : "";
  document.getElementById("nameError").style.display = "none";
  document.getElementById("nameModalTitle").textContent = isRename ? "Ubah nama" : "Selamat datang";
  document.getElementById("nameModalDesc").textContent = isRename
    ? "Hayoo... Mau Ganti Nama Lagi Yahh...?"
    : "Siapa nama pemilik buku kas ini? Sekalian catat saldo yang sudah kamu punya sekarang biar Saldo Total langsung akurat (boleh dilewati).";
  document.getElementById("nameCloseBtn").style.display = isRename ? "block" : "none";
  const showBalanceField = !isRename && !balanceSet;
  document.getElementById("startBalanceFieldWrap").style.display = showBalanceField ? "block" : "none";
  document.getElementById("fNameStartBalance").value = startingBalance || "";
  document.getElementById("nameOverlay").classList.add("open");
  setTimeout(() => {
    document.getElementById("fName").focus();
  }, 320);
}
function closeNameForm() {
  if (!userName) return;
  document.getElementById("nameOverlay").classList.remove("open");
}
function handleNameSubmit(e) {
  e.preventDefault();
  const val = document.getElementById("fName").value.trim();
  const errEl = document.getElementById("nameError");
  if (!val) {
    errEl.textContent = "Masukkan nama dulu ya.";
    errEl.style.display = "block";
    shakeEl(errEl);
    return;
  }
  saveName(val);

  const balanceFieldShown = document.getElementById("startBalanceFieldWrap").style.display !== "none";
  if (balanceFieldShown) {
    const raw = document.getElementById("fNameStartBalance").value;
    const bVal = raw === "" ? 0 : parseFloat(raw);
    if (isNaN(bVal) || bVal < 0) {
      errEl.textContent = "Saldo yang dimasukkan tidak valid.";
      errEl.style.display = "block";
      shakeEl(errEl);
      return;
    }
    saveBalance(bVal);
  }

  document.getElementById("nameOverlay").classList.remove("open");
}

/* ---------- saldo awal ---------- */
function loadBalance() {
  try {
    const v = localStorage.getItem(BALANCE_KEY);
    startingBalance = v !== null ? parseFloat(v) : 0;
    balanceSet = localStorage.getItem(BALANCE_SET_KEY) === "true";
  } catch (e) {
    startingBalance = 0;
    balanceSet = false;
  }
}
function saveBalance(val) {
  startingBalance = val;
  balanceSet = true;
  try {
    localStorage.setItem(BALANCE_KEY, String(val));
    localStorage.setItem(BALANCE_SET_KEY, "true");
  } catch (e) {
    console.error("Gagal menyimpan saldo awal", e);
  }
  renderCurrentView();
}
function openBalanceForm(isOnboarding) {
  document.getElementById("fStartBalance").value = startingBalance || "";
  document.getElementById("balanceError").style.display = "none";
  document.getElementById("balanceSkipBtn").style.display = isOnboarding ? "block" : "none";
  document.getElementById("balanceCloseBtn").style.display = isOnboarding ? "none" : "block";
  document.getElementById("balanceModalTitle").textContent = isOnboarding ? "Saldo rekening saat ini" : "Atur saldo awal";
  document.getElementById("balanceOverlay").classList.add("open");
  setTimeout(() => {
    document.getElementById("fStartBalance").focus();
  }, 320);
}
function closeBalanceForm() {
  document.getElementById("balanceOverlay").classList.remove("open");
}
function skipBalance() {
  saveBalance(startingBalance || 0);
  closeBalanceForm();
}
function handleBalanceSubmit(e) {
  e.preventDefault();
  const raw = document.getElementById("fStartBalance").value;
  const val = raw === "" ? 0 : parseFloat(raw);
  const errEl = document.getElementById("balanceError");
  if (isNaN(val) || val < 0) {
    errEl.textContent = "Masukkan angka yang valid.";
    errEl.style.display = "block";
    shakeEl(errEl);
    return;
  }
  saveBalance(val);
  closeBalanceForm();
}

/* ---------- modal bantuan ---------- */
function openHelpModal() {
  document.getElementById("helpOverlay").classList.add("open");
}
function closeHelpModal() {
  document.getElementById("helpOverlay").classList.remove("open");
}

/* ---------- modal segera hadir (Mode Berdua) ---------- */
function openComingSoonModal() {
  document.getElementById("comingSoonOverlay").classList.add("open");
}
function closeComingSoonModal() {
  document.getElementById("comingSoonOverlay").classList.remove("open");
}

/* ---------- modal pengingat tab Lainnya ---------- */
const NOTICE_HIDE_KEY = "buku-kas-hide-lainnya-notice";
let lainnyaNoticeHidden = false;

function loadNoticePref() {
  try {
    lainnyaNoticeHidden = localStorage.getItem(NOTICE_HIDE_KEY) === "true";
  } catch (e) {
    lainnyaNoticeHidden = false;
  }
}
function setLainnyaNoticeHidden(hidden) {
  lainnyaNoticeHidden = hidden;
  try {
    localStorage.setItem(NOTICE_HIDE_KEY, String(hidden));
  } catch (e) {
    console.error("Gagal menyimpan preferensi popup", e);
  }
}
function openLainnyaNotice() {
  if (lainnyaNoticeHidden) return;
  document.getElementById("lainnyaNoticeHide").checked = false;
  document.getElementById("lainnyaNoticeOverlay").classList.add("open");
}
function closeLainnyaNotice() {
  document.getElementById("lainnyaNoticeOverlay").classList.remove("open");
}

/* ---------- tab Lainnya: kalkulator alokasi ---------- */
function showLainnyaView(view) {
  lainnyaView = view;
  document.getElementById("lainnyaMenu").style.display = view === "menu" ? "block" : "none";
  document.getElementById("lainnyaKalkulator").style.display = view === "kalkulator" ? "block" : "none";
  document.getElementById("lainnyaTabungan").style.display = view === "tabungan" ? "block" : "none";
  if (view === "kalkulator") {
    renderCalcRows();
  }
  if (view === "tabungan") {
    activeSavingId = null;
    showTabunganView("list");
  }
}

function setCalcSource(src) {
  calcSource = src;
  document.getElementById("calcSrcGaji").classList.toggle("active", src === "gaji");
  document.getElementById("calcSrcBisnis").classList.toggle("active", src === "bisnis");
}

function setCalcPeriod(period) {
  calcPeriod = period;
}

function handleCalcIncomeInput() {
  const raw = document.getElementById("calcIncomeInput").value;
  calcIncome = raw === "" ? 0 : parseFloat(raw);
  if (isNaN(calcIncome)) calcIncome = 0;
  renderCalcRows();
}

function addCalcRow() {
  calcRows.push({ id: uid(), name: "", pct: 0 });
  renderCalcRows();
}

function removeCalcRow(id) {
  calcRows = calcRows.filter((r) => r.id !== id);
  renderCalcRows();
}

function updateCalcRowName(id, val) {
  const row = calcRows.find((r) => r.id === id);
  if (row) row.name = val;
}

function updateCalcRowPct(id, val) {
  const row = calcRows.find((r) => r.id === id);
  if (row) row.pct = val === "" ? 0 : parseFloat(val) || 0;
  renderCalcSummaryOnly();
}

function renderCalcRows() {
  const wrap = document.getElementById("calcRowsWrap");
  wrap.innerHTML = calcRows
    .map(
      (r) => `
    <div class="calc-row">
      <input type="text" placeholder="Nama kebutuhan" value="${escapeHtml(r.name)}" oninput="updateCalcRowName('${r.id}', this.value)">
      <input type="number" min="0" max="100" value="${r.pct}" oninput="updateCalcRowPct('${r.id}', this.value); refreshCalcRowRp('${r.id}')" id="calcPct-${r.id}">
      <div class="calc-row-rp" id="calcRp-${r.id}">${formatIDR((calcIncome * r.pct) / 100)}</div>
      <button type="button" class="calc-row-del" onclick="removeCalcRow('${r.id}')" aria-label="Hapus"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14z"/></svg></button>
    </div>`,
    )
    .join("");
  renderCalcSummaryOnly();
}

function refreshCalcRowRp(id) {
  const row = calcRows.find((r) => r.id === id);
  const el = document.getElementById("calcRp-" + id);
  if (row && el) el.textContent = formatIDR((calcIncome * row.pct) / 100);
}

function renderCalcSummaryOnly() {
  calcRows.forEach((r) => refreshCalcRowRp(r.id));
  const totalPct = calcRows.reduce((s, r) => s + (r.pct || 0), 0);
  const totalRp = (calcIncome * totalPct) / 100;
  const remainingPct = 100 - totalPct;
  const remainingRp = calcIncome - totalRp;
  let statusColor = "var(--income)";
  let statusLabel = "Pas 100%";
  if (remainingPct > 0.001) {
    statusColor = "var(--warn)";
    statusLabel = "Belum penuh";
  } else if (remainingPct < -0.001) {
    statusColor = "var(--danger)";
    statusLabel = "Melebihi 100%";
  }
  document.getElementById("calcSummary").innerHTML = `
    <div class="item"><div class="l">Total dialokasikan</div><div class="v">${totalPct.toFixed(0)}% &middot; ${formatIDR(totalRp)}</div></div>
    <div class="item"><div class="l">Sisa</div><div class="v" style="color:${remainingPct < 0 ? "var(--danger)" : "var(--ink)"}">${remainingPct.toFixed(0)}% &middot; ${formatIDR(remainingRp)}</div></div>
    <div class="item"><div class="l">Status</div><div class="v" style="color:${statusColor}">${statusLabel}</div></div>
  `;
}

/* ---------- struk hasil kalkulator ---------- */
function generateReceipt() {
  const totalPct = calcRows.reduce((s, r) => s + (r.pct || 0), 0);
  const totalRp = (calcIncome * totalPct) / 100;
  const remainingPct = 100 - totalPct;
  const remainingRp = calcIncome - totalRp;
  const periodLabel = calcPeriod === "mingguan" ? "Mingguan" : calcPeriod === "2mingguan" ? "2 Mingguan" : "Bulanan";
  const sourceLabel = calcSource === "gaji" ? "Gaji" : "Bisnis";
  const todayLabel = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });

  document.getElementById("receiptMeta").innerHTML = `
    <div class="receipt-meta-row"><span class="l">Tanggal</span><span class="v">${todayLabel}</span></div>
    <div class="receipt-meta-row"><span class="l">Sumber</span><span class="v">${sourceLabel}</span></div>
    <div class="receipt-meta-row"><span class="l">Periode</span><span class="v">${periodLabel}</span></div>
    <div class="receipt-meta-row"><span class="l">Nominal</span><span class="v">${formatIDR(calcIncome)}</span></div>
  `;

  const validRows = calcRows.filter((r) => r.name.trim());
  document.getElementById("receiptRows").innerHTML =
    validRows.length === 0
      ? `<div style="text-align:center;font-size:12px;color:var(--ink-muted)">Belum ada alokasi diisi.</div>`
      : validRows
          .map(
            (r) => `
      <div class="receipt-item">
        <div class="top"><span>${escapeHtml(r.name)}</span><span>${formatIDR((calcIncome * r.pct) / 100)}</span></div>
        <div class="sub">${r.pct}% dari pendapatan</div>
      </div>`,
          )
          .join("");

  document.getElementById("receiptTotals").innerHTML = `
    <div class="receipt-totals-row"><span>Total dialokasikan</span><span>${totalPct.toFixed(0)}%</span></div>
    <div class="receipt-totals-row"><span>Sisa</span><span>${remainingPct.toFixed(0)}% &middot; ${formatIDR(remainingRp)}</span></div>
    <div class="receipt-totals-row grand"><span>TOTAL</span><span>${formatIDR(totalRp)}</span></div>
  `;

  document.getElementById("receiptOverlay").classList.add("open");
}
function closeReceipt() {
  document.getElementById("receiptOverlay").classList.remove("open");
}

/* ---------- tabungan ---------- */
const SAVINGS_KEY = "buku-kas-savings";
let savings = []; // [{ id, name, target, deposits: [{ id, amount, date }] }]
let activeSavingId = null;
let savSubView = "calendar"; // calendar | months | performa
let savCalAnchor = new Date();
let savSelectedDate = null;
let savMonthsYear = new Date().getFullYear();
let savSelectedMonth = null; // 0-11
let confirmDepositId = null;
let confirmGoalDelete = false;

function loadSavings() {
  try {
    const raw = localStorage.getItem(SAVINGS_KEY);
    savings = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(savings)) savings = [];
    savings.forEach((g) => {
      if (!Array.isArray(g.deposits)) g.deposits = [];
      g.target = Number(g.target) || 0;
    });
  } catch (e) {
    savings = [];
  }
}
function saveSavings() {
  try {
    localStorage.setItem(SAVINGS_KEY, JSON.stringify(savings));
  } catch (e) {
    console.error("Gagal menyimpan tabungan", e);
  }
}
function goalSaved(goal) {
  return goal.deposits.reduce((s, d) => s + d.amount, 0);
}
function totalSavedAll() {
  return savings.reduce((s, g) => s + goalSaved(g), 0);
}
function getActiveGoal() {
  return savings.find((g) => g.id === activeSavingId) || null;
}
function sortedDeposits(goal) {
  return [...goal.deposits].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id > a.id ? 1 : -1));
}
function showSavError(el, msg) {
  el.textContent = msg;
  el.style.display = "block";
  shakeEl(el);
}

function showTabunganView(view) {
  document.getElementById("tabunganList").style.display = view === "list" ? "block" : "none";
  document.getElementById("tabunganDetail").style.display = view === "detail" ? "block" : "none";
  if (view === "list") renderTabunganList();
  else renderTabunganDetail();
}

/* --- daftar tabungan --- */
function renderTabunganList() {
  document.getElementById("savTotalCard").innerHTML = `
    <div class="sav-total">
      <div class="sav-total-label">Total tabungan</div>
      <div class="sav-total-amount">${formatIDR(totalSavedAll())}</div>
      <div class="sav-total-meta">${savings.length === 0 ? "Belum ada tujuan menabung" : savings.length + " tujuan menabung"}</div>
    </div>`;
  const wrap = document.getElementById("savList");
  if (savings.length === 0) {
    wrap.innerHTML = `<div class="empty-state">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/></svg>
      <div style="font-size:13px">Belum ada tabungan. Buat yang pertama di atas.</div>
    </div>`;
    return;
  }
  wrap.innerHTML = savings
    .map((g, i) => {
      const saved = goalSaved(g);
      const hasTarget = g.target > 0;
      const pct = hasTarget ? Math.min(100, (saved / g.target) * 100) : 0;
      const footer = hasTarget
        ? `<div class="sav-bar"><div class="sav-bar-fill" style="width:${pct}%"></div></div><div class="sav-card-meta">${pct.toFixed(0)}% dari ${formatIDR(g.target)}</div>`
        : `<div class="sav-card-meta">Tanpa target &middot; ${g.deposits.length} kali menabung</div>`;
      return `<button type="button" class="sav-card" style="--i:${i}" onclick="openSavingGoal('${g.id}')">
        <div class="sav-card-top"><div class="sav-card-name">${escapeHtml(g.name)}</div><div class="sav-card-chevron">&rsaquo;</div></div>
        <div class="sav-card-amount mono">${formatIDR(saved)}</div>
        ${footer}
      </button>`;
    })
    .join("");
}

function handleCreateSaving(e) {
  e.preventDefault();
  const errEl = document.getElementById("savCreateError");
  errEl.style.display = "none";
  const name = document.getElementById("savNameInput").value.trim();
  const rawTarget = document.getElementById("savTargetInput").value;
  const target = rawTarget === "" ? 0 : parseFloat(rawTarget);
  if (!name) {
    showSavError(errEl, "Isi dulu tabungan ini untuk apa.");
    return;
  }
  if (isNaN(target) || target < 0) {
    showSavError(errEl, "Target harus berupa angka yang valid.");
    return;
  }
  savings = [{ id: uid(), name, target, deposits: [] }, ...savings];
  saveSavings();
  document.getElementById("savNameInput").value = "";
  document.getElementById("savTargetInput").value = "";
  renderTabunganList();
}

/* --- detail satu tabungan --- */
function openSavingGoal(id) {
  activeSavingId = id;
  savSubView = "calendar";
  savCalAnchor = new Date();
  savSelectedDate = null;
  savMonthsYear = new Date().getFullYear();
  savSelectedMonth = null;
  confirmDepositId = null;
  confirmGoalDelete = false;
  document.getElementById("savDepositAmount").value = "";
  document.getElementById("savDepositDate").value = todayISO();
  document.getElementById("savDepositError").style.display = "none";
  showTabunganView("detail");
}
function closeSavingGoal() {
  activeSavingId = null;
  confirmGoalDelete = false;
  showTabunganView("list");
}

function renderTabunganDetail() {
  const goal = getActiveGoal();
  if (!goal) {
    closeSavingGoal();
    return;
  }
  renderSavSummary(goal);
  const map = {
    calendar: ["savTabCalendar", "savViewCalendar"],
    months: ["savTabMonths", "savViewMonths"],
    performa: ["savTabPerforma", "savViewPerforma"],
  };
  Object.keys(map).forEach((k) => {
    document.getElementById(map[k][0]).classList.toggle("active", k === savSubView);
    document.getElementById(map[k][1]).style.display = k === savSubView ? "block" : "none";
  });
  if (savSubView === "calendar") renderSavCalendar(goal);
  else if (savSubView === "months") renderSavMonths(goal);
  else renderSavPerforma(goal);
}

function renderSavSummary(goal) {
  const saved = goalSaved(goal);
  const hasTarget = goal.target > 0;
  const pct = hasTarget ? Math.min(100, (saved / goal.target) * 100) : 0;
  const progress = hasTarget
    ? `<div class="sav-bar"><div class="sav-bar-fill" style="width:${pct}%"></div></div>
       <div class="sav-card-meta">${pct.toFixed(0)}% dari target ${formatIDR(goal.target)} &middot; sisa ${formatIDR(Math.max(0, goal.target - saved))}</div>`
    : `<div class="sav-card-meta">Tanpa target &middot; ${goal.deposits.length} kali menabung</div>`;
  const actions = confirmGoalDelete
    ? `<div class="sav-confirm">Hapus tabungan ini? Uang yang sudah ditabung (${formatIDR(saved)}) akan dikembalikan ke Saldo Total.
         <div class="btns"><button type="button" class="btn-danger-sm" onclick="confirmDeleteGoalNow()">Ya, hapus</button><button type="button" class="btn-plain-sm" onclick="cancelDeleteGoal()">Batal</button></div>
       </div>`
    : `<button type="button" class="btn-mini" onclick="requestDeleteGoal()">Hapus tabungan</button>`;
  document.getElementById("savSummary").innerHTML = `
    <div class="sav-hero">
      <div class="sav-hero-label">Tabungan untuk</div>
      <div class="sav-hero-name serif">${escapeHtml(goal.name)}</div>
      <div class="sav-hero-amount mono">${formatIDR(saved)}</div>
      ${progress}
      <div class="sav-hero-actions">${actions}</div>
    </div>`;
}

function requestDeleteGoal() {
  confirmGoalDelete = true;
  renderTabunganDetail();
}
function cancelDeleteGoal() {
  confirmGoalDelete = false;
  renderTabunganDetail();
}
function confirmDeleteGoalNow() {
  savings = savings.filter((g) => g.id !== activeSavingId);
  saveSavings();
  confirmGoalDelete = false;
  activeSavingId = null;
  renderCurrentView();
  showTabunganView("list");
}

function handleDepositSubmit(e) {
  e.preventDefault();
  const goal = getActiveGoal();
  if (!goal) return;
  const errEl = document.getElementById("savDepositError");
  errEl.style.display = "none";
  const amount = parseFloat(document.getElementById("savDepositAmount").value);
  const date = document.getElementById("savDepositDate").value;
  if (!amount || isNaN(amount) || amount <= 0) {
    showSavError(errEl, "Masukkan nominal yang valid.");
    return;
  }
  if (!date || date < "2000-01-01" || date > "2100-12-31") {
    showSavError(errEl, "Pilih tanggal yang valid.");
    return;
  }
  goal.deposits = [{ id: uid(), amount, date }, ...goal.deposits];
  saveSavings();
  document.getElementById("savDepositAmount").value = "";
  savCalAnchor = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, 1);
  savSelectedDate = date;
  confirmDepositId = null;
  renderCurrentView(); // Saldo Total ikut berkurang
  renderTabunganDetail();
}

function setSavSubView(view) {
  savSubView = view;
  renderTabunganDetail();
}

function requestDeleteDeposit(id) {
  confirmDepositId = id;
  renderTabunganDetail();
}
function cancelDeleteDeposit() {
  confirmDepositId = null;
  renderTabunganDetail();
}
function confirmDeleteDeposit(id) {
  const goal = getActiveGoal();
  if (!goal) return;
  goal.deposits = goal.deposits.filter((d) => d.id !== id);
  confirmDepositId = null;
  saveSavings();
  renderCurrentView(); // uang kembali ke Saldo Total
  renderTabunganDetail();
}

function depositRowsHtml(list, emptyMsg) {
  if (list.length === 0) return `<div class="empty-note">${emptyMsg}</div>`;
  return list
    .map((d, i) => {
      const dateStr = new Date(d.date + "T00:00:00").toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
      const actions =
        confirmDepositId === d.id
          ? `<div style="display:flex;gap:4px"><button type="button" class="btn-danger-sm" onclick="confirmDeleteDeposit('${d.id}')">Hapus</button><button type="button" class="btn-plain-sm" onclick="cancelDeleteDeposit()">Batal</button></div>`
          : `<div class="row-actions" style="display:flex;gap:2px"><button type="button" onclick="requestDeleteDeposit('${d.id}')" aria-label="Hapus setoran"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14z"/></svg></button></div>`;
      return `<div class="ledger-row" style="--i:${i}">
        <div class="ico" style="${icoStyle("Setoran")}">${iconSvg("Setoran")}</div>
        <div class="ledger-main"><div class="ledger-cat">Setoran</div><div class="ledger-note">${dateStr}</div></div>
        <div class="ledger-amt mono" style="color:var(--income)">+${formatIDR(d.amount)}</div>
        ${actions}
      </div>`;
    })
    .join("");
}

/* --- tab Kalender tabungan --- */
function savCalPrev() {
  savCalAnchor = new Date(savCalAnchor.getFullYear(), savCalAnchor.getMonth() - 1, 1);
  savSelectedDate = null;
  renderTabunganDetail();
}
function savCalNext() {
  savCalAnchor = new Date(savCalAnchor.getFullYear(), savCalAnchor.getMonth() + 1, 1);
  savSelectedDate = null;
  renderTabunganDetail();
}
function savCalToday() {
  savCalAnchor = new Date();
  savSelectedDate = todayISO();
  renderTabunganDetail();
}
function selectSavDate(iso) {
  savSelectedDate = savSelectedDate === iso ? null : iso;
  renderTabunganDetail();
}

function renderSavCalendar(goal) {
  const y = savCalAnchor.getFullYear(),
    m = savCalAnchor.getMonth();
  document.getElementById("savCalLabel").textContent = `${MONTH_LABELS[m]} ${y}`;
  const hasDeposit = {};
  goal.deposits.forEach((d) => {
    hasDeposit[d.date] = true;
  });
  const today = todayISO();
  const cells = buildCalendarCells(savCalAnchor);
  document.getElementById("savCalendarGrid").innerHTML = cells
    .map((d, i) => {
      if (!d) return `<div class="cal-cell empty"></div>`;
      const iso = toISO(d);
      const cls = ["cal-cell"];
      if (iso === today) cls.push("today");
      if (iso === savSelectedDate) cls.push("selected");
      const dot = hasDeposit[iso] ? '<span class="cal-dot inc"></span>' : "";
      return `<button type="button" class="${cls.join(" ")}" style="--i:${i}" onclick="selectSavDate('${iso}')">
        <span class="cal-daynum">${d.getDate()}</span>
        <span class="cal-dots">${dot}</span>
      </button>`;
    })
    .join("");

  const detailEl = document.getElementById("savDateDetail");
  if (!savSelectedDate) {
    detailEl.innerHTML = `<div class="empty-note">Klik salah satu tanggal untuk lihat setoran di hari itu.</div>`;
    return;
  }
  const dayDeps = sortedDeposits(goal).filter((d) => d.date === savSelectedDate);
  const total = dayDeps.reduce((s, d) => s + d.amount, 0);
  const label = new Date(savSelectedDate + "T00:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  detailEl.innerHTML = `
    <div class="detail-block">
      <div class="detail-title">${label}</div>
      <div class="detail-totals">
        <div><div class="l" style="color:var(--income)">Ditabung</div><div class="v">${formatIDR(total)}</div></div>
      </div>
      ${depositRowsHtml(dayDeps, "Tidak ada setoran di tanggal ini.")}
    </div>`;
}

/* --- tab Bulan tabungan --- */
function savMonthsPrevYear() {
  savMonthsYear--;
  savSelectedMonth = null;
  renderTabunganDetail();
}
function savMonthsNextYear() {
  savMonthsYear++;
  savSelectedMonth = null;
  renderTabunganDetail();
}
function selectSavMonth(m) {
  savSelectedMonth = savSelectedMonth === m ? null : m;
  renderTabunganDetail();
}

function renderSavMonths(goal) {
  document.getElementById("savYearLabel").textContent = savMonthsYear;
  const now = new Date();
  const cards = [];
  for (let m = 0; m < 12; m++) {
    const prefix = `${savMonthsYear}-${pad2(m + 1)}`;
    const deps = goal.deposits.filter((d) => d.date.startsWith(prefix));
    const total = deps.reduce((s, d) => s + d.amount, 0);
    const isEmpty = deps.length === 0;
    const isActive = savSelectedMonth === m;
    const isCurrent = savMonthsYear === now.getFullYear() && m === now.getMonth();
    cards.push(`<button type="button" class="month-card ${isActive ? "active" : ""} ${isEmpty ? "empty-month" : ""} ${isCurrent ? "current-month" : ""}" style="--i:${m}" onclick="selectSavMonth(${m})">
      <div class="name">${MONTH_SHORT[m]}${isCurrent ? " <span class='current-dot'></span>" : ""}</div>
      <div class="net">${isEmpty ? "—" : formatShort(total)}</div>
    </button>`);
  }
  document.getElementById("savMonthsGrid").innerHTML = cards.join("");

  const detailEl = document.getElementById("savMonthDetail");
  if (savSelectedMonth === null) {
    detailEl.innerHTML = `<div class="empty-note">Klik salah satu bulan untuk lihat setoran di bulan itu.</div>`;
    return;
  }
  const prefix = `${savMonthsYear}-${pad2(savSelectedMonth + 1)}`;
  const deps = sortedDeposits(goal).filter((d) => d.date.startsWith(prefix));
  const total = deps.reduce((s, d) => s + d.amount, 0);
  detailEl.innerHTML = `
    <div class="detail-block">
      <div class="detail-title">${MONTH_LABELS[savSelectedMonth]} ${savMonthsYear}</div>
      <div class="detail-totals">
        <div><div class="l" style="color:var(--income)">Ditabung</div><div class="v">${formatIDR(total)}</div></div>
        <div><div class="l">Jumlah setoran</div><div class="v">${deps.length}x</div></div>
      </div>
      ${depositRowsHtml(deps, "Tidak ada setoran di bulan ini.")}
    </div>`;
}

/* --- tab Performa tabungan --- */
function animateCurveIn(container) {
  requestAnimationFrame(() => {
    const path = container.querySelector(".curve-line");
    if (!path) return;
    const len = path.getTotalLength();
    path.style.strokeDasharray = len;
    path.style.strokeDashoffset = len;
    requestAnimationFrame(() => {
      path.style.strokeDashoffset = 0;
    });
  });
}

function renderSavPerforma(goal) {
  const el = document.getElementById("savViewPerforma");
  if (goal.deposits.length === 0) {
    el.innerHTML = `<div class="empty-note">Belum ada setoran. Mulai menabung dulu, nanti performanya muncul di sini.</div>`;
    return;
  }
  const byMonth = {};
  goal.deposits.forEach((d) => {
    const k = d.date.slice(0, 7);
    byMonth[k] = (byMonth[k] || 0) + d.amount;
  });
  const keys = Object.keys(byMonth).sort();
  const now = new Date();
  const nowKey = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
  const endKey = keys[keys.length - 1] > nowKey ? keys[keys.length - 1] : nowKey;

  // daftar bulan dari setoran pertama sampai bulan ini (atau setoran terakhir)
  const months = [];
  let [y, mo] = keys[0].split("-").map(Number);
  const [ey, em] = endKey.split("-").map(Number);
  while (y < ey || (y === ey && mo <= em)) {
    months.push({ y, mo, key: `${y}-${pad2(mo)}` });
    mo++;
    if (mo > 12) {
      mo = 1;
      y++;
    }
  }
  const multiYear = months[0].y !== months[months.length - 1].y;

  let running = 0;
  const points = [{ label: "Mulai", value: 0 }];
  months.forEach((m) => {
    running += byMonth[m.key] || 0;
    points.push({ label: MONTH_SHORT[m.mo - 1] + (multiYear ? " " + String(m.y).slice(2) : ""), value: running });
  });

  const total = running;
  const avg = total / months.length;
  let bestKey = keys[0];
  keys.forEach((k) => {
    if (byMonth[k] > byMonth[bestKey]) bestKey = k;
  });
  const [by, bm] = bestKey.split("-").map(Number);

  let estimateHtml = "";
  if (goal.target > 0) {
    const remaining = goal.target - total;
    if (remaining <= 0) {
      estimateHtml = `<div class="sav-estimate">Target tercapai. Kamu sudah menabung ${formatIDR(total)} dari target ${formatIDR(goal.target)}.</div>`;
    } else if (avg > 0) {
      const n = Math.ceil(remaining / avg);
      estimateHtml = `<div class="sav-estimate">Dengan rata-rata ${formatIDR(avg)} per bulan, sisa ${formatIDR(remaining)} diperkirakan tercapai sekitar ${n} bulan lagi.</div>`;
    }
  }

  el.innerHTML = `
    ${estimateHtml}
    <div class="detail-totals">
      <div><div class="l">Total ditabung</div><div class="v">${formatIDR(total)}</div></div>
      <div><div class="l">Rata-rata / bulan</div><div class="v">${formatIDR(avg)}</div></div>
      <div><div class="l">Bulan terbaik</div><div class="v">${MONTH_SHORT[bm - 1]} ${by}</div><div class="sav-sub">${formatIDR(byMonth[bestKey])}</div></div>
    </div>
    <div class="section-label">Grafik tabungan</div>
    <div class="curve-wrap">${generateSavingsCurveSvg(points)}</div>`;
  animateCurveIn(el);
}

function generateSavingsCurveSvg(points) {
  const W = 360,
    H = 210,
    padL = 14,
    padR = 14,
    padT = 16,
    padB = 28;
  const chartW = W - padL - padR,
    chartH = H - padT - padB;
  const maxV = Math.max(...points.map((p) => p.value), 1);
  const pts = points.map((p, i) => ({
    x: padL + (i / (points.length - 1)) * chartW,
    y: padT + chartH - (p.value / maxV) * chartH,
  }));
  let path = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i],
      p1 = pts[i + 1];
    const mx = (p0.x + p1.x) / 2,
      my = (p0.y + p1.y) / 2;
    path += ` Q ${p0.x} ${p0.y} ${mx} ${my}`;
  }
  const last = pts[pts.length - 1];
  path += ` L ${last.x} ${last.y}`;
  const baseY = padT + chartH;
  const areaPath = `${path} L ${last.x} ${baseY} L ${pts[0].x} ${baseY} Z`;

  const step = Math.ceil(points.length / 6);
  let labels = "";
  for (let i = 0; i < points.length; i += step) {
    labels += `<text x="${pts[i].x}" y="${H - 8}" text-anchor="${i === 0 ? "start" : "middle"}" font-size="11" fill="var(--ink-muted)">${points[i].label}</text>`;
  }

  return `<svg width="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="display:block;max-width:520px;margin:0 auto">
    <line x1="${padL}" y1="${baseY}" x2="${W - padR}" y2="${baseY}" stroke="var(--surface3)" stroke-width="2"/>
    <path d="${areaPath}" fill="var(--income-fill)" fill-opacity="0.7" stroke="none"/>
    <path class="curve-line" d="${path}" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>
    <circle cx="${last.x}" cy="${last.y}" r="5" fill="var(--ink)" stroke="#fff" stroke-width="2"/>
    ${labels}
  </svg>`;
}

/* ---------- ikon kategori ---------- */
const ICONS = {
  Makanan: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  Transportasi: '<rect x="4" y="3" width="16" height="14" rx="3"/><path d="M4 11h16"/><circle cx="8" cy="20" r="1.5"/><circle cx="16" cy="20" r="1.5"/>',
  Belanja: '<path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
  Tagihan: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2V2z"/><path d="M9 7h6M9 11h6"/>',
  Hiburan: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3V9z"/>',
  Kesehatan: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z"/>',
  Pendidikan: '<path d="M2 9l10-5 10 5-10 5L2 9z"/><path d="M6 11v5c0 1 3 3 6 3s6-2 6-3v-5"/>',
  Gaji: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  Bonus: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"/>',
  Usaha: '<path d="M3 9l1-5h16l1 5"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/>',
  Investasi: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  Setoran: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  Harian: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M12 14v3"/>',
  Mingguan: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 15h8"/>',
  Bulanan: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 14h8M8 17.5h8"/>',
};
const ICON_DEFAULT = '<circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/>';
const ICON_COLORS = {
  Makanan: ["#fde2cf", "#b4562a"],
  Transportasi: ["#d5e6f7", "#3b6fa0"],
  Belanja: ["#f6d6e4", "#a8456f"],
  Tagihan: ["#fbeeb8", "#8a6d00"],
  Hiburan: ["#e3dcf5", "#6a4fb3"],
  Kesehatan: ["#d3ecdc", "#2f7a55"],
  Pendidikan: ["#d6efee", "#2a7a78"],
  Gaji: ["#d3ecdc", "#2f7a55"],
  Bonus: ["#fbeeb8", "#8a6d00"],
  Usaha: ["#fde2cf", "#b4562a"],
  Investasi: ["#d5e6f7", "#3b6fa0"],
  Setoran: ["#f6d6e4", "#a8456f"],
  Harian: ["#d5e6f7", "#3b6fa0"],
  Mingguan: ["#e3dcf5", "#6a4fb3"],
  Bulanan: ["#fde2cf", "#b4562a"],
};
function icoStyle(name) {
  const c = ICON_COLORS[name] || ["#e6e4dc", "#6f6e69"];
  return `background:${c[0]};color:${c[1]}`;
}
function iconSvg(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICON_DEFAULT}</svg>`;
}

/* ---------- analisis: grafik donat ---------- */
let anMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let anType = "expense"; // expense | income
let anGroup = "kategori"; // kategori | sumber
const AN_COLORS = [
  { c: "#ef9a8e", t: "#1c1c1e" }, // koral
  { c: "#f2cc6b", t: "#1c1c1e" }, // mustard
  { c: "#a3cdb4", t: "#1c1c1e" }, // sage
  { c: "#9ec1e6", t: "#1c1c1e" }, // biru bedak
  { c: "#bfaee6", t: "#1c1c1e" }, // lilac
  { c: "#f4bf9a", t: "#1c1c1e" }, // peach
  { c: "#e3a0bd", t: "#1c1c1e" }, // mawar
  { c: "#d4d1c4", t: "#1c1c1e" }, // pasir
];
const SOURCE_LABELS = { harian: "Harian", mingguan: "Mingguan", bulanan: "Bulanan" };

function anPrev() {
  anMonth = new Date(anMonth.getFullYear(), anMonth.getMonth() - 1, 1);
  renderAnalisis();
}
function anNext() {
  anMonth = new Date(anMonth.getFullYear(), anMonth.getMonth() + 1, 1);
  renderAnalisis();
}
function anToday() {
  const n = new Date();
  anMonth = new Date(n.getFullYear(), n.getMonth(), 1);
  renderAnalisis();
}
function setAnType(t) {
  anType = t;
  renderAnalisis();
}
function setAnGroup(g) {
  anGroup = g;
  renderAnalisis();
}

function analisisItems() {
  const prefix = `${anMonth.getFullYear()}-${pad2(anMonth.getMonth() + 1)}`;
  const totals = {};
  transactions
    .filter((t) => t.type === anType && t.date.startsWith(prefix))
    .forEach((t) => {
      const key = anGroup === "kategori" ? t.category : SOURCE_LABELS[t.source] || t.source;
      totals[key] = (totals[key] || 0) + t.amount;
    });
  const total = Object.values(totals).reduce((a, b) => a + b, 0);
  const items = Object.entries(totals)
    .map(([name, amount]) => ({ name, amount, pct: total ? (amount / total) * 100 : 0 }))
    .sort((a, b) => b.amount - a.amount);
  items.forEach((it, i) => {
    it.color = AN_COLORS[i % AN_COLORS.length];
  });
  return { items, total };
}

function donutSvg(items, total, topLabel) {
  const CX = 140,
    CY = 140,
    R = 94,
    SW = 38,
    C = 2 * Math.PI * R;
  let arcs = "",
    labels = "",
    offset = 0;
  if (total > 0) {
    items.forEach((it) => {
      const frac = it.amount / total,
        len = frac * C;
      const gap = items.length > 1 ? Math.min(3, len * 0.4) : 0;
      const dash = Math.max(len - gap, 0.5);
      arcs += `<circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="${it.color.c}" stroke-width="${SW}" stroke-dasharray="${dash.toFixed(2)} ${(C - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${CX} ${CY})"/>`;
      if (frac >= 0.06) {
        const ang = ((offset + len / 2) / C) * 2 * Math.PI - Math.PI / 2;
        labels += `<text x="${(CX + R * Math.cos(ang)).toFixed(1)}" y="${(CY + R * Math.sin(ang) + 4.5).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="${it.color.t}">${Math.round(frac * 100)}%</text>`;
      }
      offset += len;
    });
  } else {
    arcs = `<circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="var(--surface3)" stroke-width="${SW}"/>`;
  }
  const amountText = formatIDR(total);
  const fs = amountText.length > 12 ? 16 : 19;
  return `<svg class="an-donut" viewBox="0 0 280 280" role="img" aria-label="Grafik donat ${topLabel}">
    ${arcs}${labels}
    <text x="${CX}" y="${CY - 8}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--ink-muted)">${topLabel}</text>
    <text x="${CX}" y="${CY + 16}" text-anchor="middle" font-size="${fs}" font-weight="800" fill="var(--ink)">${amountText}</text>
  </svg>`;
}

function renderAnalisis() {
  document.getElementById("anLabel").textContent = `${MONTH_LABELS[anMonth.getMonth()]} ${anMonth.getFullYear()}`;
  document.getElementById("anTabExpense").classList.toggle("active", anType === "expense");
  document.getElementById("anTabIncome").classList.toggle("active", anType === "income");
  document.getElementById("anGrpKategori").classList.toggle("active", anGroup === "kategori");
  document.getElementById("anGrpSumber").classList.toggle("active", anGroup === "sumber");

  const { items, total } = analisisItems();
  document.getElementById("anChart").innerHTML = donutSvg(items, total, anType === "expense" ? "Pengeluaran" : "Pemasukan");
  const list = document.getElementById("anList");
  if (items.length === 0) {
    list.innerHTML = `<div class="empty-note">Belum ada ${anType === "expense" ? "pengeluaran" : "pemasukan"} di bulan ini.</div>`;
    return;
  }
  list.innerHTML = items
    .map(
      (it) => `<div class="an-row">
      <span class="an-dot" style="background:${it.color.c}"></span>
      <div class="an-ico" style="${icoStyle(it.name)}">${iconSvg(it.name)}</div>
      <div class="an-name">${escapeHtml(it.name)}</div>
      <div class="an-pct">${it.pct < 1 ? "&lt;1" : Math.round(it.pct)}%</div>
      <div class="an-amt">${formatIDR(it.amount)}</div>
    </div>`,
    )
    .join("");
}

/* ---------- data storage ---------- */
function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) transactions = JSON.parse(raw);
  } catch (e) {
    console.error("Gagal memuat data", e);
  }
}
function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
  } catch (e) {
    console.error("Gagal menyimpan data", e);
  }
}

/* ---------- tab utama ---------- */
const LOG_TABS = ["harian", "mingguan", "bulanan"];
let lastLogTab = "harian";

function setTab(tab) {
  activeTab = tab;
  const isLog = LOG_TABS.includes(tab);
  if (isLog) lastLogTab = tab;
  ["Harian", "Mingguan", "Bulanan"].forEach((t) => {
    document.getElementById("tab" + t).classList.toggle("active", t.toLowerCase() === tab);
  });
  document.getElementById("heroCard").style.display = isLog ? "block" : "none";
  document.getElementById("logTabs").style.display = isLog ? "flex" : "none";
  document.getElementById("panelHarian").style.display = tab === "harian" ? "block" : "none";
  document.getElementById("panelMingguan").style.display = tab === "mingguan" ? "block" : "none";
  document.getElementById("panelBulanan").style.display = tab === "bulanan" ? "block" : "none";
  document.getElementById("panelAnalisis").style.display = tab === "analisis" ? "block" : "none";
  document.getElementById("panelHistory").style.display = tab === "history" ? "block" : "none";
  document.getElementById("panelLainnya").style.display = tab === "lainnya" ? "block" : "none";
  document.getElementById("navBuku").classList.toggle("active", isLog);
  document.getElementById("navAnalisis").classList.toggle("active", tab === "analisis");
  document.getElementById("navHistory").classList.toggle("active", tab === "history");
  document.getElementById("navLainnya").classList.toggle("active", tab === "lainnya");
  document.getElementById("addTxBtn").style.display = isLog ? "flex" : "none";
  if (isLog) pendingSource = tab;
  if (tab === "lainnya") {
    showLainnyaView("menu");
    openLainnyaNotice();
  }
  window.scrollTo(0, 0);
  renderCurrentView();
}

function renderCurrentView() {
  renderTotalBalance();
  if (activeTab === "history") renderHistory();
  else if (activeTab === "analisis") renderAnalisis();
  else renderSourceTab(activeTab);
}

function renderTotalBalance() {
  // Saldo total: saldo awal + akumulasi transaksi sepanjang waktu - uang yang sudah ditabung, TIDAK reset tiap bulan
  const totalBalance = startingBalance + transactions.reduce((s, t) => s + (t.type === "income" ? t.amount : -t.amount), 0) - totalSavedAll();

  // Pemasukan & pengeluaran: hanya bulan berjalan, otomatis reset tiap ganti bulan
  const now = new Date();
  const monthStart = toISO(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEnd = toISO(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const monthTx = transactions.filter((t) => t.date >= monthStart && t.date <= monthEnd);
  const monthIncome = monthTx.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const monthExpense = monthTx.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  const balEl = document.getElementById("totalBalance");
  const incEl = document.getElementById("allIncome");
  const expEl = document.getElementById("allExpense");
  const MASK = "Rp••••••••";

  if (privacyHidden) {
    balEl.textContent = MASK;
    balEl.dataset.rawValue = totalBalance;
    incEl.textContent = MASK;
    incEl.dataset.rawValue = monthIncome;
    expEl.textContent = MASK;
    expEl.dataset.rawValue = monthExpense;
  } else {
    animateNumberText(balEl, totalBalance);
    animateNumberText(incEl, monthIncome);
    animateNumberText(expEl, monthExpense);
  }
  balEl.style.color = totalBalance >= 0 ? "var(--ink)" : "var(--danger)";
}

/* ---------- ledger row renderer (dipakai di semua tempat) ---------- */
function ledgerRowsHtml(txArray, emptyMessage) {
  if (txArray.length === 0) {
    return `<div class="empty-state">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
      <div style="font-size:13px">${emptyMessage || "Belum ada catatan."}</div>
      <a onclick="openAddForm()">Catat transaksi</a>
    </div>`;
  }
  return txArray
    .map((t, i) => {
      const d = new Date(t.date + "T00:00:00");
      const dateStr = d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
      const color = t.type === "income" ? "var(--income)" : "var(--expense)";
      const sign = t.type === "income" ? "+" : "-";
      const actions =
        confirmDeleteId === t.id
          ? `<div style="display:flex;gap:4px">
           <button onclick="confirmDelete('${t.id}')" class="btn-danger-sm">Hapus</button>
           <button onclick="cancelDelete()" class="btn-plain-sm">Batal</button>
         </div>`
          : `<div class="row-actions" style="display:flex;gap:2px">
           <button onclick="openEditForm('${t.id}')" aria-label="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
           <button onclick="requestDelete('${t.id}')" aria-label="Hapus"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14z"/></svg></button>
         </div>`;
      return `<div class="ledger-row" style="--i:${i}">
      <div class="ico" style="${icoStyle(t.category)}">${iconSvg(t.category)}</div>
      <div class="ledger-main">
        <div class="ledger-cat">${escapeHtml(t.category)}</div>
        <div class="ledger-note">${dateStr}${t.note ? " &middot; " + escapeHtml(t.note) : ""}</div>
      </div>
      <div class="ledger-amt mono" style="color:${color}">${sign}${formatIDR(t.amount)}</div>
      ${actions}
    </div>`;
    })
    .join("");
}

/* ---------- render tab HARIAN/MINGGUAN/BULANAN ---------- */
function renderSourceTab(source) {
  const now = new Date();
  const monthStart = toISO(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEnd = toISO(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const list = transactions.filter((t) => t.source === source && t.date >= monthStart && t.date <= monthEnd).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id > a.id ? 1 : -1));

  const capitalized = source.charAt(0).toUpperCase() + source.slice(1);
  const ledgerEl = document.getElementById("ledger" + capitalized);
  if (ledgerEl) ledgerEl.innerHTML = ledgerRowsHtml(list, "Belum ada catatan di sini bulan ini.");

  const catEl = document.getElementById("cat" + capitalized);
  if (catEl) {
    const html = categoryBreakdownHtml(list);
    catEl.innerHTML = html || `<div class="empty-note">Belum ada kategori yang tercatat bulan ini.</div>`;
  }
}

/* ---------- form tambah/edit transaksi ---------- */
function openAddForm() {
  if (!LOG_TABS.includes(activeTab)) return;
  editingId = null;
  editingSource = null;
  pendingSource = activeTab;
  document.getElementById("modalTitle").textContent = "Catat transaksi";
  document.getElementById("submitBtn").textContent = "Simpan";
  setFormType("expense");
  document.getElementById("fAmount").value = "";
  document.getElementById("fDate").value = todayISO();
  document.getElementById("fNote").value = "";
  document.getElementById("formError").style.display = "none";
  document.getElementById("modalOverlay").classList.add("open");
  setTimeout(() => {
    document.getElementById("fAmount").focus();
  }, 320);
}
function openEditForm(id) {
  const tx = transactions.find((t) => t.id === id);
  if (!tx) return;
  editingId = id;
  editingSource = tx.source;
  document.getElementById("modalTitle").textContent = "Ubah transaksi";
  document.getElementById("submitBtn").textContent = "Simpan perubahan";
  setFormType(tx.type);
  document.getElementById("fCategory").value = tx.category;
  document.getElementById("fAmount").value = tx.amount;
  document.getElementById("fDate").value = tx.date;
  document.getElementById("fNote").value = tx.note || "";
  document.getElementById("formError").style.display = "none";
  document.getElementById("modalOverlay").classList.add("open");
}
function closeForm() {
  document.getElementById("modalOverlay").classList.remove("open");
  editingId = null;
  editingSource = null;
}

function setFormType(type) {
  formType = type;
  document.getElementById("btnTypeExpense").classList.toggle("active", type === "expense");
  document.getElementById("btnTypeIncome").classList.toggle("active", type === "income");
  const sel = document.getElementById("fCategory");
  sel.innerHTML = "";
  CATEGORIES[type].forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c;
    opt.textContent = c;
    sel.appendChild(opt);
  });
}

function handleSubmit(e) {
  e.preventDefault();
  const amount = parseFloat(document.getElementById("fAmount").value);
  const date = document.getElementById("fDate").value;
  const category = document.getElementById("fCategory").value;
  const note = document.getElementById("fNote").value.trim();
  const errEl = document.getElementById("formError");
  if (!amount || isNaN(amount) || amount <= 0) {
    errEl.textContent = "Masukkan jumlah yang valid.";
    errEl.style.display = "block";
    shakeEl(errEl);
    return;
  }
  if (!date) {
    errEl.textContent = "Pilih tanggal.";
    errEl.style.display = "block";
    shakeEl(errEl);
    return;
  }
  const source = editingId ? editingSource : pendingSource;
  const tx = { id: editingId || uid(), type: formType, amount, category, date, note, source };
  if (editingId) {
    transactions = transactions.map((t) => (t.id === editingId ? tx : t));
  } else {
    transactions = [tx, ...transactions];
  }
  saveData();
  closeForm();
  renderCurrentView();
}

function requestDelete(id) {
  confirmDeleteId = id;
  renderCurrentView();
}
function cancelDelete() {
  confirmDeleteId = null;
  renderCurrentView();
}
function confirmDelete(id) {
  transactions = transactions.filter((t) => t.id !== id);
  confirmDeleteId = null;
  saveData();
  renderCurrentView();
}

/* ---------- HISTORY: subtabs ---------- */
function setHistorySubView(view) {
  historySubView = view;
  document.getElementById("subtabCalendar").classList.toggle("active", view === "calendar");
  document.getElementById("subtabMonths").classList.toggle("active", view === "months");
  document.getElementById("calendarView").style.display = view === "calendar" ? "block" : "none";
  document.getElementById("monthsView").style.display = view === "months" ? "block" : "none";
  renderHistory();
}
function renderHistory() {
  if (historySubView === "calendar") renderCalendar();
  else renderMonthsGrid();
}

/* ---------- HISTORY: kalender ---------- */
function historyCalPrev() {
  historyCalAnchor = new Date(historyCalAnchor.getFullYear(), historyCalAnchor.getMonth() - 1, 1);
  historySelectedDate = null;
  renderCalendar();
}
function historyCalNext() {
  historyCalAnchor = new Date(historyCalAnchor.getFullYear(), historyCalAnchor.getMonth() + 1, 1);
  historySelectedDate = null;
  renderCalendar();
}
function historyCalToday() {
  historyCalAnchor = new Date();
  historySelectedDate = todayISO();
  renderCalendar();
}

function buildCalendarCells(anchor) {
  const y = anchor.getFullYear(),
    m = anchor.getMonth();
  const first = new Date(y, m, 1);
  const firstWeekday = (first.getDay() + 6) % 7; // Senin = 0
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(y, m, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function selectHistoryDate(iso) {
  historySelectedDate = historySelectedDate === iso ? null : iso;
  renderCalendar();
}

function renderCalendar() {
  const y = historyCalAnchor.getFullYear(),
    m = historyCalAnchor.getMonth();
  document.getElementById("historyCalLabel").textContent = `${MONTH_LABELS[m]} ${y}`;
  const cells = buildCalendarCells(historyCalAnchor);
  const today = todayISO();
  const grid = document.getElementById("calendarGrid");
  grid.innerHTML = cells
    .map((d, i) => {
      if (!d) return `<div class="cal-cell empty"></div>`;
      const iso = toISO(d);
      const dayTx = transactions.filter((t) => t.date === iso);
      const inc = dayTx.some((t) => t.type === "income");
      const exp = dayTx.some((t) => t.type === "expense");
      const dots = (inc ? '<span class="cal-dot inc"></span>' : "") + (exp ? '<span class="cal-dot exp"></span>' : "");
      const cls = ["cal-cell"];
      if (iso === today) cls.push("today");
      if (iso === historySelectedDate) cls.push("selected");
      return `<button type="button" class="${cls.join(" ")}" style="--i:${i}" onclick="selectHistoryDate('${iso}')">
      <span class="cal-daynum">${d.getDate()}</span>
      <span class="cal-dots">${dots}</span>
    </button>`;
    })
    .join("");

  const detailEl = document.getElementById("dateDetail");
  if (!historySelectedDate) {
    detailEl.innerHTML = `<div class="empty-note">Klik salah satu tanggal untuk lihat detail transaksi hari itu.</div>`;
    return;
  }
  const dayTx = transactions.filter((t) => t.date === historySelectedDate).sort((a, b) => (b.id > a.id ? 1 : -1));
  const inc = dayTx.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const exp = dayTx.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const dLabel = new Date(historySelectedDate + "T00:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  detailEl.innerHTML = `
    <div class="detail-block">
      <div class="detail-title">${dLabel}</div>
      <div class="detail-totals">
        <div><div class="l" style="color:var(--income)">Pemasukan</div><div class="v">${formatIDR(inc)}</div></div>
        <div><div class="l" style="color:var(--expense)">Pengeluaran</div><div class="v">${formatIDR(exp)}</div></div>
        <div><div class="l">Selisih</div><div class="v" style="color:${inc - exp >= 0 ? "var(--income)" : "var(--danger)"}">${inc - exp >= 0 ? "+" : ""}${formatIDR(inc - exp)}</div></div>
      </div>
      ${ledgerRowsHtml(dayTx, "Tidak ada transaksi di tanggal ini.")}
    </div>`;
}

/* ---------- HISTORY: 12 bulan ---------- */
function historyMonthsPrevYear() {
  historyMonthsYear--;
  historySelectedMonth = null;
  renderMonthsGrid();
}
function historyMonthsNextYear() {
  historyMonthsYear++;
  historySelectedMonth = null;
  renderMonthsGrid();
}

function selectHistoryMonth(m) {
  if (historySelectedMonth && historySelectedMonth.year === historyMonthsYear && historySelectedMonth.month === m) {
    historySelectedMonth = null;
  } else {
    historySelectedMonth = { year: historyMonthsYear, month: m };
  }
  renderMonthsGrid();
}

function renderMonthsGrid() {
  document.getElementById("historyYearLabel").textContent = historyMonthsYear;
  const grid = document.getElementById("monthsGrid");
  const cardsHtml = [];
  const nowD = new Date();
  const currentYear = nowD.getFullYear(),
    currentMonth = nowD.getMonth();
  for (let m = 0; m < 12; m++) {
    const prefix = `${historyMonthsYear}-${pad2(m + 1)}`;
    const monthTx = transactions.filter((t) => t.date.startsWith(prefix));
    const inc = monthTx.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const exp = monthTx.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const net = inc - exp;
    const isActive = historySelectedMonth && historySelectedMonth.year === historyMonthsYear && historySelectedMonth.month === m;
    const isEmpty = monthTx.length === 0;
    const isCurrent = historyMonthsYear === currentYear && m === currentMonth;
    cardsHtml.push(`<button type="button" class="month-card ${isActive ? "active" : ""} ${isEmpty ? "empty-month" : ""} ${isCurrent ? "current-month" : ""}" style="--i:${m}" onclick="selectHistoryMonth(${m})">
      <div class="name">${MONTH_SHORT[m]}${isCurrent ? " <span class='current-dot'></span>" : ""}</div>
      <div class="net">${isEmpty ? "—" : (net >= 0 ? "+" : "") + formatShort(net)}</div>
    </button>`);
  }
  grid.innerHTML = cardsHtml.join("");

  const detailEl = document.getElementById("monthDetail");
  if (!historySelectedMonth || historySelectedMonth.year !== historyMonthsYear) {
    detailEl.innerHTML = `<div class="empty-note">Klik salah satu bulan untuk lihat rekap dan kurva performa keuangan bulan itu.</div>`;
    return;
  }
  const { year, month } = historySelectedMonth;
  const prefix = `${year}-${pad2(month + 1)}`;
  const monthTx = transactions.filter((t) => t.date.startsWith(prefix)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id > a.id ? 1 : -1));
  const inc = monthTx.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const exp = monthTx.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const net = inc - exp;

  detailEl.innerHTML = `
    <div class="detail-block">
      <div class="detail-title">${MONTH_LABELS[month]} ${year}</div>
      <div class="detail-totals">
        <div><div class="l" style="color:var(--income)">Pemasukan</div><div class="v">${formatIDR(inc)}</div></div>
        <div><div class="l" style="color:var(--expense)">Pengeluaran</div><div class="v">${formatIDR(exp)}</div></div>
        <div><div class="l">Selisih</div><div class="v" style="color:${net >= 0 ? "var(--income)" : "var(--danger)"}">${net >= 0 ? "+" : ""}${formatIDR(net)}</div></div>
      </div>
      <div class="section-label">Kurva performa keuangan</div>
      <div class="curve-wrap">${generateCurveSvg(monthTx, year, month)}</div>
      ${categoryBreakdownHtml(monthTx)}
      <div class="section-label">Catatan transaksi</div>
      ${ledgerRowsHtml(monthTx, "Tidak ada transaksi di bulan ini.")}
    </div>`;

  requestAnimationFrame(() => {
    const path = detailEl.querySelector(".curve-line");
    if (path) {
      const len = path.getTotalLength();
      path.style.strokeDasharray = len;
      path.style.strokeDashoffset = len;
      requestAnimationFrame(() => {
        path.style.strokeDashoffset = 0;
      });
    }
  });
}

function categoryBreakdownHtml(txArray) {
  function build(type) {
    const totals = {};
    txArray
      .filter((t) => t.type === type)
      .forEach((t) => {
        totals[t.category] = (totals[t.category] || 0) + t.amount;
      });
    const sum = Object.values(totals).reduce((a, b) => a + b, 0);
    return Object.entries(totals)
      .map(([category, amount]) => ({ category, amount, pct: sum ? (amount / sum) * 100 : 0 }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }
  const expenseCats = build("expense");
  const incomeCats = build("income");
  if (expenseCats.length === 0 && incomeCats.length === 0) return "";
  function block(title, items, color) {
    if (items.length === 0) return "";
    return `<div>
      <div class="section-label">${title}</div>
      ${items
        .map(
          (c) => `
        <div class="cat-row">
          <div class="top"><span>${escapeHtml(c.category)}</span><span class="mono" style="color:var(--ink-muted)">${formatShort(c.amount)}</span></div>
          <div class="bar-bg"><div class="bar-fg" style="width:${c.pct}%;background:${color}"></div></div>
        </div>`,
        )
        .join("")}
    </div>`;
  }
  return `<div class="cat-grid">${block("Kategori pengeluaran", expenseCats, "var(--expense-fill)")}${block("Kategori pemasukan", incomeCats, "var(--income-fill)")}</div>`;
}

/* ---------- kurva performa bulanan (SVG) ---------- */
function generateCurveSvg(txArray, year, month) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  if (txArray.length === 0) {
    return `<div class="empty-note">Belum ada transaksi untuk digambar kurvanya.</div>`;
  }
  const dailyNet = new Array(daysInMonth).fill(0);
  txArray.forEach((t) => {
    const day = parseInt(t.date.slice(8, 10), 10);
    if (day >= 1 && day <= daysInMonth) dailyNet[day - 1] += t.type === "income" ? t.amount : -t.amount;
  });
  const cumulative = [];
  let running = 0;
  dailyNet.forEach((v) => {
    running += v;
    cumulative.push(running);
  });

  const W = 360,
    H = 210,
    padL = 14,
    padR = 14,
    padT = 16,
    padB = 28;
  const chartW = W - padL - padR,
    chartH = H - padT - padB;
  const maxV = Math.max(...cumulative, 0);
  const minV = Math.min(...cumulative, 0);
  const range = maxV - minV || 1;
  const points = cumulative.map((v, i) => ({
    x: padL + (daysInMonth === 1 ? 0 : (i / (daysInMonth - 1)) * chartW),
    y: padT + chartH - ((v - minV) / range) * chartH,
  }));
  const zeroY = padT + chartH - ((0 - minV) / range) * chartH;

  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i],
      p1 = points[i + 1];
    const mx = (p0.x + p1.x) / 2,
      my = (p0.y + p1.y) / 2;
    path += ` Q ${p0.x} ${p0.y} ${mx} ${my}`;
  }
  path += ` L ${points[points.length - 1].x} ${points[points.length - 1].y}`;
  const areaPath = `${path} L ${points[points.length - 1].x} ${zeroY} L ${points[0].x} ${zeroY} Z`;

  const finalNet = cumulative[cumulative.length - 1];
  const curveColor = "var(--ink)";
  const areaColor = finalNet >= 0 ? "var(--income-fill)" : "var(--expense-fill)";

  const labelStep = Math.ceil(daysInMonth / 7);
  let axisLabels = "";
  for (let i = 0; i < daysInMonth; i += labelStep) {
    axisLabels += `<text x="${points[i].x}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--ink-muted)">${i + 1}</text>`;
  }

  return `<svg width="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="display:block;max-width:520px;margin:0 auto">
    <line x1="${padL}" y1="${zeroY}" x2="${W - padR}" y2="${zeroY}" stroke="var(--surface3)" stroke-width="2" stroke-dasharray="4 4"/>
    <path d="${areaPath}" fill="${areaColor}" fill-opacity="0.7" stroke="none"/>
    <path class="curve-line" d="${path}" fill="none" stroke="${curveColor}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="${points[points.length - 1].x}" cy="${points[points.length - 1].y}" r="5" fill="${curveColor}" stroke="#fff" stroke-width="2"/>
    ${axisLabels}
  </svg>`;
}

/* ---------- init ---------- */
function init() {
  loadName();
  updateBrandTitle();
  loadBalance();
  loadPrivacy();
  updateEyeIcon();
  loadData();
  loadSavings();
  loadNoticePref();
  historySelectedDate = null;
  setFormType("expense");
  document.getElementById("fDate").value = todayISO();
  document.getElementById("footerYear").textContent = new Date().getFullYear();
  setTab("harian");
  if (!userName) {
    openNameForm(false);
  } else if (!balanceSet) {
    openBalanceForm(true);
  }
}
init();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch((e) => console.error("SW gagal:", e));
  });
}
