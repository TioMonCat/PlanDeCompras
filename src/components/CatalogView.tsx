import React, { useMemo, useState } from 'react';
import { Search, Plus, X, MapPin, Car } from 'lucide-react';
import { ContentItem, ContentType, SeasonPlan } from '../types/iracing';
import {
  formatMoney,
  formatOfficialUsd,
  getCatalogUsageMap,
  getItemStatus,
} from '../utils/calculations';
import { StatusButton } from './StatusButton';

interface CatalogViewProps {
  plan: SeasonPlan;
  onCycleOwnership: (driverId: string, itemId: string) => void;
  onAddCatalogItem: (item: ContentItem) => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  plan,
  onCycleOwnership,
  onAddCatalogItem,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'track' | 'car' | 'paid'>('all');
  const [showAddModal, setShowAddModal] = useState(false);

  // New item form state
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [type, setType] = useState<ContentType>('track');
  const [price, setPrice] = useState('14.95');
  const [isBase, setIsBase] = useState(false);
  const [country, setCountry] = useState('');

  const usageMap = useMemo(() => getCatalogUsageMap(plan), [plan]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...plan.catalog]
      .filter((item) => {
        if (typeFilter === 'track' && item.type !== 'track') return false;
        if (typeFilter === 'car' && item.type !== 'car') return false;
        if (typeFilter === 'paid' && item.isBase) return false;
        if (q) {
          const hay = `${item.name} ${item.shortName} ${item.country ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const usageA = usageMap[a.id]?.length ?? 0;
        const usageB = usageMap[b.id]?.length ?? 0;
        if (usageB !== usageA) return usageB - usageA;
        if (a.type !== b.type) return a.type === 'track' ? -1 : 1;
        return a.shortName.localeCompare(b.shortName);
      });
  }, [plan.catalog, search, typeFilter, usageMap]);

  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const numericPrice = isBase ? 0 : Math.max(0, parseFloat(price) || 0);
    onAddCatalogItem({
      id: `${type === 'track' ? 'trk' : 'car'}-${Date.now()}`,
      name: name.trim(),
      shortName: shortName.trim() || name.trim(),
      type,
      price: numericPrice,
      isBase: isBase || numericPrice === 0,
      country: type === 'track' ? country.trim() || undefined : undefined,
      category: type === 'car' ? 'GT' : 'Road',
    });
    setName('');
    setShortName('');
    setCountry('');
    setIsBase(false);
    setPrice('14.95');
    setShowAddModal(false);
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ordenado por prioridad · Los circuitos más repetidos aparecen primero para maximizar tu compra
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
            Catálogo de circuitos y autos
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] whitespace-nowrap shrink-0 transition-colors cursor-pointer self-start md:self-auto"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Añadir contenido</span>
        </button>
      </section>

      {/* Filter Bar */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative min-w-[240px] sm:max-w-xs w-full">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar circuito, país o auto..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#E12D39]"
          />
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 self-start sm:self-auto">
          {(
            [
              { id: 'all', label: 'Todo' },
              { id: 'track', label: 'Circuitos' },
              { id: 'car', label: 'Autos' },
              { id: 'paid', label: 'Solo de pago' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                typeFilter === tab.id
                  ? 'bg-white dark:bg-[#131822] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Catalog Table */}
      <section className="rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F141D] text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 pl-5 pr-3 font-medium">Contenido</th>
                <th className="py-3 px-3 font-medium">Usado en series</th>
                <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Precio iRacing</th>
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
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
              {filteredItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={3 + plan.drivers.length}
                    className="py-12 px-4 text-center"
                  >
                    <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">
                      {plan.catalog.length === 0
                        ? 'Tu catálogo está vacío.'
                        : 'No se encontraron resultados para tu búsqueda.'}
                    </p>
                    {plan.catalog.length === 0 && (
                      <>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Empieza añadiendo los circuitos y autos que usará tu equipo esta temporada.
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowAddModal(true)}
                          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Añadir primer circuito o auto</span>
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const seriesUsed = usageMap[item.id] ?? [];
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3 pl-5 pr-3">
                        <div className="flex items-center gap-2.5">
                          <span className="text-slate-400 shrink-0">
                            {item.type === 'car' ? (
                              <Car className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <MapPin className="w-4 h-4" aria-hidden="true" />
                            )}
                          </span>
                          <div>
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {item.shortName}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {item.type === 'car' ? 'Auto' : 'Circuito'}
                              {item.country ? ` · ${item.country}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300">
                        {seriesUsed.length > 0 ? (
                          <div>
                            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                              {seriesUsed.length}x
                            </span>{' '}
                            <span className="text-slate-500 dark:text-slate-400">
                              · {seriesUsed.join(', ')}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Sin asignar</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {item.isBase ? (
                          'Incluido'
                        ) : (
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {formatOfficialUsd(item.price)}
                            </div>
                            {plan.currency !== 'USD' && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                ≈ {formatMoney(item.price, plan.currency, plan.customRates)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      {plan.drivers.map((drv) => {
                        const status = getItemStatus(plan, drv.id, item);
                        return (
                          <td key={drv.id} className="py-3 px-3 text-center">
                            <StatusButton
                              status={status}
                              isBase={item.isBase}
                              compact
                              onClick={() => onCycleOwnership(drv.id, item.id)}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Content Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-item-title"
        >
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <h3
                id="add-item-title"
                className="font-display text-2xl font-bold text-slate-900 dark:text-white"
              >
                Añadir circuito o auto
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateItem} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Tipo
                  </label>
                  <select
                    value={type}
                    onChange={(e) => {
                      const next = e.target.value as ContentType;
                      setType(next);
                      if (!isBase) setPrice(next === 'car' ? '11.95' : '14.95');
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                  >
                    <option value="track">Circuito</option>
                    <option value="car">Auto</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Precio (USD)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={isBase}
                    value={isBase ? '0' : price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39] disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    type === 'track'
                      ? 'Ej. Nürburgring Combined'
                      : 'Ej. Mercedes-AMG GT3 2020'
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Nombre corto
                  </label>
                  <input
                    type="text"
                    value={shortName}
                    onChange={(e) => setShortName(e.target.value)}
                    placeholder={type === 'track' ? 'Ej. Nürburgring' : 'Ej. AMG GT3'}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                  />
                </div>

                {type === 'track' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      País (opcional)
                    </label>
                    <input
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="Ej. Alemania"
                      className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                    />
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isBase}
                  onChange={(e) => setIsBase(e.target.checked)}
                  className="rounded border-slate-300 text-[#E12D39] focus:ring-[#E12D39]"
                />
                <span>Es contenido base gratuito de iRacing</span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] cursor-pointer"
                >
                  Añadir al catálogo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
