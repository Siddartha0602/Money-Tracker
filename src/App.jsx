import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Plus,
  Trash2,
  Download,
  Upload,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Globe,
  Info,
  Search,
  X,
  PieChart as PieChartIcon,
  ShieldCheck,
  Lock,
  AlertTriangle,
  History,
  Sparkles,
  FileText,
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

const PIE_COLORS = ['#6366f1', '#10b981', '#f43f5e', '#f59e0b', '#06b6d4', '#a855f7', '#ec4899', '#84cc16'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const STORAGE_KEYS = {
  transactions: 'fintrack_transactions_v1',
  backup: 'fintrack_transactions_backup_v1',
  goal: 'fintrack_savings_goal_v1',
  currency: 'fintrack_currency_v1',
};

const safeReadArray = (primaryKey, backupKey) => {
  for (const key of [primaryKey, backupKey]) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Try fallback key
    }
  }
  return [];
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

const getMonthKey = (offset = 0) => {
  const d = new Date();
  d.setMonth(d.getMonth() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const shiftMonthKey = (monthKey, delta) => {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const formatMonthLabel = (monthKey) => {
  const [year, month] = monthKey.split('-');
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleString('default', { month: 'short', year: 'numeric' });
};

const formatDisplayDate = (isoDate) => {
  if (!isoDate) return 'Select date';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

function CustomDatePicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => (value ? value.slice(0, 7) : getMonthKey(0)));
  const containerRef = useRef(null);

  useEffect(() => {
    if (value) setViewMonth(value.slice(0, 7));
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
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

  const selectDay = (day) => {
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    onChange(iso);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 bg-slate-800 border border-slate-700 hover:border-indigo-500 rounded-xl px-3 py-2 text-sm text-slate-100 transition"
      >
        <span>{formatDisplayDate(value)}</span>
        <Calendar className="w-4 h-4 text-indigo-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute z-50 mt-2 right-0 w-64 bg-slate-900 border border-slate-700 rounded-2xl p-3 shadow-2xl shadow-black/60">
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftMonthKey(m, -1))}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold text-slate-100">{formatMonthLabel(viewMonth)}</span>
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftMonthKey(m, 1))}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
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
              const isSelected = iso === value;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => selectDay(day)}
                  className={`py-1.5 rounded-lg transition ${
                    isSelected
                      ? 'bg-indigo-600 text-white font-semibold'
                      : 'text-slate-200 hover:bg-slate-800'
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

export default function App() {
  const fileInputRef = useRef(null);
  const hasHydratedRef = useRef(false);

  const [currency, setCurrency] = useState(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.currency);
      return saved && CURRENCIES[saved] ? saved : 'INR';
    } catch {
      return 'INR';
    }
  });

  const [selectedMonth, setSelectedMonth] = useState(getMonthKey(0));
  const [tableScope, setTableScope] = useState('month');
  const [showInstructions, setShowInstructions] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');

  const [savingsGoal, setSavingsGoal] = useState(() => safeReadNumber(STORAGE_KEYS.goal, 0));
  const [transactions, setTransactions] = useState(() =>
    safeReadArray(STORAGE_KEYS.transactions, STORAGE_KEYS.backup)
  );

  // Local editable drafts so typing/clearing never snaps back
  const [salaryDraft, setSalaryDraft] = useState('');
  const [expenseDraft, setExpenseDraft] = useState('');
  const [isEditingSalary, setIsEditingSalary] = useState(false);
  const [isEditingExpense, setIsEditingExpense] = useState(false);

  // Form State
  const [type, setType] = useState('credit');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(CATEGORIES.credit[1] || CATEGORIES.credit[0]);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });

  useEffect(() => {
    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true;
      return;
    }
    try {
      const serialized = JSON.stringify(transactions);
      window.localStorage.setItem(STORAGE_KEYS.transactions, serialized);
      window.localStorage.setItem(STORAGE_KEYS.backup, serialized);
    } catch (err) {
      console.error('Failed to save transactions:', err);
    }
  }, [transactions]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.goal, String(savingsGoal));
    } catch {
      // Ignore storage quota errors
    }
  }, [savingsGoal]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.currency, currency);
    } catch {
      // Ignore storage quota errors
    }
  }, [currency]);

  const formatMoney = (valInINR) => {
    const cur = CURRENCIES[currency];
    const converted = valInINR * cur.rate;
    return `${cur.symbol}${converted.toLocaleString('en-IN', {
      minimumFractionDigits: currency === 'JPY' ? 0 : 2,
      maximumFractionDigits: currency === 'JPY' ? 0 : 2,
    })}`;
  };

  const prevMonthKey = useMemo(() => shiftMonthKey(selectedMonth, -1), [selectedMonth]);

  const getMonthStats = (mKey) => {
    const list = transactions.filter((t) => t.date.startsWith(mKey));
    const baseSalary = list
      .filter((t) => t.type === 'credit' && t.category === 'Salary')
      .reduce((sum, t) => sum + t.amount, 0);
    const additionalCredits = list
      .filter((t) => t.type === 'credit' && t.category !== 'Salary')
      .reduce((sum, t) => sum + t.amount, 0);
    const credit = baseSalary + additionalCredits;
    const debit = list.filter((t) => t.type === 'debit').reduce((sum, t) => sum + t.amount, 0);
    const rawRemaining = credit - debit;

    const baseSpendablePool = Math.max(baseSalary - savingsGoal, 0);
    const spendablePool = baseSpendablePool + additionalCredits;
    const spendableLeft = spendablePool - debit;
    const savingsBreach = spendableLeft < 0 ? Math.abs(spendableLeft) : 0;
    const effectiveSavings = Math.max(savingsGoal - savingsBreach, 0);

    return {
      list,
      baseSalary,
      additionalCredits,
      credit,
      debit,
      rawRemaining,
      spendablePool,
      spendableLeft,
      savingsBreach,
      effectiveSavings,
    };
  };

  const currentStats = useMemo(() => getMonthStats(selectedMonth), [transactions, selectedMonth, savingsGoal]);
  const prevStats = useMemo(() => getMonthStats(prevMonthKey), [transactions, prevMonthKey, savingsGoal]);

  const carryoverBeforeSelected = useMemo(() => {
    const earlier = transactions.filter((t) => t.date.slice(0, 7) < selectedMonth);
    const credit = earlier.filter((t) => t.type === 'credit').reduce((sum, t) => sum + t.amount, 0);
    const debit = earlier.filter((t) => t.type === 'debit').reduce((sum, t) => sum + t.amount, 0);
    return credit - debit;
  }, [transactions, selectedMonth]);

  const commitDirectSalary = (raw) => {
    const cleaned = raw.trim();
    const targetINR = cleaned === '' ? 0 : Math.max(0, Number(cleaned) / CURRENCIES[currency].rate);
    setTransactions((prev) => {
      const withoutMonthSalary = prev.filter(
        (t) => !(t.type === 'credit' && t.category === 'Salary' && t.date.startsWith(selectedMonth))
      );
      if (targetINR === 0) return withoutMonthSalary;
      return [
        {
          id: `salary-${selectedMonth}`,
          date: `${selectedMonth}-01`,
          type: 'credit',
          category: 'Salary',
          description: `Monthly Salary (${formatMonthLabel(selectedMonth)})`,
          amount: targetINR,
        },
        ...withoutMonthSalary,
      ];
    });
  };

  const commitDirectExpense = (raw) => {
    const cleaned = raw.trim();
    const targetINR = cleaned === '' ? 0 : Math.max(0, Number(cleaned) / CURRENCIES[currency].rate);
    setTransactions((prev) => {
      const withoutMonthDebits = prev.filter(
        (t) => !(t.type === 'debit' && t.date.startsWith(selectedMonth))
      );
      if (targetINR === 0) return withoutMonthDebits;
      return [
        {
          id: `expense-adjust-${selectedMonth}`,
          date: `${selectedMonth}-28`,
          type: 'debit',
          category: 'Other',
          description: `Direct Expense Entry (${formatMonthLabel(selectedMonth)})`,
          amount: targetINR,
        },
        ...withoutMonthDebits,
      ];
    });
  };

  const expenseDiff = currentStats.debit - prevStats.debit;
  const savingsDiff = currentStats.effectiveSavings - prevStats.effectiveSavings;
  const savingsRate = currentStats.credit > 0 ? Math.round((currentStats.effectiveSavings / currentStats.credit) * 100) : 0;

  const calcPct = (curr, prev) => {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / Math.abs(prev)) * 100);
  };

  const expensePct = calcPct(currentStats.debit, prevStats.debit);
  const savingsPct = calcPct(currentStats.effectiveSavings, prevStats.effectiveSavings);

  const spendableUsedPct =
    currentStats.spendablePool > 0
      ? Math.min(Math.max((currentStats.debit / currentStats.spendablePool) * 100, 0), 100)
      : currentStats.debit > 0
        ? 100
        : 0;

  const handleAddTransaction = (e) => {
    e.preventDefault();
    if (!amount || Number(amount) <= 0) return;

    const newTx = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date,
      type,
      category,
      description: description.trim() || category,
      amount: Number(amount) / CURRENCIES[currency].rate,
    };

    setTransactions((prev) => [newTx, ...prev]);
    setSelectedMonth(date.slice(0, 7));
    setAmount('');
    setDescription('');
  };

  const handleDelete = (id) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  };

  const handleClearMonth = () => {
    if (window.confirm(`Permanently delete all transactions for ${formatMonthLabel(selectedMonth)}?`)) {
      setTransactions((prev) => prev.filter((t) => !t.date.startsWith(selectedMonth)));
    }
  };

  const handleExportJSON = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      currency,
      savingsGoal,
      transactions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fintrack-backup-${new Date().toISOString().slice(0, 10)}.json`;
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
        const importedTx = Array.isArray(parsed) ? parsed : parsed.transactions;
        if (!Array.isArray(importedTx)) {
          alert('Invalid backup file.');
          return;
        }
        setTransactions((prev) => {
          const existingIds = new Set(prev.map((item) => item.id));
          const merged = importedTx.filter((item) => item && item.id && !existingIds.has(item.id));
          return [...merged, ...prev];
        });
        if (parsed.savingsGoal && Number.isFinite(Number(parsed.savingsGoal))) {
          setSavingsGoal(Number(parsed.savingsGoal));
        }
        alert('Backup restored and merged safely.');
      } catch {
        alert('Could not read JSON backup file.');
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
        const matchesSearch =
          t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.date.includes(searchQuery);
        return matchesType && matchesSearch;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [sourceList, filterType, searchQuery]);

  const handleExportPDF = () => {
    const rowsToPrint = filteredList.length > 0 ? filteredList : sourceList;
    if (rowsToPrint.length === 0) return;

    const generatedAt = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const scopeTitle =
      tableScope === 'all'
        ? 'Complete Ledger (All Months)'
        : `Monthly Statement — ${formatMonthLabel(selectedMonth)}`;

    const rowsHtml = rowsToPrint
      .map(
        (t, index) => `
          <tr class="${index % 2 === 1 ? 'alt' : ''}">
            <td class="nowrap">${escapeHtml(formatDisplayDate(t.date))}</td>
            <td>${escapeHtml(t.description)}</td>
            <td><span class="chip">${escapeHtml(t.category)}</span></td>
            <td><span class="badge ${t.type === 'credit' ? 'credit' : 'debit'}">${t.type === 'credit' ? 'CREDIT' : 'DEBIT'}</span></td>
            <td class="num ${t.type === 'credit' ? 'pos' : 'neg'}">${t.type === 'credit' ? '+' : '-'} ${escapeHtml(formatMoney(t.amount))}</td>
          </tr>
        `
      )
      .join('');

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>FinTrack Pro — ${escapeHtml(scopeTitle)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 32px;
      background: #ffffff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 16px;
      margin-bottom: 22px;
    }
    .brand {
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #0f172a;
    }
    .subtitle {
      font-size: 12px;
      color: #475569;
      margin-top: 4px;
    }
    .meta {
      text-align: right;
      font-size: 11.5px;
      color: #334155;
      line-height: 1.5;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 10px;
      margin-bottom: 22px;
    }
    .kpi {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 11px 12px;
      background: #f8fafc;
    }
    .kpi-label {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
      font-weight: 700;
    }
    .kpi-value {
      font-size: 14px;
      font-weight: 800;
      margin-top: 4px;
      font-variant-numeric: tabular-nums;
    }
    .pos { color: #047857; }
    .neg { color: #be123c; }
    .info-bar {
      display: flex;
      justify-content: space-between;
      font-size: 11.5px;
      color: #334155;
      background: #f1f5f9;
      padding: 9px 14px;
      border-radius: 6px;
      margin-bottom: 18px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    th {
      background: #0f172a;
      color: #ffffff;
      text-align: left;
      padding: 9px 11px;
      font-size: 10.5px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; }
    td {
      padding: 8.5px 11px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: middle;
    }
    tr.alt td { background: #f8fafc; }
    .nowrap { white-space: nowrap; }
    .chip {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 4px;
      background: #e2e8f0;
      color: #1e293b;
      font-size: 10.5px;
      font-weight: 600;
    }
    .badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    .badge.credit { background: #d1fae5; color: #065f46; }
    .badge.debit { background: #ffe4e6; color: #9f1239; }
    .footer {
      margin-top: 24px;
      padding-top: 12px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      color: #64748b;
    }
    @media print {
      body { padding: 14px; }
      .kpi { break-inside: avoid; }
      tr { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">FinTrack Pro</div>
      <div class="subtitle">${escapeHtml(scopeTitle)} • Currency: ${escapeHtml(currency)}</div>
    </div>
    <div class="meta">
      <div><strong>Generated:</strong> ${escapeHtml(generatedAt)}</div>
      <div><strong>Records:</strong> ${rowsToPrint.length} entries</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi">
      <div class="kpi-label">Base Salary</div>
      <div class="kpi-value pos">${escapeHtml(formatMoney(currentStats.baseSalary))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Locked Savings</div>
      <div class="kpi-value">${escapeHtml(formatMoney(savingsGoal))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Spendable Pool</div>
      <div class="kpi-value">${escapeHtml(formatMoney(currentStats.spendablePool))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Total Debit</div>
      <div class="kpi-value neg">${escapeHtml(formatMoney(currentStats.debit))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Spendable Left</div>
      <div class="kpi-value ${currentStats.spendableLeft >= 0 ? 'pos' : 'neg'}">${escapeHtml(formatMoney(currentStats.spendableLeft))}</div>
    </div>
  </div>

  <div class="info-bar">
    <span><strong>Extra Credits:</strong> +${escapeHtml(formatMoney(currentStats.additionalCredits))}</span>
    <span><strong>Protected Savings:</strong> ${escapeHtml(formatMoney(currentStats.effectiveSavings))} (${savingsRate}%)</span>
    <span><strong>Carryover:</strong> ${escapeHtml(formatMoney(carryoverBeforeSelected))}</span>
  </div>

  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Description</th>
        <th>Category</th>
        <th>Type</th>
        <th class="num">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="footer">
    <span>Personal Financial Statement — FinTrack Pro</span>
    <span>Use Print → Save as PDF for archival</span>
  </div>
  <script>
    window.onload = function () {
      setTimeout(function () {
        window.print();
      }, 150);
    };
  </script>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const printWindow = window.open(url, '_blank', 'noopener,noreferrer');
    if (!printWindow) {
      alert('Pop-up blocked. Please allow pop-ups to download the PDF statement.');
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const chartData = [
    {
      name: formatMonthLabel(prevMonthKey),
      Spendable: Number((prevStats.spendablePool * CURRENCIES[currency].rate).toFixed(2)),
      Debit: Number((prevStats.debit * CURRENCIES[currency].rate).toFixed(2)),
      Savings: Number((prevStats.effectiveSavings * CURRENCIES[currency].rate).toFixed(2)),
    },
    {
      name: formatMonthLabel(selectedMonth),
      Spendable: Number((currentStats.spendablePool * CURRENCIES[currency].rate).toFixed(2)),
      Debit: Number((currentStats.debit * CURRENCIES[currency].rate).toFixed(2)),
      Savings: Number((currentStats.effectiveSavings * CURRENCIES[currency].rate).toFixed(2)),
    },
  ];

  const categoryData = useMemo(() => {
    const map = {};
    currentStats.list
      .filter((t) => t.type === 'debit')
      .forEach((t) => {
        map[t.category] = (map[t.category] || 0) + t.amount * CURRENCIES[currency].rate;
      });
    return Object.entries(map).map(([name, value]) => ({
      name,
      value: Number(value.toFixed(2)),
    }));
  }, [currentStats.list, currency]);

  const creditCategories = CATEGORIES.credit.filter((c) => c !== 'Salary');

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100 p-3 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-5">
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-600/20 border border-indigo-500/30 rounded-xl text-indigo-400">
              <Wallet className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight">FinTrack Pro</h1>
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <ShieldCheck className="w-3.5 h-3.5" /> Saved ({transactions.length})
                </span>
              </div>
              <p className="text-xs text-slate-400">Base Salary Lock, Extra Credits & Reverse-Month Tracker</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-800/95 border border-slate-700 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-200 transition"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 text-xs sm:text-sm font-semibold text-slate-100 min-w-[92px] text-center">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
                className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-200 transition"
                title="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 bg-slate-800/95 border border-slate-700 rounded-xl px-3 py-2 text-sm">
              <Globe className="w-4 h-4 text-indigo-400 shrink-0" />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="bg-transparent outline-none text-slate-100 text-xs sm:text-sm cursor-pointer"
              >
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code} className="bg-slate-900">
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => setShowInstructions((v) => !v)}
              className={`flex items-center gap-1.5 border px-3 py-2 rounded-xl text-xs font-medium transition ${
                showInstructions
                  ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-300'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              <span>Guide</span>
            </button>

            <button
              onClick={handleExportJSON}
              className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 rounded-xl text-xs font-medium transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Backup</span>
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 rounded-xl text-xs font-medium transition"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Restore</span>
            </button>
            <input ref={fileInputRef} type="file" accept="application/json" onChange={handleImportJSON} className="hidden" />

            <button
              onClick={handleExportPDF}
              disabled={sourceList.length === 0}
              className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed border border-indigo-500/40 text-white px-3 py-2 rounded-xl text-xs font-semibold transition shadow-sm"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF Report</span>
            </button>
          </div>
        </header>

        {showInstructions && (
          <div className="bg-indigo-950/30 border border-indigo-500/30 rounded-2xl p-4 relative">
            <button
              onClick={() => setShowInstructions(false)}
              className="absolute top-3 right-3 text-slate-400 hover:text-white transition"
            >
              <X className="w-4 h-4" />
            </button>
            <p className="text-xs sm:text-sm text-slate-200 pr-6">
              <strong>1. Salary (Base Only)</strong> holds only your base salary. Add bonuses, freelance, or refunds via <strong>+ Extra Credit</strong> in the form. Click <strong>PDF Report</strong> to open a print-ready financial statement and save as PDF.
            </p>
          </div>
        )}

        <section className="bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-sm font-semibold text-slate-200">
                Spendable Budget Breakdown — {formatMonthLabel(selectedMonth)}
              </h2>
              {currentStats.additionalCredits > 0 && (
                <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  Extra Credits: <strong>+{formatMoney(currentStats.additionalCredits)}</strong>
                </span>
              )}
              {carryoverBeforeSelected !== 0 && (
                <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-300">
                  <History className="w-3.5 h-3.5 text-indigo-400" />
                  Carryover:{' '}
                  <strong className={carryoverBeforeSelected >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    {formatMoney(carryoverBeforeSelected)}
                  </strong>
                </span>
              )}
            </div>

            {currentStats.savingsBreach > 0 && (
              <div className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300">
                <AlertTriangle className="w-4 h-4" />
                <span>Savings dipped by {formatMoney(currentStats.savingsBreach)}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-slate-950/70 border border-emerald-500/30 rounded-xl p-3.5">
              <label className="text-xs text-emerald-300 block mb-1">1. Salary (Base Only)</label>
              <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 focus-within:border-emerald-500 rounded-lg px-2.5 py-1">
                <span className="text-sm text-slate-400">{CURRENCIES[currency].symbol}</span>
                <input
                  type="number"
                  placeholder="90000"
                  value={
                    isEditingSalary
                      ? salaryDraft
                      : currentStats.baseSalary > 0
                        ? Math.round(currentStats.baseSalary * CURRENCIES[currency].rate)
                        : ''
                  }
                  onFocus={() => {
                    setIsEditingSalary(true);
                    setSalaryDraft(
                      currentStats.baseSalary > 0
                        ? String(Math.round(currentStats.baseSalary * CURRENCIES[currency].rate))
                        : ''
                    );
                  }}
                  onChange={(e) => {
                    setSalaryDraft(e.target.value);
                    commitDirectSalary(e.target.value);
                  }}
                  onBlur={() => setIsEditingSalary(false)}
                  className="w-full bg-transparent text-lg font-bold text-emerald-400 tabular-nums outline-none"
                />
              </div>
            </div>

            <div className="bg-slate-950/70 border border-amber-500/30 rounded-xl p-3.5">
              <label className="text-xs text-amber-300 flex items-center gap-1 mb-1">
                <Lock className="w-3.5 h-3.5" /> 2. Locked Savings
              </label>
              <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 focus-within:border-amber-500 rounded-lg px-2.5 py-1">
                <span className="text-sm text-slate-400">{CURRENCIES[currency].symbol}</span>
                <input
                  type="number"
                  placeholder="50000"
                  value={savingsGoal > 0 ? Math.round(savingsGoal * CURRENCIES[currency].rate) : ''}
                  onChange={(e) =>
                    setSavingsGoal(e.target.value ? Number(e.target.value) / CURRENCIES[currency].rate : 0)
                  }
                  className="w-full bg-transparent text-lg font-bold text-amber-300 tabular-nums outline-none"
                />
              </div>
            </div>

            <div className="bg-slate-950/70 border border-sky-500/30 rounded-xl p-3.5">
              <span className="text-xs text-sky-300 block mb-1">3. Spendable Pool</span>
              <div className="text-xl sm:text-2xl font-bold text-sky-300 tabular-nums pt-0.5">
                {formatMoney(currentStats.spendablePool)}
              </div>
            </div>

            <div className="bg-slate-950/70 border border-rose-500/30 rounded-xl p-3.5">
              <label className="text-xs text-rose-300 block mb-1">4. Expenses (Debit)</label>
              <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 focus-within:border-rose-500 rounded-lg px-2.5 py-1">
                <span className="text-sm text-slate-400">{CURRENCIES[currency].symbol}</span>
                <input
                  type="number"
                  placeholder="1000"
                  value={
                    isEditingExpense
                      ? expenseDraft
                      : currentStats.debit > 0
                        ? Math.round(currentStats.debit * CURRENCIES[currency].rate)
                        : ''
                  }
                  onFocus={() => {
                    setIsEditingExpense(true);
                    setExpenseDraft(
                      currentStats.debit > 0 ? String(Math.round(currentStats.debit * CURRENCIES[currency].rate)) : ''
                    );
                  }}
                  onChange={(e) => {
                    setExpenseDraft(e.target.value);
                    commitDirectExpense(e.target.value);
                  }}
                  onBlur={() => setIsEditingExpense(false)}
                  className="w-full bg-transparent text-lg font-bold text-rose-400 tabular-nums outline-none"
                />
              </div>
            </div>

            <div className="bg-slate-950/70 border border-indigo-500/40 rounded-xl p-3.5 sm:col-span-2 lg:col-span-1">
              <span className="text-xs text-indigo-300 block mb-1">5. Spendable Left</span>
              <div
                className={`text-xl sm:text-2xl font-bold tabular-nums pt-0.5 ${
                  currentStats.spendableLeft >= 0 ? 'text-emerald-300' : 'text-rose-400'
                }`}
              >
                {formatMoney(currentStats.spendableLeft)}
              </div>
            </div>
          </div>

          <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                currentStats.spendableLeft >= 0
                  ? 'bg-gradient-to-r from-indigo-500 via-sky-400 to-emerald-400'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${spendableUsedPct}%` }}
            />
          </div>
        </section>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
              <span>Spendable Budget Left</span>
              <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
                <Wallet className="w-4 h-4" />
              </span>
            </div>
            <div className={`text-2xl font-bold tabular-nums ${currentStats.spendableLeft >= 0 ? 'text-indigo-400' : 'text-rose-400'}`}>
              {formatMoney(currentStats.spendableLeft)}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Pool: {formatMoney(currentStats.spendablePool)} ({Math.round(spendableUsedPct)}% used)
            </p>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
              <span>Total Debit (Expenditure)</span>
              <span className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400">
                <TrendingDown className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-bold text-rose-400 tabular-nums">{formatMoney(currentStats.debit)}</div>
            <div className="flex items-center gap-1 text-xs mt-1">
              {prevStats.debit === 0 && currentStats.debit === 0 ? (
                <span className="text-slate-500">No expense data yet</span>
              ) : expenseDiff <= 0 ? (
                <span className="flex items-center text-emerald-400 font-medium">
                  <ArrowDownRight className="w-3.5 h-3.5" /> {Math.abs(expensePct)}% less
                </span>
              ) : (
                <span className="flex items-center text-rose-400 font-medium">
                  <ArrowUpRight className="w-3.5 h-3.5" /> {expensePct}% more
                </span>
              )}
              {(prevStats.debit > 0 || currentStats.debit > 0) && (
                <span className="text-slate-500">vs {formatMonthLabel(prevMonthKey)}</span>
              )}
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
              <span>Protected Savings</span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-[11px] font-medium">
                {savingsRate}% rate
              </span>
            </div>
            <div className="text-2xl font-bold text-emerald-400 tabular-nums">{formatMoney(currentStats.effectiveSavings)}</div>
            <div className="flex items-center gap-1 text-xs mt-1">
              {prevStats.effectiveSavings === 0 && currentStats.effectiveSavings === 0 ? (
                <span className="text-slate-500">Set target to lock savings</span>
              ) : savingsDiff >= 0 ? (
                <span className="flex items-center text-emerald-400 font-medium">
                  <ArrowUpRight className="w-3.5 h-3.5" /> {savingsPct}% more
                </span>
              ) : (
                <span className="flex items-center text-rose-400 font-medium">
                  <ArrowDownRight className="w-3.5 h-3.5" /> {Math.abs(savingsPct)}% less
                </span>
              )}
              {(prevStats.effectiveSavings !== 0 || currentStats.effectiveSavings !== 0) && (
                <span className="text-slate-500">vs {formatMonthLabel(prevMonthKey)}</span>
              )}
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
              <span>Total Credit (Salary + Extra)</span>
              <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
                <TrendingUp className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-bold text-slate-100 tabular-nums">{formatMoney(currentStats.credit)}</div>
            <p className="text-xs text-slate-500 mt-1">
              Extra: +{formatMoney(currentStats.additionalCredits)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={handleAddTransaction}
            className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4 h-fit"
          >
            <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Plus className="w-4 h-4 text-indigo-400" />
              Add Extra Credit / Debit
            </h2>

            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setType('credit');
                  setCategory(creditCategories[0] || 'Bonus');
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition ${
                  type === 'credit' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                + Extra Credit
              </button>
              <button
                type="button"
                onClick={() => {
                  setType('debit');
                  setCategory(CATEGORIES.debit[0]);
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition ${
                  type === 'debit' ? 'bg-rose-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                - Debit (Expense)
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Amount ({CURRENCIES[currency].symbol})</label>
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="Enter amount..."
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    {(type === 'credit' ? creditCategories : CATEGORIES.debit).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Date</label>
                  <CustomDatePicker value={date} onChange={setDate} />
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">Description (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g., Bonus, freelance, groceries..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-semibold text-sm transition shadow-lg shadow-indigo-600/20"
            >
              Save Transaction
            </button>
          </form>

          <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-slate-200">Reverse Month Comparison</h2>
                <p className="text-xs text-slate-400">
                  {formatMonthLabel(prevMonthKey)} vs {formatMonthLabel(selectedMonth)} ({currency})
                </p>
              </div>
              <div className="flex-1 min-h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="Spendable" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Debit" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Savings" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-1.5">
                  <PieChartIcon className="w-4 h-4 text-indigo-400" />
                  Expense Breakdown
                </h2>
                <p className="text-xs text-slate-400">Spending by category in {formatMonthLabel(selectedMonth)}</p>
              </div>
              <div className="flex-1 min-h-[240px] w-full flex items-center justify-center">
                {categoryData.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center px-4">
                    Add a <strong>Debit</strong> transaction to view your category breakdown chart.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={80}
                        paddingAngle={4}
                      >
                        {categoryData.map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-sm font-semibold text-slate-200">
                {tableScope === 'all'
                  ? `All Transactions (${filteredList.length})`
                  : `Transactions for ${formatMonthLabel(selectedMonth)} (${filteredList.length})`}
              </h2>
              <div className="inline-flex bg-slate-800 rounded-lg p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTableScope('month')}
                  className={`px-2.5 py-1 rounded-md transition ${
                    tableScope === 'month' ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  This Month
                </button>
                <button
                  type="button"
                  onClick={() => setTableScope('all')}
                  className={`px-2.5 py-1 rounded-md transition ${
                    tableScope === 'all' ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  All Transactions
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-transparent outline-none text-slate-200 w-32 sm:w-44"
                />
              </div>

              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs outline-none text-slate-200 cursor-pointer"
              >
                <option value="all">All Types</option>
                <option value="credit">Credit Only</option>
                <option value="debit">Debit Only</option>
              </select>

              {tableScope === 'month' && currentStats.list.length > 0 && (
                <button
                  onClick={handleClearMonth}
                  className="text-xs text-rose-400 hover:text-rose-300 bg-rose-500/10 border border-rose-500/20 px-2.5 py-1.5 rounded-xl transition"
                >
                  Clear Month
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-800/50 text-slate-400 text-xs uppercase tracking-wider">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 text-xs">
                      No transactions in {formatMonthLabel(selectedMonth)}. Click <strong>All Transactions</strong> above to view entries from other months.
                    </td>
                  </tr>
                ) : (
                  filteredList.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4 text-slate-400 whitespace-nowrap">{formatDisplayDate(t.date)}</td>
                      <td className="py-3 px-4 font-medium text-slate-200">{t.description}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-xs text-slate-300">
                          {t.category}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                            t.type === 'credit'
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'bg-rose-500/10 text-rose-400'
                          }`}
                        >
                          {t.type === 'credit' ? 'Credit' : 'Debit'}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-semibold whitespace-nowrap ${
                          t.type === 'credit' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {t.type === 'credit' ? '+' : '-'} {formatMoney(t.amount)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => handleDelete(t.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                          title="Delete"
                        >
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
    </div>
  );
}