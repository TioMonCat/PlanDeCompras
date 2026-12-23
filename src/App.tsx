import React, { useEffect, useMemo, useState } from 'react';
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
  decodePlanFromHash,
  encodePlanToHash,
  formatDriverLocalMoney,
  formatOfficialUsd,
  getDriverCurrency,
} from './utils/calculations';
import { CalendarView } from './components/CalendarView';
import { DriversView } from './components/DriversView';
import { CatalogView } from './components/CatalogView';
import { GithubSyncView } from './components/GithubSyncView';

type TabId = 'calendar' | 'drivers' | 'catalog' | 'github';

const STORAGE_KEY = 'apexplan_iracing_v2';
const THEME_KEY = 'apexplan_theme_v1';

const NEXT_STATUS: Record<OwnershipStatus, OwnershipStatus> = {
  missing: 'planned',
  planned: 'owned',
  owned: 'missing',
};

function loadInitialPlan(): { plan: SeasonPlan; fromHash: boolean } {
  if (typeof window !== 'undefined') {
    const hash = window.location.hash;
    if (hash.startsWith('#plan=')) {
      const decoded = decodePlanFromHash(hash.slice('#plan='.length));
      if (decoded) {
        return { plan: decoded, fromHash: true };
      }
    }
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as SeasonPlan;
        if (parsed && Array.isArray(parsed.drivers) && Array.isArray(parsed.series)) {
          return { plan: parsed, fromHash: false };
        }
      }
    } catch {
      // ignore corrupted local storage
    }
  }
  return { plan: DEFAULT_SEASON_PLAN, fromHash: false };
}

export function App() {
  const initial = useMemo(() => loadInitialPlan(), []);
  const [plan, setPlan] = useState<SeasonPlan>(initial.plan);
  const [activeTab, setActiveTab] = useState<TabId>('calendar');
  const [activeSeriesId, setActiveSeriesId] = useState<string>(
    initial.plan.series[0]?.id ?? ''
  );
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved) return saved === 'dark';
    return false;
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sharedBannerVisible, setSharedBannerVisible] = useState(initial.fromHash);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Try loading repo-committed season-plan.json if user has no local edits or hash link
  useEffect(() => {
    if (initial.fromHash) return;
    const hasLocal = Boolean(window.localStorage.getItem(STORAGE_KEY));
    if (hasLocal) return;

    fetch('./season-plan.json', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SeasonPlan | null) => {
        if (data && Array.isArray(data.drivers) && Array.isArray(data.series)) {
          setPlan(data);
          if (data.series[0]?.id) {
            setActiveSeriesId(data.series[0].id);
          }
        }
      })
      .catch(() => {
        // fallback cleanly to bundled DEFAULT_SEASON_PLAN
      });
  }, [initial.fromHash]);

  // Persist edits locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(plan));
    } catch {
      // ignore quota errors
    }
  }, [plan]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  };

  const activeSeries =
    plan.series.find((s) => s.id === activeSeriesId) ?? plan.series[0];

  const sidebarSummaries = useMemo(
    () => plan.drivers.map((d) => computeDriverSummary(plan, d, activeSeries ?? null)),
    [plan, activeSeries]
  );

  const handleCycleOwnership = (driverId: string, itemId: string) => {
    const item = plan.catalog.find((c) => c.id === itemId);
    if (!item || item.isBase) return;

    setPlan((prev) => {
      const driverMap = prev.ownership[driverId] ?? {};
      const current: OwnershipStatus = driverMap[itemId] ?? 'missing';
      const next = NEXT_STATUS[current];
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        ownership: {
          ...prev.ownership,
          [driverId]: {
            ...driverMap,
            [itemId]: next,
          },
        },
      };
    });
  };

  const handleSetOwnership = (
    driverId: string,
    itemId: string,
    status: OwnershipStatus
  ) => {
    setPlan((prev) => {
      const driverMap = prev.ownership[driverId] ?? {};
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        ownership: {
          ...prev.ownership,
          [driverId]: {
            ...driverMap,
            [itemId]: status,
          },
        },
      };
    });
  };

  const handleUpdateWeek = (
    seriesId: string,
    weekNum: number,
    updated: Partial<ScheduleWeek>
  ) => {
    setPlan((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      series: prev.series.map((s) =>
        s.id !== seriesId
          ? s
          : {
              ...s,
              weeks: s.weeks.map((w) =>
                w.week === weekNum ? { ...w, ...updated } : w
              ),
            }
      ),
    }));
    showToast(`Semana ${String(weekNum).padStart(2, '0')} actualizada`);
  };

  const handleAddSeries = (series: RacingSeries) => {
    setPlan((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      series: [...prev.series, series],
    }));
    showToast(`Serie "${series.shortName}" añadida`);
  };

  const handleAddDriver = (driver: Driver) => {
    setPlan((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      drivers: [...prev.drivers, driver],
      ownership: {
        ...prev.ownership,
        [driver.id]: {},
      },
    }));
    showToast(`${driver.name} añadido al equipo`);
  };

  const handleUpdateDriver = (driverId: string, patch: Partial<Driver>) => {
    setPlan((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      drivers: prev.drivers.map((d) =>
        d.id === driverId ? { ...d, ...patch } : d
      ),
    }));
  };

  const handleRemoveDriver = (driverId: string) => {
    setPlan((prev) => {
      const nextOwnership = { ...prev.ownership };
      delete nextOwnership[driverId];
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        drivers: prev.drivers.filter((d) => d.id !== driverId),
        ownership: nextOwnership,
      };
    });
    showToast('Piloto eliminado del equipo');
  };

  const handleAddCatalogItem = (item: ContentItem) => {
    setPlan((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      catalog: [item, ...prev.catalog],
    }));
    showToast(`"${item.shortName}" añadido al catálogo`);
  };

  const handleReplacePlan = (nextPlan: SeasonPlan) => {
    setPlan(nextPlan);
    if (nextPlan.series[0]?.id) {
      setActiveSeriesId(nextPlan.series[0].id);
    }
    showToast('Plan sincronizado correctamente');
  };

  const handleUpdatePlanMeta = (patch: Partial<SeasonPlan>) => {
    setPlan((prev) => ({
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleResetDefault = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    if (window.location.hash.startsWith('#plan=')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    setPlan(DEFAULT_SEASON_PLAN);
    setActiveSeriesId(DEFAULT_SEASON_PLAN.series[0].id);
    showToast('Plantilla original restaurada');
  };

  const handleQuickShareLink = async () => {
    const encoded = encodePlanToHash(plan);
    const fullUrl = `${window.location.origin}${window.location.pathname}#plan=${encoded}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      showToast('Enlace del equipo copiado al portapapeles');
    } catch {
      showToast('Abre "GitHub y Equipo" para copiar el enlace');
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
    showToast('season-plan.json descargado para GitHub');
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
      label: 'GitHub y Equipo',
      icon: <GitBranch className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
  ];

  const activeBreadcrumbLabel =
    navItems.find((n) => n.id === activeTab)?.label ?? 'Calendario';

  return (
    <div className="min-h-screen flex bg-[#F8F9FB] dark:bg-[#0B0E14] text-[#0F1419] dark:text-[#F1F5F9] transition-colors duration-150">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141D] sticky top-0 h-screen">
        {/* Single-Element Brand Zone */}
        <div className="h-16 px-6 flex items-center border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E12D39] rounded"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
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

        {/* Navigation Links */}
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

        {/* Live Squad Budget Summary in Sidebar */}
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
                          {sum.readyWeeksWithPlanned}/12 sem. · {drvCurrency}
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

        {/* Sidebar Footer: Theme Toggle */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-slate-500" aria-hidden="true" />
              )}
              <span>{darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Contextual Top Bar */}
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

            <nav
              aria-label="Ruta actual"
              className="flex items-center gap-2 text-sm min-w-0"
            >
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {plan.teamName}
              </span>
              <span className="text-slate-400" aria-hidden="true">
                /
              </span>
              <span className="text-slate-600 dark:text-slate-400 truncate">
                {activeBreadcrumbLabel}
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
              <span>Compartir</span>
            </button>

            <button
              type="button"
              onClick={handleQuickExportJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Exportar JSON</span>
            </button>
          </div>
        </header>

        {/* Shared URL Banner */}
        {sharedBannerVisible && (
          <div className="bg-slate-900 text-white dark:bg-slate-800 px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-4 text-xs">
            <span>
              Cargaste el calendario compartido de <strong>{plan.teamName}</strong>. Tus cambios se guardan localmente hasta que exportes el JSON o compartas un nuevo enlace.
            </span>
            <button
              type="button"
              onClick={() => setSharedBannerVisible(false)}
              className="p-1 rounded hover:bg-white/10 shrink-0 cursor-pointer"
              aria-label="Cerrar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active View Canvas */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {activeTab === 'calendar' && (
            <CalendarView
              plan={plan}
              activeSeriesId={activeSeriesId}
              onSelectSeries={setActiveSeriesId}
              onCycleOwnership={handleCycleOwnership}
              onUpdateWeek={handleUpdateWeek}
              onAddSeries={handleAddSeries}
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
            />
          )}

          {activeTab === 'github' && (
            <GithubSyncView
              plan={plan}
              activeSeries={activeSeries ?? null}
              onReplacePlan={handleReplacePlan}
              onUpdatePlanMeta={handleUpdatePlanMeta}
              onResetDefault={handleResetDefault}
            />
          )}
        </main>

        {/* Quiet Minimal Footer */}
        <footer className="border-t border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 py-4 text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            ApexPlan · Organizador colaborativo de temporada iRacing
          </span>
          <span>
            Precios oficiales en USD · Cada piloto puede elegir su moneda local y tasa de cambio
          </span>
        </footer>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
        >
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
                  handleQuickShareLink();
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Link2 className="w-4 h-4" />
                <span>Copiar enlace del equipo</span>
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((prev) => !prev)}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{darkMode ? 'Modo claro' : 'Modo oscuro'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Bottom-Right Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-lg"
        >
          <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
