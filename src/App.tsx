import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  CalendarDays,
  Users,
  Map,
  GitBranch,
  Sun,
  Moon,
  Download,
  Link2,
  Check,
  Menu,
  X,
  LogOut,
  Cloud,
  AlertCircle,
} from 'lucide-react';
import {
  ContentItem,
  Driver,
  OwnershipStatus,
  RacingSeries,
  ScheduleWeek,
  SeasonPlan,
} from './types/iracing';
import { DEFAULT_SEASON_PLAN } from './data/defaultSeasonPlan';
import {
  computeDriverSummary,
  formatDriverLocalMoney,
  formatOfficialUsd,
  getDriverCurrency,
} from './utils/calculations';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import {
  clearTeamData,
  deleteCatalogItem,
  deleteDriver,
  deleteSeries,
  ensureTeamDocument,
  getActiveTeamId,
  importPlanIntoFirestore,
  saveTeamMeta,
  subscribeToTeam,
  TeamMetaSnapshot,
  upsertCatalogItem,
  upsertDriver,
  upsertOwnership,
  upsertSeries,
} from './services/firestoreSync';
import { CalendarView } from './components/CalendarView';
import { DriversView } from './components/DriversView';
import { CatalogView } from './components/CatalogView';
import { GithubSyncView } from './components/GithubSyncView';
import heroPitwallTrackImg from './assets/images/hero_pitwall_track_1797993333342.jpg';

type TabId = 'calendar' | 'drivers' | 'catalog' | 'github';

const THEME_KEY = 'apexplan_theme_v1';

const NEXT_STATUS: Record<OwnershipStatus, OwnershipStatus> = {
  missing: 'planned',
  planned: 'owned',
  owned: 'missing',
};

export function App() {
  const teamId = useMemo(() => getActiveTeamId(), []);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncReady, setSyncReady] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [meta, setMeta] = useState<TeamMetaSnapshot | null>(null);
  const [plan, setPlan] = useState<SeasonPlan>(DEFAULT_SEASON_PLAN);
  const [activeTab, setActiveTab] = useState<TabId>('calendar');
  const [activeSeriesId, setActiveSeriesId] = useState<string>('');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === 'dark';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Debounce refs so typing never triggers rapid Firestore writes
  const metaRef = useRef<TeamMetaSnapshot | null>(null);
  const metaTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const pendingMetaPatchRef = useRef<Partial<SeasonPlan>>({});
  const driverTimersRef = useRef<Record<string, number>>({});
  const pendingDriverRef = useRef<Record<string, Driver>>({});

  useEffect(() => {
    metaRef.current = meta;
  }, [meta]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setSyncReady(false);
        setMeta(null);
      }
    });
    return unsubscribe;
  }, []);

  // Real-time Firestore subscriptions (only once auth is ready & signed in)
  useEffect(() => {
    if (!authReady || !user) return;

    let cancelled = false;
    let unsub: (() => void) | null = null;

    const startSync = async () => {
      try {
        await ensureTeamDocument(teamId, user.uid, user.displayName ?? user.email ?? '');
        if (cancelled) return;
        unsub = subscribeToTeam(teamId, {
          onMeta: (nextMeta) => {
            setMeta(nextMeta);
            setPlan((prev) => ({
              ...prev,
              teamName: nextMeta.teamName,
              seasonName: nextMeta.seasonName,
              currency: nextMeta.currency,
              customRates: nextMeta.customRates,
              updatedBy: nextMeta.updatedBy,
              updatedAt: nextMeta.updatedAt,
            }));
            setSyncReady(true);
          },
          onDrivers: (drivers) => {
            setPlan((prev) => ({ ...prev, drivers }));
          },
          onCatalog: (catalog) => {
            setPlan((prev) => ({ ...prev, catalog }));
          },
          onSeries: (series) => {
            setPlan((prev) => ({ ...prev, series }));
            setActiveSeriesId((current) => {
              if (current && series.some((s) => s.id === current)) return current;
              return series[0]?.id ?? '';
            });
          },
          onOwnership: (ownership) => {
            setPlan((prev) => ({ ...prev, ownership }));
          },
          onError: () => {
            showToast('Error de sincronización con la nube', 'error');
          },
        });
      } catch (err) {
        console.error('Failed to connect Firestore room:', err);
        setAuthError(
          'No se pudo conectar con la base de datos en tiempo real. Verifica tu conexión o recarga la página.'
        );
      }
    };

    void startSync();

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [authReady, user, teamId]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, type === 'error' ? 5000 : 2600);
  };

  const describeWriteError = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : '';
    if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
      return 'Sin permisos para guardar o eliminar. Verifica tu sesión de Google.';
    }
    return fallback;
  };

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      console.error('Google sign-in error:', error);
      setAuthError(
        'No se pudo iniciar sesión con Google. Si estás en GitHub Pages, verifica que tu dominio esté autorizado en Firebase.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await signOutUser();
    setPlan(DEFAULT_SEASON_PLAN);
    setActiveSeriesId('');
  };

  const activeSeries =
    plan.series.find((s) => s.id === activeSeriesId) ?? plan.series[0];

  const sidebarSummaries = useMemo(
    () => plan.drivers.map((d) => computeDriverSummary(plan, d, activeSeries ?? null)),
    [plan, activeSeries]
  );

  // --- Real-Time Firestore Mutations ---
  const handleCycleOwnership = async (driverId: string, itemId: string) => {
    if (!user) return;
    const item = plan.catalog.find((c) => c.id === itemId);
    if (!item || item.isBase) return;

    const current: OwnershipStatus = plan.ownership[driverId]?.[itemId] ?? 'missing';
    const next = NEXT_STATUS[current];

    // Optimistic update for zero-latency feel
    setPlan((prev) => ({
      ...prev,
      ownership: {
        ...prev.ownership,
        [driverId]: {
          ...(prev.ownership[driverId] ?? {}),
          [itemId]: next,
        },
      },
    }));

    try {
      await upsertOwnership(teamId, driverId, itemId, next, user.uid);
    } catch (err) {
      setPlan((prev) => ({
        ...prev,
        ownership: {
          ...prev.ownership,
          [driverId]: {
            ...(prev.ownership[driverId] ?? {}),
            [itemId]: current,
          },
        },
      }));
      showToast(describeWriteError(err, 'No se pudo actualizar el estado.'), 'error');
    }
  };

  const handleSetOwnership = async (
    driverId: string,
    itemId: string,
    status: OwnershipStatus
  ) => {
    if (!user) return;
    const previous: OwnershipStatus = plan.ownership[driverId]?.[itemId] ?? 'missing';
    setPlan((prev) => ({
      ...prev,
      ownership: {
        ...prev.ownership,
        [driverId]: {
          ...(prev.ownership[driverId] ?? {}),
          [itemId]: status,
        },
      },
    }));
    try {
      await upsertOwnership(teamId, driverId, itemId, status, user.uid);
    } catch (err) {
      setPlan((prev) => ({
        ...prev,
        ownership: {
          ...prev.ownership,
          [driverId]: {
            ...(prev.ownership[driverId] ?? {}),
            [itemId]: previous,
          },
        },
      }));
      showToast(describeWriteError(err, 'No se pudo actualizar el estado.'), 'error');
    }
  };

  const handleUpdateWeek = async (
    seriesId: string,
    weekNum: number,
    updated: Partial<ScheduleWeek>
  ) => {
    if (!user) return;
    const target = plan.series.find((s) => s.id === seriesId);
    if (!target) return;
    const prevSeries = target;
    const nextSeries: RacingSeries = {
      ...target,
      weeks: target.weeks.map((w) =>
        w.week === weekNum ? { ...w, ...updated } : w
      ),
    };
    setPlan((prev) => ({
      ...prev,
      series: prev.series.map((s) => (s.id === seriesId ? nextSeries : s)),
    }));
    try {
      await upsertSeries(teamId, nextSeries, user.uid);
      showToast('Fecha de carrera actualizada');
    } catch (err) {
      setPlan((prev) => ({
        ...prev,
        series: prev.series.map((s) => (s.id === seriesId ? prevSeries : s)),
      }));
      showToast(describeWriteError(err, 'No se pudo guardar la fecha de carrera.'), 'error');
    }
  };

  const handleAddSeries = async (series: RacingSeries) => {
    if (!user) return;
    const prevSeriesId = activeSeriesId;
    setPlan((prev) => ({
      ...prev,
      series: [...prev.series, series],
    }));
    try {
      await upsertSeries(teamId, series, user.uid);
      showToast(`Serie "${series.shortName}" guardada en tiempo real`);
    } catch (err) {
      setPlan((prev) => ({
        ...prev,
        series: prev.series.filter((s) => s.id !== series.id),
      }));
      setActiveSeriesId(prevSeriesId);
      showToast(describeWriteError(err, 'No se pudo crear la serie.'), 'error');
    }
  };

  const handleUpdateSeries = async (series: RacingSeries) => {
    if (!user) return;
    const prevTarget = plan.series.find((s) => s.id === series.id);
    setPlan((prev) => ({
      ...prev,
      series: prev.series.map((s) => (s.id === series.id ? series : s)),
    }));
    try {
      await upsertSeries(teamId, series, user.uid);
      showToast(`Cambios guardados en "${series.shortName}"`);
    } catch (err) {
      if (prevTarget) {
        setPlan((prev) => ({
          ...prev,
          series: prev.series.map((s) => (s.id === series.id ? prevTarget : s)),
        }));
      }
      showToast(describeWriteError(err, 'No se pudieron guardar los cambios de la serie.'), 'error');
    }
  };

  const handleDeleteSeries = async (seriesId: string) => {
    if (!user) return;
    const removed = plan.series.find((s) => s.id === seriesId);
    const prevActiveId = activeSeriesId;
    const remaining = plan.series.filter((s) => s.id !== seriesId);
    setPlan((prev) => ({
      ...prev,
      series: prev.series.filter((s) => s.id !== seriesId),
    }));
    if (activeSeriesId === seriesId) {
      setActiveSeriesId(remaining[0]?.id ?? '');
    }
    try {
      await deleteSeries(teamId, seriesId);
      showToast('Serie eliminada');
    } catch (err) {
      if (removed) {
        setPlan((prev) => ({
          ...prev,
          series: prev.series.some((s) => s.id === removed.id)
            ? prev.series
            : [...prev.series, removed],
        }));
        setActiveSeriesId(prevActiveId);
      }
      showToast(describeWriteError(err, 'No se pudo eliminar la serie.'), 'error');
    }
  };

  const handleAddDriver = async (driver: Driver) => {
    if (!user) return;
    setPlan((prev) => ({
      ...prev,
      drivers: [...prev.drivers, driver],
    }));
    try {
      await upsertDriver(teamId, driver, user.uid);
      showToast(`${driver.name} añadido para todo el equipo`);
    } catch (err) {
      setPlan((prev) => ({
        ...prev,
        drivers: prev.drivers.filter((d) => d.id !== driver.id),
      }));
      showToast(describeWriteError(err, 'No se pudo añadir el piloto.'), 'error');
    }
  };

  const handleUpdateDriver = (driverId: string, patch: Partial<Driver>) => {
    if (!user) return;
    const existing =
      pendingDriverRef.current[driverId] ??
      plan.drivers.find((d) => d.id === driverId);
    if (!existing) return;
    const merged: Driver = { ...existing, ...patch };

    setPlan((prev) => ({
      ...prev,
      drivers: prev.drivers.map((d) => (d.id === driverId ? merged : d)),
    }));

    pendingDriverRef.current[driverId] = merged;
    if (driverTimersRef.current[driverId]) {
      window.clearTimeout(driverTimersRef.current[driverId]);
    }
    driverTimersRef.current[driverId] = window.setTimeout(() => {
      const latest = pendingDriverRef.current[driverId];
      if (latest) {
        delete pendingDriverRef.current[driverId];
        upsertDriver(teamId, latest, user.uid).catch((err) => {
          showToast(describeWriteError(err, 'No se pudo actualizar el piloto.'), 'error');
        });
      }
    }, 650);
  };

  const handleRemoveDriver = async (driverId: string) => {
    if (!user) return;
    if (driverTimersRef.current[driverId]) {
      window.clearTimeout(driverTimersRef.current[driverId]);
      delete driverTimersRef.current[driverId];
    }
    delete pendingDriverRef.current[driverId];
    const removedDriver = plan.drivers.find((d) => d.id === driverId);
    const removedOwnership = plan.ownership[driverId];
    const relatedItemIds = Object.keys(removedOwnership ?? {});

    setPlan((prev) => {
      const nextOwn = { ...prev.ownership };
      delete nextOwn[driverId];
      return {
        ...prev,
        drivers: prev.drivers.filter((d) => d.id !== driverId),
        ownership: nextOwn,
      };
    });

    try {
      await deleteDriver(teamId, driverId, relatedItemIds);
      showToast('Piloto eliminado');
    } catch (err) {
      if (removedDriver) {
        setPlan((prev) => ({
          ...prev,
          drivers: prev.drivers.some((d) => d.id === removedDriver.id)
            ? prev.drivers
            : [...prev.drivers, removedDriver],
          ownership: removedOwnership
            ? { ...prev.ownership, [driverId]: removedOwnership }
            : prev.ownership,
        }));
      }
      showToast(describeWriteError(err, 'No se pudo eliminar el piloto.'), 'error');
    }
  };

  const handleAddCatalogItem = async (item: ContentItem) => {
    if (!user) return;
    setPlan((prev) => ({
      ...prev,
      catalog: [item, ...prev.catalog],
    }));
    try {
      await upsertCatalogItem(teamId, item, user.uid);
      showToast(`"${item.shortName}" guardado en tiempo real`);
    } catch (err) {
      setPlan((prev) => ({
        ...prev,
        catalog: prev.catalog.filter((c) => c.id !== item.id),
      }));
      showToast(describeWriteError(err, 'No se pudo añadir al catálogo.'), 'error');
    }
  };

  const handleUpdateCatalogItem = async (item: ContentItem) => {
    if (!user) return;
    const prevItem = plan.catalog.find((c) => c.id === item.id);
    setPlan((prev) => ({
      ...prev,
      catalog: prev.catalog.map((c) => (c.id === item.id ? item : c)),
    }));
    try {
      await upsertCatalogItem(teamId, item, user.uid);
      showToast(`"${item.shortName}" actualizado`);
    } catch (err) {
      if (prevItem) {
        setPlan((prev) => ({
          ...prev,
          catalog: prev.catalog.map((c) => (c.id === item.id ? prevItem : c)),
        }));
      }
      showToast(describeWriteError(err, 'No se pudo actualizar el elemento.'), 'error');
    }
  };

  const handleDeleteCatalogItem = async (itemId: string) => {
    if (!user) return;
    const prevCatalog = plan.catalog;
    const prevSeries = plan.series;
    const prevOwnership = plan.ownership;
    const relatedDriverIds = Object.keys(plan.ownership);

    const affectedSeries: RacingSeries[] = [];
    const nextSeries = plan.series.map((s) => {
      const hasCar = s.carIds.includes(itemId);
      const hasTrack = s.weeks.some((w) => w.trackId === itemId);
      const hasWeekCar = s.weeks.some((w) => (w.carIds ?? []).includes(itemId));
      if (!hasCar && !hasTrack && !hasWeekCar) return s;
      const cleaned: RacingSeries = {
        ...s,
        carIds: s.carIds.filter((id) => id !== itemId),
        weeks: s.weeks.map((w) => ({
          ...w,
          trackId: w.trackId === itemId ? '' : w.trackId,
          ...(w.carIds
            ? { carIds: w.carIds.filter((id) => id !== itemId) }
            : {}),
        })),
      };
      affectedSeries.push(cleaned);
      return cleaned;
    });

    setPlan((prev) => {
      const nextOwn: SeasonPlan['ownership'] = {};
      for (const [drvId, map] of Object.entries(prev.ownership)) {
        const copy = { ...map };
        delete copy[itemId];
        nextOwn[drvId] = copy;
      }
      return {
        ...prev,
        catalog: prev.catalog.filter((c) => c.id !== itemId),
        series: nextSeries,
        ownership: nextOwn,
      };
    });

    try {
      await deleteCatalogItem(teamId, itemId, relatedDriverIds);
      await Promise.all(
        affectedSeries.map((ser) => upsertSeries(teamId, ser, user.uid))
      );
      showToast('Contenido eliminado del catálogo');
    } catch (err) {
      setPlan((prev) => ({
        ...prev,
        catalog: prevCatalog,
        series: prevSeries,
        ownership: prevOwnership,
      }));
      showToast(describeWriteError(err, 'No se pudo eliminar del catálogo.'), 'error');
    }
  };

  const handleReplacePlan = async (nextPlan: SeasonPlan) => {
    if (!user || !meta) return;
    setPlan(nextPlan);
    if (nextPlan.series[0]?.id) setActiveSeriesId(nextPlan.series[0].id);
    await importPlanIntoFirestore(teamId, meta, nextPlan, user.uid);
    showToast('Plan importado y sincronizado para todos');
  };

  const handleUpdatePlanMeta = (patch: Partial<SeasonPlan>) => {
    if (!user || !metaRef.current) return;
    setPlan((prev) => ({ ...prev, ...patch }));
    pendingMetaPatchRef.current = { ...pendingMetaPatchRef.current, ...patch };
    if (metaTimerRef.current) {
      window.clearTimeout(metaTimerRef.current);
    }
    metaTimerRef.current = window.setTimeout(() => {
      const latestMeta = metaRef.current;
      const toSave = pendingMetaPatchRef.current;
      pendingMetaPatchRef.current = {};
      if (!latestMeta) return;
      saveTeamMeta(
        teamId,
        latestMeta,
        {
          teamName: toSave.teamName,
          seasonName: toSave.seasonName,
          currency: toSave.currency,
          customRates: toSave.customRates,
          updatedBy: toSave.updatedBy ?? (user.displayName ?? user.email ?? ''),
        },
        user.uid
      ).catch((err) => {
        showToast(describeWriteError(err, 'No se pudieron guardar los ajustes.'), 'error');
      });
    }, 900);
  };

  const handleResetDefault = async () => {
    if (!user || !meta) return;
    await clearTeamData(teamId);
    await saveTeamMeta(
      teamId,
      meta,
      {
        teamName: 'Mi Equipo',
        seasonName: 'Nueva Temporada',
        currency: 'USD',
        customRates: {},
        updatedBy: user.displayName ?? user.email ?? '',
      },
      user.uid
    );
    setActiveSeriesId('');
    showToast('Sala limpiada para todos');
  };

  const handleQuickShareLink = async () => {
    const url = new URL(window.location.href);
    url.hash = '';
    if (teamId !== 'main-team') {
      url.searchParams.set('team', teamId);
    }
    try {
      await navigator.clipboard.writeText(url.toString());
      showToast('Enlace permanente copiado (siempre actualizado)');
    } catch {
      showToast('Copia la URL de tu navegador para compartirla');
    }
  };

  const handleQuickExportJson = () => {
    const payload = JSON.stringify(
      { ...plan, updatedAt: new Date().toISOString() },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'season-plan.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Respaldo season-plan.json descargado');
  };

  const navItems: { id: TabId; label: string; icon: React.ReactNode }[] = [
    {
      id: 'calendar',
      label: 'Calendario',
      icon: <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'drivers',
      label: 'Pilotos y Compras',
      icon: <Users className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'catalog',
      label: 'Catálogo',
      icon: <Map className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'github',
      label: 'Ajustes y Respaldo',
      icon: <GitBranch className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
  ];

  // Loading auth gate
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F9FB] dark:bg-[#0B0E14]">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Conectando con ApexPlan...
        </p>
      </div>
    );
  }

  // Editorial Google Sign-In Gate (Real-Time Shared Workspace)
  if (!user) {
    return (
      <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F8F9FB] dark:bg-[#0B0E14] text-[#0F1419] dark:text-[#F1F5F9]">
        <div className="lg:col-span-6 p-8 sm:p-12 lg:p-16 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect width="24" height="24" rx="5" fill="#E12D39" />
                <path
                  d="M6.5 17.5L11.8 6.5H14.5L17.5 17.5H14.7L14.1 15H10.1L9.2 17.5H6.5ZM10.9 12.8H13.5L12.6 9.3L10.9 12.8Z"
                  fill="#FFFFFF"
                />
              </svg>
              <span className="font-display text-2xl font-bold tracking-tight">ApexPlan</span>
            </div>

            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label="Cambiar tema"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div className="max-w-md space-y-6 my-12">
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Sincronización en tiempo real · Mismo enlace para todos
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.03] [text-wrap:balance]">
                Organiza tus compras de iRacing en equipo
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Inicia sesión con tu cuenta de Google para entrar al calendario compartido. Cada compra, circuito o moneda que edites se actualiza al instante para todos los demás sin generar enlaces nuevos.
              </p>
            </div>

            {authError && (
              <div className="px-4 py-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={signingIn}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>{signingIn ? 'Abriendo Google...' : 'Continuar con Google'}</span>
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sala activa: <span className="font-mono text-slate-700 dark:text-slate-300">{teamId}</span> · Funciona tanto en GitHub Pages como en local
          </p>
        </div>

        <div className="hidden lg:block lg:col-span-6 relative bg-[#0B0E14] min-h-[420px]">
          {!heroImgFailed ? (
            <img
              src={heroPitwallTrackImg}
              alt="Automóvil GT3 saliendo del pit lane en circuito"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-900 to-[#2A1216]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14]/80 via-[#0B0E14]/20 to-transparent" />
        </div>
      </div>
    );
  }

  const activeBreadcrumbLabel =
    navItems.find((n) => n.id === activeTab)?.label ?? 'Calendario';

  return (
    <div className="min-h-screen flex bg-[#F8F9FB] dark:bg-[#0B0E14] text-[#0F1419] dark:text-[#F1F5F9] transition-colors duration-150">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141D] sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E12D39] rounded"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
              <rect width="24" height="24" rx="5" fill="#E12D39" />
              <path
                d="M6.5 17.5L11.8 6.5H14.5L17.5 17.5H14.7L14.1 15H10.1L9.2 17.5H6.5ZM10.9 12.8H13.5L12.6 9.3L10.9 12.8Z"
                fill="#FFFFFF"
              />
            </svg>
            <span className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              ApexPlan
            </span>
          </button>
        </div>

        <nav className="p-4 space-y-1" aria-label="Navegación principal">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E12D39] ${
                  isActive
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Live Squad Budget Summary */}
        <div className="mt-2 mx-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex-1 overflow-y-auto">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Carrito por piloto
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              {activeSeries?.shortName}
            </span>
          </div>
          <div className="space-y-2.5">
            {sidebarSummaries.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 py-1">
                Sin pilotos todavía. Añade uno en <span className="font-medium">Pilotos y Compras</span>.
              </p>
            ) : (
              sidebarSummaries.map((sum) => {
                const drvCurrency = getDriverCurrency(sum.driver, plan.currency);
                const showUsdSub =
                  drvCurrency !== 'USD' ||
                  Boolean(sum.driver.taxRatePercent && sum.driver.taxRatePercent > 0);
                return (
                  <button
                    key={sum.driver.id}
                    type="button"
                    onClick={() => setActiveTab('drivers')}
                    className="w-full text-left flex items-center justify-between gap-2 py-1.5 px-2 -mx-2 rounded-lg hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-full text-[10px] font-bold text-white inline-flex items-center justify-center shrink-0"
                        style={{ backgroundColor: sum.driver.color }}
                      >
                        {sum.driver.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <span className="block text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {sum.driver.name}
                        </span>
                        <span className="block text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {activeSeries
                            ? `${sum.readyWeeksWithPlanned}/${activeSeries.weeks.length} fechas`
                            : 'Sin serie'}{' '}
                          · {drvCurrency}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="block font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {formatDriverLocalMoney(sum.plannedTotal, sum.driver, plan)}
                      </span>
                      {showUsdSub && (
                        <span className="block font-mono tabular-nums text-[10px] text-slate-400">
                          {formatOfficialUsd(sum.plannedTotal)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Sidebar Footer: Account + Theme */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName ?? 'Usuario'}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full shrink-0"
                />
              ) : (
                <span className="w-7 h-7 rounded-full bg-slate-800 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {(user.displayName ?? user.email ?? 'U').slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                {user.displayName ?? user.email}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión"
              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            className="w-full flex items-center gap-2 px-2 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {darkMode ? (
              <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-slate-500" aria-hidden="true" />
            )}
            <span>{darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 sticky top-0 z-30 bg-[#F8F9FB]/95 dark:bg-[#0B0E14]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Ruta actual" className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {plan.teamName}
              </span>
              <span className="text-slate-400" aria-hidden="true">
                /
              </span>
              <span className="text-slate-600 dark:text-slate-400 truncate">
                {activeBreadcrumbLabel}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 ml-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>{syncReady ? 'En vivo' : 'Sincronizando...'}</span>
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleQuickShareLink}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131822] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copiar enlace</span>
            </button>

            <button
              type="button"
              onClick={handleQuickExportJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Respaldar JSON</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {!syncReady ? (
            <div className="p-12 text-center rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Cargando sala compartida en tiempo real...
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'calendar' && (
                <CalendarView
                  plan={plan}
                  activeSeriesId={activeSeriesId}
                  onSelectSeries={setActiveSeriesId}
                  onCycleOwnership={handleCycleOwnership}
                  onUpdateWeek={handleUpdateWeek}
                  onAddSeries={handleAddSeries}
                  onUpdateSeries={handleUpdateSeries}
                  onDeleteSeries={handleDeleteSeries}
                />
              )}

              {activeTab === 'drivers' && (
                <DriversView
                  plan={plan}
                  activeSeriesId={activeSeriesId}
                  onAddDriver={handleAddDriver}
                  onUpdateDriver={handleUpdateDriver}
                  onRemoveDriver={handleRemoveDriver}
                  onSetOwnership={handleSetOwnership}
                />
              )}

              {activeTab === 'catalog' && (
                <CatalogView
                  plan={plan}
                  onCycleOwnership={handleCycleOwnership}
                  onAddCatalogItem={handleAddCatalogItem}
                  onUpdateCatalogItem={handleUpdateCatalogItem}
                  onDeleteCatalogItem={handleDeleteCatalogItem}
                />
              )}

              {activeTab === 'github' && (
                <GithubSyncView
                  plan={plan}
                  teamId={teamId}
                  activeSeries={activeSeries ?? null}
                  onReplacePlan={handleReplacePlan}
                  onUpdatePlanMeta={handleUpdatePlanMeta}
                  onResetDefault={handleResetDefault}
                />
              )}
            </>
          )}
        </main>

        <footer className="border-t border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 py-4 text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            ApexPlan · Sincronización en tiempo real · Sala: <span className="font-mono">{teamId}</span>
          </span>
          <span>
            Precios oficiales en USD · Cada piloto puede elegir su moneda local y tasa de cambio
          </span>
        </footer>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[82vw] bg-white dark:bg-[#0F141D] h-full flex flex-col border-r border-slate-200 dark:border-slate-800">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                ApexPlan
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                aria-label="Cerrar menú"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="p-4 space-y-1 flex-1">
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <button
                type="button"
                onClick={() => {
                  void handleQuickShareLink();
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Link2 className="w-4 h-4" />
                <span>Copiar enlace</span>
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((prev) => !prev)}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{darkMode ? 'Modo claro' : 'Modo oscuro'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleLogout();
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium shadow-lg max-w-sm ${
            toast.type === 'error'
              ? 'bg-rose-700 text-white'
              : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-200 shrink-0" />
          ) : (
            <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default App;
