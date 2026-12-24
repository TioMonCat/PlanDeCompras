import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Check,
  ShoppingCart,
  Award,
  TrendingDown,
  X,
  UserPlus,
  Globe,
  SlidersHorizontal,
  Pencil,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { CurrencyCode, Driver, OwnershipStatus, SeasonPlan } from '../types/iracing';
import {
  CURRENCY_RATES,
  computeDriverSummary,
  formatDriverLocalMoney,
  formatOfficialUsd,
  getDriverCurrency,
  getEffectiveRate,
} from '../utils/calculations';
import { ConfirmDialog } from './ConfirmDialog';

interface DriversViewProps {
  plan: SeasonPlan;
  activeSeriesId: string;
  onAddDriver: (driver: Driver) => void;
  onUpdateDriver: (driverId: string, patch: Partial<Driver>) => void;
  onRemoveDriver: (driverId: string) => void;
  onSetOwnership: (driverId: string, itemId: string, status: OwnershipStatus) => void;
}

const DRIVER_COLORS = [
  '#E12D39',
  '#2563EB',
  '#0D9488',
  '#D97706',
  '#7C3AED',
  '#059669',
  '#DB2777',
  '#475569',
];

export const DriversView: React.FC<DriversViewProps> = ({
  plan,
  activeSeriesId,
  onAddDriver,
  onUpdateDriver,
  onRemoveDriver,
  onSetOwnership,
}) => {
  const [scope, setScope] = useState<'active' | 'all'>('active');
  const [expandedFxDriverId, setExpandedFxDriverId] = useState<string | null>(null);
  const [expandedOwnedDriverId, setExpandedOwnedDriverId] = useState<string | null>(null);
  const [showDriverModal, setShowDriverModal] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [deletingDriver, setDeletingDriver] = useState<Driver | null>(null);
  const [newName, setNewName] = useState('');
  const [newHandle, setNewHandle] = useState('');
  const [newColor, setNewColor] = useState(DRIVER_COLORS[4]);
  const [newClub40, setNewClub40] = useState(false);
  const [newCurrency, setNewCurrency] = useState<CurrencyCode>('USD');
  const [newTaxPercent, setNewTaxPercent] = useState('0');
  const [newNotes, setNewNotes] = useState('');

  const activeSeries =
    plan.series.find((s) => s.id === activeSeriesId) ?? plan.series[0] ?? null;

  const summaries = useMemo(() => {
    const target = scope === 'active' ? activeSeries : null;
    return plan.drivers.map((drv) => computeDriverSummary(plan, drv, target));
  }, [plan, activeSeries, scope]);

  const openAddDriverModal = () => {
    setEditingDriver(null);
    setNewName('');
    setNewHandle('');
    setNewColor(DRIVER_COLORS[plan.drivers.length % DRIVER_COLORS.length]);
    setNewClub40(false);
    setNewCurrency('USD');
    setNewTaxPercent('0');
    setNewNotes('');
    setShowDriverModal(true);
  };

  const openEditDriverModal = (drv: Driver) => {
    setEditingDriver(drv);
    setNewName(drv.name);
    setNewHandle(drv.handle);
    setNewColor(drv.color);
    setNewClub40(drv.club40);
    setNewCurrency(getDriverCurrency(drv, plan.currency));
    setNewTaxPercent(drv.taxRatePercent ? String(drv.taxRatePercent) : '0');
    setNewNotes(drv.notes ?? '');
    setShowDriverModal(true);
  };

  const handleSaveDriver = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const cleanHandle =
      newHandle.trim() ||
      `@${newName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '_')}`;
    const formattedHandle = cleanHandle.startsWith('@') ? cleanHandle : `@${cleanHandle}`;
    const parsedTax = Math.max(0, Math.min(200, parseFloat(newTaxPercent) || 0));

    if (editingDriver) {
      onUpdateDriver(editingDriver.id, {
        name: newName.trim(),
        handle: formattedHandle,
        color: newColor,
        club40: newClub40,
        currency: newCurrency,
        taxRatePercent: parsedTax > 0 ? parsedTax : 0,
        notes: newNotes.trim() || undefined,
      });
    } else {
      onAddDriver({
        id: `drv-${Date.now()}`,
        name: newName.trim(),
        handle: formattedHandle,
        color: newColor,
        club40: newClub40,
        currency: newCurrency,
        taxRatePercent: parsedTax > 0 ? parsedTax : 0,
        notes: newNotes.trim() || undefined,
      });
    }
    setShowDriverModal(false);
    setEditingDriver(null);
  };

  return (
    <div className="space-y-6">
      {/* Header & Scope Controls */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Calculadora oficial de descuentos · 3–5 piezas 10% · 6+ piezas 15% · Club 40 20%
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
            Pilotos y presupuestos por persona
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setScope('active')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                scope === 'active'
                  ? 'bg-white dark:bg-[#131822] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Solo {activeSeries?.shortName ?? 'serie activa'}
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                scope === 'all'
                  ? 'bg-white dark:bg-[#131822] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Todas las series ({plan.series.length})
            </button>
          </div>

          <button
            type="button"
            onClick={openAddDriverModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Añadir piloto</span>
          </button>
        </div>
      </section>

      {/* Drivers Empty State */}
      {plan.drivers.length === 0 ? (
        <div className="p-12 text-center rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Aún no hay pilotos en el equipo
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Añade a tus amigos para comparar qué circuitos y autos le faltan a cada uno.
          </p>
          <button
            type="button"
            onClick={openAddDriverModal}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Añadir primer piloto</span>
          </button>
        </div>
      ) : (
        /* Per-Driver Detailed Purchase Cards */
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {summaries.map((sum) => {
            const { driver } = sum;
            const discountPct = Math.round(sum.plannedDiscountRate * 100);
            const allDiscountPct = Math.round(sum.missingCombinedDiscountRate * 100);
            const drvCurrency = getDriverCurrency(driver, plan.currency);
            const isNonUsd = drvCurrency !== 'USD';
            const hasTax = Boolean(driver.taxRatePercent && driver.taxRatePercent > 0);
            const isFxOpen = expandedFxDriverId === driver.id;
            const effectiveRate = getEffectiveRate(
              drvCurrency,
              plan.customRates,
              driver.customExchangeRate
            );

            return (
              <article
                key={driver.id}
                className="rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-5"
              >
                {/* Driver Header */}
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-full text-sm font-bold text-white inline-flex items-center justify-center shrink-0"
                        style={{ backgroundColor: driver.color }}
                      >
                        {driver.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white truncate">
                          {driver.name}
                        </h2>
                        <div className="flex items-center flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{driver.handle}</span>
                          {driver.notes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{driver.notes}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
                        <input
                          type="checkbox"
                          checked={driver.club40}
                          onChange={(e) =>
                            onUpdateDriver(driver.id, { club40: e.target.checked })
                          }
                          className="rounded border-slate-300 text-[#E12D39] focus:ring-[#E12D39]"
                        />
                        <span className="whitespace-nowrap">Club 40</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => openEditDriverModal(driver)}
                        title={`Editar a ${driver.name}`}
                        className="p-2 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeletingDriver(driver)}
                        title={`Eliminar a ${driver.name}`}
                        className="p-2 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Per-Driver Currency & Regional Adjustment Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="inline-flex items-center gap-2 min-w-0">
                      <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      <select
                        aria-label={`Moneda de ${driver.name}`}
                        value={drvCurrency}
                        onChange={(e) =>
                          onUpdateDriver(driver.id, {
                            currency: e.target.value as CurrencyCode,
                            customExchangeRate: undefined,
                          })
                        }
                        className="px-2.5 py-1 text-xs font-medium rounded-md bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#E12D39] cursor-pointer"
                      >
                        {(Object.keys(CURRENCY_RATES) as CurrencyCode[]).map((code) => (
                          <option key={code} value={code}>
                            {code} · {CURRENCY_RATES[code].symbol}
                          </option>
                        ))}
                      </select>

                      {isNonUsd && (
                        <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                          1 USD = {effectiveRate} {drvCurrency}
                        </span>
                      )}
                      {hasTax && (
                        <span className="text-amber-700 dark:text-amber-400 font-mono tabular-nums whitespace-nowrap">
                          · +{driver.taxRatePercent}% imp.
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedFxDriverId((prev) =>
                          prev === driver.id ? null : driver.id
                        )
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#E12D39] dark:hover:text-[#E12D39] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isFxOpen ? 'Ocultar ajuste' : 'Ajustar cambio / imp.'}</span>
                    </button>
                  </div>

                  {/* Collapsible Regional FX & Tax Editor */}
                  {isFxOpen && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F141D] border border-slate-200/80 dark:border-slate-800">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Tipo de cambio propio (por 1 USD)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            step="any"
                            min="0.0001"
                            disabled={!isNonUsd}
                            placeholder={String(
                              getEffectiveRate(drvCurrency, plan.customRates)
                            )}
                            value={driver.customExchangeRate ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') {
                                onUpdateDriver(driver.id, { customExchangeRate: undefined });
                              } else {
                                const val = parseFloat(raw);
                                if (!Number.isNaN(val) && val > 0) {
                                  onUpdateDriver(driver.id, { customExchangeRate: val });
                                }
                              }
                            }}
                            className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md bg-white dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39] disabled:opacity-50"
                          />
                          {driver.customExchangeRate !== undefined && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateDriver(driver.id, { customExchangeRate: undefined })
                              }
                              className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white underline whitespace-nowrap cursor-pointer"
                            >
                              Auto
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Impuestos / comisión bancaria (%)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="200"
                          placeholder="0"
                          value={driver.taxRatePercent ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value;
                            onUpdateDriver(driver.id, {
                              taxRatePercent: raw === '' ? 0 : Math.max(0, parseFloat(raw) || 0),
                            });
                          }}
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md bg-white dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                        />
                      </div>
                      <p className="sm:col-span-2 text-[11px] text-slate-500 dark:text-slate-400">
                        El precio oficial de iRacing siempre se conserva en USD. Este ajuste solo estima el monto final que pagará {driver.name} en {drvCurrency}.
                      </p>
                    </div>
                  )}

                  {/* Compact Financial & Readiness Metrics Row */}
                  <div className="grid grid-cols-3 gap-4 py-4 border-y border-slate-100 dark:border-slate-800/80">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Carrito ({sum.plannedItems.length} pzas)
                      </p>
                      <p className="mt-1 font-mono tabular-nums text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
                        {formatDriverLocalMoney(sum.plannedTotal, driver, plan)}
                      </p>
                      {(isNonUsd || hasTax) && (
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          Oficial: {formatOfficialUsd(sum.plannedTotal)}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {discountPct > 0
                          ? `${discountPct}% desc. (-${formatOfficialUsd(sum.plannedDiscountAmount)})`
                          : 'Sin descuento aún'}
                      </p>
                    </div>

                    <div>
                      {(() => {
                        const targetSeries =
                          scope === 'active' ? activeSeries : plan.series[0] ?? null;
                        const totalDates = targetSeries?.weeks.length ?? 0;
                        return (
                          <>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Fechas listas
                            </p>
                            <p className="mt-1 font-mono tabular-nums text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
                              {sum.readyWeeksWithPlanned}{' '}
                              <span className="text-sm font-normal text-slate-400">
                                / {totalDates}
                              </span>
                            </p>
                            {totalDates >= 8 ? (
                              <p
                                className={`mt-0.5 text-xs flex items-center gap-1 ${
                                  sum.earnsCreditWithPlanned
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {sum.earnsCreditWithPlanned
                                    ? 'Gana crédito 8+'
                                    : `Faltan ${Math.max(0, 8 - sum.readyWeeksWithPlanned)} fechas`}
                                </span>
                              </p>
                            ) : (
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {totalDates === 0
                                  ? 'Sin fechas añadidas'
                                  : `${sum.readyWeeksWithPlanned}/${totalDates} listas`}
                              </p>
                            )}
                          </>
                        );
                      })()}
                    </div>

                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Si compra todo
                      </p>
                      <p className="mt-1 font-mono tabular-nums text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
                        {formatDriverLocalMoney(sum.missingCombinedTotal, driver, plan)}
                      </p>
                      {(isNonUsd || hasTax) && (
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          Oficial: {formatOfficialUsd(sum.missingCombinedTotal)}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {sum.plannedItems.length + sum.missingItems.length} pzas · {allDiscountPct}% desc.
                      </p>
                    </div>
                  </div>

                  {/* Volume Discount Optimization Tip */}
                  {sum.nextDiscountTip && (
                    <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#0F141D] px-3.5 py-2.5 rounded-lg border border-slate-200/70 dark:border-slate-800">
                      <TrendingDown
                        className="w-4 h-4 text-[#E12D39] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{sum.nextDiscountTip}</span>
                    </div>
                  )}

                  {/* Planned Cart Items */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        En carrito ({sum.plannedItems.length})
                      </h3>
                      {sum.plannedItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            sum.plannedItems.forEach((item) =>
                              onSetOwnership(driver.id, item.id, 'owned')
                            );
                          }}
                          className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Marcar todo como comprado
                        </button>
                      )}
                    </div>

                    {sum.plannedItems.length === 0 ? (
                      <p className="text-xs text-slate-400 dark:text-slate-500 py-2">
                        Ninguna pieza planeada en el carrito todavía.
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800/60">
                        {sum.plannedItems.map((item) => (
                          <li
                            key={item.id}
                            className="py-2 flex items-center justify-between gap-2 text-sm"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-slate-800 dark:text-slate-200 truncate block">
                                {item.shortName}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {item.type === 'car' ? 'Auto' : 'Circuito'} ·{' '}
                                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  {formatOfficialUsd(item.price)}
                                </span>
                                {(isNonUsd || hasTax) && (
                                  <span className="font-mono tabular-nums">
                                    {' '}
                                    (≈ {formatDriverLocalMoney(item.price, driver, plan)})
                                  </span>
                                )}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  onSetOwnership(driver.id, item.id, 'owned')
                                }
                                title="Marcar ya comprado"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer whitespace-nowrap"
                              >
                                <Check className="w-3 h-3" aria-hidden="true" />
                                <span>Comprado</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onSetOwnership(driver.id, item.id, 'missing')
                                }
                                title="Quitar del carrito"
                                className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Still Missing Items */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Pendiente por decidir ({sum.missingItems.length})
                      </h3>
                      {sum.missingItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            sum.missingItems.forEach((item) =>
                              onSetOwnership(driver.id, item.id, 'planned')
                            );
                          }}
                          className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          Añadir todo al carrito
                        </button>
                      )}
                    </div>

                    {sum.missingItems.length === 0 ? (
                      <p className="text-xs text-emerald-700 dark:text-emerald-400 py-2">
                        Cobertura completa: no le faltan piezas sin asignar en este filtro.
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800/60">
                        {sum.missingItems.map((item) => (
                          <li
                            key={item.id}
                            className="py-2 flex items-center justify-between gap-2 text-sm"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-slate-700 dark:text-slate-300 truncate block">
                                {item.shortName}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {item.type === 'car' ? 'Auto' : 'Circuito'} ·{' '}
                                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  {formatOfficialUsd(item.price)}
                                </span>
                                {(isNonUsd || hasTax) && (
                                  <span className="font-mono tabular-nums">
                                    {' '}
                                    (≈ {formatDriverLocalMoney(item.price, driver, plan)})
                                  </span>
                                )}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                onSetOwnership(driver.id, item.id, 'planned')
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <ShoppingCart className="w-3 h-3" aria-hidden="true" />
                              <span>Al carrito</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Collapsible Owned Items (allows reverting accidental marks) */}
                  {(() => {
                    const ownedPaidItems = plan.catalog.filter((item) => {
                      if (item.isBase) return false;
                      if ((plan.ownership[driver.id]?.[item.id] ?? 'missing') !== 'owned') {
                        return false;
                      }
                      if (scope === 'active' && activeSeries) {
                        return (
                          activeSeries.carIds.includes(item.id) ||
                          activeSeries.weeks.some(
                            (w) =>
                              w.trackId === item.id ||
                              (w.carIds ?? []).includes(item.id)
                          )
                        );
                      }
                      return true;
                    });
                    if (ownedPaidItems.length === 0) return null;
                    return (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedOwnedDriverId((prev) =>
                              prev === driver.id ? null : driver.id
                            )
                          }
                          className="w-full flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer py-1"
                        >
                          <span>En garaje (de pago): {ownedPaidItems.length}</span>
                          {expandedOwnedDriverId === driver.id ? (
                            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>

                        {expandedOwnedDriverId === driver.id && (
                          <ul className="mt-1.5 divide-y divide-slate-100 dark:divide-slate-800/60">
                            {ownedPaidItems.map((item) => (
                              <li
                                key={item.id}
                                className="py-1.5 flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="text-slate-700 dark:text-slate-300 truncate">
                                  {item.shortName}{' '}
                                  <span className="text-slate-400">
                                    · {item.type === 'car' ? 'Auto' : 'Circuito'}
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSetOwnership(driver.id, item.id, 'missing')
                                  }
                                  title="Quitar del garaje y volver a pendiente"
                                  className="text-xs text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 whitespace-nowrap cursor-pointer"
                                >
                                  Quitar
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Add / Edit Driver Modal */}
      {showDriverModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="driver-modal-title"
        >
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <h3
                id="driver-modal-title"
                className="font-display text-2xl font-bold text-slate-900 dark:text-white"
              >
                {editingDriver ? `Editar a ${editingDriver.name}` : 'Añadir piloto al equipo'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowDriverModal(false);
                  setEditingDriver(null);
                }}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDriver} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Nombre del piloto
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej. Carlos"
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Usuario de Discord / GitHub (opcional)
                </label>
                <input
                  type="text"
                  value={newHandle}
                  onChange={(e) => setNewHandle(e.target.value)}
                  placeholder="Ej. @carlos_gt3"
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Moneda local
                  </label>
                  <select
                    value={newCurrency}
                    onChange={(e) => setNewCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                  >
                    {(Object.keys(CURRENCY_RATES) as CurrencyCode[]).map((code) => (
                      <option key={code} value={code}>
                        {code} ({CURRENCY_RATES[code].symbol})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Impuesto / comisión (%)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="200"
                    value={newTaxPercent}
                    onChange={(e) => setNewTaxPercent(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Color de identificador
                </label>
                <div className="flex items-center gap-2">
                  {DRIVER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewColor(c)}
                      aria-label={`Elegir color ${c}`}
                      className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                        newColor === c
                          ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-[#131822] scale-110'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Nota breve (opcional)
                </label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Ej. Presupuesto máximo $50 este mes"
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newClub40}
                  onChange={(e) => setNewClub40(e.target.checked)}
                  className="rounded border-slate-300 text-[#E12D39] focus:ring-[#E12D39]"
                />
                <span>Tiene Club 40 en iRacing (20% de descuento fijo)</span>
              </label>

              <div className="pt-2 flex items-center justify-between gap-2">
                {editingDriver ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = editingDriver;
                      setShowDriverModal(false);
                      setEditingDriver(null);
                      setDeletingDriver(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Eliminar</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDriverModal(false);
                      setEditingDriver(null);
                    }}
                    className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] cursor-pointer"
                  >
                    {editingDriver ? 'Guardar cambios' : 'Guardar piloto'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingDriver)}
        title={`¿Eliminar a "${deletingDriver?.name ?? ''}"?`}
        description="Se quitará al piloto y todo su registro de compras en tiempo real para todo el equipo."
        onCancel={() => setDeletingDriver(null)}
        onConfirm={() => {
          if (deletingDriver) {
            onRemoveDriver(deletingDriver.id);
          }
          setDeletingDriver(null);
        }}
      />
    </div>
  );
};
