import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  Table2,
  LayoutGrid,
  Pencil,
  Trash2,
  Plus,
  X,
  Check,
  Car,
  AlertCircle,
  Search,
} from 'lucide-react';
import {
  ContentItem,
  RacingSeries,
  ScheduleWeek,
  SeasonPlan,
} from '../types/iracing';
import {
  computeDriverSummary,
  formatDriverLocalMoney,
  formatMoney,
  formatOfficialUsd,
  formatShortDate,
  getDriverCurrency,
  getItemStatus,
  hasEligibleCar,
  isDriverReadyForWeek,
} from '../utils/calculations';
import { StatusButton } from './StatusButton';
import { ConfirmDialog } from './ConfirmDialog';
import { MonthlyCalendarView } from './MonthlyCalendarView';
import heroPitwallTrackImg from '../assets/images/hero_pitwall_track_1797993333342.jpg';

interface CalendarViewProps {
  plan: SeasonPlan;
  activeSeriesId: string;
  onSelectSeries: (seriesId: string) => void;
  onCycleOwnership: (driverId: string, itemId: string) => void;
  onUpdateWeek: (seriesId: string, weekNum: number, updated: Partial<ScheduleWeek>) => void;
  onAddSeries: (series: RacingSeries) => void;
  onUpdateSeries: (series: RacingSeries) => void;
  onDeleteSeries: (seriesId: string) => void;
}

const HERO_IMAGE = heroPitwallTrackImg;

export const CalendarView: React.FC<CalendarViewProps> = ({
  plan,
  activeSeriesId,
  onSelectSeries,
  onCycleOwnership,
  onUpdateWeek,
  onAddSeries,
  onUpdateSeries,
  onDeleteSeries,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'matrix' | 'month'>('grid');
  const [readinessFilter, setReadinessFilter] = useState<'all' | 'missing' | 'ready'>('all');
  const [focusDriverId, setFocusDriverId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [includePlannedInReadiness, setIncludePlannedInReadiness] = useState(true);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Add / Edit / Delete race date modal state
  const [editingWeek, setEditingWeek] = useState<ScheduleWeek | null>(null);
  const [isAddingWeek, setIsAddingWeek] = useState(false);
  const [deletingWeek, setDeletingWeek] = useState<ScheduleWeek | null>(null);
  const [editTrackId, setEditTrackId] = useState('');
  const [editCarIds, setEditCarIds] = useState<string[]>([]);
  const [editDate, setEditDate] = useState('');
  const [editLayout, setEditLayout] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Add / Edit / Delete series modal state
  const [showSeriesModal, setShowSeriesModal] = useState(false);
  const [editingSeries, setEditingSeries] = useState<RacingSeries | null>(null);
  const [deletingSeries, setDeletingSeries] = useState<RacingSeries | null>(null);
  const [seriesName, setSeriesName] = useState('');
  const [seriesShort, setSeriesShort] = useState('');
  const [seriesLicense, setSeriesLicense] = useState<'R' | 'D' | 'C' | 'B' | 'A'>('C');
  const [seriesCategory, setSeriesCategory] = useState<'GT' | 'Formula' | 'Road'>('Road');
  const [seriesCredit, setSeriesCredit] = useState('4');
  const [seriesCarIds, setSeriesCarIds] = useState<string[]>([]);

  const activeSeries =
    plan.series.find((s) => s.id === activeSeriesId) ?? plan.series[0];

  const tracks = useMemo(
    () => plan.catalog.filter((c) => c.type === 'track'),
    [plan.catalog]
  );
  const cars = useMemo(
    () => plan.catalog.filter((c) => c.type === 'car'),
    [plan.catalog]
  );

  const seriesCars = useMemo(() => {
    if (!activeSeries) return [];
    return activeSeries.carIds
      .map((id) => plan.catalog.find((c) => c.id === id))
      .filter((c): c is ContentItem => Boolean(c));
  }, [activeSeries, plan.catalog]);

  const driverSummaries = useMemo(() => {
    if (!activeSeries) return [];
    return plan.drivers.map((d) => computeDriverSummary(plan, d, activeSeries));
  }, [plan, activeSeries]);

  const totalTeamPlannedSpend = useMemo(
    () => driverSummaries.reduce((acc, s) => acc + s.plannedTotal, 0),
    [driverSummaries]
  );

  const totalTeamDiscountSaved = useMemo(
    () => driverSummaries.reduce((acc, s) => acc + s.plannedDiscountAmount, 0),
    [driverSummaries]
  );

  const fullTeamWeeksCount = useMemo(() => {
    if (!activeSeries || plan.drivers.length === 0) return 0;
    return activeSeries.weeks.filter((w) =>
      plan.drivers.every(
        (d) =>
          isDriverReadyForWeek(
            plan,
            d.id,
            activeSeries,
            w.trackId,
            includePlannedInReadiness,
            w.carIds
          ).ready
      )
    ).length;
  }, [activeSeries, plan, includePlannedInReadiness]);

  const driversHittingCredit = useMemo(
    () =>
      driverSummaries.filter((s) =>
        includePlannedInReadiness ? s.earnsCreditWithPlanned : s.earnsCreditOwned
      ).length,
    [driverSummaries, includePlannedInReadiness]
  );

  const filteredWeeks = useMemo(() => {
    if (!activeSeries) return [];
    const q = searchQuery.trim().toLowerCase();
    return [...activeSeries.weeks]
      .sort((a, b) => {
        if (a.startDate && b.startDate) {
          const cmp = a.startDate.localeCompare(b.startDate);
          if (cmp !== 0) return cmp;
        } else if (a.startDate && !b.startDate) return -1;
        else if (!a.startDate && b.startDate) return 1;
        return a.week - b.week;
      })
      .filter((w) => {
        const track = plan.catalog.find((c) => c.id === w.trackId);
        if (q) {
          const weekCarsText = (w.carIds ?? [])
            .map((id) => {
              const car = plan.catalog.find((c) => c.id === id);
              return car ? `${car.name} ${car.shortName}` : '';
            })
            .join(' ');
          const hay = `${track?.name ?? ''} ${track?.shortName ?? ''} ${track?.country ?? ''} ${weekCarsText} ${w.layout ?? ''} ${w.notes ?? ''} ${w.startDate} ${formatShortDate(w.startDate)}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }

        const relevantDrivers =
          focusDriverId === 'all'
            ? plan.drivers
            : plan.drivers.filter((d) => d.id === focusDriverId);

        const allReady = relevantDrivers.every(
          (d) =>
            isDriverReadyForWeek(
              plan,
              d.id,
              activeSeries,
              w.trackId,
              includePlannedInReadiness,
              w.carIds
            ).ready
        );

        if (readinessFilter === 'ready') return allReady;
        if (readinessFilter === 'missing') return !allReady;
        return true;
      });
  }, [
    activeSeries,
    plan,
    searchQuery,
    focusDriverId,
    readinessFilter,
    includePlannedInReadiness,
  ]);

  const openAddRaceDate = (presetDate?: string) => {
    if (!activeSeries) return;
    const maxWeek = activeSeries.weeks.reduce((max, w) => Math.max(max, w.week), 0);
    const defaultDate = presetDate || new Date().toISOString().slice(0, 10);
    setIsAddingWeek(true);
    setEditingWeek({ week: maxWeek + 1, startDate: defaultDate, trackId: '' });
    setEditTrackId('');
    setEditCarIds([]);
    setEditDate(defaultDate);
    setEditLayout('');
    setEditNotes('');
  };

  const openEditWeek = (week: ScheduleWeek) => {
    setIsAddingWeek(false);
    setEditingWeek(week);
    setEditTrackId(week.trackId);
    setEditCarIds(week.carIds ? [...week.carIds] : []);
    setEditDate(week.startDate);
    setEditLayout(week.layout ?? '');
    setEditNotes(week.notes ?? '');
  };

  const toggleEditCar = (carId: string) => {
    setEditCarIds((prev) =>
      prev.includes(carId) ? prev.filter((id) => id !== carId) : [...prev, carId]
    );
  };

  const handleSaveWeek = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWeek || !activeSeries) return;
    const cleanCarIds = editCarIds.length > 0 ? editCarIds : undefined;
    if (isAddingWeek) {
      const nextEntry: ScheduleWeek = {
        week: editingWeek.week,
        startDate: editDate,
        trackId: editTrackId,
        carIds: cleanCarIds,
        layout: editLayout.trim() || undefined,
        notes: editNotes.trim() || undefined,
      };
      onUpdateSeries({
        ...activeSeries,
        weeks: [...activeSeries.weeks, nextEntry],
      });
    } else {
      onUpdateWeek(activeSeries.id, editingWeek.week, {
        trackId: editTrackId,
        carIds: cleanCarIds,
        startDate: editDate,
        layout: editLayout.trim() || undefined,
        notes: editNotes.trim() || undefined,
      });
    }
    setEditingWeek(null);
    setIsAddingWeek(false);
  };

  const openAddSeriesModal = () => {
    setEditingSeries(null);
    setSeriesName('');
    setSeriesShort('');
    setSeriesLicense('C');
    setSeriesCategory('Road');
    setSeriesCredit('4');
    setSeriesCarIds([]);
    setShowSeriesModal(true);
  };

  const openEditSeriesModal = (ser: RacingSeries) => {
    setEditingSeries(ser);
    setSeriesName(ser.name);
    setSeriesShort(ser.shortName);
    setSeriesLicense(ser.license);
    setSeriesCategory(ser.category);
    setSeriesCredit(String(ser.participationCredit));
    setSeriesCarIds(ser.carIds);
    setShowSeriesModal(true);
  };

  const toggleSeriesCar = (carId: string) => {
    setSeriesCarIds((prev) =>
      prev.includes(carId) ? prev.filter((id) => id !== carId) : [...prev, carId]
    );
  };

  const handleSaveSeries = (e: React.FormEvent) => {
    e.preventDefault();
    if (!seriesName.trim()) return;
    const numericCredit = Math.max(0, Math.min(100, parseFloat(seriesCredit) || 0));

    if (editingSeries) {
      const updated: RacingSeries = {
        ...editingSeries,
        name: seriesName.trim(),
        shortName: seriesShort.trim() || seriesName.trim().slice(0, 18),
        license: seriesLicense,
        category: seriesCategory,
        participationCredit: numericCredit,
        carIds: seriesCarIds,
      };
      onUpdateSeries(updated);
    } else {
      const created: RacingSeries = {
        id: `ser-${Date.now()}`,
        name: seriesName.trim(),
        shortName: seriesShort.trim() || seriesName.trim().slice(0, 18),
        license: seriesLicense,
        category: seriesCategory,
        participationCredit: numericCredit,
        carIds: seriesCarIds,
        weeks: [],
      };
      onAddSeries(created);
      onSelectSeries(created.id);
    }
    setShowSeriesModal(false);
    setEditingSeries(null);
  };

  const seriesModal = showSeriesModal ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="series-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <h3
            id="series-modal-title"
            className="font-display text-2xl font-bold text-slate-900 dark:text-white"
          >
            {editingSeries ? 'Editar serie' : 'Añadir nueva serie'}
          </h3>
          <button
            type="button"
            onClick={() => {
              setShowSeriesModal(false);
              setEditingSeries(null);
            }}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSaveSeries} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Nombre completo de la serie
            </label>
            <input
              type="text"
              required
              value={seriesName}
              onChange={(e) => setSeriesName(e.target.value)}
              placeholder="Ej. IMSA iRacing Series"
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Nombre corto (pestaña)
              </label>
              <input
                type="text"
                value={seriesShort}
                onChange={(e) => setSeriesShort(e.target.value)}
                placeholder="Ej. IMSA"
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Categoría
              </label>
              <select
                value={seriesCategory}
                onChange={(e) =>
                  setSeriesCategory(e.target.value as 'GT' | 'Formula' | 'Road')
                }
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
              >
                <option value="Road">Road</option>
                <option value="GT">GT</option>
                <option value="Formula">Formula</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Licencia
              </label>
              <select
                value={seriesLicense}
                onChange={(e) => {
                  const lic = e.target.value as 'R' | 'D' | 'C' | 'B' | 'A';
                  setSeriesLicense(lic);
                  if (!editingSeries) {
                    setSeriesCredit(lic === 'A' || lic === 'B' ? '7' : '4');
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
              >
                <option value="R">Rookie (R)</option>
                <option value="D">Clase D</option>
                <option value="C">Clase C</option>
                <option value="B">Clase B</option>
                <option value="A">Clase A</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Crédito 8+ carreras (USD)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={seriesCredit}
                onChange={(e) => setSeriesCredit(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Autos elegibles ({seriesCarIds.length})
            </label>
            {cars.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                Aún no hay autos en el catálogo. Añádelos en la pestaña Catálogo.
              </p>
            ) : (
              <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/70 bg-slate-50 dark:bg-[#0B0E14]">
                {cars.map((car) => {
                  const checked = seriesCarIds.includes(car.id);
                  return (
                    <label
                      key={car.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800/40"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSeriesCar(car.id)}
                          className="rounded border-slate-300 text-[#E12D39] focus:ring-[#E12D39]"
                        />
                        <span className="truncate">{car.name}</span>
                      </span>
                      <span className="font-mono text-slate-500 shrink-0">
                        {car.isBase ? 'Base' : formatOfficialUsd(car.price)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-between gap-2">
            {editingSeries ? (
              <button
                type="button"
                onClick={() => {
                  const target = editingSeries;
                  setShowSeriesModal(false);
                  setEditingSeries(null);
                  setDeletingSeries(target);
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
                  setShowSeriesModal(false);
                  setEditingSeries(null);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] cursor-pointer"
              >
                {editingSeries ? 'Guardar cambios' : 'Crear calendario'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  if (!activeSeries) {
    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-[#0B0E14] min-h-[260px] flex items-end">
          {!heroImgFailed ? (
            <img
              src={HERO_IMAGE}
              alt="Automóvil GT3 saliendo del pit lane en circuito de resistencia"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center opacity-75"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-[#151B26] to-[#2A1216]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0E14]/95 via-[#0B0E14]/80 to-[#0B0E14]/35" />

          <div className="relative z-10 w-full p-6 md:p-10 space-y-4 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 font-medium">
              <span>{plan.seasonName}</span>
              <span aria-hidden="true">·</span>
              <span>Plantilla limpia</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white [text-wrap:balance] leading-[1.05]">
              Organiza tu temporada de iRacing desde cero
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
              La página está limpia y lista para que cargues tus pilotos, circuitos, autos y las fechas de carrera que te sirven de referencia para comprar.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={openAddSeriesModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Crear primera serie</span>
              </button>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-1.5">
            <p className="font-mono text-xs font-semibold text-[#E12D39]">01.</p>
            <h2 className="font-semibold text-sm text-slate-900 dark:text-white">
              Añade tus pilotos y monedas
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Ve a <strong>Pilotos y Compras</strong> para agregar a cada amigo con su moneda local y tasa de cambio o impuestos.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-1.5">
            <p className="font-mono text-xs font-semibold text-[#E12D39]">02.</p>
            <h2 className="font-semibold text-sm text-slate-900 dark:text-white">
              Carga circuitos y autos
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              En <strong>Catálogo</strong> agrega las pistas y coches que necesiten, con sus precios oficiales en USD o marcados como base gratuitos.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-1.5">
            <p className="font-mono text-xs font-semibold text-[#E12D39]">03.</p>
            <h2 className="font-semibold text-sm text-slate-900 dark:text-white">
              Agrega fechas de carrera
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Crea una serie y añade manualmente solo los días de carrera que planeen correr para organizar sus compras en tiempo real.
            </p>
          </div>
        </section>

        {seriesModal}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cinematic Season Hero Banner */}
      <section className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-[#0B0E14] min-h-[210px] flex items-end">
        {!heroImgFailed ? (
          <img
            src={HERO_IMAGE}
            alt="Automóvil GT3 saliendo del pit lane en circuito de resistencia"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-80"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-[#151B26] to-[#2A1216]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0E14]/95 via-[#0B0E14]/75 to-[#0B0E14]/25" />

        <div className="relative z-10 w-full p-6 md:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 font-medium">
              <span>{plan.seasonName}</span>
              <span aria-hidden="true">·</span>
              <span>Licencia {activeSeries.license}</span>
              <span aria-hidden="true">·</span>
              <span>
                {activeSeries.weeks.length}{' '}
                {activeSeries.weeks.length === 1 ? 'fecha' : 'fechas'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Crédito participación {formatOfficialUsd(activeSeries.participationCredit)}
                {plan.currency !== 'USD'
                  ? ` (≈ ${formatMoney(activeSeries.participationCredit, plan.currency, plan.customRates)})`
                  : ''}
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white [text-wrap:balance] leading-[1.05]">
              {activeSeries.name}
            </h1>
            <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
              Agrega tus fechas de carrera como referencia de compra y haz clic en el estado de cada piloto para alternar entre{' '}
              <span className="text-white font-medium">Falta</span>,{' '}
              <span className="text-amber-300 font-medium">En carrito</span> y{' '}
              <span className="text-emerald-300 font-medium">En garaje</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {plan.series.map((ser) => {
              const isSelected = ser.id === activeSeries.id;
              return (
                <button
                  key={ser.id}
                  type="button"
                  onClick={() => onSelectSeries(ser.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E12D39] ${
                    isSelected
                      ? 'bg-[#E12D39] text-white'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20 backdrop-blur-sm'
                  }`}
                >
                  {ser.shortName}
                </button>
              );
            })}
            <button
              type="button"
              onClick={openAddSeriesModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/20 backdrop-blur-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Nueva serie</span>
            </button>
            <button
              type="button"
              onClick={() => openEditSeriesModal(activeSeries)}
              title={`Editar serie ${activeSeries.shortName}`}
              className="p-2 rounded-lg text-slate-200 bg-white/10 hover:bg-white/20 backdrop-blur-sm transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setDeletingSeries(activeSeries)}
              title={`Eliminar serie ${activeSeries.shortName}`}
              className="p-2 rounded-lg text-slate-200 bg-white/10 hover:bg-rose-600/80 backdrop-blur-sm transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Fechas con equipo completo
          </p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {fullTeamWeeksCount}{' '}
            <span className="text-sm font-normal text-slate-400">
              / {activeSeries.weeks.length}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {includePlannedInReadiness ? 'Incluyendo carrito' : 'Solo contenido en garaje'}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Total en carritos del equipo
          </p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {formatOfficialUsd(totalTeamPlannedSpend)}
          </p>
          <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
            {plan.currency !== 'USD'
              ? `≈ ${formatMoney(totalTeamPlannedSpend, plan.currency, plan.customRates)} · `
              : ''}
            Ahorro: {formatOfficialUsd(totalTeamDiscountSaved)}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pilotos con meta 8+ carreras
          </p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {driversHittingCredit}{' '}
            <span className="text-sm font-normal text-slate-400">
              / {plan.drivers.length}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Requisito para créditos de iRacing
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Circuitos base gratuitos
          </p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {
              activeSeries.weeks.filter((w) => {
                const t = plan.catalog.find((c) => c.id === w.trackId);
                return t?.isBase;
              }).length
            }{' '}
            <span className="text-sm font-normal text-slate-400">fechas</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Disponibles sin costo adicional
          </p>
        </div>
      </section>

      {/* Eligible Cars Strip for Active Series */}
      {seriesCars.length > 0 && (
        <section className="rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-2">
              <Car className="w-4 h-4 text-[#E12D39] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Autos elegibles para {activeSeries.shortName}
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Basta con tener 1 auto de la lista para correr las fechas
              </p>
              <button
                type="button"
                onClick={() => openEditSeriesModal(activeSeries)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3 h-3" aria-hidden="true" />
                <span>Editar autos</span>
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/80">
                  <th className="py-2 pr-4 font-medium">Modelo</th>
                  <th className="py-2 px-3 font-medium text-right">Precio</th>
                  {plan.drivers.map((drv) => (
                    <th key={drv.id} className="py-2 px-3 font-medium text-center">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <span
                          className="w-5 h-5 rounded-full text-[10px] font-bold text-white inline-flex items-center justify-center shrink-0"
                          style={{ backgroundColor: drv.color }}
                        >
                          {drv.name.slice(0, 1).toUpperCase()}
                        </span>
                        <span>{drv.name}</span>
                      </span>
                    </th>
                  ))}
                  <th className="py-2 pl-2 font-medium text-right whitespace-nowrap">Quitar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {seriesCars.map((car) => (
                  <tr
                    key={car.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-sm text-slate-900 dark:text-slate-100">
                        {car.name}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {car.isBase ? (
                        'Base'
                      ) : (
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatOfficialUsd(car.price)}
                          </div>
                          {plan.currency !== 'USD' && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              ≈ {formatMoney(car.price, plan.currency, plan.customRates)}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    {plan.drivers.map((drv) => {
                      const status = getItemStatus(plan, drv.id, car);
                      return (
                        <td key={drv.id} className="py-2.5 px-3 text-center">
                          <StatusButton
                            status={status}
                            isBase={car.isBase}
                            compact
                            onClick={() => onCycleOwnership(drv.id, car.id)}
                          />
                        </td>
                      );
                    })}
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSeries({
                            ...activeSeries,
                            carIds: activeSeries.carIds.filter((id) => id !== car.id),
                          })
                        }
                        title={`Quitar ${car.name} de ${activeSeries.shortName}`}
                        className="p-1 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Workspace Filter & View Controls */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search */}
          <div className="relative min-w-[220px] flex-1 sm:flex-initial">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar circuito, auto o fecha..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#E12D39]"
            />
          </div>

          {/* Readiness Filter Segmented Control */}
          <div
            className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80"
            role="group"
            aria-label="Filtrar por estado"
          >
            {(
              [
                { id: 'all', label: `Todas (${activeSeries.weeks.length})` },
                { id: 'missing', label: 'Faltan compras' },
                { id: 'ready', label: 'Equipo listo' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setReadinessFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  readinessFilter === opt.id
                    ? 'bg-white dark:bg-[#131822] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Driver Focus Select */}
          <select
            aria-label="Filtrar por piloto"
            value={focusDriverId}
            onChange={(e) => setFocusDriverId(e.target.value)}
            className="px-3 py-2 text-xs font-medium rounded-lg bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#E12D39] cursor-pointer"
          >
            <option value="all">Todos los pilotos ({plan.drivers.length})</option>
            {plan.drivers.map((d) => (
              <option key={d.id} value={d.id}>
                Solo {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => openAddRaceDate()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Añadir fecha</span>
          </button>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includePlannedInReadiness}
              onChange={(e) => setIncludePlannedInReadiness(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-700 text-[#E12D39] focus:ring-[#E12D39]"
            />
            <span>Contar "En carrito" como listos</span>
          </label>

          {/* View Mode Switcher */}
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-[#131822] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tarjetas</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                viewMode === 'matrix'
                  ? 'bg-white dark:bg-[#131822] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Matriz</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                viewMode === 'month'
                  ? 'bg-white dark:bg-[#131822] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Calendario</span>
            </button>
          </div>
        </div>
      </section>

      {/* Monthly Visual Calendar Mode (always interactive even with 0 dates) */}
      {viewMode === 'month' ? (
        <MonthlyCalendarView
          plan={plan}
          activeSeries={activeSeries}
          weeks={filteredWeeks}
          focusDriverId={focusDriverId}
          includePlannedInReadiness={includePlannedInReadiness}
          onCycleOwnership={onCycleOwnership}
          onEditWeek={openEditWeek}
          onDeleteWeek={setDeletingWeek}
          onAddDateAt={(isoDate) => openAddRaceDate(isoDate)}
        />
      ) : filteredWeeks.length === 0 ? (
        <div className="p-12 text-center rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800">
          <CalendarDays
            className="w-8 h-8 text-slate-400 mx-auto mb-3"
            aria-hidden="true"
          />
          <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {activeSeries.weeks.length === 0
              ? 'Aún no hay fechas de carrera en esta serie'
              : 'Sin fechas que coincidan con el filtro'}
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {activeSeries.weeks.length === 0
              ? 'Agrega manualmente los días de carrera que usarán como referencia para comprar.'
              : 'Prueba cambiando el estado o limpiando la búsqueda.'}
          </p>
          {activeSeries.weeks.length === 0 ? (
            <button
              type="button"
              onClick={() => openAddRaceDate()}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Añadir primera fecha de carrera</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setReadinessFilter('all');
                setFocusDriverId('all');
                setSearchQuery('');
              }}
              className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] transition-colors cursor-pointer"
            >
              Mostrar todas las fechas
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        /* Race Date Cards Grid */
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredWeeks.map((week, idx) => {
            const track = plan.catalog.find((c) => c.id === week.trackId);
            const weekCars = (week.carIds ?? [])
              .map((id) => plan.catalog.find((c) => c.id === id))
              .filter((c): c is ContentItem => Boolean(c));
            const displayedDrivers =
              focusDriverId === 'all'
                ? plan.drivers
                : plan.drivers.filter((d) => d.id === focusDriverId);

            const readyCount = plan.drivers.filter(
              (d) =>
                isDriverReadyForWeek(
                  plan,
                  d.id,
                  activeSeries,
                  week.trackId,
                  includePlannedInReadiness,
                  week.carIds
                ).ready
            ).length;
            const allReady = readyCount === plan.drivers.length && plan.drivers.length > 0;
            const readinessPct =
              plan.drivers.length > 0
                ? Math.round((readyCount / plan.drivers.length) * 100)
                : 0;

            return (
              <article
                key={week.week}
                className="rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div>
                  {/* Quiet Unboxed Metadata Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center flex-wrap gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        #{String(idx + 1).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums font-medium text-slate-700 dark:text-slate-200">
                        {formatShortDate(week.startDate)}
                      </span>
                      {track?.country && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{track.country}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {!track ? (
                          'Sin asignar'
                        ) : track.isBase ? (
                          'Incluido'
                        ) : (
                          <>
                            <span className="text-slate-700 dark:text-slate-200 font-medium">
                              {formatOfficialUsd(track.price)}
                            </span>
                            {(() => {
                              const focused =
                                focusDriverId !== 'all'
                                  ? plan.drivers.find((d) => d.id === focusDriverId)
                                  : undefined;
                              const refCur = focused
                                ? getDriverCurrency(focused, plan.currency)
                                : plan.currency;
                              if (refCur === 'USD') return null;
                              const localStr = focused
                                ? formatDriverLocalMoney(track.price, focused, plan)
                                : formatMoney(track.price, plan.currency, plan.customRates);
                              return (
                                <span className="text-slate-500 dark:text-slate-400">
                                  {' '}
                                  ({localStr})
                                </span>
                              );
                            })()}
                          </>
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditWeek(week)}
                        title="Editar circuito, fecha o nota de esta carrera"
                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingWeek(week)}
                        title="Eliminar esta fecha de carrera"
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Track Title & Layout */}
                  <h3 className="mt-2 font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                    {track?.shortName ?? (week.trackId ? week.trackId : 'Sin circuito asignado')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {week.layout ? `${week.layout}` : track?.name ?? 'Pulsa el lápiz para asignar pista'}
                    {week.notes ? ` · ${week.notes}` : ''}
                  </p>

                  {/* Team Readiness Bar */}
                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className={`font-medium ${
                          allReady
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {allReady
                          ? 'Equipo completo'
                          : `${readyCount} de ${plan.drivers.length} listos`}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {readinessPct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          allReady
                            ? 'bg-emerald-600 dark:bg-emerald-500'
                            : readinessPct >= 50
                              ? 'bg-amber-500'
                              : 'bg-[#E12D39]'
                        }`}
                        style={{ width: `${readinessPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Per-Driver Interactive Track Checklist */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/50">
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
                          className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-6 h-6 rounded-full text-[11px] font-bold text-white inline-flex items-center justify-center shrink-0"
                              style={{ backgroundColor: drv.color }}
                            >
                              {drv.name.slice(0, 1).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate block">
                                {drv.name}
                              </span>
                              {!hasCar && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400">
                                  <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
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

                  {/* Per-Date Assigned Vehicles */}
                  {weekCars.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Car className="w-3.5 h-3.5 text-[#E12D39]" aria-hidden="true" />
                          <span>Vehículos ({weekCars.length})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditWeek(week)}
                          className="font-medium text-slate-500 hover:text-[#E12D39] cursor-pointer"
                        >
                          Editar
                        </button>
                      </div>

                      <div className="space-y-2">
                        {weekCars.map((car) => (
                          <div
                            key={car.id}
                            className="rounded-lg bg-slate-50 dark:bg-[#0F141D] border border-slate-200/70 dark:border-slate-800/80 p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {car.shortName}
                              </span>
                              <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                                {car.isBase ? 'Base' : formatOfficialUsd(car.price)}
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
                                      <span className="text-xs text-slate-600 dark:text-slate-400 truncate">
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
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        /* High-Density Comparison Matrix Table */
        <section className="rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F141D] text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3 font-medium whitespace-nowrap">#</th>
                  <th className="py-3 px-3 font-medium whitespace-nowrap">Día carrera</th>
                  <th className="py-3 px-3 font-medium">Circuito</th>
                  <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Precio</th>
                  {plan.drivers.map((drv) => (
                    <th key={drv.id} className="py-3 px-3 font-medium text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="w-5 h-5 rounded-full text-[10px] font-bold text-white inline-flex items-center justify-center shrink-0"
                          style={{ backgroundColor: drv.color }}
                        >
                          {drv.name.slice(0, 1).toUpperCase()}
                        </span>
                        <span>{drv.name}</span>
                      </span>
                    </th>
                  ))}
                  <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Listos</th>
                  <th className="py-3 pl-2 pr-5 font-medium text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {filteredWeeks.map((week, idx) => {
                  const track = plan.catalog.find((c) => c.id === week.trackId);
                  const weekCars = (week.carIds ?? [])
                    .map((id) => plan.catalog.find((c) => c.id === id))
                    .filter((c): c is ContentItem => Boolean(c));
                  const readyCount = plan.drivers.filter(
                    (d) =>
                      isDriverReadyForWeek(
                        plan,
                        d.id,
                        activeSeries,
                        week.trackId,
                        includePlannedInReadiness,
                        week.carIds
                      ).ready
                  ).length;
                  const allReady = readyCount === plan.drivers.length && plan.drivers.length > 0;

                  return (
                    <React.Fragment key={week.week}>
                      <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 pl-5 pr-3 font-mono tabular-nums font-semibold text-xs text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          #{String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatShortDate(week.startDate)}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {track?.shortName ?? (week.trackId ? week.trackId : 'Sin circuito asignado')}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {week.layout ?? track?.country ?? 'Configuración estándar'}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {!track ? (
                            '—'
                          ) : track.isBase ? (
                            'Base'
                          ) : (
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {formatOfficialUsd(track.price)}
                              </div>
                              {(() => {
                                const focused =
                                  focusDriverId !== 'all'
                                    ? plan.drivers.find((d) => d.id === focusDriverId)
                                    : undefined;
                                const refCur = focused
                                  ? getDriverCurrency(focused, plan.currency)
                                  : plan.currency;
                                if (refCur === 'USD') return null;
                                const localStr = focused
                                  ? formatDriverLocalMoney(track.price, focused, plan)
                                  : formatMoney(track.price, plan.currency, plan.customRates);
                                return (
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    ≈ {localStr}
                                  </div>
                                );
                              })()}
                            </div>
                          )}
                        </td>
                        {plan.drivers.map((drv) => {
                          const status = track
                            ? getItemStatus(plan, drv.id, track)
                            : 'missing';
                          return (
                            <td key={drv.id} className="py-3 px-3 text-center">
                              <StatusButton
                                status={status}
                                isBase={track?.isBase}
                                compact
                                onClick={() => track && onCycleOwnership(drv.id, track.id)}
                              />
                            </td>
                          );
                        })}
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                          <span
                            className={
                              allReady
                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-slate-300'
                            }
                          >
                            {readyCount}/{plan.drivers.length}
                          </span>
                        </td>
                        <td className="py-3 pl-2 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditWeek(week)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="Editar fecha de carrera"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingWeek(week)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              title="Eliminar fecha de carrera"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {weekCars.map((car) => (
                        <tr
                          key={`${week.week}-car-${car.id}`}
                          className="bg-slate-50/50 dark:bg-[#0F141D]/70 hover:bg-slate-100/60 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="py-2 pl-5 pr-3 text-right text-slate-400">
                            <Car className="w-3.5 h-3.5 inline-block" aria-hidden="true" />
                          </td>
                          <td className="py-2 px-3 text-[11px] text-slate-400 whitespace-nowrap">
                            Vehículo
                          </td>
                          <td className="py-2 px-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                            {car.name}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {car.isBase ? 'Base' : formatOfficialUsd(car.price)}
                          </td>
                          {plan.drivers.map((drv) => {
                            const carStatus = getItemStatus(plan, drv.id, car);
                            return (
                              <td key={drv.id} className="py-2 px-3 text-center">
                                <StatusButton
                                  status={carStatus}
                                  isBase={car.isBase}
                                  compact
                                  onClick={() => onCycleOwnership(drv.id, car.id)}
                                />
                              </td>
                            );
                          })}
                          <td colSpan={2} className="py-2 pr-5" />
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add / Edit Race Date Modal */}
      {editingWeek && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-week-title"
        >
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <h3
                id="edit-week-title"
                className="font-display text-2xl font-bold text-slate-900 dark:text-white"
              >
                {isAddingWeek ? 'Añadir fecha de carrera' : 'Editar fecha de carrera'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingWeek(null);
                  setIsAddingWeek(false);
                }}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWeek} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Día de carrera (referencia)
                  </label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Configuración / Layout
                  </label>
                  <input
                    type="text"
                    value={editLayout}
                    onChange={(e) => setEditLayout(e.target.value)}
                    placeholder="Ej. Grand Prix"
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Circuito (opcional)
                </label>
                <select
                  value={editTrackId}
                  onChange={(e) => setEditTrackId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                >
                  <option value="">
                    {tracks.length === 0
                      ? 'Sin circuitos aún (añádelos en Catálogo)'
                      : 'Sin circuito asignado'}
                  </option>
                  {tracks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.shortName} ({t.isBase ? 'Base' : formatOfficialUsd(t.price)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Vehículos para esta fecha ({editCarIds.length})
                  </label>
                  {editCarIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setEditCarIds([])}
                      className="text-[11px] text-slate-500 hover:text-[#E12D39] cursor-pointer"
                    >
                      Limpiar selección
                    </button>
                  )}
                </div>
                {cars.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-1.5">
                    Aún no hay autos en el catálogo. Añádelos en la pestaña Catálogo.
                  </p>
                ) : (
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/70 bg-slate-50 dark:bg-[#0B0E14]">
                    {cars.map((car) => {
                      const checked = editCarIds.includes(car.id);
                      return (
                        <label
                          key={car.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800/40"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleEditCar(car.id)}
                              className="rounded border-slate-300 text-[#E12D39] focus:ring-[#E12D39]"
                            />
                            <span className="truncate">{car.name}</span>
                          </span>
                          <span className="font-mono text-slate-500 shrink-0">
                            {car.isBase ? 'Base' : formatOfficialUsd(car.price)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Si seleccionas uno o más, se tomarán en cuenta para calcular si cada piloto puede correr esta fecha y su carrito.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Nota o recordatorio de compra (opcional)
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Ej. Comprar antes del viernes 21:00"
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                />
              </div>

              <div className="pt-2 flex items-center justify-between gap-2">
                {!isAddingWeek ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = editingWeek;
                      setEditingWeek(null);
                      setIsAddingWeek(false);
                      setDeletingWeek(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Eliminar fecha</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWeek(null);
                      setIsAddingWeek(false);
                    }}
                    className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isAddingWeek ? 'Añadir fecha' : 'Guardar cambios'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Series Modal */}
      {seriesModal}

      <ConfirmDialog
        open={Boolean(deletingSeries)}
        title={`¿Eliminar la serie "${deletingSeries?.shortName ?? ''}"?`}
        description="Se eliminará esta serie y sus fechas de carrera para todo el equipo. Los circuitos y autos seguirán en tu catálogo."
        onCancel={() => setDeletingSeries(null)}
        onConfirm={() => {
          if (deletingSeries) {
            onDeleteSeries(deletingSeries.id);
          }
          setDeletingSeries(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingWeek)}
        title={`¿Eliminar la fecha del ${formatShortDate(deletingWeek?.startDate ?? '')}?`}
        description="Se quitará este día de carrera de la serie para todo el equipo. El circuito seguirá en tu catálogo."
        onCancel={() => setDeletingWeek(null)}
        onConfirm={() => {
          if (deletingWeek && activeSeries) {
            onUpdateSeries({
              ...activeSeries,
              weeks: activeSeries.weeks.filter((w) => w.week !== deletingWeek.week),
            });
          }
          setDeletingWeek(null);
        }}
      />
    </div>
  );
};
