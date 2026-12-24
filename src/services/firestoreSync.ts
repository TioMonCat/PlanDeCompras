import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ContentItem,
  CurrencyCode,
  Driver,
  OwnershipStatus,
  RacingSeries,
  SeasonPlan,
} from '../types/iracing';

const ALLOWED_CURRENCIES: CurrencyCode[] = [
  'USD',
  'EUR',
  'MXN',
  'ARS',
  'CLP',
  'COP',
  'BRL',
  'PEN',
  'UYU',
  'GBP',
  'CAD',
];

function sanitizeCurrency(code?: string): CurrencyCode {
  if (code && ALLOWED_CURRENCIES.includes(code as CurrencyCode)) {
    return code as CurrencyCode;
  }
  return 'USD';
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function clampStr(val: string | undefined, max: number, fallback = ''): string {
  const trimmed = (val ?? fallback).trim();
  if (!trimmed && fallback) return fallback.slice(0, max);
  return trimmed.slice(0, max);
}

function sanitizeHexColor(hex: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#E12D39';
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function getActiveTeamId(): string {
  if (typeof window === 'undefined') return 'main-team';
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('team');
  if (!raw) return 'main-team';
  return sanitizeId(raw);
}

export function sanitizeDriverPayload(driver: Driver, uid: string) {
  const payload: Record<string, unknown> = {
    name: clampStr(driver.name, 60, 'Piloto'),
    handle: clampStr(driver.handle, 60, '@piloto'),
    color: sanitizeHexColor(driver.color),
    club40: Boolean(driver.club40),
    currency: sanitizeCurrency(driver.currency),
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };

  if (
    typeof driver.customExchangeRate === 'number' &&
    Number.isFinite(driver.customExchangeRate) &&
    driver.customExchangeRate > 0 &&
    driver.customExchangeRate <= 1000000
  ) {
    payload.customExchangeRate = driver.customExchangeRate;
  }

  if (
    typeof driver.taxRatePercent === 'number' &&
    Number.isFinite(driver.taxRatePercent) &&
    driver.taxRatePercent >= 0 &&
    driver.taxRatePercent <= 200
  ) {
    payload.taxRatePercent = driver.taxRatePercent;
  }

  if (driver.notes && driver.notes.trim()) {
    payload.notes = driver.notes.trim().slice(0, 200);
  }

  return payload;
}

export function sanitizeCatalogPayload(item: ContentItem, uid: string) {
  const payload: Record<string, unknown> = {
    name: clampStr(item.name, 120, 'Contenido'),
    shortName: clampStr(item.shortName || item.name, 60, 'Item'),
    type: item.type === 'car' ? 'car' : 'track',
    price: Math.max(0, Math.min(1000, Number.isFinite(item.price) ? item.price : 0)),
    isBase: Boolean(item.isBase),
    category: ['Road', 'Formula', 'Oval', 'GT'].includes(item.category)
      ? item.category
      : 'Road',
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };

  if (item.country && item.country.trim()) {
    payload.country = item.country.trim().slice(0, 60);
  }

  return payload;
}

export function sanitizeSeriesPayload(series: RacingSeries, uid: string) {
  const cleanWeeks = series.weeks.slice(0, 60).map((w, idx) => {
    const obj: Record<string, unknown> = {
      week: Math.max(1, Math.min(999, Math.round(w.week || idx + 1))),
      startDate: clampStr(w.startDate, 20, ''),
      trackId: w.trackId ? sanitizeId(w.trackId) : '',
    };
    if (Array.isArray(w.carIds) && w.carIds.length > 0) {
      const cleanCarIds = Array.from(
        new Set(
          w.carIds
            .filter((id): id is string => typeof id === 'string' && Boolean(id.trim()))
            .map((id) => sanitizeId(id))
        )
      ).slice(0, 20);
      if (cleanCarIds.length > 0) {
        obj.carIds = cleanCarIds;
      }
    }
    if (w.layout && w.layout.trim()) obj.layout = w.layout.trim().slice(0, 80);
    if (w.notes && w.notes.trim()) obj.notes = w.notes.trim().slice(0, 200);
    return obj;
  });

  return {
    name: clampStr(series.name, 120, 'Serie'),
    shortName: clampStr(series.shortName || series.name, 40, 'Serie'),
    license: ['R', 'D', 'C', 'B', 'A'].includes(series.license) ? series.license : 'C',
    category: ['GT', 'Formula', 'Road'].includes(series.category)
      ? series.category
      : 'Road',
    participationCredit: Math.max(
      0,
      Math.min(100, Number.isFinite(series.participationCredit) ? series.participationCredit : 4)
    ),
    carIds: series.carIds.slice(0, 30).map((id) => sanitizeId(id)),
    weeks: cleanWeeks,
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };
}

function sanitizeCustomRates(
  rates?: Partial<Record<CurrencyCode, number>>
): Record<string, number> {
  const clean: Record<string, number> = {};
  if (!rates) return clean;
  for (const key of ALLOWED_CURRENCIES) {
    const val = rates[key];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0 && val <= 1000000) {
      clean[key] = val;
    }
  }
  return clean;
}

export async function ensureTeamDocument(
  teamId: string,
  uid: string,
  displayName: string
): Promise<void> {
  const safeTeamId = sanitizeId(teamId);
  const teamRef = doc(db, 'teams', safeTeamId);
  const path = `teams/${safeTeamId}`;
  try {
    const snap = await getDoc(teamRef);
    if (!snap.exists()) {
      await setDoc(teamRef, {
        teamName: 'Mi Equipo',
        seasonName: 'Nueva Temporada',
        currency: 'USD',
        customRates: {},
        openEdit: true,
        createdByUid: uid,
        updatedBy: clampStr(displayName, 80, ''),
        updatedByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface TeamMetaSnapshot {
  teamName: string;
  seasonName: string;
  currency: CurrencyCode;
  customRates: Partial<Record<CurrencyCode, number>>;
  openEdit: boolean;
  createdByUid: string;
  createdAt: Timestamp | null;
  updatedBy: string;
  updatedAt: string;
}

export interface LiveTeamCallbacks {
  onMeta: (meta: TeamMetaSnapshot) => void;
  onDrivers: (drivers: Driver[]) => void;
  onCatalog: (items: ContentItem[]) => void;
  onSeries: (series: RacingSeries[]) => void;
  onOwnership: (ownership: Record<string, Record<string, OwnershipStatus>>) => void;
  onError: (err: unknown) => void;
}

export function subscribeToTeam(
  teamId: string,
  callbacks: LiveTeamCallbacks
): Unsubscribe {
  const safeTeamId = sanitizeId(teamId);
  const teamPath = `teams/${safeTeamId}`;
  const driversPath = `${teamPath}/drivers`;
  const catalogPath = `${teamPath}/catalog`;
  const seriesPath = `${teamPath}/series`;
  const ownershipPath = `${teamPath}/ownership`;

  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(
      doc(db, 'teams', safeTeamId),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        callbacks.onMeta({
          teamName: String(d.teamName ?? 'Mi Equipo'),
          seasonName: String(d.seasonName ?? 'Nueva Temporada'),
          currency: sanitizeCurrency(d.currency as string | undefined),
          customRates: (d.customRates as Partial<Record<CurrencyCode, number>>) ?? {},
          openEdit: d.openEdit !== false,
          createdByUid: String(d.createdByUid ?? ''),
          createdAt: d.createdAt instanceof Timestamp ? d.createdAt : null,
          updatedBy: String(d.updatedBy ?? ''),
          updatedAt: toIsoString(d.updatedAt),
        });
      },
      (error) => {
        callbacks.onError(error);
        handleFirestoreError(error, OperationType.GET, teamPath);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, driversPath), limit(50)),
      (snap) => {
        const list: Driver[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const drv: Driver = {
            id: docSnap.id,
            name: String(d.name ?? 'Piloto'),
            handle: String(d.handle ?? '@piloto'),
            color: String(d.color ?? '#E12D39'),
            club40: Boolean(d.club40),
            currency: sanitizeCurrency(d.currency as string | undefined),
          };
          if (typeof d.customExchangeRate === 'number') {
            drv.customExchangeRate = d.customExchangeRate;
          }
          if (typeof d.taxRatePercent === 'number') {
            drv.taxRatePercent = d.taxRatePercent;
          }
          if (typeof d.notes === 'string') {
            drv.notes = d.notes;
          }
          return drv;
        });
        list.sort((a, b) => a.name.localeCompare(b.name));
        callbacks.onDrivers(list);
      },
      (error) => {
        callbacks.onError(error);
        handleFirestoreError(error, OperationType.LIST, driversPath);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, catalogPath), limit(250)),
      (snap) => {
        const list: ContentItem[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const item: ContentItem = {
            id: docSnap.id,
            name: String(d.name ?? ''),
            shortName: String(d.shortName ?? d.name ?? ''),
            type: d.type === 'car' ? 'car' : 'track',
            price: typeof d.price === 'number' ? d.price : 0,
            isBase: Boolean(d.isBase),
            category: ['Road', 'Formula', 'Oval', 'GT'].includes(d.category)
              ? d.category
              : 'Road',
          };
          if (typeof d.country === 'string') item.country = d.country;
          return item;
        });
        callbacks.onCatalog(list);
      },
      (error) => {
        callbacks.onError(error);
        handleFirestoreError(error, OperationType.LIST, catalogPath);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, seriesPath), limit(30)),
      (snap) => {
        const list: RacingSeries[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            name: String(d.name ?? ''),
            shortName: String(d.shortName ?? d.name ?? ''),
            license: ['R', 'D', 'C', 'B', 'A'].includes(d.license) ? d.license : 'C',
            category: ['GT', 'Formula', 'Road'].includes(d.category)
              ? d.category
              : 'Road',
            participationCredit:
              typeof d.participationCredit === 'number' ? d.participationCredit : 4,
            carIds: Array.isArray(d.carIds) ? d.carIds.map(String) : [],
            weeks: Array.isArray(d.weeks) ? (d.weeks as RacingSeries['weeks']) : [],
          };
        });
        callbacks.onSeries(list);
      },
      (error) => {
        callbacks.onError(error);
        handleFirestoreError(error, OperationType.LIST, seriesPath);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, ownershipPath), limit(500)),
      (snap) => {
        const map: Record<string, Record<string, OwnershipStatus>> = {};
        snap.docs.forEach((docSnap) => {
          const d = docSnap.data();
          const drvId = String(d.driverId ?? '');
          const itemId = String(d.itemId ?? '');
          const status = d.status as OwnershipStatus;
          if (!drvId || !itemId) return;
          if (!['owned', 'planned', 'missing'].includes(status)) return;
          if (!map[drvId]) map[drvId] = {};
          map[drvId][itemId] = status;
        });
        callbacks.onOwnership(map);
      },
      (error) => {
        callbacks.onError(error);
        handleFirestoreError(error, OperationType.LIST, ownershipPath);
      }
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function saveTeamMeta(
  teamId: string,
  meta: TeamMetaSnapshot,
  patch: Partial<Pick<SeasonPlan, 'teamName' | 'seasonName' | 'currency' | 'customRates' | 'updatedBy'>>,
  uid: string
): Promise<void> {
  const safeTeamId = sanitizeId(teamId);
  const path = `teams/${safeTeamId}`;
  try {
    await setDoc(doc(db, 'teams', safeTeamId), {
      teamName: clampStr(patch.teamName ?? meta.teamName, 80, 'Mi Equipo'),
      seasonName: clampStr(patch.seasonName ?? meta.seasonName, 80, 'Nueva Temporada'),
      currency: sanitizeCurrency(patch.currency ?? meta.currency),
      customRates: sanitizeCustomRates(patch.customRates ?? meta.customRates),
      openEdit: meta.openEdit,
      createdByUid: meta.createdByUid,
      createdAt: meta.createdAt ?? serverTimestamp(),
      updatedBy: clampStr(patch.updatedBy ?? meta.updatedBy, 80, ''),
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertDriver(
  teamId: string,
  driver: Driver,
  uid: string
): Promise<void> {
  const safeTeamId = sanitizeId(teamId);
  const safeId = sanitizeId(driver.id);
  const path = `teams/${safeTeamId}/drivers/${safeId}`;
  try {
    await setDoc(doc(db, 'teams', safeTeamId, 'drivers', safeId), sanitizeDriverPayload(driver, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function deleteOwnershipDocsByIds(
  safeTeamId: string,
  entryIds: string[]
): Promise<void> {
  if (entryIds.length === 0) return;
  try {
    for (let i = 0; i < entryIds.length; i += 400) {
      const chunk = entryIds.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach((entryId) => {
        if (entryId && !entryId.includes('/')) {
          batch.delete(doc(db, 'teams', safeTeamId, 'ownership', entryId));
        }
      });
      await batch.commit();
    }
  } catch (error) {
    console.warn('Could not clean up related ownership docs:', error);
  }
}

export async function deleteDriver(
  teamId: string,
  driverId: string,
  relatedItemIds: string[] = []
): Promise<void> {
  const safeTeamId = sanitizeId(teamId);
  const docId = driverId.trim();
  if (!docId || docId.includes('/')) return;
  const path = `teams/${safeTeamId}/drivers/${docId}`;
  try {
    await deleteDoc(doc(db, 'teams', safeTeamId, 'drivers', docId));
    const entryIds = relatedItemIds.map((itemId) =>
      sanitizeId(`${sanitizeId(docId)}__${sanitizeId(itemId)}`)
    );
    await deleteOwnershipDocsByIds(safeTeamId, entryIds);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertCatalogItem(
  teamId: string,
  item: ContentItem,
  uid: string
): Promise<void> {
  const safeTeamId = sanitizeId(teamId);
  const safeId = sanitizeId(item.id);
  const path = `teams/${safeTeamId}/catalog/${safeId}`;
  try {
    await setDoc(
      doc(db, 'teams', safeTeamId, 'catalog', safeId),
      sanitizeCatalogPayload(item, uid)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCatalogItem(
  teamId: string,
  itemId: string,
  relatedDriverIds: string[] = []
): Promise<void> {
  const safeTeamId = sanitizeId(teamId);
  const docId = itemId.trim();
  if (!docId || docId.includes('/')) return;
  const path = `teams/${safeTeamId}/catalog/${docId}`;
  try {
    await deleteDoc(doc(db, 'teams', safeTeamId, 'catalog', docId));
    const entryIds = relatedDriverIds.map((drvId) =>
      sanitizeId(`${sanitizeId(drvId)}__${sanitizeId(docId)}`)
    );
    await deleteOwnershipDocsByIds(safeTeamId, entryIds);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertSeries(
  teamId: string,
  series: RacingSeries,
  uid: string
): Promise<void> {
  const safeTeamId = sanitizeId(teamId);
  const safeId = sanitizeId(series.id);
  const path = `teams/${safeTeamId}/series/${safeId}`;
  try {
    await setDoc(
      doc(db, 'teams', safeTeamId, 'series', safeId),
      sanitizeSeriesPayload(series, uid)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSeries(
  teamId: string,
  seriesId: string
): Promise<void> {
  const safeTeamId = sanitizeId(teamId);
  const docId = seriesId.trim();
  if (!docId || docId.includes('/')) return;
  const path = `teams/${safeTeamId}/series/${docId}`;
  try {
    await deleteDoc(doc(db, 'teams', safeTeamId, 'series', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertOwnership(
  teamId: string,
  driverId: string,
  itemId: string,
  status: OwnershipStatus,
  uid: string
): Promise<void> {
  const safeTeamId = sanitizeId(teamId);
  const safeDrv = sanitizeId(driverId);
  const safeItem = sanitizeId(itemId);
  const entryId = sanitizeId(`${safeDrv}__${safeItem}`);
  const path = `teams/${safeTeamId}/ownership/${entryId}`;
  try {
    await setDoc(doc(db, 'teams', safeTeamId, 'ownership', entryId), {
      driverId: safeDrv,
      itemId: safeItem,
      status: ['owned', 'planned', 'missing'].includes(status) ? status : 'missing',
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearTeamData(teamId: string): Promise<void> {
  const safeTeamId = sanitizeId(teamId);
  const subcollections = ['drivers', 'catalog', 'series', 'ownership'];
  for (const sub of subcollections) {
    const colPath = `teams/${safeTeamId}/${sub}`;
    try {
      while (true) {
        const snap = await getDocs(query(collection(db, colPath), limit(400)));
        if (snap.empty) break;
        const batch = writeBatch(db);
        snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
        await batch.commit();
        if (snap.size < 400) break;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, colPath);
    }
  }
}

export async function importPlanIntoFirestore(
  teamId: string,
  meta: TeamMetaSnapshot,
  plan: SeasonPlan,
  uid: string
): Promise<void> {
  const safeTeamId = sanitizeId(teamId);
  await clearTeamData(safeTeamId);
  await saveTeamMeta(
    safeTeamId,
    meta,
    {
      teamName: plan.teamName,
      seasonName: plan.seasonName,
      currency: plan.currency,
      customRates: plan.customRates,
      updatedBy: plan.updatedBy,
    },
    uid
  );

  let batch = writeBatch(db);
  let opCount = 0;

  const commitIfFull = async () => {
    if (opCount >= 400) {
      await batch.commit();
      batch = writeBatch(db);
      opCount = 0;
    }
  };

  for (const drv of plan.drivers) {
    const ref = doc(db, 'teams', safeTeamId, 'drivers', sanitizeId(drv.id));
    batch.set(ref, sanitizeDriverPayload(drv, uid));
    opCount++;
    await commitIfFull();
  }

  for (const item of plan.catalog) {
    const ref = doc(db, 'teams', safeTeamId, 'catalog', sanitizeId(item.id));
    batch.set(ref, sanitizeCatalogPayload(item, uid));
    opCount++;
    await commitIfFull();
  }

  for (const ser of plan.series) {
    const ref = doc(db, 'teams', safeTeamId, 'series', sanitizeId(ser.id));
    batch.set(ref, sanitizeSeriesPayload(ser, uid));
    opCount++;
    await commitIfFull();
  }

  for (const [drvId, items] of Object.entries(plan.ownership ?? {})) {
    for (const [itemId, status] of Object.entries(items)) {
      if (!['owned', 'planned', 'missing'].includes(status)) continue;
      const safeDrv = sanitizeId(drvId);
      const safeItem = sanitizeId(itemId);
      const entryId = sanitizeId(`${safeDrv}__${safeItem}`);
      const ref = doc(db, 'teams', safeTeamId, 'ownership', entryId);
      batch.set(ref, {
        driverId: safeDrv,
        itemId: safeItem,
        status,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
      opCount++;
      await commitIfFull();
    }
  }

  if (opCount > 0) {
    await batch.commit();
  }
}
