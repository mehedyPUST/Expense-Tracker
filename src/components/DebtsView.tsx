import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { AppSettings, DebtDirection, DebtEntry } from '../types';
import { COPY } from '../lib/i18n';
import { DateInput } from './DateInput';
import { formatMoney, formatShortDate, getCurrencySymbol, getTodayDate } from '../lib/format';

interface DebtsViewProps {
  settings: AppSettings;
  debts: DebtEntry[];
  totals: { totalLent: number; totalBorrowed: number; net: number };
  totalLiquidBalance: number;
  privacyMode?: boolean;
  onCreateDebt: (data: Omit<DebtEntry, 'id' | 'settled' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onPayDebt: (id: string, amount: number) => Promise<void>;
  onDeleteDebt: (id: string) => Promise<void>;
  onToast?: (message: string) => void;
}

export function DebtsView({
  settings,
  debts,
  totals,
  totalLiquidBalance,
  privacyMode = false,
  onCreateDebt,
  onPayDebt,
  onDeleteDebt,
  onToast,
}: DebtsViewProps) {
  const t = COPY[settings.language];
  const symbol = getCurrencySymbol(settings.currency);
  const money = (amount: number, signed = false) =>
    privacyMode ? '•••••' : formatMoney(amount, settings.currency, { signed, decimals: 0 });

  const [subTab, setSubTab] = useState<'ledger' | 'zakat' | 'split'>('ledger');
  const [showForm, setShowForm] = useState(false);
  const [person, setPerson] = useState('');
  const [direction, setDirection] = useState<DebtDirection>('lent');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [payInputs, setPayInputs] = useState<Record<string, string>>({});

  // Split Bill state
  const [splitTotal, setSplitTotal] = useState('');
  const [splitPeople, setSplitPeople] = useState('2');
  const [splitFriend, setSplitFriend] = useState('');
  const [splitSavedMsg, setSplitSavedMsg] = useState('');

  // Zakat Calculator inputs (pre-filled from live liquid cash + active debts)
  const [goldSilver, setGoldSilver] = useState('0');
  const [nisab, setNisab] = useState(settings.currency === 'BDT' ? '125000' : '1100');

  const zakatCalc = useMemo(() => {
    const cash = Math.max(0, totalLiquidBalance);
    const recv = Math.max(0, totals.totalLent);
    const extra = Math.max(0, Number(goldSilver) || 0);
    const pay = Math.max(0, totals.totalBorrowed);
    const nisabVal = Math.max(0, Number(nisab) || 0);
    const netWealth = Math.max(0, cash + recv + extra - pay);
    const eligible = netWealth >= nisabVal && nisabVal > 0;
    return {
      cash,
      recv,
      extra,
      pay,
      nisabVal,
      netWealth,
      eligible,
      due: eligible ? netWealth * 0.025 : 0,
    };
  }, [totalLiquidBalance, totals.totalLent, totals.totalBorrowed, goldSilver, nisab]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!person.trim() || !Number.isFinite(num) || num <= 0) return;
    await onCreateDebt({
      person: person.trim(),
      direction,
      amount: num,
      paidAmount: 0,
      date: getTodayDate(),
      dueDate: dueDate || undefined,
      note: note.trim(),
    });
    setPerson('');
    setAmount('');
    setDueDate('');
    setNote('');
    setShowForm(false);
  };

  const handlePay = async (id: string) => {
    const num = Number(payInputs[id]);
    if (!Number.isFinite(num) || num <= 0) return;
    await onPayDebt(id, num);
    setPayInputs((prev) => ({ ...prev, [id]: '' }));
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation: Debt Ledger vs Zakat Calculator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-3 sm:inline-flex gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('ledger')}
            className={`min-h-[38px] px-3 sm:px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'ledger'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.debtsTabLedger}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('split')}
            className={`min-h-[38px] px-3 sm:px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'split'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.debtsTabSplit}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('zakat')}
            className={`min-h-[38px] px-3 sm:px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'zakat'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.debtsTabZakat}
          </button>
        </div>

        {subTab === 'ledger' && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-0 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.addDebt}
          </button>
        )}
      </div>

      {subTab === 'ledger' ? (
        <>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.debtsSubtitle}</p>

          {/* Totals strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.lentLabel}</p>
              <p className="mt-1 text-xl font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                {money(totals.totalLent)}
              </p>
            </div>
            <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.borrowedLabel}</p>
              <p className="mt-1 text-xl font-mono tabular-nums font-semibold text-rose-700 dark:text-rose-400">
                {money(totals.totalBorrowed)}
              </p>
            </div>
            <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.netDebtLabel}</p>
              <p className="mt-1 text-xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {money(totals.net, true)}
              </p>
            </div>
          </div>

          {showForm && (
            <form
              onSubmit={handleCreate}
              className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-5 space-y-4"
            >
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setDirection('lent')}
                  className={`min-h-[40px] py-2 rounded-md text-xs sm:text-sm font-medium cursor-pointer ${
                    direction === 'lent'
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.lentLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('borrowed')}
                  className={`min-h-[40px] py-2 rounded-md text-xs sm:text-sm font-medium cursor-pointer ${
                    direction === 'borrowed'
                      ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.borrowedLabel}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    {t.personName}
                  </label>
                  <input
                    type="text"
                    required
                    value={person}
                    onChange={(e) => setPerson(e.target.value)}
                    placeholder={t.personPlaceholder}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    {t.fieldAmount} ({symbol})
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    {t.dueDateLabel}
                  </label>
                  <DateInput
                    value={dueDate}
                    allowClear
                    ariaLabel={t.dueDateLabel}
                    onChange={setDueDate}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    {t.fieldNote}
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="min-h-[40px] px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                >
                  {t.save}
                </button>
              </div>
            </form>
          )}

          {debts.length === 0 ? (
            <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 px-6 py-16 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{t.noDebts}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.noDebtsSub}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {debts.map((debt) => {
                const remaining = Math.max(0, debt.amount - debt.paidAmount);
                const pct = debt.amount > 0 ? Math.min(100, (debt.paidAmount / debt.amount) * 100) : 0;
                const isLent = debt.direction === 'lent';

                return (
                  <div
                    key={debt.id}
                    className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-5 space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {debt.person}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span
                            className={
                              debt.settled
                                ? 'text-slate-500'
                                : isLent
                                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                  : 'text-rose-700 dark:text-rose-400 font-medium'
                            }
                          >
                            {debt.settled ? t.settledLabel : isLent ? t.lentLabel : t.borrowedLabel}
                          </span>
                          {debt.dueDate && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono tabular-nums">
                                {formatShortDate(debt.dueDate, settings.language)}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteDebt(debt.id)}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        aria-label={t.delete}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {debt.note && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">{debt.note}</p>
                    )}

                    <div>
                      <div className="flex items-baseline justify-between text-xs font-mono tabular-nums mb-1.5">
                        <span className="text-slate-900 dark:text-slate-100 font-semibold">
                          {t.remainingDue}: {money(remaining)}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {money(debt.paidAmount)} / {money(debt.amount)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            debt.settled
                              ? 'bg-emerald-600'
                              : isLent
                                ? 'bg-teal-600'
                                : 'bg-rose-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {!debt.settled && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <input
                          type="number"
                          min="1"
                          max={remaining}
                          value={payInputs[debt.id] ?? ''}
                          onChange={(e) =>
                            setPayInputs((prev) => ({ ...prev, [debt.id]: e.target.value }))
                          }
                          placeholder={`${t.paymentAmount} (${symbol})`}
                          className="flex-1 min-w-0 min-h-[42px] sm:min-h-0 px-3 py-2 text-xs font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handlePay(debt.id)}
                          className="min-h-[42px] sm:min-h-0 px-3.5 py-2 text-xs font-medium text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {t.recordPayment}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : subTab === 'split' ? (
        /* Equal Bill Splitter */
        <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.splitTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.splitSub}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {t.splitTotalLabel} ({symbol})
              </label>
              <input
                type="number"
                min="1"
                value={splitTotal}
                onChange={(e) => setSplitTotal(e.target.value)}
                placeholder="1200"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {t.splitPeopleLabel}
              </label>
              <input
                type="number"
                min="2"
                max="50"
                value={splitPeople}
                onChange={(e) => setSplitPeople(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 p-4 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-teal-900 dark:text-teal-200">
              {t.splitPerPerson}
            </span>
            <span className="text-2xl font-mono tabular-nums font-bold text-teal-800 dark:text-teal-300">
              {money(Math.max(0, (Number(splitTotal) || 0) / Math.max(2, Number(splitPeople) || 2)))}
            </span>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const total = Number(splitTotal);
              const ppl = Math.max(2, Number(splitPeople) || 2);
              const perPerson = Math.round((total / ppl) * 100) / 100;
              if (!splitFriend.trim() || !Number.isFinite(perPerson) || perPerson <= 0) return;
              await onCreateDebt({
                person: splitFriend.trim(),
                direction: 'lent',
                amount: perPerson,
                paidAmount: 0,
                date: getTodayDate(),
                note: `${t.splitTitle} (${formatMoney(total, settings.currency, { decimals: 0 })} / ${ppl})`,
              });
              setSplitFriend('');
              setSplitSavedMsg(t.splitLoggedToast);
              onToast?.(t.splitLoggedToast);
              window.setTimeout(() => setSplitSavedMsg(''), 2500);
            }}
            className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800"
          >
            <input
              type="text"
              value={splitFriend}
              onChange={(e) => setSplitFriend(e.target.value)}
              placeholder={t.splitFriendName}
              className="flex-1 min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!splitFriend.trim() || !(Number(splitTotal) > 0)}
              className="min-h-[42px] px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {t.splitLogAsDebt}
            </button>
          </form>
          {splitSavedMsg && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {splitSavedMsg}
            </p>
          )}
        </div>
      ) : (
        /* Zakat Calculator Tab */
        <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.zakatTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.zakatSub}</p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            <div className="flex items-center justify-between py-3">
              <span className="text-slate-600 dark:text-slate-300">{t.zakatCashBank}</span>
              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {money(zakatCalc.cash)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-slate-600 dark:text-slate-300">{t.zakatReceivables}</span>
              <span className="font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                +{money(zakatCalc.recv)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <label htmlFor="zakat-gold" className="text-slate-600 dark:text-slate-300">
                {t.zakatGoldSilver}
              </label>
              <input
                id="zakat-gold"
                type="number"
                min="0"
                value={goldSilver}
                onChange={(e) => setGoldSilver(e.target.value)}
                className="w-36 px-3 py-1.5 text-right text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-slate-600 dark:text-slate-300">{t.zakatPayables}</span>
              <span className="font-mono tabular-nums font-medium text-rose-700 dark:text-rose-400">
                -{money(zakatCalc.pay)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <label htmlFor="zakat-nisab" className="text-slate-600 dark:text-slate-300">
                {t.zakatNisab}
              </label>
              <input
                id="zakat-nisab"
                type="number"
                min="0"
                value={nisab}
                onChange={(e) => setNisab(e.target.value)}
                className="w-36 px-3 py-1.5 text-right text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 p-4 space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {t.zakatNetWealth}
              </span>
              <span className="text-base font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {money(zakatCalc.netWealth)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-3 pt-2 border-t border-teal-200/70 dark:border-teal-900">
              <span className="text-sm font-semibold text-teal-900 dark:text-teal-200">
                {t.zakatPayableAmount}
              </span>
              <span className="text-2xl font-mono tabular-nums font-bold text-teal-800 dark:text-teal-300">
                {money(zakatCalc.due)}
              </span>
            </div>
            <p className="text-xs font-medium text-teal-800 dark:text-teal-300">
              {zakatCalc.eligible ? t.zakatEligible : t.zakatNotEligible}
            </p>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {t.zakatDisclaimer}
          </p>
        </div>
      )}
    </div>
  );
}
