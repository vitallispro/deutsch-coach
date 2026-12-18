import type { ErrorCorrection, FehlerEntry, SavedSession } from '../../shared/types.ts';

const FEHLER_STORAGE = 'deutsch_coach_fehler_dna_v1';

function normalizeKey(category: string, correctGerman: string): string {
  return `${category.trim().toLowerCase()}::${correctGerman.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

export function listFehlerEntries(): FehlerEntry[] {
  try {
    const raw = localStorage.getItem(FEHLER_STORAGE);
    const parsed = raw ? (JSON.parse(raw) as FehlerEntry[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAllFehler(entries: FehlerEntry[]): void {
  try {
    localStorage.setItem(FEHLER_STORAGE, JSON.stringify(entries.slice(0, 300)));
  } catch {
    // ignore storage quota errors
  }
}

export function isFehlerDue(entry: FehlerEntry, nowMs = Date.now()): boolean {
  if (entry.mastered) return false;
  const dueMs = new Date(entry.nextReviewAt).getTime();
  return !Number.isFinite(dueMs) || dueMs <= nowMs;
}

export function listDueFehler(entries = listFehlerEntries()): FehlerEntry[] {
  const now = Date.now();
  return entries
    .filter((e) => isFehlerDue(e, now))
    .sort((a, b) => b.count - a.count || new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime());
}

export function getTopWeakCategories(entries = listFehlerEntries(), limit = 3): string[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (e.mastered) continue;
    const cat = e.category.trim() || 'Grammatik';
    counts.set(cat, (counts.get(cat) || 0) + e.count);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([cat]) => cat);
}

export function mergeFehlerFromCorrections(
  corrections: ErrorCorrection[],
  source?: string,
): FehlerEntry[] {
  if (!corrections.length) return listFehlerEntries();
  const existing = listFehlerEntries();
  const byKey = new Map<string, FehlerEntry>();
  for (const e of existing) {
    byKey.set(normalizeKey(e.category, e.correctGerman), e);
  }

  const nowIso = new Date().toISOString();
  for (const c of corrections) {
    const wrong = c.whatYouSaid?.trim();
    const right = c.betterGerman?.trim();
    if (!wrong || !right) continue;
    const category = c.category?.trim() || 'Grammatik';
    const key = normalizeKey(category, right);
    const prev = byKey.get(key);
    if (prev) {
      byKey.set(key, {
        ...prev,
        wrongExample: wrong,
        explanation: c.explanation?.trim() || prev.explanation,
        count: prev.count + 1,
        consecutiveClean: 0,
        mastered: false,
        lastSeenAt: nowIso,
        nextReviewAt: nowIso,
        source: source || prev.source,
      });
    } else {
      byKey.set(key, {
        id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        category,
        wrongExample: wrong,
        correctGerman: right,
        explanation: c.explanation?.trim() || '',
        count: 1,
        consecutiveClean: 0,
        mastered: false,
        lastSeenAt: nowIso,
        nextReviewAt: nowIso,
        source,
      });
    }
  }

  const next = Array.from(byKey.values()).sort(
    (a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime(),
  );
  saveAllFehler(next);
  return next;
}

/** Backfill FehlerDNA from previously saved voice sessions if not yet recorded */
export function syncFehlerFromSessions(sessions: SavedSession[]): FehlerEntry[] {
  const existing = listFehlerEntries();
  const byKey = new Map<string, FehlerEntry>();
  for (const e of existing) {
    byKey.set(normalizeKey(e.category, e.correctGerman), e);
  }

  let changed = false;
  for (const s of sessions) {
    const corrections = s.report?.corrections;
    if (!corrections?.length) continue;
    for (const c of corrections) {
      const wrong = c.whatYouSaid?.trim();
      const right = c.betterGerman?.trim();
      if (!wrong || !right) continue;
      const category = c.category?.trim() || 'Grammatik';
      const key = normalizeKey(category, right);
      if (byKey.has(key)) continue;
      changed = true;
      byKey.set(key, {
        id: `f_${s.id}_${Math.random().toString(36).slice(2, 7)}`,
        category,
        wrongExample: wrong,
        correctGerman: right,
        explanation: c.explanation?.trim() || '',
        count: 1,
        consecutiveClean: 0,
        mastered: false,
        lastSeenAt: s.createdAt,
        nextReviewAt: s.createdAt,
        source: s.scenarioTitle,
      });
    }
  }

  if (!changed) return existing;
  const next = Array.from(byKey.values()).sort(
    (a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime(),
  );
  saveAllFehler(next);
  return next;
}

/** Record result of a FehlerDNA drill: 2 clean consecutive solves graduate the mistake */
export function recordFehlerDrillResult(id: string, passed: boolean): FehlerEntry[] {
  const now = Date.now();
  const next = listFehlerEntries().map((e) => {
    if (e.id !== id) return e;
    if (passed) {
      const clean = e.consecutiveClean + 1;
      const mastered = clean >= 2;
      const intervalDays = mastered ? 14 : 1;
      return {
        ...e,
        consecutiveClean: clean,
        mastered,
        lastSeenAt: new Date(now).toISOString(),
        nextReviewAt: new Date(now + intervalDays * 86400_000).toISOString(),
      };
    }
    return {
      ...e,
      count: e.count + 1,
      consecutiveClean: 0,
      mastered: false,
      lastSeenAt: new Date(now).toISOString(),
      nextReviewAt: new Date(now).toISOString(),
    };
  });
  saveAllFehler(next);
  return next;
}

export function toggleFehlerMastered(id: string): FehlerEntry[] {
  const now = Date.now();
  const next = listFehlerEntries().map((e) =>
    e.id === id
      ? {
          ...e,
          mastered: !e.mastered,
          consecutiveClean: !e.mastered ? 2 : 0,
          nextReviewAt: !e.mastered
            ? new Date(now + 14 * 86400_000).toISOString()
            : new Date(now).toISOString(),
        }
      : e,
  );
  saveAllFehler(next);
  return next;
}

export function deleteFehlerEntry(id: string): FehlerEntry[] {
  const next = listFehlerEntries().filter((e) => e.id !== id);
  saveAllFehler(next);
  return next;
}
