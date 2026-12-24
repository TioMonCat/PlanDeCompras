import {
  ContentItem,
  CurrencyCode,
  Driver,
  DriverCostSummary,
  OwnershipStatus,
  RacingSeries,
  SeasonPlan,
} from '../types/iracing';

export const CURRENCY_RATES: Record<
  CurrencyCode,
  { symbol: string; rate: number; label: string; decimals: number }
> = {
  USD: { symbol: '$', rate: 1, label: 'USD · Dólar estadounidense', decimals: 2 },
  EUR: { symbol: '€', rate: 0.92, label: 'EUR · Euro', decimals: 2 },
  MXN: { symbol: 'MX$', rate: 20.1, label: 'MXN · Peso mexicano', decimals: 2 },
  ARS: { symbol: 'AR$', rate: 1050, label: 'ARS · Peso argentino', decimals: 0 },
  CLP: { symbol: 'CL$', rate: 980, label: 'CLP · Peso chileno', decimals: 0 },
  COP: { symbol: 'CO$', rate: 4350, label: 'COP · Peso colombiano', decimals: 0 },
  BRL: { symbol: 'R$', rate: 6.05, label: 'BRL · Real brasileño', decimals: 2 },
  PEN: { symbol: 'S/', rate: 3.72, label: 'PEN · Sol peruano', decimals: 2 },
  UYU: { symbol: '$U', rate: 43.2, label: 'UYU · Peso uruguayo', decimals: 0 },
  GBP: { symbol: '£', rate: 0.79, label: 'GBP · Libra esterlina', decimals: 2 },
  CAD: { symbol: 'CA$', rate: 1.43, label: 'CAD · Dólar canadiense', decimals: 2 },
};

export function getEffectiveRate(
  currency: CurrencyCode,
  customRates?: Partial<Record<CurrencyCode, number>>,
  driverOverride?: number
): number {
  if (currency === 'USD') return 1;
  if (driverOverride && driverOverride > 0) return driverOverride;
  const teamRate = customRates?.[currency];
  if (teamRate && teamRate > 0) return teamRate;
  return CURRENCY_RATES[currency]?.rate ?? 1;
}

export function formatOfficialUsd(amountUsd: number): string {
  return `$${amountUsd.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} USD`;
}

export function formatMoney(
  amountUsd: number,
  currency: CurrencyCode,
  customRates?: Partial<Record<CurrencyCode, number>>,
  options?: { driverRateOverride?: number; taxRatePercent?: number }
): string {
  const cfg = CURRENCY_RATES[currency] ?? CURRENCY_RATES.USD;
  const rate = getEffectiveRate(currency, customRates, options?.driverRateOverride);
  const taxMultiplier =
    options?.taxRatePercent && options.taxRatePercent > 0
      ? 1 + options.taxRatePercent / 100
      : 1;
  const converted = amountUsd * rate * taxMultiplier;
  return `${cfg.symbol}${converted.toLocaleString('es-ES', {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  })}`;
}

export function getDriverCurrency(driver: Driver, fallback: CurrencyCode): CurrencyCode {
  return driver.currency ?? fallback;
}

export function formatDriverLocalMoney(
  amountUsd: number,
  driver: Driver,
  plan: SeasonPlan
): string {
  const currency = getDriverCurrency(driver, plan.currency);
  return formatMoney(amountUsd, currency, plan.customRates, {
    driverRateOverride: driver.customExchangeRate,
    taxRatePercent: driver.taxRatePercent,
  });
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const date = new Date(year, month, day);
  return date.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
}

export function getItemStatus(
  plan: SeasonPlan,
  driverId: string,
  item: ContentItem
): OwnershipStatus {
  if (item.isBase || item.price === 0) return 'owned';
  return plan.ownership[driverId]?.[item.id] ?? 'missing';
}

export function getIRacingDiscountRate(itemCount: number, club40: boolean): number {
  if (club40) return 0.2;
  if (itemCount >= 6) return 0.15;
  if (itemCount >= 3) return 0.1;
  return 0;
}

export function getNextDiscountTip(itemCount: number, club40: boolean): string | null {
  if (club40) return 'Club 40 activo: 20% de descuento permanente en cada compra.';
  if (itemCount === 0) return 'Añade 3 piezas al carrito para activar el 10% de descuento.';
  if (itemCount < 3) {
    const needed = 3 - itemCount;
    return `Te ${needed === 1 ? 'falta 1 pieza' : `faltan ${needed} piezas`} para desbloquear el 10% de descuento.`;
  }
  if (itemCount < 6) {
    const needed = 6 - itemCount;
    return `10% activo. Te ${needed === 1 ? 'falta 1 pieza' : `faltan ${needed} piezas`} para subir al 15% (pack 6+).`;
  }
  return 'Descuento máximo por paquete (15%) desbloqueado en tu carrito.';
}

export function hasEligibleCar(
  plan: SeasonPlan,
  driverId: string,
  series: RacingSeries,
  includePlanned: boolean,
  weekCarIds?: string[]
): boolean {
  const sourceCarIds =
    weekCarIds && weekCarIds.length > 0 ? weekCarIds : series.carIds;
  const validCars = sourceCarIds
    .map((id) => plan.catalog.find((c) => c.id === id))
    .filter((c): c is ContentItem => Boolean(c));
  if (validCars.length === 0) return true;
  return validCars.some((car) => {
    const status = getItemStatus(plan, driverId, car);
    return status === 'owned' || (includePlanned && status === 'planned');
  });
}

export function isDriverReadyForWeek(
  plan: SeasonPlan,
  driverId: string,
  series: RacingSeries,
  trackId: string,
  includePlanned: boolean,
  weekCarIds?: string[]
): { ready: boolean; hasTrack: boolean; hasCar: boolean; trackStatus: OwnershipStatus } {
  const track = plan.catalog.find((c) => c.id === trackId);
  const trackStatus: OwnershipStatus = track
    ? getItemStatus(plan, driverId, track)
    : 'missing';
  const hasTrack =
    trackStatus === 'owned' || (includePlanned && trackStatus === 'planned');
  const hasCar = hasEligibleCar(plan, driverId, series, includePlanned, weekCarIds);
  return {
    ready: hasTrack && hasCar,
    hasTrack,
    hasCar,
    trackStatus,
  };
}

export function computeDriverSummary(
  plan: SeasonPlan,
  driver: Driver,
  selectedSeries: RacingSeries | null
): DriverCostSummary {
  const relevantItemIds = new Set<string>();

  const addEligibleCars = (carIds: string[]) => {
    const eligibleCars = carIds
      .map((id) => plan.catalog.find((c) => c.id === id))
      .filter((c): c is ContentItem => Boolean(c));

    const ownedOrPlannedCars = eligibleCars.filter((c) => {
      const st = getItemStatus(plan, driver.id, c);
      return st === 'owned' || st === 'planned';
    });

    if (ownedOrPlannedCars.length > 0) {
      ownedOrPlannedCars.forEach((c) => relevantItemIds.add(c.id));
    } else if (eligibleCars.length > 0) {
      relevantItemIds.add(eligibleCars[0].id);
    }
  };

  if (selectedSeries) {
    selectedSeries.weeks.forEach((w) => {
      if (w.trackId) relevantItemIds.add(w.trackId);
      if (w.carIds && w.carIds.length > 0) {
        addEligibleCars(w.carIds);
      }
    });
    // Include series-level eligible cars as well
    addEligibleCars(selectedSeries.carIds);
  } else {
    // All series combined
    plan.series.forEach((ser) => {
      ser.weeks.forEach((w) => {
        if (w.trackId) relevantItemIds.add(w.trackId);
        if (w.carIds && w.carIds.length > 0) {
          addEligibleCars(w.carIds);
        }
      });
      addEligibleCars(ser.carIds);
    });
  }

  const relevantItems = Array.from(relevantItemIds)
    .map((id) => plan.catalog.find((c) => c.id === id))
    .filter((c): c is ContentItem => Boolean(c));

  let ownedCount = 0;
  const plannedItems: ContentItem[] = [];
  const missingItems: ContentItem[] = [];

  for (const item of relevantItems) {
    if (item.isBase || item.price === 0) {
      ownedCount++;
      continue;
    }
    const st = getItemStatus(plan, driver.id, item);
    if (st === 'owned') ownedCount++;
    else if (st === 'planned') plannedItems.push(item);
    else missingItems.push(item);
  }

  const plannedSubtotal = plannedItems.reduce((sum, i) => sum + i.price, 0);
  const plannedDiscountRate = getIRacingDiscountRate(plannedItems.length, driver.club40);
  const plannedDiscountAmount = plannedSubtotal * plannedDiscountRate;
  const plannedTotal = plannedSubtotal - plannedDiscountAmount;

  const missingSubtotal = missingItems.reduce((sum, i) => sum + i.price, 0);
  const allUnownedCount = plannedItems.length + missingItems.length;
  const missingCombinedDiscountRate = getIRacingDiscountRate(allUnownedCount, driver.club40);
  const missingCombinedTotal =
    (plannedSubtotal + missingSubtotal) * (1 - missingCombinedDiscountRate);

  let readyWeeksOwnedOnly = 0;
  let readyWeeksWithPlanned = 0;

  const targetSeries = selectedSeries ?? plan.series[0];
  if (targetSeries) {
    for (const w of targetSeries.weeks) {
      if (isDriverReadyForWeek(plan, driver.id, targetSeries, w.trackId, false, w.carIds).ready) {
        readyWeeksOwnedOnly++;
      }
      if (isDriverReadyForWeek(plan, driver.id, targetSeries, w.trackId, true, w.carIds).ready) {
        readyWeeksWithPlanned++;
      }
    }
  }

  return {
    driver,
    ownedCount,
    plannedItems,
    missingItems,
    plannedSubtotal,
    plannedDiscountRate,
    plannedDiscountAmount,
    plannedTotal,
    missingSubtotal,
    missingCombinedTotal,
    missingCombinedDiscountRate,
    readyWeeksOwnedOnly,
    readyWeeksWithPlanned,
    earnsCreditOwned: readyWeeksOwnedOnly >= 8,
    earnsCreditWithPlanned: readyWeeksWithPlanned >= 8,
    nextDiscountTip: getNextDiscountTip(plannedItems.length, driver.club40),
  };
}

export function getCatalogUsageMap(plan: SeasonPlan): Record<string, string[]> {
  const usage: Record<string, string[]> = {};
  for (const ser of plan.series) {
    const usedTracks = new Set(ser.weeks.map((w) => w.trackId).filter(Boolean));
    usedTracks.forEach((id) => {
      if (!usage[id]) usage[id] = [];
      if (!usage[id].includes(ser.shortName)) usage[id].push(ser.shortName);
    });
    ser.weeks.forEach((w) => {
      (w.carIds ?? []).forEach((id) => {
        if (!usage[id]) usage[id] = [];
        if (!usage[id].includes(ser.shortName)) usage[id].push(ser.shortName);
      });
    });
    ser.carIds.forEach((id) => {
      if (!usage[id]) usage[id] = [];
      if (!usage[id].includes(ser.shortName)) usage[id].push(ser.shortName);
    });
  }
  return usage;
}

export function encodePlanToHash(plan: SeasonPlan): string {
  const json = JSON.stringify(plan);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePlanFromHash(hashPayload: string): SeasonPlan | null {
  try {
    const base64 = hashPayload.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as SeasonPlan;
    if (
      parsed &&
      Array.isArray(parsed.drivers) &&
      Array.isArray(parsed.catalog) &&
      Array.isArray(parsed.series) &&
      typeof parsed.ownership === 'object'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function generateDiscordMarkdown(
  plan: SeasonPlan,
  activeSeries: RacingSeries
): string {
  const lines: string[] = [];
  lines.push(`**${plan.teamName} — ${plan.seasonName} (${activeSeries.name})**`);
  lines.push('');
  lines.push('**Resumen de compras por piloto:**');
  for (const driver of plan.drivers) {
    const s = computeDriverSummary(plan, driver, activeSeries);
    const discountPct = Math.round(s.plannedDiscountRate * 100);
    const drvCurrency = getDriverCurrency(driver, plan.currency);
    const usdText = formatOfficialUsd(s.plannedTotal);
    const localText =
      drvCurrency !== 'USD'
        ? ` (≈ ${formatDriverLocalMoney(s.plannedTotal, driver, plan)} ${drvCurrency}${
            driver.taxRatePercent && driver.taxRatePercent > 0
              ? ` incl. +${driver.taxRatePercent}%`
              : ''
          })`
        : '';
    const missingNames = s.missingItems.map((i) => i.shortName).join(', ') || 'Ninguno';
    const plannedNames = s.plannedItems.map((i) => i.shortName).join(', ') || 'Ninguno';
    lines.push(
      `- **${driver.name}** (${drvCurrency}): ${s.readyWeeksWithPlanned}/${activeSeries.weeks.length} fechas listas · Carrito: ${usdText}${localText} (${discountPct}% desc.) · En carrito: ${plannedNames} · Faltan: ${missingNames}`
    );
  }
  lines.push('');
  lines.push('**Fechas de carrera:**');
  const sortedWeeks = [...activeSeries.weeks].sort((a, b) => {
    if (a.startDate && b.startDate) return a.startDate.localeCompare(b.startDate);
    if (a.startDate) return -1;
    if (b.startDate) return 1;
    return a.week - b.week;
  });
  if (sortedWeeks.length === 0) {
    lines.push('Sin fechas de carrera cargadas todavía.');
  } else {
    sortedWeeks.forEach((w, idx) => {
      const track = plan.catalog.find((c) => c.id === w.trackId);
      const weekCarNames = (w.carIds ?? [])
        .map((id) => plan.catalog.find((c) => c.id === id)?.shortName)
        .filter((name): name is string => Boolean(name));
      const carLabel = weekCarNames.length > 0 ? ` [${weekCarNames.join(', ')}]` : '';
      const readyDrivers = plan.drivers.filter(
        (d) => isDriverReadyForWeek(plan, d.id, activeSeries, w.trackId, true, w.carIds).ready
      );
      const missingDrivers = plan.drivers.filter(
        (d) => !isDriverReadyForWeek(plan, d.id, activeSeries, w.trackId, true, w.carIds).ready
      );
      const missingText =
        missingDrivers.length === 0
          ? 'Equipo completo'
          : `Falta: ${missingDrivers.map((d) => d.name).join(', ')}`;
      lines.push(
        `#${String(idx + 1).padStart(2, '0')} (${formatShortDate(w.startDate)}) · **${
          track?.shortName ?? (w.trackId || 'Sin circuito')
        }**${carLabel} — ${readyDrivers.length}/${plan.drivers.length} listos (${missingText})`
      );
    });
  }
  return lines.join('\n');
}
