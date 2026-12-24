import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  Car,
  Flag,
  AlertCircle,
} from 'lucide-react';
import {
  ContentItem,
  Driver,
  RacingSeries,
  ScheduleWeek,
  SeasonPlan,
} from '../types/iracing';
import {
  formatDriverLocalMoney,
  formatMoney,
  formatOfficialUsd,
  getDriverCurrency,
  getItemStatus,
  hasEligibleCar,
  isDriverReadyForWeek,
} from '../utils/calculations';
import { StatusButton } from './StatusButton';

interface MonthlyCalendarViewProps {
  plan: SeasonPlan;
  activeSeries: RacingSeries;
  weeks: ScheduleWeek[];
  focusDriverId: string;
  includePlannedInReadiness: boolean;
  onCycleOwnership: (driverId: string, itemId: string) => void;
  onEditWeek: (week: ScheduleWeek) => void;
  onDeleteWeek: (week: ScheduleWeek) => void;
  onAddDateAt: (isoDate: string) => void;
}

const WEEKDAY_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const y = String(year);
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso: string): { year: number; month: number; day: number } | null {
  const parts = iso.split('-');
  if (parts.length !== 3) return null;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }
  return { year, month, day };
}

function formatFullSpanishDate(iso: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const date = new Date(parsed.year, parsed.month, parsed.day);
  const label = date.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function formatMonthHeading(year: number, month: number): string {
  const date = new Date(year, month, 1);
  const label = date.toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function formatMonthChip(year: number, month: number): string {
  const date = new Date(year, month, 1);
  const label = date.toLocaleDateString('es-ES', {
    month: 'short',
    year: 'numeric',
  });
  return label.charAt(0).toUpperCase() + label.slice(1).replace('.', '');
}

export const MonthlyCalendarView: React.FC<MonthlyCalendarViewProps> = ({
  plan,
  activeSeries,
  weeks,
  focusDriverId,
  includePlannedInReadiness,
  onCycleOwnership,
  onEditWeek,
  onDeleteWeek,
  onAddDateAt,
}) => {
  const todayIso = useMemo(() => {
    const now = new Date();
    return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  // Pick initial month from earliest race date in active series, or current month
  const initialDate = useMemo(() => {
    const firstDated = [...weeks]
      .filter((w) => w.startDate && parseIsoDate(w.startDate))
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    if (firstDated) return firstDated.startDate;
    return todayIso;
  }, [weeks, todayIso]);

  const initialParsed = parseIsoDate(initialDate) ?? {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    day: new Date().getDate(),
  };

  const [viewYear, setViewYear] = useState<number>(initialParsed.year);
  const [viewMonth, setViewMonth] = useState<number>(initialParsed.month);
  const [selectedIso, setSelectedIso] = useState<string>(initialDate);

  // Sync month/selection if active series changes
  useEffect(() => {
    const firstDated = [...activeSeries.weeks]
      .filter((w) => w.startDate && parseIsoDate(w.startDate))
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    if (firstDated) {
      const p = parseIsoDate(firstDated.startDate);
      if (p) {
        setViewYear(p.year);
        setViewMonth(p.month);
        setSelectedIso(firstDated.startDate);
      }
    }
  }, [activeSeries.id]);

  // Group weeks by ISO date
  const weeksByDate = useMemo(() => {
    const map: Record<string, ScheduleWeek[]> = {};
    for (const w of weeks) {
      if (!w.startDate) continue;
      if (!map[w.startDate]) map[w.startDate] = [];
      map[w.startDate].push(w);
    }
    return map;
  }, [weeks]);

  // Months that contain at least one filtered race date
  const activeMonths = useMemo(() => {
    const counts = new Map<string, { year: number; month: number; count: number }>();
    for (const w of weeks) {
      const p = parseIsoDate(w.startDate);
      if (!p) continue;
      const key = `${p.year}-${String(p.month + 1).padStart(2, '0')}`;
      const prev = counts.get(key);
      if (prev) prev.count += 1;
      else counts.set(key, { year: p.year, month: p.month, count: 1 });
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => ({ key, ...value }));
  }, [weeks]);

  // Build Monday-first 6x7 (or 5x7) calendar grid
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    // Convert JS Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const startWeekday = (firstDayOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

    const cells: { iso: string; day: number; inCurrentMonth: boolean }[] = [];
    for (let i = 0; i < totalCells; i++) {
      const cellDate = new Date(viewYear, viewMonth, 1 - startWeekday + i);
      cells.push({
        iso: toIsoDate(cellDate.getFullYear(), cellDate.getMonth(), cellDate.getDate()),
        day: cellDate.getDate(),
        inCurrentMonth: cellDate.getMonth() === viewMonth,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const p = parseIsoDate(todayIso);
    if (!p) return;
    setViewYear(p.year);
    setViewMonth(p.month);
    setSelectedIso(todayIso);
  };

  const displayedDrivers: Driver[] = useMemo(
    () =>
      focusDriverId === 'all'
        ? plan.drivers
        : plan.drivers.filter((d) => d.id === focusDriverId),
    [plan.drivers, focusDriverId]
  );

  const selectedDayWeeks = weeksByDate[selectedIso] ?? [];
  const undatedWeeks = useMemo(
    () => weeks.filter((w) => !w.startDate || !parseIsoDate(w.startDate)),
    [weeks]
  );

  const getWeekReadiness = (w: ScheduleWeek) => {
    const total = plan.drivers.length;
    const readyCount = plan.drivers.filter(
      (d) =>
        isDriverReadyForWeek(
          plan,
          d.id,
          activeSeries,
          w.trackId,
          includePlannedInReadiness,
          w.carIds
        ).ready
    ).length;
    const allReady = total > 0 && readyCount === total;
    const partial = readyCount > 0 && readyCount < total;
    return { readyCount, total, allReady, partial };
  };

  const renderPriceLine = (item: ContentItem) => {
    if (item.isBase) return 'Base';
    const focused =
      focusDriverId !== 'all'
        ? plan.drivers.find((d) => d.id === focusDriverId)
        : undefined;
    const refCur = focused
      ? getDriverCurrency(focused, plan.currency)
      : plan.currency;
    const localStr =
      refCur !== 'USD'
        ? focused
          ? formatDriverLocalMoney(item.price, focused, plan)
          : formatMoney(item.price, plan.currency, plan.customRates)
        : null;
    return (
      <>
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          {formatOfficialUsd(item.price)}
        </span>
        {localStr && <span className="text-slate-400"> ({localStr})</span>}
      </>
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Monthly Calendar Grid */}
        <section className="lg:col-span-8 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 overflow-hidden">
          {/* Calendar Header */}
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {formatMonthHeading(viewYear, viewMonth)}
              </h2>
              {activeMonths.length > 0 && (
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  {activeMonths.map((m) => {
                    const isCurrent = m.year === viewYear && m.month === viewMonth;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => {
                          setViewYear(m.year);
                          setViewMonth(m.month);
                        }}
                        className={`cursor-pointer transition-colors ${
                          isCurrent
                            ? 'text-[#E12D39] font-semibold underline underline-offset-4'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {formatMonthChip(m.year, m.month)} ({m.count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={goToday}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Mes anterior"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Mes siguiente"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F141D]">
            {WEEKDAY_LABELS.map((label) => (
              <div
                key={label}
                className="py-2 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400 tracking-wide"
              >
                {label}
              </div>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/80 border-b border-slate-100 dark:border-slate-800/80">
            {calendarCells.map((cell) => {
              const dayWeeks = weeksByDate[cell.iso] ?? [];
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedIso;

              return (
                <div
                  key={cell.iso}
                  onClick={() => {
                    setSelectedIso(cell.iso);
                    if (!cell.inCurrentMonth) {
                      const p = parseIsoDate(cell.iso);
                      if (p) {
                        setViewYear(p.year);
                        setViewMonth(p.month);
                      }
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedIso(cell.iso);
                    }
                  }}
                  className={`group relative min-h-[86px] sm:min-h-[108px] p-1.5 sm:p-2 flex flex-col gap-1 transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E12D39] ${
                    !cell.inCurrentMonth
                      ? 'bg-slate-50/70 dark:bg-[#0D1118]'
                      : 'bg-white dark:bg-[#131822] hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                  } ${
                    isSelected
                      ? 'ring-2 ring-inset ring-[#E12D39] bg-rose-50/25 dark:bg-rose-950/15 z-10'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 text-xs font-mono tabular-nums rounded-full ${
                        isToday
                          ? 'bg-[#E12D39] text-white font-bold'
                          : cell.inCurrentMonth
                            ? 'text-slate-800 dark:text-slate-200 font-medium'
                            : 'text-slate-400 dark:text-slate-600'
                      }`}
                    >
                      {cell.day}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedIso(cell.iso);
                        onAddDateAt(cell.iso);
                      }}
                      title={`Añadir carrera el ${formatFullSpanishDate(cell.iso)}`}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded text-slate-400 hover:text-[#E12D39] hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-opacity cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Race events on this day */}
                  <div className="flex flex-col gap-1 min-w-0">
                    {dayWeeks.map((w) => {
                      const track = plan.catalog.find((c) => c.id === w.trackId);
                      const { readyCount, total, allReady, partial } = getWeekReadiness(w);
                      const carsCount = (w.carIds ?? []).filter((id) =>
                        plan.catalog.some((c) => c.id === id)
                      ).length;

                      const toneClasses = allReady
                        ? 'border-l-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200'
                        : partial
                          ? 'border-l-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200'
                          : 'border-l-[#E12D39] bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-200';

                      return (
                        <div
                          key={w.week}
                          className={`rounded-r px-1.5 py-1 border-l-2 text-[11px] leading-tight min-w-0 ${toneClasses}`}
                        >
                          <div className="font-semibold truncate">
                            {track?.shortName ?? 'Sin circuito'}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] opacity-80 font-mono tabular-nums">
                            <span>
                              {total > 0 ? `${readyCount}/${total}` : '—'}
                            </span>
                            {carsCount > 0 && (
                              <span className="inline-flex items-center gap-0.5">
                                <Car className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                                {carsCount}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Subtle legend */}
          <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" aria-hidden="true" />
                Equipo completo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" aria-hidden="true" />
                Parcial
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#E12D39]" aria-hidden="true" />
                Faltan compras
              </span>
            </div>
            <span>Haz clic en un día para ver detalle o añadir carrera</span>
          </div>
        </section>

        {/* Selected Day Detail Panel */}
        <aside className="lg:col-span-4 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-5 space-y-4 lg:sticky lg:top-20">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Día seleccionado
              </p>
              <h3 className="mt-0.5 font-display text-xl font-bold text-slate-900 dark:text-white leading-snug">
                {formatFullSpanishDate(selectedIso)}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onAddDateAt(selectedIso)}
              title="Añadir carrera este día"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Añadir</span>
            </button>
          </div>

          {selectedDayWeeks.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Sin carreras este día
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pulsa &ldquo;Añadir&rdquo; para agendar un circuito y los vehículos que necesitan comprar.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {selectedDayWeeks.map((week) => {
                const track = plan.catalog.find((c) => c.id === week.trackId);
                const weekCars = (week.carIds ?? [])
                  .map((id) => plan.catalog.find((c) => c.id === id))
                  .filter((c): c is ContentItem => Boolean(c));
                const { readyCount, total, allReady } = getWeekReadiness(week);
                const pct = total > 0 ? Math.round((readyCount / total) * 100) : 0;

                return (
                  <div
                    key={week.week}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0F141D] p-4 space-y-3.5"
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <Flag className="w-3.5 h-3.5 text-[#E12D39] shrink-0" aria-hidden="true" />
                          <span className="font-mono tabular-nums">
                            {track ? renderPriceLine(track) : 'Sin asignar'}
                          </span>
                        </div>
                        <h4 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white leading-tight">
                          {track?.shortName ?? 'Sin circuito asignado'}
                        </h4>
                        {(week.layout || week.notes) && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {[week.layout, week.notes].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditWeek(week)}
                          title="Editar fecha, circuito o vehículos"
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteWeek(week)}
                          title="Eliminar fecha"
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Readiness bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span
                          className={
                            allReady
                              ? 'font-medium text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }
                        >
                          {allReady ? 'Equipo completo' : `${readyCount} de ${total} listos`}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500">{pct}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            allReady
                              ? 'bg-emerald-500'
                              : pct >= 50
                                ? 'bg-amber-500'
                                : 'bg-[#E12D39]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {/* Track ownership per driver */}
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                        Circuito
                      </p>
                      {displayedDrivers.length === 0 ? (
                        <p className="text-xs text-slate-400">Sin pilotos aún.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {displayedDrivers.map((drv) => {
                            const status = track
                              ? getItemStatus(plan, drv.id, track)
                              : 'missing';
                            const hasCar = hasEligibleCar(
                              plan,
                              drv.id,
                              activeSeries,
                              includePlannedInReadiness,
                              week.carIds
                            );
                            return (
                              <div
                                key={drv.id}
                                className="flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-5 h-5 rounded-full text-[10px] font-bold text-white inline-flex items-center justify-center shrink-0"
                                    style={{ backgroundColor: drv.color }}
                                  >
                                    {drv.name.slice(0, 1).toUpperCase()}
                                  </span>
                                  <div className="min-w-0">
                                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate block">
                                      {drv.name}
                                    </span>
                                    {!hasCar && (
                                      <span className="inline-flex items-center gap-1 text-[10px] text-rose-600 dark:text-rose-400">
                                        <AlertCircle className="w-2.5 h-2.5 shrink-0" />
                                        <span>
                                          {weekCars.length > 0
                                            ? 'Falta vehículo'
                                            : 'Sin auto de serie'}
                                        </span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <StatusButton
                                  status={status}
                                  isBase={track?.isBase}
                                  compact
                                  onClick={() => track && onCycleOwnership(drv.id, track.id)}
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Per-date Vehicles ownership */}
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide inline-flex items-center gap-1.5">
                          <Car className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Vehículos ({weekCars.length})</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => onEditWeek(week)}
                          className="text-[11px] font-medium text-[#E12D39] hover:underline cursor-pointer"
                        >
                          {weekCars.length > 0 ? 'Gestionar' : '+ Añadir'}
                        </button>
                      </div>

                      {weekCars.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {activeSeries.carIds.length > 0
                            ? 'Usa los autos generales de la serie.'
                            : 'Sin vehículos asignados a esta fecha.'}
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {weekCars.map((car) => (
                            <div
                              key={car.id}
                              className="rounded-md bg-white dark:bg-[#131822] border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                  {car.shortName}
                                </span>
                                <span className="font-mono tabular-nums text-[11px] shrink-0">
                                  {renderPriceLine(car)}
                                </span>
                              </div>
                              {displayedDrivers.length > 0 && (
                                <div className="space-y-1">
                                  {displayedDrivers.map((drv) => {
                                    const carStatus = getItemStatus(plan, drv.id, car);
                                    return (
                                      <div
                                        key={drv.id}
                                        className="flex items-center justify-between gap-2"
                                      >
                                        <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                                          {drv.name}
                                        </span>
                                        <StatusButton
                                          status={carStatus}
                                          isBase={car.isBase}
                                          compact
                                          onClick={() => onCycleOwnership(drv.id, car.id)}
                                        />
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Undated race entries fallback */}
          {undatedWeeks.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Fechas sin día asignado ({undatedWeeks.length})
              </p>
              {undatedWeeks.map((w) => {
                const track = plan.catalog.find((c) => c.id === w.trackId);
                return (
                  <div
                    key={w.week}
                    className="flex items-center justify-between gap-2 text-xs py-1"
                  >
                    <span className="text-slate-700 dark:text-slate-300 truncate">
                      {track?.shortName ?? 'Sin circuito'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onEditWeek(w)}
                      className="text-[#E12D39] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Asignar día
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
