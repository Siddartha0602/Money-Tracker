import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Wallet,
  Plus,
  Trash2,
  Download,
  Upload,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Globe,
  Search,
  PieChart as PieChartIcon,
  ShieldCheck,
  Lock,
  AlertTriangle,
  FileText,
  WifiOff,
  Eye,
  EyeOff,
  RotateCcw,
  KeyRound,
  ClipboardPaste,
  ArrowRightLeft,
  Sparkles,
  Trophy,
  TrendingDown,
  TrendingUp,
  Bell,
  CheckCircle2,
  Calculator,
  Clock,
  X,
  BarChart3,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { CURRENCIES, CATEGORIES } from './data/currencies';

const PIE_COLORS = ['#38bdf8', '#34d399', '#fb7185', '#fbbf24', '#a78bfa', '#2dd4bf', '#f472b6', '#60a5fa'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WALLETS = ['UPI', 'Bank', 'Credit Card', 'Cash'];
const DEFAULT_PICKER_DATE = '2027-01-30';

const DEBIT_CATEGORIES = Array.from(
  new Set([
    'Rent & Bills',
    ...(Array.isArray(CATEGORIES?.debit) ? CATEGORIES.debit.map((c) => (c === 'Bills' ? 'Rent & Bills' : c)) : []),
    'Food',
    'Travel',
    'Shopping',
    'Other',
  ])
);

const GREETING_TEMPLATES = [
  (name) => (name ? `Hey ${name}, ready when you are` : 'Ready when you are'),
  (name) => (name ? `Welcome back, ${name}` : 'Welcome back'),
  (name) => (name ? `Good to see you, ${name}` : 'Good to see you'),
  (name) => (name ? `${name}, let’s check today’s numbers` : 'Let’s check today’s numbers'),
  (name) => (name ? `Back in the zone, ${name}` : 'Back in the zone'),
  (name) => (name ? `A calm start for you, ${name}` : 'A calm start for today'),
  (name) => (name ? `Everything’s in one place, ${name}` : 'Everything’s in one place'),
];

const SUGGESTION_PRESETS = [
  { label: 'Rent', type: 'debit', category: 'Rent & Bills', wallet: 'Bank' },
  { label: 'Groceries', type: 'debit', category: 'Food', wallet: 'UPI' },
  { label: 'Metro / Cab', type: 'debit', category: 'Travel', wallet: 'UPI' },
  { label: 'Transfer to Savings', type: 'debit', category: 'Other', wallet: 'Bank' },
  { label: 'Electricity Bill', type: 'debit', category: 'Rent & Bills', wallet: 'UPI' },
  { label: 'Salary', type: 'credit', category: 'Salary', wallet: 'Bank' },
  { label: 'Refund / Cashback', type: 'credit', category: 'Bonus', wallet: 'UPI' },
];

const QUICK_CHIPS = [
  { label: 'Rent', type: 'debit', category: 'Rent & Bills', wallet: 'Bank' },
  { label: 'Groceries', type: 'debit', category: 'Food', wallet: 'UPI' },
  { label: 'Cab', type: 'debit', category: 'Travel', wallet: 'UPI' },
  { label: 'Salary', type: 'credit', category: 'Salary', wallet: 'Bank' },
  { label: 'Refund', type: 'credit', category: 'Bonus', wallet: 'UPI' },
];

const STORAGE_KEYS = {
  transactions: 'fintrack_transactions_v1',
  backup: 'fintrack_transactions_backup_v1',
  goal: 'fintrack_savings_goal_v1',
  currency: 'fintrack_currency_v1',
  settings: 'fintrack_settings_v1',
  recurringBills: 'fintrack_recurring_bills_v1',
  greetingIdx: 'fintrack_greeting_idx_v1',
  weeklyCongrats: 'fintrack_weekly_congrats_v1',
  monthlyCongrats: 'fintrack_monthly_congrats_v1',
  welcomeDismissed: 'fintrack_welcome_dismissed_v1',
  showCharts: 'fintrack_show_charts_v1',
};

const DB_NAME = 'fintrack_pro_db';
const DB_STORE = 'ledger';

const openLedgerDB = () =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const mirrorToIndexedDB = async (payload) => {
  try {
    const db = await openLedgerDB();
    if (!db) return;
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(payload, 'snapshot');
  } catch {
    // localStorage fallback remains active
  }
};

function toIsoDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toTimeHHMM(dateObj = new Date()) {
  const h = String(dateObj.getHours()).padStart(2, '0');
  const m = String(dateObj.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

const formatTime12h = (hhmm) => {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(String(hhmm))) return '';
  const [hStr, mStr] = String(hhmm).split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${period}`;
};

const normalizeCategory = (cat, type) => {
  const raw = String(cat || (type === 'debit' ? 'Other' : 'Salary'));
  return raw === 'Bills' ? 'Rent & Bills' : raw;
};

const migrateTransactions = (rawList) => {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => item && typeof item === 'object')
    .map((item, idx) => {
      const txType = item.type === 'debit' ? 'debit' : 'credit';
      return {
        id: item.id || `migrated-${Date.now()}-${idx}`,
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || '')) ? String(item.date) : toIsoDate(new Date()),
        time: /^\d{2}:\d{2}$/.test(String(item.time || '')) ? String(item.time) : '',
        type: txType,
        category: normalizeCategory(item.category, txType),
        description: String(item.description || item.category || 'Entry'),
        amount: Math.max(0, Number(item.amount) || 0),
        wallet: WALLETS.includes(item.wallet) ? item.wallet : 'UPI',
      };
    })
    .filter((t) => t.amount > 0);
};

const migrateBills = (rawList) => {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((b) => b && typeof b === 'object')
    .map((b, idx) => ({
      id: b.id || `bill-${Date.now()}-${idx}`,
      name: String(b.name || 'Bill').trim(),
      amount: Math.max(0, Number(b.amount) || 0),
      dueDay: Math.min(28, Math.max(1, Number(b.dueDay) || 1)),
      category: normalizeCategory(b.category || 'Rent & Bills', 'debit'),
      wallet: WALLETS.includes(b.wallet) ? b.wallet : 'UPI',
      lastPaidMonth: typeof b.lastPaidMonth === 'string' ? b.lastPaidMonth : '',
    }))
    .filter((b) => b.name && b.amount > 0);
};

const safeReadJSON = (key, fallback) => {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const safeReadString = (key, fallback = '') => {
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};

const safeReadNumber = (key, fallback = 0) => {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    const num = Number(raw);
    return Number.isFinite(num) ? num : fallback;
  } catch {
    return fallback;
  }
};

const parseIsoDate = (isoDate) => {
  const [y, m, d] = String(isoDate || '').split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
};

const addDaysIso = (isoDate, days) => {
  const dt = parseIsoDate(isoDate);
  dt.setDate(dt.getDate() + days);
  return toIsoDate(dt);
};

const shiftMonthKey = (monthKey, delta) => {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const getWeekRangeIso = (isoDate) => {
  const dt = parseIsoDate(isoDate);
  const day = dt.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const start = new Date(dt);
  start.setDate(dt.getDate() + diffToMonday);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start: toIsoDate(start), end: toIsoDate(end) };
};

const formatMonthLabel = (monthKey) => {
  const [year, month] = monthKey.split('-');
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleString('default', { month: 'short', year: 'numeric' });
};

const formatDisplayDate = (isoDate) => {
  if (!isoDate) return 'Select date';
  const dt = parseIsoDate(isoDate);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const evaluateMathExpr = (expr) => {
  const normalized = String(expr || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  if (!normalized || !/^[0-9+\-*/.()]+$/.test(normalized)) return null;

  const tokens = [];
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = ch;
      i++;
      while (i < normalized.length && ((normalized[i] >= '0' && normalized[i] <= '9') || normalized[i] === '.')) {
        numStr += normalized[i];
        i++;
      }
      if (numStr.split('.').length > 2) return null;
      tokens.push({ type: 'num', value: Number(numStr) });
    } else if ('+-*/()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
    } else {
      return null;
    }
  }

  let pos = 0;
  const parseExpr = () => {
    let val = parseTerm();
    if (val === null) return null;
    while (pos < tokens.length && (tokens[pos].value === '+' || tokens[pos].value === '-')) {
      const op = tokens[pos++].value;
      const rhs = parseTerm();
      if (rhs === null) return null;
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };

  const parseTerm = () => {
    let val = parseFactor();
    if (val === null) return null;
    while (pos < tokens.length && (tokens[pos].value === '*' || tokens[pos].value === '/')) {
      const op = tokens[pos++].value;
      const rhs = parseFactor();
      if (rhs === null) return null;
      if (op === '/') {
        if (rhs === 0) return null;
        val /= rhs;
      } else {
        val *= rhs;
      }
    }
    return val;
  };

  const parseFactor = () => {
    if (pos >= tokens.length) return null;
    const tok = tokens[pos];
    if (tok.value === '+') {
      pos++;
      return parseFactor();
    }
    if (tok.value === '-') {
      pos++;
      const v = parseFactor();
      return v === null ? null : -v;
    }
    if (tok.type === 'num') {
      pos++;
      return tok.value;
    }
    if (tok.value === '(') {
      pos++;
      const inner = parseExpr();
      if (inner === null || pos >= tokens.length || tokens[pos].value !== ')') return null;
      pos++;
      return inner;
    }
    return null;
  };

  const result = parseExpr();
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) return null;
  return Math.round(result * 100) / 100;
};

function SimpleDatePicker({ value, onChange, placeholderLabel = '30 Jan 2027' }) {
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => (value ? value.slice(0, 7) : DEFAULT_PICKER_DATE.slice(0, 7)));
  const containerRef = useRef(null);

  useEffect(() => {
    if (value) setViewMonth(value.slice(0, 7));
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [year, month] = viewMonth.split('-').map(Number);
  const firstDay = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 bg-slate-950/90 border border-white/10 hover:border-cyan-400/50 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 transition"
      >
        <span>{value ? formatDisplayDate(value) : placeholderLabel}</span>
        <Calendar className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
      </button>

      {open && (
        <div className="absolute z-50 mt-2 right-0 w-64 bg-[#0c1324]/95 backdrop-blur-xl border border-white/15 rounded-2xl p-3 shadow-2xl shadow-black/75">
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftMonthKey(m, -1))}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold text-slate-100">{formatMonthLabel(viewMonth)}</span>
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftMonthKey(m, 1))}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-400 mb-1">
            {WEEKDAYS.map((wd) => (
              <div key={wd}>{wd}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {cells.map((day, idx) => {
              if (!day) return <div key={`empty-${idx}`} />;
              const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                  className={`py-1.5 rounded-lg transition ${
                    iso === value
                      ? 'bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 font-bold'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function CalendarPopupModal({
  open,
  onClose,
  selectedDate,
  onSelectDate,
  onApplyFilter,
  transactions,
  formatMoney,
  currencySymbol,
}) {
  const [viewMonth, setViewMonth] = useState(() => (selectedDate ? selectedDate.slice(0, 7) : DEFAULT_PICKER_DATE.slice(0, 7)));

  useEffect(() => {
    if (open) {
      setViewMonth(selectedDate ? selectedDate.slice(0, 7) : DEFAULT_PICKER_DATE.slice(0, 7));
    }
  }, [open, selectedDate]);

  const dailySummaryMap = useMemo(() => {
    const map = {};
    transactions.forEach((t) => {
      if (!t.date) return;
      if (!map[t.date]) map[t.date] = { credit: 0, debit: 0 };
      if (t.type === 'credit') map[t.date].credit += t.amount;
      else map[t.date].debit += t.amount;
    });
    return map;
  }, [transactions]);

  const dayEntries = useMemo(() => {
    if (!selectedDate) return [];
    return transactions
      .filter((t) => t.date === selectedDate)
      .sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')));
  }, [transactions, selectedDate]);

  if (!open) return null;

  const [year, month] = viewMonth.split('-').map(Number);
  const firstDay = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const daySummary = selectedDate ? dailySummaryMap[selectedDate] || { credit: 0, debit: 0 } : { credit: 0, debit: 0 };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-[#0b1222] border border-cyan-400/25 p-5 sm:p-6 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-cyan-400/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">Day-Wise Activity</h2>
              <p className="text-[11px] text-slate-400">Credits & expenses for any selected date</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300"
            aria-label="Close calendar modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-slate-950/80 border border-white/10 rounded-2xl p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftMonthKey(m, -1))}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-slate-100">{formatMonthLabel(viewMonth)}</span>
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftMonthKey(m, 1))}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-400">
            {WEEKDAYS.map((wd) => (
              <div key={wd}>{wd}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {cells.map((day, idx) => {
              if (!day) return <div key={`empty-${idx}`} />;
              const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const info = dailySummaryMap[iso];
              const hasCredit = (info?.credit || 0) > 0;
              const hasDebit = (info?.debit || 0) > 0;
              const isSelected = iso === selectedDate;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => onSelectDate(iso)}
                  className={`py-2 rounded-xl transition flex flex-col items-center ${
                    isSelected
                      ? 'bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 font-bold'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <span>{day}</span>
                  <div className="flex items-center gap-1 mt-0.5 h-1.5">
                    {hasCredit && <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-slate-950' : 'bg-emerald-400'}`} />}
                    {hasDebit && <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-slate-950' : 'bg-rose-400'}`} />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-slate-950/80 border border-white/10 rounded-2xl p-3.5 space-y-2.5 max-h-52 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-white">
              {selectedDate ? formatDisplayDate(selectedDate) : 'Pick a date'}
            </span>
            <div className="flex items-center gap-3 tabular-nums">
              <span className="text-emerald-300 font-semibold">+{formatMoney(daySummary.credit)}</span>
              <span className="text-rose-300 font-semibold">-{formatMoney(daySummary.debit)}</span>
            </div>
          </div>

          {dayEntries.length === 0 ? (
            <p className="text-xs text-slate-500">No entries logged on this date.</p>
          ) : (
            <div className="space-y-1.5">
              {dayEntries.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-2 text-xs bg-slate-900/90 border border-white/5 rounded-xl px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-slate-100 font-medium truncate">{tx.description}</div>
                    <div className="text-[10px] text-slate-400">
                      {tx.category} · {tx.wallet}
                      {tx.time ? ` · ${formatTime12h(tx.time)}` : ''}
                    </div>
                  </div>
                  <span
                    className={`font-bold tabular-nums shrink-0 ${
                      tx.type === 'credit' ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {tx.type === 'credit' ? '+' : '-'}
                    {currencySymbol}
                    {Math.round(tx.amount).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onApplyFilter('');
              onClose();
            }}
            className="px-3.5 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300"
          >
            Clear filter
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onApplyFilter(selectedDate || DEFAULT_PICKER_DATE);
                onClose();
              }}
              className="px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-white/10 border border-cyan-400/35 text-xs font-bold text-cyan-200"
            >
              Filter Table
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 text-xs font-bold"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CalculatorPopupModal({ open, onClose, calcExpr, onPress, onApply, calcPreview, currencySymbol }) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onApply();
      } else if (e.key === 'Backspace') {
        onPress('⌫');
      } else if (/^[0-9.+\-*/]$/.test(e.key)) {
        const mapped = e.key === '*' ? '×' : e.key === '/' ? '÷' : e.key;
        onPress(mapped);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, onApply, onPress]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-[#0b1222] border border-cyan-400/25 p-6 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-cyan-400/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">Quick Calculator</h2>
              <p className="text-[11px] text-slate-400">Calculate & apply to Amount ({currencySymbol})</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300"
            aria-label="Close calculator modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-slate-950 border border-white/10 rounded-2xl p-4 text-right space-y-1">
          <div className="text-xs font-mono text-slate-400 truncate min-h-[16px]">{calcExpr || '0'}</div>
          <div className="text-2xl font-extrabold text-cyan-300 tabular-nums">
            {currencySymbol}
            {calcPreview !== null ? calcPreview.toLocaleString('en-IN') : '0'}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 text-sm">
          {['C', '⌫', '÷', '×', '7', '8', '9', '-', '4', '5', '6', '+', '1', '2', '3', '='].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onPress(k)}
              className={`py-3 rounded-xl font-bold transition ${
                k === '='
                  ? 'bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950'
                  : ['C', '⌫', '÷', '×', '-', '+'].includes(k)
                  ? 'bg-white/10 text-cyan-200 hover:bg-white/15'
                  : 'bg-slate-900 text-slate-100 hover:bg-white/10 border border-white/5'
              }`}
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onPress('0')}
            className="col-span-2 py-3 rounded-xl bg-slate-900 text-slate-100 font-bold hover:bg-white/10 border border-white/5"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => onPress('.')}
            className="py-3 rounded-xl bg-slate-900 text-slate-100 font-bold hover:bg-white/10 border border-white/5"
          >
            .
          </button>
          <button
            type="button"
            onClick={onApply}
            className="py-3 rounded-xl bg-emerald-400 text-slate-950 font-extrabold hover:bg-emerald-300"
          >
            Use
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const fileInputRef = useRef(null);
  const hasHydratedRef = useRef(false);
  const didRotateGreetingRef = useRef(false);

  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));
  const [settings, setSettings] = useState(() => ({
    userName: '',
    privacyBlur: false,
    pinHash: '',
    carryForwardBalance: true,
    monthlyTriggerMode: 'salary',
    ...safeReadJSON(STORAGE_KEYS.settings, {}),
  }));
  const [isLocked, setIsLocked] = useState(() => Boolean(safeReadJSON(STORAGE_KEYS.settings, {}).pinHash));
  const [pinEntry, setPinEntry] = useState('');

  const [welcomeDismissed, setWelcomeDismissed] = useState(() => safeReadString(STORAGE_KEYS.welcomeDismissed, '') === '1');
  const [showWelcome, setShowWelcome] = useState(
    () => !safeReadJSON(STORAGE_KEYS.settings, {}).userName && safeReadString(STORAGE_KEYS.welcomeDismissed, '') !== '1'
  );

  const [lastWeeklyShownKey, setLastWeeklyShownKey] = useState(() => safeReadString(STORAGE_KEYS.weeklyCongrats, ''));
  const [lastMonthlyShownKey, setLastMonthlyShownKey] = useState(() => safeReadString(STORAGE_KEYS.monthlyCongrats, ''));

  const [dismissedWeekly, setDismissedWeekly] = useState(false);
  const [dismissedMonthly, setDismissedMonthly] = useState(false);
  const [showGreetingModal, setShowGreetingModal] = useState(
    () => Boolean(safeReadJSON(STORAGE_KEYS.settings, {}).userName) || safeReadString(STORAGE_KEYS.welcomeDismissed, '') === '1'
  );

  const [greetingIndex, setGreetingIndex] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem(STORAGE_KEYS.greetingIdx));
      return Number.isFinite(saved) && saved >= 0 ? saved % GREETING_TEMPLATES.length : 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    if (didRotateGreetingRef.current) return;
    didRotateGreetingRef.current = true;
    try {
      const prevIdx = Number(window.localStorage.getItem(STORAGE_KEYS.greetingIdx));
      const base = Number.isFinite(prevIdx) && prevIdx >= 0 ? prevIdx : -1;
      const nextIdx = (base + 1) % GREETING_TEMPLATES.length;
      window.localStorage.setItem(STORAGE_KEYS.greetingIdx, String(nextIdx));
      setGreetingIndex(nextIdx);
    } catch {
      // ignore
    }
  }, []);

  const cleanUserName = settings.userName?.trim() || '';
  const greetingText = GREETING_TEMPLATES[greetingIndex](cleanUserName);

  const [currency, setCurrency] = useState(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.currency);
      return saved && CURRENCIES[saved] ? saved : 'INR';
    } catch {
      return 'INR';
    }
  });

  const [savingsGoal, setSavingsGoal] = useState(() => safeReadNumber(STORAGE_KEYS.goal, 0));
  const [transactions, setTransactions] = useState(() =>
    migrateTransactions(safeReadJSON(STORAGE_KEYS.transactions, safeReadJSON(STORAGE_KEYS.backup, [])))
  );
  const [recurringBills, setRecurringBills] = useState(() => migrateBills(safeReadJSON(STORAGE_KEYS.recurringBills, [])));

  const [showBillManager, setShowBillManager] = useState(false);
  const [billName, setBillName] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDay, setBillDueDay] = useState('5');
  const [billWallet, setBillWallet] = useState('UPI');

  // Charts hidden by default — persisted if the user toggles them on
  const [showAnalyticsCharts, setShowAnalyticsCharts] = useState(
    () => safeReadString(STORAGE_KEYS.showCharts, '0') === '1'
  );

  const [tableScope, setTableScope] = useState('cycle');
  const [comparisonRange, setComparisonRange] = useState('all');
  const [breakdownScope, setBreakdownScope] = useState('cycle');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState('');
  const [calendarFilterDate, setCalendarFilterDate] = useState('');
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [modalSelectedDate, setModalSelectedDate] = useState(DEFAULT_PICKER_DATE);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [undoToast, setUndoToast] = useState(null);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [showCalcModal, setShowCalcModal] = useState(false);
  const [calcExpr, setCalcExpr] = useState('');

  const [salaryDraft, setSalaryDraft] = useState('');
  const [expenseDraft, setExpenseDraft] = useState('');
  const [isEditingSalary, setIsEditingSalary] = useState(false);
  const [isEditingExpense, setIsEditingExpense] = useState(false);

  const [type, setType] = useState('debit');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(DEBIT_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [wallet, setWallet] = useState('UPI');
  const [date, setDate] = useState(DEFAULT_PICKER_DATE);

  const todayIso = toIsoDate(new Date());
  const todayMonthKey = todayIso.slice(0, 7);
  const todayDayOfMonth = Number(todayIso.slice(8, 10));

  const dueTodayBills = useMemo(
    () => recurringBills.filter((b) => b.dueDay === todayDayOfMonth && b.lastPaidMonth !== todayMonthKey),
    [recurringBills, todayDayOfMonth, todayMonthKey]
  );

  const congratsSchedule = useMemo(() => {
    const thisWeek = getWeekRangeIso(todayIso);
    const weeklyKey = `week-${thisWeek.start}`;
    const lastWeekAnchor = addDaysIso(thisWeek.start, -1);
    const lastWeek = getWeekRangeIso(lastWeekAnchor);

    const thisMonthKey = todayIso.slice(0, 7);
    const lastMonthKey = shiftMonthKey(thisMonthKey, -1);

    let thisWeekSpend = 0;
    let lastWeekSpend = 0;
    let thisMonthSpend = 0;
    let lastMonthSpend = 0;
    let latestSalaryTx = null;

    transactions.forEach((t) => {
      if (t.type === 'credit' && t.category === 'Salary' && t.date) {
        if (!latestSalaryTx || t.date.localeCompare(latestSalaryTx.date) > 0) {
          latestSalaryTx = t;
        }
      }
      if (t.type !== 'debit') return;
      if (t.date >= thisWeek.start && t.date <= thisWeek.end) thisWeekSpend += t.amount;
      if (t.date >= lastWeek.start && t.date <= lastWeek.end) lastWeekSpend += t.amount;
      if (t.date.startsWith(thisMonthKey)) thisMonthSpend += t.amount;
      if (t.date.startsWith(lastMonthKey)) lastMonthSpend += t.amount;
    });

    const isMonday = parseIsoDate(todayIso).getDay() === 1;
    const weeklyDue =
      isMonday &&
      lastWeeklyShownKey !== weeklyKey &&
      !dismissedWeekly &&
      (thisWeekSpend > 0 || lastWeekSpend > 0);

    const isFirstOfMonth = todayIso.endsWith('-01');
    const salaryCycleKey = latestSalaryTx ? `salary-${latestSalaryTx.date}` : '';
    const monthlyKey = settings.monthlyTriggerMode === 'first_of_month' ? `month-${thisMonthKey}` : salaryCycleKey;
    const monthlyTriggerMet =
      settings.monthlyTriggerMode === 'first_of_month' ? isFirstOfMonth : Boolean(latestSalaryTx);

    const monthlyDue =
      Boolean(monthlyKey) &&
      monthlyTriggerMet &&
      lastMonthlyShownKey !== monthlyKey &&
      !dismissedMonthly &&
      (thisMonthSpend > 0 || lastMonthSpend > 0);

    return {
      weeklyKey,
      weeklyDue,
      thisWeekSpend,
      lastWeekSpend,
      weekDiff: lastWeekSpend - thisWeekSpend,
      monthlyKey,
      monthlyDue,
      thisMonthSpend,
      lastMonthSpend,
      monthDiff: lastMonthSpend - thisMonthSpend,
    };
  }, [
    transactions,
    todayIso,
    lastWeeklyShownKey,
    lastMonthlyShownKey,
    dismissedWeekly,
    dismissedMonthly,
    settings.monthlyTriggerMode,
  ]);

  const activeWeeklyModal = !showWelcome && congratsSchedule.weeklyDue;
  const activeMonthlyModal = !showWelcome && !activeWeeklyModal && congratsSchedule.monthlyDue;
  const activeGreetingModal = !showWelcome && !activeWeeklyModal && !activeMonthlyModal && showGreetingModal;

  const dismissWeeklyCongrats = () => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.weeklyCongrats, congratsSchedule.weeklyKey);
    } catch {
      // ignore
    }
    setLastWeeklyShownKey(congratsSchedule.weeklyKey);
    setDismissedWeekly(true);
    setShowGreetingModal(true);
  };

  const dismissMonthlyCongrats = () => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.monthlyCongrats, congratsSchedule.monthlyKey);
    } catch {
      // ignore
    }
    setLastMonthlyShownKey(congratsSchedule.monthlyKey);
    setDismissedMonthly(true);
    setShowGreetingModal(true);
  };

  useEffect(() => {
    if (!activeWeeklyModal && !activeMonthlyModal && !activeGreetingModal) return;
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        if (activeWeeklyModal) dismissWeeklyCongrats();
        else if (activeMonthlyModal) dismissMonthlyCongrats();
        else setShowGreetingModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeWeeklyModal, activeMonthlyModal, activeGreetingModal, congratsSchedule.weeklyKey, congratsSchedule.monthlyKey]);

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  useEffect(() => {
    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true;
      return;
    }
    try {
      const serialized = JSON.stringify(transactions);
      window.localStorage.setItem(STORAGE_KEYS.transactions, serialized);
      window.localStorage.setItem(STORAGE_KEYS.backup, serialized);
      mirrorToIndexedDB({ transactions, recurringBills, savingsGoal, currency, settings, updatedAt: Date.now() });
    } catch {
      // Ignore quota error
    }
  }, [transactions, recurringBills, savingsGoal, currency, settings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.goal, String(savingsGoal));
      window.localStorage.setItem(STORAGE_KEYS.currency, currency);
      window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
      window.localStorage.setItem(STORAGE_KEYS.recurringBills, JSON.stringify(recurringBills));
      window.localStorage.setItem(STORAGE_KEYS.showCharts, showAnalyticsCharts ? '1' : '0');
      if (welcomeDismissed) window.localStorage.setItem(STORAGE_KEYS.welcomeDismissed, '1');
    } catch {
      // Ignore quota error
    }
  }, [savingsGoal, currency, settings, recurringBills, showAnalyticsCharts, welcomeDismissed]);

  const cycles = useMemo(() => {
    const salaryTx = transactions
      .filter((t) => t.type === 'credit' && t.category === 'Salary' && t.date)
      .sort((a, b) => a.date.localeCompare(b.date));

    const sortedAll = [...transactions].filter((t) => t.date).sort((a, b) => a.date.localeCompare(b.date));

    if (salaryTx.length === 0) {
      const anchor = sortedAll[0]?.date || todayIso;
      const monthKey = anchor.slice(0, 7);
      const start = `${monthKey}-01`;
      const [y, m] = monthKey.split('-').map(Number);
      const end = `${monthKey}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
      return [
        {
          id: `cal-${monthKey}`,
          start,
          end,
          label: `${formatDisplayDate(start)} – ${formatDisplayDate(end)}`,
        },
      ];
    }

    const built = [];
    const earliestTxDate = sortedAll[0]?.date;
    if (earliestTxDate && earliestTxDate < salaryTx[0].date) {
      const preEnd = addDaysIso(salaryTx[0].date, -1);
      built.push({
        id: `pre-${earliestTxDate}`,
        start: earliestTxDate,
        end: preEnd,
        label: `${formatDisplayDate(earliestTxDate)} – ${formatDisplayDate(preEnd)}`,
      });
    }

    for (let i = 0; i < salaryTx.length; i++) {
      const start = salaryTx[i].date;
      const nextSalaryStart = salaryTx[i + 1]?.date;
      const end = nextSalaryStart ? addDaysIso(nextSalaryStart, -1) : '9999-12-31';
      const displayEnd = nextSalaryStart ? end : addDaysIso(start, 30);
      built.push({
        id: `cycle-${start}`,
        start,
        end,
        label: `${formatDisplayDate(start)} – ${nextSalaryStart ? formatDisplayDate(displayEnd) : 'Active'}`,
      });
    }

    return built;
  }, [transactions, todayIso]);

  const [selectedCycleId, setSelectedCycleId] = useState(null);

  const activeCycleIndex = useMemo(() => {
    if (selectedCycleId) {
      const idx = cycles.findIndex((c) => c.id === selectedCycleId);
      if (idx !== -1) return idx;
    }
    const containingIdx = cycles.findIndex((c) => c.start <= todayIso && todayIso <= c.end);
    if (containingIdx !== -1) return containingIdx;
    return cycles.length - 1;
  }, [cycles, selectedCycleId, todayIso]);

  const currentCycle = cycles[activeCycleIndex] || cycles[0];

  useEffect(() => {
    if (!undoToast) return;
    const t = setTimeout(() => setUndoToast(null), 6500);
    return () => clearTimeout(t);
  }, [undoToast]);

  const formatMoney = (valInINR, allowBlur = true) => {
    const cur = CURRENCIES[currency];
    if (allowBlur && settings.privacyBlur) return `${cur.symbol}••,•••`;
    const converted = valInINR * cur.rate;
    return `${cur.symbol}${converted.toLocaleString('en-IN', {
      minimumFractionDigits: currency === 'JPY' ? 0 : 2,
      maximumFractionDigits: currency === 'JPY' ? 0 : 2,
    })}`;
  };

  const getCycleStats = useCallback(
    (cycle) => {
      if (!cycle) {
        return {
          list: [],
          baseSalary: 0,
          credit: 0,
          debit: 0,
          spendablePool: 0,
          spendableLeft: 0,
          savingsBreach: 0,
          effectiveSavings: 0,
        };
      }
      const list = transactions.filter((t) => t.date >= cycle.start && t.date <= cycle.end);
      const baseSalary = list
        .filter((t) => t.type === 'credit' && t.category === 'Salary')
        .reduce((sum, t) => sum + t.amount, 0);
      const additionalCredits = list
        .filter((t) => t.type === 'credit' && t.category !== 'Salary')
        .reduce((sum, t) => sum + t.amount, 0);
      const credit = baseSalary + additionalCredits;
      const debit = list.filter((t) => t.type === 'debit').reduce((sum, t) => sum + t.amount, 0);

      const spendablePool = Math.max(baseSalary - savingsGoal, 0) + additionalCredits;
      const spendableLeft = spendablePool - debit;
      const savingsBreach = spendableLeft < 0 ? Math.abs(spendableLeft) : 0;
      const effectiveSavings = Math.max(savingsGoal - savingsBreach, 0);

      return {
        list,
        baseSalary,
        credit,
        debit,
        spendablePool,
        spendableLeft,
        savingsBreach,
        effectiveSavings,
      };
    },
    [transactions, savingsGoal]
  );

  const currentStatsBase = useMemo(() => getCycleStats(currentCycle), [getCycleStats, currentCycle]);

  const carryForwardINR = useMemo(() => {
    if (activeCycleIndex <= 0) return 0;
    let rolled = 0;
    for (let i = 0; i < activeCycleIndex; i++) {
      const stats = getCycleStats(cycles[i]);
      const poolWithRoll = Math.max(0, stats.spendablePool + rolled);
      const leftToSpend = poolWithRoll - stats.debit;
      rolled = Math.max(0, leftToSpend);
    }
    return rolled;
  }, [cycles, activeCycleIndex, getCycleStats]);

  const currentStats = useMemo(() => {
    const bonusPool = settings.carryForwardBalance ? Math.max(0, carryForwardINR) : 0;
    const spendablePool = Math.max(0, currentStatsBase.spendablePool + bonusPool);
    const spendableLeft = spendablePool - currentStatsBase.debit;
    const savingsBreach = spendableLeft < 0 ? Math.abs(spendableLeft) : 0;
    const effectiveSavings = Math.max(savingsGoal - savingsBreach, 0);
    return { ...currentStatsBase, spendablePool, spendableLeft, savingsBreach, effectiveSavings };
  }, [currentStatsBase, carryForwardINR, settings.carryForwardBalance, savingsGoal]);

  const handleAddRecurringBill = (e) => {
    e.preventDefault();
    if (!billName.trim() || !billAmount || Number(billAmount) <= 0) return;
    const dueDay = Math.min(28, Math.max(1, Number(billDueDay) || 1));
    const newBill = {
      id: `bill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: billName.trim(),
      amount: Number(billAmount) / CURRENCIES[currency].rate,
      dueDay,
      category: 'Rent & Bills',
      wallet: billWallet,
      lastPaidMonth: '',
    };
    setRecurringBills((prev) => [newBill, ...prev]);
    setBillName('');
    setBillAmount('');
  };

  const handleMarkBillPaid = (bill) => {
    const now = new Date();
    const tx = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: toIsoDate(now),
      time: toTimeHHMM(now),
      type: 'debit',
      category: normalizeCategory(bill.category || 'Rent & Bills', 'debit'),
      description: `${bill.name} (Recurring Bill)`,
      amount: bill.amount,
      wallet: bill.wallet || 'UPI',
    };
    setTransactions((prev) => [tx, ...prev]);
    setRecurringBills((prev) =>
      prev.map((b) => (b.id === bill.id ? { ...b, lastPaidMonth: todayMonthKey } : b))
    );
  };

  const handleDeleteBill = (id) => {
    setRecurringBills((prev) => prev.filter((b) => b.id !== id));
  };

  const descriptionSuggestions = useMemo(() => {
    const q = description.trim().toLowerCase();
    if (!q) return [];

    const learnedMap = new Map();
    transactions.forEach((t) => {
      const label = t.description.trim();
      const key = label.toLowerCase();
      if (key.includes(q) && !learnedMap.has(key)) {
        learnedMap.set(key, { label, type: t.type, category: t.category, wallet: t.wallet });
      }
    });

    const presetMatches = SUGGESTION_PRESETS.filter(
      (item) => item.label.toLowerCase().includes(q) && !learnedMap.has(item.label.toLowerCase())
    );

    return [...learnedMap.values(), ...presetMatches].slice(0, 4);
  }, [transactions, description]);

  const handlePasteDescription = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      const amtMatch = text.match(/(?:rs\.?|₹|\$|inr)?\s*(\d+(?:\.\d{1,2})?)/i);
      if (amtMatch && !amount) setAmount(amtMatch[1]);
      setDescription(text.trim().slice(0, 80));
    } catch {
      alert('Clipboard access was blocked. Paste directly into the box.');
    }
  };

  const commitDirectSalary = (raw) => {
    const cleaned = raw.trim();
    const targetINR = cleaned === '' ? 0 : Math.max(0, Number(cleaned) / CURRENCIES[currency].rate);
    const anchorDate =
      currentStats.list.find((t) => t.type === 'credit' && t.category === 'Salary')?.date || date || todayIso;

    setTransactions((prev) => {
      const withoutCycleSalary = prev.filter(
        (t) => !(t.type === 'credit' && t.category === 'Salary' && t.date >= currentCycle.start && t.date <= currentCycle.end)
      );
      if (targetINR === 0) return withoutCycleSalary;
      const now = new Date();
      const newEntry = {
        id: `salary-${anchorDate}`,
        date: anchorDate,
        time: toTimeHHMM(now),
        type: 'credit',
        category: 'Salary',
        description: `Monthly Salary (${formatDisplayDate(anchorDate)})`,
        amount: targetINR,
        wallet: 'Bank',
      };
      setSelectedCycleId(`cycle-${anchorDate}`);
      return [newEntry, ...withoutCycleSalary];
    });
  };

  const commitDirectExpense = (raw) => {
    const cleaned = raw.trim();
    const targetINR = cleaned === '' ? 0 : Math.max(0, Number(cleaned) / CURRENCIES[currency].rate);
    const entryDate = currentCycle.end === '9999-12-31' ? (todayIso < currentCycle.start ? currentCycle.start : todayIso) : currentCycle.end;
    setTransactions((prev) => {
      const withoutCycleDebits = prev.filter(
        (t) => !(t.type === 'debit' && t.date >= currentCycle.start && t.date <= currentCycle.end)
      );
      if (targetINR === 0) return withoutCycleDebits;
      return [
        {
          id: `expense-adjust-${currentCycle.start}`,
          date: entryDate,
          time: toTimeHHMM(new Date()),
          type: 'debit',
          category: 'Other',
          description: `Direct Expense Entry (${currentCycle.label})`,
          amount: targetINR,
          wallet: 'UPI',
        },
        ...withoutCycleDebits,
      ];
    });
  };

  const handleAddTransaction = (e) => {
    e.preventDefault();
    if (!amount || Number(amount) <= 0) return;
    const now = new Date();
    const newTx = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: date || DEFAULT_PICKER_DATE,
      time: toTimeHHMM(now),
      type,
      category: normalizeCategory(category, type),
      description: String(description || category).trim(),
      amount: Number(amount) / CURRENCIES[currency].rate,
      wallet,
    };
    setTransactions((prev) => [newTx, ...prev]);
    if (newTx.type === 'credit' && newTx.category === 'Salary') setSelectedCycleId(`cycle-${newTx.date}`);
    setAmount('');
    setDescription('');
    setShowSuggestions(false);
  };

  const handleCalcPress = useCallback((token) => {
    if (token === 'C') {
      setCalcExpr('');
      return;
    }
    if (token === '⌫') {
      setCalcExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (token === '=') {
      const val = evaluateMathExpr(calcExpr);
      if (val !== null) setCalcExpr(String(val));
      return;
    }
    setCalcExpr((prev) => `${prev}${token}`);
  }, [calcExpr]);

  const handleApplyCalc = useCallback(() => {
    const val = evaluateMathExpr(calcExpr);
    if (val !== null && val > 0) {
      setAmount(String(val));
      setShowCalcModal(false);
    }
  }, [calcExpr]);

  const handleDelete = (id) => {
    const target = transactions.find((t) => t.id === id);
    if (!target) return;
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    setUndoToast({ message: `Removed "${target.description}"`, items: [target] });
  };

  const handleUndo = () => {
    if (!undoToast?.items?.length) return;
    setTransactions((prev) => [...undoToast.items, ...prev]);
    setUndoToast(null);
  };

  const handleExportJSON = () => {
    const payload = { version: 1, exportedAt: new Date().toISOString(), currency, savingsGoal, settings, recurringBills, transactions };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fintrack-backup-${todayIso}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const rawTx = Array.isArray(parsed) ? parsed : parsed.transactions;
        const migrated = migrateTransactions(rawTx);
        setTransactions((prev) => {
          const existingIds = new Set(prev.map((item) => item.id));
          return [...migrated.filter((m) => !existingIds.has(m.id)), ...prev];
        });
        if (Array.isArray(parsed.recurringBills)) {
          setRecurringBills(migrateBills(parsed.recurringBills));
        }
        if (parsed.savingsGoal) setSavingsGoal(Number(parsed.savingsGoal));
        alert(`Loaded ${migrated.length} records.`);
      } catch {
        alert('Could not read that backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const sourceList = tableScope === 'all' ? transactions : currentStats.list;
  const filteredList = useMemo(() => {
    return sourceList
      .filter((t) => {
        const matchesType = filterType === 'all' || t.type === filterType;
        const matchesCat = !activeCategoryFilter || t.category === activeCategoryFilter;
        const matchesDate = !calendarFilterDate || t.date === calendarFilterDate;
        const q = searchQuery.toLowerCase();
        const matchesSearch =
          !q ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.wallet.toLowerCase().includes(q) ||
          t.date.includes(q);
        return matchesType && matchesCat && matchesDate && matchesSearch;
      })
      .sort((a, b) => `${b.date} ${b.time || ''}`.localeCompare(`${a.date} ${a.time || ''}`));
  }, [sourceList, filterType, activeCategoryFilter, calendarFilterDate, searchQuery]);

  const handleExportPDF = () => {
    const rowsToPrint = filteredList.length > 0 ? filteredList : sourceList;
    if (rowsToPrint.length === 0) return;

    const rowsHtml = rowsToPrint
      .map(
        (t, i) => `
          <tr class="${i % 2 === 1 ? 'alt' : ''}">
            <td>${escapeHtml(formatDisplayDate(t.date))} ${t.time ? escapeHtml(formatTime12h(t.time)) : ''}</td>
            <td>${escapeHtml(t.description)}</td>
            <td>${escapeHtml(t.category)} · ${escapeHtml(t.wallet)}</td>
            <td>${t.type.toUpperCase()}</td>
            <td class="num ${t.type === 'credit' ? 'pos' : 'neg'}">${t.type === 'credit' ? '+' : '-'}${escapeHtml(formatMoney(t.amount, false))}</td>
          </tr>`
      )
      .join('');

    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>FinTrack Pro Statement</title>
      <style>body{font-family:system-ui,sans-serif;padding:28px;color:#0f172a}table{width:100%;border-collapse:collapse;margin-top:14px;font-size:12px}th{background:#0f172a;color:#fff;padding:8px;text-align:left}td{padding:7px;border-bottom:1px solid #e2e8f0}.num{text-align:right}.pos{color:#047857}.neg{color:#be123c}tr.alt td{background:#f8fafc}</style>
      </head><body>
      <h2>FinTrack Pro — ${escapeHtml(cleanUserName || 'Personal')} Statement</h2>
      <p style="font-size:12px;color:#475569">${escapeHtml(currentCycle?.label)} · Currency: ${escapeHtml(currency)}</p>
      <table><thead><tr><th>Date & Time</th><th>Description</th><th>Category / Wallet</th><th>Type</th><th class="num">Amount</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>window.onload=function(){setTimeout(function(){window.print()},150)}</script></body></html>`;

    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const comparisonCycles = useMemo(() => {
    const endIdx = activeCycleIndex + 1;
    if (comparisonRange === 'all') return cycles.slice(0, endIdx);
    const count = Number(comparisonRange);
    return cycles.slice(Math.max(0, endIdx - count), endIdx);
  }, [cycles, activeCycleIndex, comparisonRange]);

  const chartData = useMemo(() => {
    const rate = CURRENCIES[currency].rate;
    return comparisonCycles.map((cycle) => {
      const stats = getCycleStats(cycle);
      return {
        id: cycle.id,
        name: cycle.label,
        'Budget Left': Number((Math.max(0, stats.spendableLeft) * rate).toFixed(2)),
        Spent: Number((stats.debit * rate).toFixed(2)),
        Saved: Number((stats.effectiveSavings * rate).toFixed(2)),
      };
    });
  }, [comparisonCycles, getCycleStats, currency]);

  const breakdownTransactions = useMemo(() => {
    if (breakdownScope === 'all') return transactions;
    if (breakdownScope === 'cycle') return currentStats.list;
    const targetCycle = cycles.find((c) => c.id === breakdownScope);
    return targetCycle ? transactions.filter((t) => t.date >= targetCycle.start && t.date <= targetCycle.end) : currentStats.list;
  }, [breakdownScope, transactions, currentStats.list, cycles]);

  const categoryData = useMemo(() => {
    const map = {};
    breakdownTransactions
      .filter((t) => t.type === 'debit')
      .forEach((t) => {
        const cat = normalizeCategory(t.category, 'debit');
        map[cat] = (map[cat] || 0) + t.amount * CURRENCIES[currency].rate;
      });
    return Object.entries(map).map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }));
  }, [breakdownTransactions, currency]);

  const creditCategories = CATEGORIES.credit.filter((c) => c !== 'Salary');
  const calcPreview = evaluateMathExpr(calcExpr);

  if (isLocked) {
    return (
      <div className="min-h-screen bg-[#060a14] text-slate-100 flex items-center justify-center p-4">
        <div className="bg-slate-900/90 border border-white/10 rounded-3xl p-7 w-full max-w-xs space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-cyan-400/15 border border-cyan-400/30 flex items-center justify-center mx-auto text-cyan-300">
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold">Enter your PIN</h1>
          <input
            type="password"
            placeholder="PIN"
            value={pinEntry}
            onChange={(e) => setPinEntry(e.target.value)}
            className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2.5 text-center tracking-[0.35em] outline-none focus:border-cyan-400"
          />
          <button
            onClick={() => {
              if (pinEntry === settings.pinHash) {
                setIsLocked(false);
                setPinEntry('');
              } else {
                alert('Wrong PIN');
              }
            }}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 font-bold text-sm"
          >
            Unlock
          </button>
        </div>
      </div>
    );
  }

  const weekSaved = congratsSchedule.weekDiff >= 0;
  const monthSaved = congratsSchedule.monthDiff >= 0;
  const userSuffix = cleanUserName ? `, ${cleanUserName}` : '';

  return (
    <div className="min-h-screen bg-[#060a14] text-slate-100 relative overflow-x-hidden">
      <div className="max-w-7xl mx-auto p-3 sm:p-6 space-y-5">
        {showWelcome && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl bg-[#0b1222] border border-cyan-400/25 p-6 space-y-4 text-center">
              <h2 className="text-xl font-extrabold text-white">Welcome to FinTrack Pro</h2>
              <p className="text-xs text-slate-400">
                Optional display name for greetings and PDF statements. Stored only on your device.
              </p>
              <input
                autoFocus
                type="text"
                placeholder="Your name (optional)"
                value={settings.userName}
                onChange={(e) => setSettings((s) => ({ ...s, userName: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setWelcomeDismissed(true);
                    setShowWelcome(false);
                    setShowGreetingModal(true);
                  }
                }}
                className="w-full bg-slate-950 border border-white/15 focus:border-cyan-400 rounded-2xl px-4 py-3 text-sm text-white outline-none text-center"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSettings((s) => ({ ...s, userName: '' }));
                    setWelcomeDismissed(true);
                    setShowWelcome(false);
                    setShowGreetingModal(true);
                  }}
                  className="py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-semibold text-sm"
                >
                  Skip for now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWelcomeDismissed(true);
                    setShowWelcome(false);
                    setShowGreetingModal(true);
                  }}
                  className="py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 font-bold text-sm"
                >
                  Start Tracking
                </button>
              </div>
            </div>
          </div>
        )}

        {activeWeeklyModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4" onClick={dismissWeeklyCongrats}>
            <div className="w-full max-w-md rounded-3xl bg-[#0b1222] border border-emerald-400/25 p-7 space-y-5 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="w-12 h-12 rounded-2xl bg-emerald-400/15 border border-emerald-400/30 flex items-center justify-center mx-auto text-emerald-300">
                <Trophy className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-extrabold text-white">
                  {weekSaved ? `Nice week${userSuffix}!` : `Weekly check-in${userSuffix}`}
                </h2>
                <p className="text-xs text-slate-400">Shown once per week every Monday</p>
              </div>
              <div className="rounded-2xl bg-slate-950/80 border border-white/10 p-4 space-y-1.5 text-left">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>This week spent</span>
                  <span className={weekSaved ? 'text-emerald-300 inline-flex items-center gap-0.5' : 'text-amber-300 inline-flex items-center gap-0.5'}>
                    {weekSaved ? <TrendingDown className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
                    {weekSaved ? `Saved ${formatMoney(Math.abs(congratsSchedule.weekDiff))}` : `Up ${formatMoney(Math.abs(congratsSchedule.weekDiff))}`}
                  </span>
                </div>
                <div className="text-xl font-extrabold text-white tabular-nums">{formatMoney(congratsSchedule.thisWeekSpend)}</div>
                <div className="text-xs text-slate-400 tabular-nums">Last week: {formatMoney(congratsSchedule.lastWeekSpend)}</div>
              </div>
              <button type="button" onClick={dismissWeeklyCongrats} className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 font-bold text-sm">
                Continue
              </button>
            </div>
          </div>
        )}

        {activeMonthlyModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4" onClick={dismissMonthlyCongrats}>
            <div className="w-full max-w-md rounded-3xl bg-[#0b1222] border border-cyan-400/25 p-7 space-y-5 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="w-12 h-12 rounded-2xl bg-cyan-400/15 border border-cyan-400/30 flex items-center justify-center mx-auto text-cyan-300">
                <Trophy className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-extrabold text-white">
                  {monthSaved ? `Great month${userSuffix}!` : `Monthly recap${userSuffix}`}
                </h2>
                <p className="text-xs text-slate-400">
                  {settings.monthlyTriggerMode === 'first_of_month' ? 'Triggered on 1st of month' : 'Triggered on salary credit'}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-950/80 border border-white/10 p-4 space-y-1.5 text-left">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>This month spent</span>
                  <span className={monthSaved ? 'text-emerald-300 inline-flex items-center gap-0.5' : 'text-amber-300 inline-flex items-center gap-0.5'}>
                    {monthSaved ? <TrendingDown className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
                    {monthSaved ? `Saved ${formatMoney(Math.abs(congratsSchedule.monthDiff))}` : `Up ${formatMoney(Math.abs(congratsSchedule.monthDiff))}`}
                  </span>
                </div>
                <div className="text-xl font-extrabold text-white tabular-nums">{formatMoney(congratsSchedule.thisMonthSpend)}</div>
                <div className="text-xs text-slate-400 tabular-nums">Last month: {formatMoney(congratsSchedule.lastMonthSpend)}</div>
              </div>
              <button type="button" onClick={dismissMonthlyCongrats} className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 font-bold text-sm">
                Continue
              </button>
            </div>
          </div>
        )}

        {activeGreetingModal && (
          <div
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setShowGreetingModal(false)}
          >
            <div
              className="w-full max-w-md rounded-3xl bg-[#0b1222] border border-cyan-400/25 p-7 space-y-5 text-center shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 rounded-2xl bg-cyan-400/15 border border-cyan-400/30 flex items-center justify-center mx-auto text-cyan-300">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-xl sm:text-2xl font-extrabold text-white">{greetingText}</h2>
                <p className="text-xs text-slate-400">{currentCycle?.label}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowGreetingModal(false)}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 font-bold text-sm"
              >
                Continue
              </button>
            </div>
          </div>
        )}

        <CalendarPopupModal
          open={showCalendarModal}
          onClose={() => setShowCalendarModal(false)}
          selectedDate={modalSelectedDate}
          onSelectDate={(iso) => setModalSelectedDate(iso)}
          onApplyFilter={(iso) => setCalendarFilterDate(iso)}
          transactions={transactions}
          formatMoney={formatMoney}
          currencySymbol={CURRENCIES[currency].symbol}
        />

        <CalculatorPopupModal
          open={showCalcModal}
          onClose={() => setShowCalcModal(false)}
          calcExpr={calcExpr}
          onPress={handleCalcPress}
          onApply={handleApplyCalc}
          calcPreview={calcPreview}
          currencySymbol={CURRENCIES[currency].symbol}
        />

        <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-slate-900/75 border border-white/10 rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-2xl bg-cyan-400/15 border border-cyan-400/30 text-cyan-300">
              <Wallet className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-extrabold text-white">FinTrack Pro</h1>
                <button
                  onClick={() => setShowWelcome(true)}
                  className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-cyan-200"
                >
                  {cleanUserName || 'Set name'}
                </button>
                <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-400/10 text-emerald-300 border border-emerald-400/20">
                  <ShieldCheck className="w-3 h-3" /> {transactions.length}
                </span>
                {isOffline && (
                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-200 border border-rose-500/30">
                    <WifiOff className="w-3 h-3" /> Offline Mode
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{currentCycle?.label}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-950 border border-white/10 rounded-2xl p-1">
              <button
                type="button"
                disabled={activeCycleIndex <= 0}
                onClick={() => {
                  setSelectedCycleId(cycles[activeCycleIndex - 1]?.id || null);
                  setBreakdownScope('cycle');
                }}
                className="p-1.5 rounded-xl hover:bg-white/10 disabled:opacity-30"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 text-xs font-semibold text-slate-100 min-w-[140px] text-center">
                {currentCycle?.label || 'This cycle'}
              </span>
              <button
                type="button"
                disabled={activeCycleIndex >= cycles.length - 1}
                onClick={() => {
                  setSelectedCycleId(cycles[activeCycleIndex + 1]?.id || null);
                  setBreakdownScope('cycle');
                }}
                className="p-1.5 rounded-xl hover:bg-white/10 disabled:opacity-30"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setModalSelectedDate(calendarFilterDate || DEFAULT_PICKER_DATE);
                setShowCalendarModal(true);
              }}
              className="flex items-center gap-2 bg-slate-950 hover:bg-white/10 border border-white/10 hover:border-cyan-400/50 rounded-2xl px-3 py-2 text-xs text-slate-100 transition"
            >
              <Calendar className="w-3.5 h-3.5 text-cyan-300" />
              <span>{calendarFilterDate ? formatDisplayDate(calendarFilterDate) : '30 Jan 2027'}</span>
            </button>

            <div className="flex items-center gap-1.5 bg-slate-950 border border-white/10 rounded-2xl px-2.5 py-2 text-xs">
              <Globe className="w-3.5 h-3.5 text-cyan-300" />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="bg-transparent outline-none cursor-pointer"
              >
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code} className="bg-slate-900">
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => setSettings((s) => ({ ...s, privacyBlur: !s.privacyBlur }))}
              className="p-2.5 rounded-2xl bg-slate-950 hover:bg-white/10 border border-white/10 text-slate-300"
              title="Hide amounts"
            >
              {settings.privacyBlur ? <EyeOff className="w-3.5 h-3.5 text-amber-300" /> : <Eye className="w-3.5 h-3.5" />}
            </button>

            <button onClick={handleExportJSON} className="flex items-center gap-1 bg-slate-950 hover:bg-white/10 border border-white/10 px-3 py-2 rounded-2xl text-xs">
              <Download className="w-3.5 h-3.5" /> Backup
            </button>
            <button onClick={() => fileInputRef.current?.click()} className="flex items-center gap-1 bg-slate-950 hover:bg-white/10 border border-white/10 px-3 py-2 rounded-2xl text-xs">
              <Upload className="w-3.5 h-3.5" /> Restore
            </button>
            <input ref={fileInputRef} type="file" accept="application/json" onChange={handleImportJSON} className="hidden" />

            <button
              onClick={handleExportPDF}
              disabled={sourceList.length === 0}
              className="flex items-center gap-1.5 bg-gradient-to-r from-cyan-400 to-indigo-500 disabled:opacity-40 text-slate-950 px-3.5 py-2 rounded-2xl text-xs font-bold"
            >
              <FileText className="w-3.5 h-3.5" /> PDF
            </button>
          </div>
        </header>

        {dueTodayBills.length > 0 && (
          <section className="bg-amber-500/10 border border-amber-400/35 rounded-3xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
              <Bell className="w-4 h-4 text-amber-300" />
              Due Today ({formatDisplayDate(todayIso)}) — Recurring Bills
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {dueTodayBills.map((bill) => (
                <div key={bill.id} className="flex items-center justify-between gap-3 bg-slate-950/80 border border-white/10 rounded-2xl px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-bold text-white">{bill.name}</div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {formatMoney(bill.amount)} · {bill.category} · {bill.wallet}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleMarkBillPaid(bill)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-400 text-slate-950 text-xs font-bold shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Paid
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="bg-slate-900/75 border border-white/10 rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-sm font-bold text-white">This Pay Cycle</h2>
              <button
                type="button"
                onClick={() => setSettings((s) => ({ ...s, carryForwardBalance: !s.carryForwardBalance }))}
                className={`inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full border transition ${
                  settings.carryForwardBalance
                    ? 'bg-cyan-400/15 border-cyan-400/40 text-cyan-200'
                    : 'bg-slate-950 border-white/10 text-slate-400'
                }`}
              >
                <ArrowRightLeft className="w-3 h-3" />
                Carry-forward: {formatMoney(carryForwardINR)} ({settings.carryForwardBalance ? 'ON' : 'OFF'})
              </button>
              <button
                type="button"
                onClick={() =>
                  setSettings((s) => ({
                    ...s,
                    monthlyTriggerMode: s.monthlyTriggerMode === 'first_of_month' ? 'salary' : 'first_of_month',
                  }))
                }
                className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-slate-950 hover:bg-white/10 border border-white/10 text-slate-200 transition"
              >
                Monthly popup: {settings.monthlyTriggerMode === 'first_of_month' ? '1st of month' : 'Salary day'}
              </button>
              <button
                type="button"
                onClick={() => setShowBillManager((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-slate-950 hover:bg-white/10 border border-white/10 text-amber-200 transition"
              >
                <Bell className="w-3 h-3" /> Recurring Bills ({recurringBills.length})
              </button>
              <button
                type="button"
                onClick={() => setShowAnalyticsCharts((v) => !v)}
                className={`inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full border transition ${
                  showAnalyticsCharts
                    ? 'bg-cyan-400/15 border-cyan-400/40 text-cyan-200'
                    : 'bg-slate-950 hover:bg-white/10 border-white/10 text-slate-200'
                }`}
              >
                <BarChart3 className="w-3 h-3" />
                {showAnalyticsCharts ? 'Hide Charts' : 'Show Charts'}
              </button>
            </div>
            {currentStats.savingsBreach > 0 && (
              <div className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-200">
                <AlertTriangle className="w-3.5 h-3.5" /> Savings dipped by {formatMoney(currentStats.savingsBreach)}
              </div>
            )}
          </div>

          {showBillManager && (
            <div className="bg-slate-950/85 border border-white/10 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-white">Recurring Bills (Reminds only on due day; hidden once paid until next month)</h3>
                <button type="button" onClick={() => setShowBillManager(false)} className="text-xs text-slate-400 hover:text-white">Close</button>
              </div>
              <form onSubmit={handleAddRecurringBill} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                <input
                  type="text"
                  placeholder="Bill name (e.g., Wi-Fi)"
                  value={billName}
                  onChange={(e) => setBillName(e.target.value)}
                  className="bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs outline-none focus:border-cyan-400"
                />
                <input
                  type="number"
                  step="any"
                  placeholder={`Amount (${CURRENCIES[currency].symbol})`}
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  className="bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs outline-none focus:border-cyan-400"
                />
                <select value={billDueDay} onChange={(e) => setBillDueDay(e.target.value)} className="bg-slate-900 border border-white/10 rounded-xl px-2.5 py-2 text-xs outline-none">
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>Due day: {d}</option>
                  ))}
                </select>
                <select value={billWallet} onChange={(e) => setBillWallet(e.target.value)} className="bg-slate-900 border border-white/10 rounded-xl px-2.5 py-2 text-xs outline-none">
                  {WALLETS.map((w) => <option key={w} value={w}>{w}</option>)}
                </select>
                <button type="submit" className="rounded-xl bg-cyan-400 text-slate-950 font-bold text-xs py-2">
                  + Add Bill
                </button>
              </form>
              {recurringBills.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {recurringBills.map((b) => {
                    const paidThisMonth = b.lastPaidMonth === todayMonthKey;
                    return (
                      <div key={b.id} className="inline-flex items-center gap-2 bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5 text-xs">
                        <span className="font-semibold text-white">{b.name}</span>
                        <span className="text-slate-400 tabular-nums">{formatMoney(b.amount)} · Day {b.dueDay}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-md ${paidThisMonth ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 text-slate-400'}`}>
                          {paidThisMonth ? 'Paid this month' : 'Pending'}
                        </span>
                        <button type="button" onClick={() => handleDeleteBill(b.id)} className="text-slate-500 hover:text-rose-300">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-slate-950/75 border border-emerald-400/25 rounded-2xl p-4">
              <label className="text-[11px] uppercase tracking-wider text-emerald-300 block mb-1">1. Salary</label>
              <div className="flex items-center gap-1.5 bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5">
                <span className="text-sm text-slate-400">{CURRENCIES[currency].symbol}</span>
                <input
                  type="number"
                  placeholder="0"
                  value={isEditingSalary ? salaryDraft : currentStats.baseSalary > 0 ? Math.round(currentStats.baseSalary * CURRENCIES[currency].rate) : ''}
                  onFocus={() => {
                    setIsEditingSalary(true);
                    setSalaryDraft(currentStats.baseSalary > 0 ? String(Math.round(currentStats.baseSalary * CURRENCIES[currency].rate)) : '');
                  }}
                  onChange={(e) => {
                    setSalaryDraft(e.target.value);
                    commitDirectSalary(e.target.value);
                  }}
                  onBlur={() => setIsEditingSalary(false)}
                  className="w-full bg-transparent text-lg font-bold text-emerald-300 tabular-nums outline-none"
                />
              </div>
            </div>

            <div className="bg-slate-950/75 border border-amber-400/25 rounded-2xl p-4">
              <label className="text-[11px] uppercase tracking-wider text-amber-300 flex items-center gap-1 mb-1">
                <Lock className="w-3 h-3" /> 2. Locked Savings
              </label>
              <div className="flex items-center gap-1.5 bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5">
                <span className="text-sm text-slate-400">{CURRENCIES[currency].symbol}</span>
                <input
                  type="number"
                  placeholder="0"
                  value={savingsGoal > 0 ? Math.round(savingsGoal * CURRENCIES[currency].rate) : ''}
                  onChange={(e) => setSavingsGoal(e.target.value ? Number(e.target.value) / CURRENCIES[currency].rate : 0)}
                  className="w-full bg-transparent text-lg font-bold text-amber-300 tabular-nums outline-none"
                />
              </div>
            </div>

            <div className="bg-slate-950/75 border border-cyan-400/25 rounded-2xl p-4">
              <span className="text-[11px] uppercase tracking-wider text-cyan-300 block mb-1">3. Spending Budget</span>
              <div className="text-2xl font-extrabold text-cyan-200 tabular-nums">{formatMoney(currentStats.spendablePool)}</div>
            </div>

            <div className="bg-slate-950/75 border border-rose-400/25 rounded-2xl p-4">
              <label className="text-[11px] uppercase tracking-wider text-rose-300 block mb-1">4. Spent</label>
              <div className="flex items-center gap-1.5 bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5">
                <span className="text-sm text-slate-400">{CURRENCIES[currency].symbol}</span>
                <input
                  type="number"
                  placeholder="0"
                  value={isEditingExpense ? expenseDraft : currentStats.debit > 0 ? Math.round(currentStats.debit * CURRENCIES[currency].rate) : ''}
                  onFocus={() => {
                    setIsEditingExpense(true);
                    setExpenseDraft(currentStats.debit > 0 ? String(Math.round(currentStats.debit * CURRENCIES[currency].rate)) : '');
                  }}
                  onChange={(e) => {
                    setExpenseDraft(e.target.value);
                    commitDirectExpense(e.target.value);
                  }}
                  onBlur={() => setIsEditingExpense(false)}
                  className="w-full bg-transparent text-lg font-bold text-rose-300 tabular-nums outline-none"
                />
              </div>
            </div>

            <div className="bg-slate-950/75 border border-indigo-400/35 rounded-2xl p-4 sm:col-span-2 lg:col-span-1">
              <span className="text-[11px] uppercase tracking-wider text-indigo-300 block mb-1">5. Left to Spend</span>
              <div className={`text-2xl font-extrabold tabular-nums ${currentStats.spendableLeft >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                {formatMoney(currentStats.spendableLeft)}
              </div>
            </div>
          </div>
        </section>

        <div className={showAnalyticsCharts ? 'grid grid-cols-1 lg:grid-cols-3 gap-5' : 'flex justify-center'}>
          <form
            onSubmit={handleAddTransaction}
            className={`bg-gradient-to-b from-slate-900/90 to-[#0a1020]/95 border border-white/10 shadow-2xl shadow-black/40 rounded-3xl p-6 space-y-4 h-fit ${
              showAnalyticsCharts ? 'w-full' : 'w-full max-w-2xl'
            }`}
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-cyan-400/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-white">Add Entry</h2>
                  <p className="text-[11px] text-slate-400">Log income or expenses in seconds</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCalcModal(true)}
                className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl border bg-slate-950/90 border-white/10 text-cyan-200 hover:border-cyan-400/50 hover:bg-cyan-400/10 transition font-semibold"
              >
                <Calculator className="w-3.5 h-3.5" /> Calc
              </button>
            </div>

            {!showAnalyticsCharts && (
              <div className="grid grid-cols-3 gap-2 text-center bg-slate-950/75 border border-white/5 rounded-2xl p-2.5">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Budget Left</div>
                  <div className="text-xs font-extrabold text-sky-300 tabular-nums mt-0.5">
                    {formatMoney(Math.max(0, currentStats.spendableLeft))}
                  </div>
                </div>
                <div className="border-x border-white/10">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Spent</div>
                  <div className="text-xs font-extrabold text-rose-300 tabular-nums mt-0.5">
                    {formatMoney(currentStats.debit)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Saved</div>
                  <div className="text-xs font-extrabold text-emerald-300 tabular-nums mt-0.5">
                    {formatMoney(currentStats.effectiveSavings)}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    setType(chip.type);
                    setCategory(chip.category);
                    setWallet(chip.wallet);
                    if (!description) setDescription(chip.label);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-slate-950/90 hover:bg-white/10 border border-white/10 text-slate-300 transition"
                >
                  {chip.type === 'credit' ? '+' : '-'} {chip.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950/90 border border-white/10 rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setType('credit');
                  setCategory(creditCategories[0] || 'Bonus');
                }}
                className={`py-2.5 rounded-xl text-xs font-bold transition ${
                  type === 'credit'
                    ? 'bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                + Money In
              </button>
              <button
                type="button"
                onClick={() => {
                  setType('debit');
                  setCategory(DEBIT_CATEGORIES[0]);
                }}
                className={`py-2.5 rounded-xl text-xs font-bold transition ${
                  type === 'debit'
                    ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-lg shadow-rose-500/20'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                - Spent
              </button>
            </div>

            <input
              type="number"
              step="any"
              required
              placeholder={`Amount (${CURRENCIES[currency].symbol})`}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full bg-slate-950/90 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-cyan-400 transition"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="bg-slate-950/90 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 outline-none focus:border-cyan-400 transition"
              >
                {(type === 'credit' ? ['Salary', ...creditCategories] : DEBIT_CATEGORIES).map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              <SimpleDatePicker
                value={date}
                onChange={(iso) => setDate(iso || DEFAULT_PICKER_DATE)}
                placeholderLabel="30 Jan 2027"
              />
            </div>

            <select
              value={wallet}
              onChange={(e) => setWallet(e.target.value)}
              className="w-full bg-slate-950/90 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 outline-none focus:border-cyan-400 transition"
            >
              {WALLETS.map((w) => <option key={w} value={w}>{w}</option>)}
            </select>

            <div className="relative">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Description (type to see matches)"
                  value={description}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setShowSuggestions(true);
                  }}
                  className="flex-1 bg-slate-950/90 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-400 transition"
                />
                <button
                  type="button"
                  onClick={handlePasteDescription}
                  title="Paste from clipboard"
                  className="px-3 rounded-xl bg-slate-950/90 hover:bg-white/10 border border-white/10 text-cyan-300 transition"
                >
                  <ClipboardPaste className="w-4 h-4" />
                </button>
              </div>
              {showSuggestions && description.trim() && descriptionSuggestions.length > 0 && (
                <div className="absolute z-30 mt-1.5 w-full bg-[#0c1324] border border-white/15 rounded-2xl p-1.5 shadow-xl space-y-0.5">
                  {descriptionSuggestions.map((item) => (
                    <button
                      key={`${item.label}-${item.category}`}
                      type="button"
                      onMouseDown={() => {
                        setDescription(item.label);
                        setType(item.type);
                        setCategory(item.category);
                        setWallet(item.wallet);
                        setShowSuggestions(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-left text-xs hover:bg-white/10"
                    >
                      <span className="text-slate-100">{item.label}</span>
                      <span className="text-[10px] text-slate-400">{item.category} · {item.wallet}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-indigo-500 hover:brightness-110 text-slate-950 font-extrabold text-sm shadow-lg shadow-cyan-500/20 transition"
            >
              Save Entry
            </button>
          </form>

          {showAnalyticsCharts && (
            <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-slate-900/75 border border-white/10 rounded-3xl p-5 flex flex-col">
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-white">Cycle Comparison</h2>
                    <p className="text-xs text-slate-400">Tap a bar to switch cycles</p>
                  </div>
                  <select value={comparisonRange} onChange={(e) => setComparisonRange(e.target.value)} className="bg-slate-950 border border-white/10 rounded-lg px-2 py-1 text-xs outline-none">
                    <option value="2">2</option>
                    <option value="3">3</option>
                    <option value="6">6</option>
                    <option value="all">All</option>
                  </select>
                </div>
                <div className="flex-1 min-h-[245px] w-full overflow-x-auto">
                  <div style={{ minWidth: `${Math.max(chartData.length * 140, 300)}px`, height: '245px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        onClick={(state) => {
                          const clicked = state?.activePayload?.[0]?.payload?.id;
                          if (clicked) {
                            setSelectedCycleId(clicked);
                            setBreakdownScope('cycle');
                          }
                        }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} interval={0} />
                        <YAxis stroke="#94a3b8" fontSize={11} />
                        <Tooltip contentStyle={{ backgroundColor: '#090f1d', borderColor: 'rgba(255,255,255,0.15)', borderRadius: '14px', fontSize: '12px' }} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar dataKey="Budget Left" fill="#38bdf8" radius={[8, 8, 0, 0]} />
                        <Bar dataKey="Spent" fill="#fb7185" radius={[8, 8, 0, 0]} />
                        <Bar dataKey="Saved" fill="#34d399" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="bg-slate-900/75 border border-white/10 rounded-3xl p-5 flex flex-col">
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <PieChartIcon className="w-4 h-4 text-cyan-300" /> Spending Breakdown
                    </h2>
                    <p className="text-xs text-slate-400">Tap a slice to filter</p>
                  </div>
                  <select value={breakdownScope} onChange={(e) => setBreakdownScope(e.target.value)} className="bg-slate-950 border border-white/10 rounded-lg px-2 py-1 text-xs outline-none max-w-[160px]">
                    <option value="cycle">This cycle</option>
                    <option value="all">Everything</option>
                    {[...cycles].reverse().map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </div>
                <div className="flex-1 min-h-[245px] w-full flex items-center justify-center">
                  {categoryData.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center">No spending logged yet.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={54}
                          outerRadius={82}
                          paddingAngle={4}
                          onClick={(entry) => setActiveCategoryFilter((cur) => (cur === entry.name ? '' : entry.name))}
                        >
                          {categoryData.map((_, idx) => (
                            <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} className="cursor-pointer" />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ backgroundColor: '#090f1d', borderColor: 'rgba(255,255,255,0.15)', borderRadius: '14px', fontSize: '12px' }} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="bg-slate-900/75 border border-white/10 rounded-3xl overflow-hidden">
          <div className="p-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-white">
                {tableScope === 'all' ? `All History (${filteredList.length})` : `This Cycle (${filteredList.length})`}
              </h2>
              <div className="inline-flex bg-slate-950 border border-white/10 rounded-xl p-0.5 text-xs">
                <button onClick={() => setTableScope('cycle')} className={`px-2.5 py-1 rounded-lg ${tableScope === 'cycle' ? 'bg-cyan-400 text-slate-950 font-bold' : 'text-slate-400'}`}>Cycle</button>
                <button onClick={() => setTableScope('all')} className={`px-2.5 py-1 rounded-lg ${tableScope === 'all' ? 'bg-cyan-400 text-slate-950 font-bold' : 'text-slate-400'}`}>All</button>
              </div>
              {activeCategoryFilter && (
                <button onClick={() => setActiveCategoryFilter('')} className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-400/15 text-cyan-200 border border-cyan-400/30">
                  {activeCategoryFilter} ×
                </button>
              )}
              {calendarFilterDate && (
                <button onClick={() => setCalendarFilterDate('')} className="text-xs px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-200 border border-rose-500/30">
                  {formatDisplayDate(calendarFilterDate)} ×
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setModalSelectedDate(calendarFilterDate || DEFAULT_PICKER_DATE);
                  setShowCalendarModal(true);
                }}
                className="flex items-center gap-2 bg-slate-950 hover:bg-white/10 border border-white/10 hover:border-cyan-400/50 rounded-xl px-3 py-1.5 text-xs text-slate-100 transition"
              >
                <Calendar className="w-3.5 h-3.5 text-cyan-300" />
                <span>{calendarFilterDate ? formatDisplayDate(calendarFilterDate) : '30 Jan 2027'}</span>
              </button>
              <div className="flex items-center gap-1.5 bg-slate-950 border border-white/10 rounded-xl px-3 py-1.5 text-xs">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input type="text" placeholder="Search..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="bg-transparent outline-none w-28 sm:w-40" />
              </div>
              <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="bg-slate-950 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs outline-none">
                <option value="all">All</option>
                <option value="credit">Money In</option>
                <option value="debit">Spent</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-950/60 text-slate-400 text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-3">Date & Time</th>
                  <th className="py-3 px-3">Description</th>
                  <th className="py-3 px-3">Category / Wallet</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 text-xs">Nothing here yet.</td>
                  </tr>
                ) : (
                  filteredList.map((t) => (
                    <tr key={t.id} className="hover:bg-white/[0.03]">
                      <td className="py-3 px-3 text-slate-400 whitespace-nowrap text-xs">
                        <div>{formatDisplayDate(t.date)}</div>
                        {t.time && (
                          <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 mt-0.5">
                            <Clock className="w-3 h-3" /> {formatTime12h(t.time)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-100">{t.description}</td>
                      <td className="py-3 px-3 text-xs">
                        <span className="px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-slate-200">{t.category}</span>
                        <span className="ml-1.5 text-slate-500">{t.wallet}</span>
                      </td>
                      <td className={`py-3 px-3 text-right font-bold whitespace-nowrap tabular-nums ${t.type === 'credit' ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {t.type === 'credit' ? '+' : '-'} {formatMoney(t.amount)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button onClick={() => handleDelete(t.id)} className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/10">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {undoToast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900 border border-cyan-400/40 rounded-2xl px-4 py-2.5 flex items-center gap-3 shadow-2xl text-xs">
          <span>{undoToast.message}</span>
          <button onClick={handleUndo} className="inline-flex items-center gap-1 text-cyan-300 font-bold hover:underline">
            <RotateCcw className="w-3.5 h-3.5" /> Undo
          </button>
        </div>
      )}
    </div>
  );
}
