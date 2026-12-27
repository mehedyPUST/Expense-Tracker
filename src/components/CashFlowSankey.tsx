import { useMemo, useState } from 'react';
import type { AppSettings, Transaction } from '../types';
import { COPY, translateCategory } from '../lib/i18n';
import { formatMoney, getCategoryColor } from '../lib/format';
import { isBalanceAdjustmentTx } from '../lib/wallets';

interface CashFlowSankeyProps {
  settings: AppSettings;
  transactions: Transaction[];
  privacyMode?: boolean;
  onSelectCategory?: (category: string) => void;
}

interface FlowNode {
  key: string;
  label: string;
  amount: number;
  color: string;
  y: number;
  h: number;
  isSavings?: boolean;
}

export function CashFlowSankey({
  settings,
  transactions,
  privacyMode = false,
  onSelectCategory,
}: CashFlowSankeyProps) {
  const t = COPY[settings.language];
  const [hovered, setHovered] = useState<string | null>(null);

  const flow = useMemo(() => {
    const incomeMap = new Map<string, number>();
    const expenseMap = new Map<string, number>();
    let totalIncome = 0;
    let totalExpense = 0;

    for (const tx of transactions) {
      if (isBalanceAdjustmentTx(tx)) continue;
      if (tx.type === 'income') {
        totalIncome += tx.amount;
        incomeMap.set(tx.category, (incomeMap.get(tx.category) ?? 0) + tx.amount);
      } else if (tx.type === 'expense') {
        totalExpense += tx.amount;
        expenseMap.set(tx.category, (expenseMap.get(tx.category) ?? 0) + tx.amount);
      }
    }

    const netSavings = Math.max(0, totalIncome - totalExpense);
    const leftTotal = Math.max(totalIncome, totalExpense, 1);
    const rightTotal = Math.max(totalExpense + netSavings, totalIncome, 1);

    const incomeSorted = [...incomeMap.entries()].sort((a, b) => b[1] - a[1]);
    const topIncome = incomeSorted.slice(0, 5);
    const otherIncomeAmt = incomeSorted.slice(5).reduce((s, [, v]) => s + v, 0);
    if (otherIncomeAmt > 0) topIncome.push(['Other', otherIncomeAmt]);

    const expenseSorted = [...expenseMap.entries()].sort((a, b) => b[1] - a[1]);
    const topExpense = expenseSorted.slice(0, 6);
    const otherExpenseAmt = expenseSorted.slice(6).reduce((s, [, v]) => s + v, 0);
    if (otherExpenseAmt > 0) topExpense.push(['Other', otherExpenseAmt]);

    const svgH = 310;
    const padY = 22;
    const usableH = svgH - padY * 2;
    const gap = 10;

    const buildNodes = (
      entries: Array<[string, number]>,
      total: number,
      colors: string[],
      extraSavings?: number
    ): FlowNode[] => {
      const items = [...entries.map(([k, v], i) => ({
        key: k,
        label: translateCategory(k, settings.language),
        amount: v,
        color: colors[i % colors.length],
        isSavings: false,
      }))];
      if (extraSavings && extraSavings > 0) {
        items.push({
          key: '__savings__',
          label: settings.language === 'bn' ? 'নিট সঞ্চয়' : 'Net Savings',
          amount: extraSavings,
          color: '#059669',
          isSavings: true,
        });
      }
      if (items.length === 0) return [];
      const totalGap = Math.max(0, items.length - 1) * gap;
      const avail = Math.max(60, usableH - totalGap);
      let cursor = padY;
      return items.map((item) => {
        const rawH = Math.max(10, (item.amount / total) * avail);
        const node: FlowNode = { ...item, y: cursor, h: rawH };
        cursor += rawH + gap;
        return node;
      });
    };

    const leftColors = ['#0F766E', '#0D9488', '#14B8A6', '#2563EB', '#4F46E5', '#64748B'];
    const rightColors = topExpense.map((_, idx) => getCategoryColor(idx + 2));

    const leftNodes = buildNodes(topIncome, leftTotal, leftColors);
    const rightNodes = buildNodes(topExpense, rightTotal, rightColors, netSavings);

    const hubTotalH = Math.max(
      leftNodes.reduce((s, n) => s + n.h, 0) + Math.max(0, leftNodes.length - 1) * gap,
      rightNodes.reduce((s, n) => s + n.h, 0) + Math.max(0, rightNodes.length - 1) * gap,
      80
    );
    const actualSvgH = Math.max(svgH, padY * 2 + hubTotalH);
    const hubH = Math.min(actualSvgH - padY * 2, Math.max(120, Math.min(leftNodes.reduce((s, n) => s + n.h, 0), rightNodes.reduce((s, n) => s + n.h, 0)) + 20));
    const hubY = (actualSvgH - hubH) / 2;

    return {
      totalIncome,
      totalExpense,
      netSavings,
      leftNodes,
      rightNodes,
      hubY,
      hubH,
      actualSvgH,
    };
  }, [transactions, settings.language]);

  if (flow.leftNodes.length === 0 && flow.rightNodes.length === 0) {
    return null;
  }

  const money = (v: number) =>
    privacyMode ? '•••••' : formatMoney(v, settings.currency, { decimals: 0 });

  const leftX = 160;
  const barW = 12;
  const hubX = 394;
  const hubW = 12;
  const rightX = 628;

  // Build left-to-hub ribbons
  let leftHubCursor = flow.hubY;
  const leftSumH = flow.leftNodes.reduce((s, n) => s + n.h, 0) || 1;
  const leftRibbons = flow.leftNodes.map((node) => {
    const segH = (node.h / leftSumH) * flow.hubH;
    const y0 = node.y;
    const y1 = node.y + node.h;
    const hy0 = leftHubCursor;
    const hy1 = leftHubCursor + segH;
    leftHubCursor += segH;
    const x0 = leftX + barW;
    const x1 = hubX;
    const cx = (x0 + x1) / 2;
    const d = `M ${x0} ${y0} C ${cx} ${y0}, ${cx} ${hy0}, ${x1} ${hy0} L ${x1} ${hy1} C ${cx} ${hy1}, ${cx} ${y1}, ${x0} ${y1} Z`;
    return { node, d };
  });

  // Build hub-to-right ribbons
  let rightHubCursor = flow.hubY;
  const rightSumH = flow.rightNodes.reduce((s, n) => s + n.h, 0) || 1;
  const rightRibbons = flow.rightNodes.map((node) => {
    const segH = (node.h / rightSumH) * flow.hubH;
    const hy0 = rightHubCursor;
    const hy1 = rightHubCursor + segH;
    rightHubCursor += segH;
    const y0 = node.y;
    const y1 = node.y + node.h;
    const x0 = hubX + hubW;
    const x1 = rightX;
    const cx = (x0 + x1) / 2;
    const d = `M ${x0} ${hy0} C ${cx} ${hy0}, ${cx} ${y0}, ${x1} ${y0} L ${x1} ${y1} C ${cx} ${y1}, ${cx} ${hy1}, ${x0} ${hy1} Z`;
    return { node, d };
  });

  const baseTotal = Math.max(flow.totalIncome, flow.totalExpense, 1);

  return (
    <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-4 sm:p-6 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 mb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.sankeyTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.sankeySub}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
          <span>
            {t.income}: <strong className="text-teal-700 dark:text-teal-400">{money(flow.totalIncome)}</strong>
          </span>
          <span>
            {t.expense}: <strong className="text-rose-700 dark:text-rose-400">{money(flow.totalExpense)}</strong>
          </span>
        </div>
      </div>

      {/* Desktop / Tablet Sankey SVG */}
      <div className="hidden sm:block w-full overflow-x-auto">
        <svg
          viewBox={`0 0 800 ${flow.actualSvgH}`}
          className="w-full h-auto max-h-[340px]"
          role="img"
          aria-label={t.sankeyTitle}
        >
          {/* Ribbons */}
          {leftRibbons.map(({ node, d }) => {
            const active = hovered === `L-${node.key}`;
            const dimmed = hovered !== null && !active;
            return (
              <path
                key={`lr-${node.key}`}
                d={d}
                fill={node.color}
                fillOpacity={active ? 0.55 : dimmed ? 0.08 : 0.24}
                className="transition-opacity duration-200 cursor-pointer"
                onMouseEnter={() => setHovered(`L-${node.key}`)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectCategory?.(node.key)}
              />
            );
          })}
          {rightRibbons.map(({ node, d }) => {
            const active = hovered === `R-${node.key}`;
            const dimmed = hovered !== null && !active;
            return (
              <path
                key={`rr-${node.key}`}
                d={d}
                fill={node.color}
                fillOpacity={active ? 0.55 : dimmed ? 0.08 : 0.24}
                className="transition-opacity duration-200 cursor-pointer"
                onMouseEnter={() => setHovered(`R-${node.key}`)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => !node.isSavings && onSelectCategory?.(node.key)}
              />
            );
          })}

          {/* Center hub */}
          <rect
            x={hubX}
            y={flow.hubY}
            width={hubW}
            height={flow.hubH}
            rx={4}
            className="fill-slate-800 dark:fill-slate-200"
          />
          <text
            x={hubX + hubW / 2}
            y={Math.max(14, flow.hubY - 8)}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium"
          >
            {settings.language === 'bn' ? 'মোট প্রবাহ' : 'Cash Flow'}
          </text>

          {/* Left nodes */}
          {flow.leftNodes.map((node) => {
            const pct = ((node.amount / baseTotal) * 100).toFixed(0);
            return (
              <g
                key={`ln-${node.key}`}
                className="cursor-pointer"
                onMouseEnter={() => setHovered(`L-${node.key}`)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectCategory?.(node.key)}
              >
                <rect x={leftX} y={node.y} width={barW} height={node.h} rx={3} fill={node.color} />
                <text
                  x={leftX - 8}
                  y={node.y + node.h / 2 - 4}
                  textAnchor="end"
                  className="fill-slate-800 dark:fill-slate-100 text-[12px] font-medium"
                >
                  {node.label}
                </text>
                <text
                  x={leftX - 8}
                  y={node.y + node.h / 2 + 10}
                  textAnchor="end"
                  className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {money(node.amount)} · {pct}%
                </text>
              </g>
            );
          })}

          {/* Right nodes */}
          {flow.rightNodes.map((node) => {
            const pct = ((node.amount / baseTotal) * 100).toFixed(0);
            return (
              <g
                key={`rn-${node.key}`}
                className={node.isSavings ? '' : 'cursor-pointer'}
                onMouseEnter={() => setHovered(`R-${node.key}`)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => !node.isSavings && onSelectCategory?.(node.key)}
              >
                <rect x={rightX} y={node.y} width={barW} height={node.h} rx={3} fill={node.color} />
                <text
                  x={rightX + barW + 8}
                  y={node.y + node.h / 2 - 4}
                  textAnchor="start"
                  className="fill-slate-800 dark:fill-slate-100 text-[12px] font-medium"
                >
                  {node.label}
                </text>
                <text
                  x={rightX + barW + 8}
                  y={node.y + node.h / 2 + 10}
                  textAnchor="start"
                  className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {money(node.amount)} · {pct}%
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Mobile clean stacked flow summary */}
      <div className="sm:hidden space-y-4">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
            {t.income}
          </p>
          {flow.leftNodes.map((n) => (
            <div key={n.key} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-800 dark:text-slate-200 font-medium">{n.label}</span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {money(n.amount)}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.min(100, (n.amount / baseTotal) * 100)}%`, backgroundColor: n.color }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">
            {t.expense} & {settings.language === 'bn' ? 'সঞ্চয়' : 'Savings'}
          </p>
          {flow.rightNodes.map((n) => (
            <button
              key={n.key}
              type="button"
              onClick={() => !n.isSavings && onSelectCategory?.(n.key)}
              className="w-full space-y-1 text-left cursor-pointer"
            >
              <div className="flex justify-between text-xs">
                <span className="text-slate-800 dark:text-slate-200 font-medium">{n.label}</span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {money(n.amount)}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.min(100, (n.amount / baseTotal) * 100)}%`, backgroundColor: n.color }}
                />
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
