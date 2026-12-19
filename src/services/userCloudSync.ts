import type {User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
  PRIVACY_POLICY_VERSION,
} from '../firebase';
import {
  ApartmentComplex,
  ChecklistState,
  CommuteConfig,
  ComplexOverride,
  DealMode,
  UserFinanceProfile,
  WorkplaceTarget,
} from '../types/housing';

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

function truncateString(value: unknown, maxLength: number, fallback = ''): string {
  const s = typeof value === 'string' ? value : fallback;
  return s.slice(0, maxLength);
}

/**
 * Deterministic Firestore-safe document ID matching ^[a-zA-Z0-9_\-]+$ (max 128 chars).
 */
export function toSafeComplexDocId(complexId: string): string {
  const trimmed = complexId.trim();
  if (/^[a-zA-Z0-9_\-]{1,128}$/.test(trimmed)) {
    return trimmed;
  }
  let hash = 2166136261;
  for (let i = 0; i < trimmed.length; i += 1) {
    hash ^= trimmed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  const asciiPrefix = trimmed
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 64);
  return asciiPrefix ? `cx_${asciiPrefix}_${hex}` : `cx_${hex}`;
}

export function sanitizeFinanceProfile(fp: UserFinanceProfile) {
  const validStage =
    fp.stressDsrStage === 'none' ||
    fp.stressDsrStage === 'stage1' ||
    fp.stressDsrStage === 'stage2' ||
    fp.stressDsrStage === 'stage3'
      ? fp.stressDsrStage
      : 'stage2';

  const result: Record<string, unknown> = {
    cashMan: clampNumber(fp.cashMan, 0, 5000000, 30000),
    annualIncomeMan: clampNumber(fp.annualIncomeMan, 0, 1000000, 11000),
    existingDebtMonthlyMan: clampNumber(
      fp.existingDebtMonthlyMan,
      0,
      100000,
      40
    ),
    dsrLimitPct: clampNumber(fp.dsrLimitPct, 10, 100, 40),
    isFirstTimeBuyer: Boolean(fp.isFirstTimeBuyer),
    mortgageRate: clampNumber(fp.mortgageRate, 0, 30, 4.35),
    jeonseRate: clampNumber(fp.jeonseRate, 0, 30, 4.25),
    ltvLimitPct: clampNumber(fp.ltvLimitPct, 0, 100, 80),
    applyStressDsr: Boolean(fp.applyStressDsr),
    stressDsrStage: validStage,
    stressDsrRegion:
      fp.stressDsrRegion === 'non_metro' ? 'non_metro' : 'metro',
    stressDsrRateType:
      fp.stressDsrRateType === 'mixed' || fp.stressDsrRateType === 'periodic'
        ? fp.stressDsrRateType
        : 'variable',
    loanYears: clampNumber(fp.loanYears, 5, 50, 30),
  };
  if (typeof fp.selectedBankId === 'string' && fp.selectedBankId.trim()) {
    result.selectedBankId = truncateString(fp.selectedBankId.trim(), 64);
  }
  return result;
}

function sanitizeWorkplace(wp: WorkplaceTarget | null) {
  if (!wp || typeof wp !== 'object') return null;
  const label = truncateString(wp.label?.trim(), 120);
  const id = truncateString(wp.id?.trim() || label || 'wp', 128);
  const address = truncateString(wp.address?.trim() ?? '', 200);
  const lat = Number(wp.lat);
  const lng = Number(wp.lng);
  if (
    !id ||
    !label ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < 32 ||
    lat > 40 ||
    lng < 123 ||
    lng > 133
  ) {
    return null;
  }
  return {id, label, address, lat, lng};
}

export function sanitizeCommuteConfig(cc: CommuteConfig) {
  return {
    workplace1: sanitizeWorkplace(cc.workplace1),
    workplace2: sanitizeWorkplace(cc.workplace2),
    enablePartner: Boolean(cc.enablePartner),
    maxCommuteMinutes: clampNumber(cc.maxCommuteMinutes, 5, 240, 50),
    onlyWithinBudgetAndCommute: Boolean(cc.onlyWithinBudgetAndCommute),
  };
}

export function sanitizeComplexSnapshot(c: ApartmentComplex) {
  const safeDistrictId = /^[0-9]{2}::(?:ALL|[0-9]{5})$/.test(c.districtId)
    ? c.districtId
    : '11::11440';

  const snap: Record<string, unknown> = {
    id: truncateString(c.id || 'unknown', 128, 'unknown'),
    districtId: safeDistrictId,
    name: truncateString(c.name || '아파트', 120, '아파트'),
    address: truncateString(c.address, 200),
    lat: clampNumber(c.lat, 32, 40, 37.55),
    lng: clampNumber(c.lng, 123, 133, 126.98),
    areaPyeong: clampNumber(c.areaPyeong, 0, 300, 34),
    areaSqm: clampNumber(c.areaSqm, 0, 1000, 84),
    households: clampNumber(c.households, 0, 50000, 0),
    builtYear: clampNumber(c.builtYear, 0, 2050, 0),
    parkingPerUnit: clampNumber(c.parkingPerUnit, 0, 20, 0),
    salePriceMan: clampNumber(c.salePriceMan, 0, 5000000, 0),
    jeonsePriceMan: clampNumber(c.jeonsePriceMan, 0, 5000000, 0),
    oneYearChangePct: clampNumber(c.oneYearChangePct, -100, 500, 0),
    monthlyMaintenanceMan: clampNumber(c.monthlyMaintenanceMan, 0, 1000, 25),
    twoYearSupplyPct: clampNumber(c.twoYearSupplyPct, 0, 100, 0.5),
    priorMortgageMan: clampNumber(c.priorMortgageMan, 0, 5000000, 0),
  };

  if (c.dataSource === 'molit' || c.dataSource === 'simulation') {
    snap.dataSource = c.dataSource;
  }
  if (typeof c.latestSaleDate === 'string') {
    snap.latestSaleDate = truncateString(c.latestSaleDate, 32);
  }
  if (typeof c.latestJeonseDate === 'string') {
    snap.latestJeonseDate = truncateString(c.latestJeonseDate, 32);
  }
  if (typeof c.saleCount === 'number' && Number.isFinite(c.saleCount)) {
    snap.saleCount = clampNumber(c.saleCount, 0, 10000, 0);
  }
  if (typeof c.jeonseCount === 'number' && Number.isFinite(c.jeonseCount)) {
    snap.jeonseCount = clampNumber(c.jeonseCount, 0, 10000, 0);
  }
  if (typeof c.matchedMolitName === 'string') {
    snap.matchedMolitName = truncateString(c.matchedMolitName, 120);
  }
  if (typeof c.dongName === 'string') {
    snap.dongName = truncateString(c.dongName, 60);
  }
  if (typeof c.isSaleVerified === 'boolean') {
    snap.isSaleVerified = c.isSaleVerified;
  }
  if (typeof c.isJeonseVerified === 'boolean') {
    snap.isJeonseVerified = c.isJeonseVerified;
  }
  if (typeof c.isBuiltYearVerified === 'boolean') {
    snap.isBuiltYearVerified = c.isBuiltYearVerified;
  }
  if (typeof c.isHouseholdsVerified === 'boolean') {
    snap.isHouseholdsVerified = c.isHouseholdsVerified;
  }
  if (typeof c.isParkingVerified === 'boolean') {
    snap.isParkingVerified = c.isParkingVerified;
  }
  if (typeof c.isLivePresalePlace === 'boolean') {
    snap.isLivePresalePlace = c.isLivePresalePlace;
  }
  if (typeof c.isPresale === 'boolean') {
    snap.isPresale = c.isPresale;
  }
  if (typeof c.presaleStage === 'string') {
    snap.presaleStage = truncateString(c.presaleStage, 20);
  }
  if (typeof c.presaleSchedule === 'string') {
    snap.presaleSchedule = truncateString(c.presaleSchedule, 160);
  }
  if (typeof c.developer === 'string') {
    snap.developer = truncateString(c.developer, 80);
  }
  if (typeof c.sidoCode === 'string') {
    snap.sidoCode = truncateString(c.sidoCode, 8);
  }

  return snap;
}

export function sanitizeOverride(
  ov?: ComplexOverride
): Record<string, number> | null {
  if (!ov) return null;
  const result: Record<string, number> = {};
  if (typeof ov.salePriceMan === 'number' && Number.isFinite(ov.salePriceMan)) {
    result.salePriceMan = clampNumber(ov.salePriceMan, 0, 5000000, 0);
  }
  if (
    typeof ov.jeonsePriceMan === 'number' &&
    Number.isFinite(ov.jeonsePriceMan)
  ) {
    result.jeonsePriceMan = clampNumber(ov.jeonsePriceMan, 0, 5000000, 0);
  }
  if (
    typeof ov.priorMortgageMan === 'number' &&
    Number.isFinite(ov.priorMortgageMan)
  ) {
    result.priorMortgageMan = clampNumber(ov.priorMortgageMan, 0, 5000000, 0);
  }
  if (
    typeof ov.monthlyMaintenanceMan === 'number' &&
    Number.isFinite(ov.monthlyMaintenanceMan)
  ) {
    result.monthlyMaintenanceMan = clampNumber(
      ov.monthlyMaintenanceMan,
      0,
      1000,
      0
    );
  }
  return Object.keys(result).length > 0 ? result : null;
}

export function sanitizeChecklist(
  ck?: ChecklistState
): ChecklistState | null {
  if (!ck) return null;
  const memo = truncateString(ck.memo, 1000);
  const hasAny =
    ck.sunlight ||
    ck.noise ||
    ck.parking ||
    ck.slope ||
    ck.schoolAndTransit ||
    memo.trim().length > 0;
  if (!hasAny) return null;
  return {
    sunlight: Boolean(ck.sunlight),
    noise: Boolean(ck.noise),
    parking: Boolean(ck.parking),
    slope: Boolean(ck.slope),
    schoolAndTransit: Boolean(ck.schoolAndTransit),
    memo,
  };
}

export interface LoadedCloudUserData {
  hasProfileDoc: boolean;
  financeProfile?: UserFinanceProfile;
  commuteConfig?: CommuteConfig;
  dealMode?: DealMode;
  selectedDistrictId?: string;
  favoriteIds: string[];
  favoriteSnapshots: Record<string, ApartmentComplex>;
  compareIds: string[];
  compareSnapshots: Record<string, ApartmentComplex>;
  overrides: Record<string, ComplexOverride>;
  checklists: Record<string, ChecklistState>;
}

function getProviderKind(user: User): 'google' | 'password' {
  const isGoogle = user.providerData.some((p) => p.providerId === 'google.com');
  return isGoogle ? 'google' : 'password';
}

export async function loadUserCloudData(
  uid: string
): Promise<LoadedCloudUserData> {
  const userPath = `users/${uid}`;
  let hasProfileDoc = false;
  let userData: Record<string, unknown> | undefined;

  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      hasProfileDoc = true;
      userData = snap.data() as Record<string, unknown>;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const favoriteIds: string[] = [];
  const favoriteSnapshots: Record<string, ApartmentComplex> = {};
  const compareIds: string[] = [];
  const compareSnapshots: Record<string, ApartmentComplex> = {};
  const overrides: Record<string, ComplexOverride> = {};
  const checklists: Record<string, ChecklistState> = {};

  if (hasProfileDoc) {
    const savedPath = `users/${uid}/savedComplexes`;
    try {
      const q = query(
        collection(db, 'users', uid, 'savedComplexes'),
        where('uid', '==', uid),
        limit(100)
      );
      const querySnap = await getDocs(q);
      querySnap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const complexId = typeof d.complexId === 'string' ? d.complexId : '';
        const snapObj = d.complexSnapshot as ApartmentComplex | undefined;
        if (!complexId || !snapObj) return;

        if (d.isFavorite === true) {
          favoriteIds.push(complexId);
          favoriteSnapshots[complexId] = snapObj;
        }
        if (d.isCompared === true && compareIds.length < 4) {
          compareIds.push(complexId);
          compareSnapshots[complexId] = snapObj;
        }
        if (d.override && typeof d.override === 'object') {
          overrides[complexId] = d.override as ComplexOverride;
        }
        if (d.checklist && typeof d.checklist === 'object') {
          checklists[complexId] = d.checklist as ChecklistState;
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, savedPath);
    }
  }

  return {
    hasProfileDoc,
    financeProfile: userData?.financeProfile as UserFinanceProfile | undefined,
    commuteConfig: userData?.commuteConfig as CommuteConfig | undefined,
    dealMode: userData?.dealMode as DealMode | undefined,
    selectedDistrictId:
      typeof userData?.selectedDistrictId === 'string'
        ? userData.selectedDistrictId
        : undefined,
    favoriteIds,
    favoriteSnapshots,
    compareIds,
    compareSnapshots,
    overrides,
    checklists,
  };
}

export async function upsertUserAccountDoc(
  user: User,
  prefs: {
    financeProfile: UserFinanceProfile;
    commuteConfig: CommuteConfig;
    dealMode: DealMode;
    selectedDistrictId: string;
  }
): Promise<void> {
  if (!user.emailVerified || !user.email) return;
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const safeDistrictId = /^[0-9]{2}::(?:ALL|[0-9]{5})$/.test(
    prefs.selectedDistrictId
  )
    ? prefs.selectedDistrictId
    : '11::11440';

  const existingSnap = await getDoc(userRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, userPath)
  );

  if (!existingSnap.exists()) {
    try {
      await setDoc(userRef, {
        uid: user.uid,
        email: truncateString(user.email, 254),
        displayName: truncateString(user.displayName ?? '', 80),
        provider: getProviderKind(user),
        privacyAccepted: true,
        privacyAcceptedVersion: PRIVACY_POLICY_VERSION,
        dealMode: prefs.dealMode,
        selectedDistrictId: safeDistrictId,
        financeProfile: sanitizeFinanceProfile(prefs.financeProfile),
        commuteConfig: sanitizeCommuteConfig(prefs.commuteConfig),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    return;
  }

  try {
    await updateDoc(userRef, {
      displayName: truncateString(user.displayName ?? '', 80),
      email: truncateString(user.email, 254),
      privacyAccepted: true,
      privacyAcceptedVersion: PRIVACY_POLICY_VERSION,
      dealMode: prefs.dealMode,
      selectedDistrictId: safeDistrictId,
      financeProfile: sanitizeFinanceProfile(prefs.financeProfile),
      commuteConfig: sanitizeCommuteConfig(prefs.commuteConfig),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function upsertSavedComplexDoc(
  user: User,
  complex: ApartmentComplex,
  state: {
    isFavorite: boolean;
    isCompared: boolean;
    override?: ComplexOverride;
    checklist?: ChecklistState;
  }
): Promise<void> {
  if (!user.emailVerified) return;

  const docId = toSafeComplexDocId(complex.id);
  const docPath = `users/${user.uid}/savedComplexes/${docId}`;
  const docRef = doc(db, 'users', user.uid, 'savedComplexes', docId);

  const sanitizedOverride = sanitizeOverride(state.override);
  const sanitizedChecklist = sanitizeChecklist(state.checklist);
  const shouldKeep =
    state.isFavorite ||
    state.isCompared ||
    Boolean(sanitizedOverride) ||
    Boolean(sanitizedChecklist);

  const existingSnap = await getDoc(docRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, docPath)
  );

  if (!shouldKeep) {
    if (existingSnap.exists()) {
      try {
        await deleteDoc(docRef);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      }
    }
    return;
  }

  const sanitizedSnap = sanitizeComplexSnapshot(complex);

  if (!existingSnap.exists()) {
    try {
      await setDoc(docRef, {
        uid: user.uid,
        complexId: truncateString(complex.id, 128),
        isFavorite: Boolean(state.isFavorite),
        isCompared: Boolean(state.isCompared),
        complexSnapshot: sanitizedSnap,
        override: sanitizedOverride,
        checklist: sanitizedChecklist,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
    return;
  }

  try {
    await updateDoc(docRef, {
      isFavorite: Boolean(state.isFavorite),
      isCompared: Boolean(state.isCompared),
      complexSnapshot: sanitizedSnap,
      override: sanitizedOverride,
      checklist: sanitizedChecklist,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteAllUserCloudData(uid: string): Promise<void> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let userExists = false;
  try {
    const snap = await getDoc(userRef);
    userExists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!userExists) return;

  // Delete all subcollection docs in paginated batches first while parent user doc still exists (Master Gate)
  const savedPath = `users/${uid}/savedComplexes`;
  try {
    const savedCol = collection(db, 'users', uid, 'savedComplexes');
    for (let round = 0; round < 50; round += 1) {
      const q = query(savedCol, where('uid', '==', uid), limit(400));
      const snap = await getDocs(q);
      if (snap.empty) break;
      const batch = writeBatch(db);
      snap.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (snap.size < 400) break;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, savedPath);
  }

  try {
    await deleteDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}
