import type { ArticleNoun, GermanArticle } from '../../shared/articles.ts';
import type { SavedSession, VocabItem } from '../../shared/types.ts';
import { speakNativeText } from './backgroundAudio.ts';

const VOCAB_STORAGE = 'deutsch_coach_vocab_v1';

export type VocabKind = 'word' | 'phrase';

export interface PersonalVocabEntry {
  id: string;
  german: string;
  translation: string;
  example: string;
  kind?: VocabKind;
  sourceScenario?: string;
  addedAt: string;
  mastered: boolean;
  // SM-2 spaced repetition metadata (backward-compatible)
  sm2Interval?: number; // days
  sm2Ease?: number; // default 2.5
  sm2Reps?: number;
  nextReviewAt?: string;
  lastReviewedAt?: string;
}

export type Sm2Quality = 0 | 3 | 4 | 5; // 0=Again, 3=Hard, 4=Good, 5=Easy

export function isVocabDue(entry: PersonalVocabEntry, nowMs = Date.now()): boolean {
  if (entry.mastered && !entry.nextReviewAt) return false;
  if (!entry.nextReviewAt) return !entry.mastered;
  const dueMs = new Date(entry.nextReviewAt).getTime();
  return !Number.isFinite(dueMs) || dueMs <= nowMs;
}

export function listDueVocab(entries = listPersonalVocab()): PersonalVocabEntry[] {
  const now = Date.now();
  return entries.filter((e) => isVocabDue(e, now));
}

export function reviewVocabSm2(id: string, quality: Sm2Quality): PersonalVocabEntry[] {
  const now = Date.now();
  const next = listPersonalVocab().map((entry) => {
    if (entry.id !== id) return entry;
    let reps = entry.sm2Reps ?? 0;
    let interval = entry.sm2Interval ?? 0;
    let ease = entry.sm2Ease ?? 2.5;

    if (quality < 3) {
      reps = 0;
      interval = 1;
    } else {
      if (reps === 0) {
        interval = quality === 5 ? 3 : 1;
      } else if (reps === 1) {
        interval = quality === 3 ? 3 : quality === 5 ? 7 : 6;
      } else {
        const factor = quality === 3 ? ease * 0.8 : quality === 5 ? ease * 1.15 : ease;
        interval = Math.max(1, Math.round(interval * factor));
      }
      reps += 1;
      ease = Math.max(1.3, ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
    }

    const nextReviewAt = new Date(now + interval * 86400_000).toISOString();
    return {
      ...entry,
      sm2Reps: reps,
      sm2Interval: interval,
      sm2Ease: Number(ease.toFixed(2)),
      lastReviewedAt: new Date(now).toISOString(),
      nextReviewAt,
      mastered: reps >= 3 && interval >= 14,
    };
  });
  saveAllVocab(next);
  return next;
}

export function inferVocabKind(entry: Pick<PersonalVocabEntry, 'german' | 'kind'>): VocabKind {
  if (entry.kind === 'phrase' || entry.kind === 'word') return entry.kind;
  const trimmed = entry.german.trim();
  if (/[.?!]$/.test(trimmed) || trimmed.split(/\s+/).length >= 4) {
    return 'phrase';
  }
  return 'word';
}

function normalizeGermanKey(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function listPersonalVocab(): PersonalVocabEntry[] {
  try {
    const raw = localStorage.getItem(VOCAB_STORAGE);
    const parsed = raw ? (JSON.parse(raw) as PersonalVocabEntry[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAllVocab(entries: PersonalVocabEntry[]): void {
  try {
    localStorage.setItem(VOCAB_STORAGE, JSON.stringify(entries.slice(0, 500)));
  } catch {
    // ignore quota errors
  }
}

export function mergeVocabFromSession(
  items: VocabItem[],
  sourceScenario?: string,
): PersonalVocabEntry[] {
  if (!items.length) return listPersonalVocab();
  const existing = listPersonalVocab();
  const seen = new Set(existing.map((e) => normalizeGermanKey(e.german)));

  const newlyAdded: PersonalVocabEntry[] = [];
  for (const item of items) {
    const cleaned = item.german?.trim();
    if (!cleaned) continue;
    const key = normalizeGermanKey(cleaned);
    if (seen.has(key)) continue;
    seen.add(key);
    newlyAdded.push({
      id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      german: cleaned,
      translation: item.translation?.trim() || '',
      example: item.example?.trim() || '',
      sourceScenario,
      addedAt: new Date().toISOString(),
      mastered: false,
    });
  }

  const next = [...newlyAdded, ...existing];
  saveAllVocab(next);
  return next;
}

/** Backfill vocabulary from any previously saved sessions if not already imported */
export function syncVocabFromSessions(sessions: SavedSession[]): PersonalVocabEntry[] {
  let current = listPersonalVocab();
  const seen = new Set(current.map((e) => normalizeGermanKey(e.german)));
  const additions: PersonalVocabEntry[] = [];

  for (const s of sessions) {
    const vocab = s.report?.vocabulary;
    if (!vocab?.length) continue;
    for (const item of vocab) {
      const cleaned = item.german?.trim();
      if (!cleaned) continue;
      const key = normalizeGermanKey(cleaned);
      if (seen.has(key)) continue;
      seen.add(key);
      additions.push({
        id: `v_${s.id}_${Math.random().toString(36).slice(2, 7)}`,
        german: cleaned,
        translation: item.translation?.trim() || '',
        example: item.example?.trim() || '',
        sourceScenario: s.scenarioTitle,
        addedAt: s.createdAt,
        mastered: false,
      });
    }
  }

  if (additions.length > 0) {
    current = [...additions, ...current];
    saveAllVocab(current);
  }
  return current;
}

export function addManualVocab(payload: {
  german: string;
  translation: string;
  example?: string;
  kind?: VocabKind;
  sourceScenario?: string;
}): PersonalVocabEntry[] {
  const cleaned = payload.german.trim();
  if (!cleaned) return listPersonalVocab();
  const existing = listPersonalVocab();
  const key = normalizeGermanKey(cleaned);
  const filtered = existing.filter((e) => normalizeGermanKey(e.german) !== key);
  const kind = payload.kind ?? inferVocabKind({ german: cleaned });
  const entry: PersonalVocabEntry = {
    id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    german: cleaned,
    translation: payload.translation.trim(),
    example: payload.example?.trim() || '',
    kind,
    sourceScenario: payload.sourceScenario,
    addedAt: new Date().toISOString(),
    mastered: false,
  };
  const next = [entry, ...filtered];
  saveAllVocab(next);
  return next;
}

export function saveVocabCardFromLive(payload: {
  german: string;
  translation: string;
  example?: string;
  kind?: VocabKind;
  sourceScenario?: string;
}): { entries: PersonalVocabEntry[]; alreadyExisted: boolean } {
  const cleaned = payload.german.trim();
  if (!cleaned) {
    return { entries: listPersonalVocab(), alreadyExisted: false };
  }
  const existing = listPersonalVocab();
  const key = normalizeGermanKey(cleaned);
  const alreadyExisted = existing.some((e) => normalizeGermanKey(e.german) === key);
  const entries = addManualVocab(payload);
  return { entries, alreadyExisted };
}

export function toggleVocabMastered(id: string): PersonalVocabEntry[] {
  const next = listPersonalVocab().map((e) =>
    e.id === id ? { ...e, mastered: !e.mastered } : e,
  );
  saveAllVocab(next);
  return next;
}

export function deleteVocabEntry(id: string): PersonalVocabEntry[] {
  const next = listPersonalVocab().filter((e) => e.id !== id);
  saveAllVocab(next);
  return next;
}

/** Extract nouns starting with der / die / das from personal vocabulary for the Article Trainer */
export function extractArticleNounsFromVocab(entries: PersonalVocabEntry[]): ArticleNoun[] {
  const result: ArticleNoun[] = [];
  for (const e of entries) {
    const match = e.german.trim().match(/^(der|die|das)\s+([A-ZÄÖÜ][A-Za-zÄÖÜäöüß-]+)$/i);
    if (!match) continue;
    const article = match[1].toLowerCase() as GermanArticle;
    const noun = match[2];
    result.push({
      id: `uv_${e.id}`,
      noun,
      article,
      plural: '',
      level: 'A2',
      translation: { uk: e.translation, ru: e.translation },
      fromUserVocab: true,
    });
  }
  return result;
}

/** Clean dictionary plural notation like "der Lieblingsplatz, -plätze" -> "der Lieblingsplatz" */
function cleanTextForSpeech(text: string): string {
  return text.replace(/,\s*-[^\s,;]*\s*$/, '').trim();
}

/** Speak a German word/phrase using native Android TTS on Capacitor, or Web Speech API on desktop */
export function speakGermanText(text: string): void {
  const spokenText = cleanTextForSpeech(text);
  if (!spokenText) return;

  void speakNativeText(spokenText, 'de-DE', 0.92).then((handledNatively) => {
    if (handledNatively) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      synth.cancel();

      const speakNow = () => {
        const utterance = new SpeechSynthesisUtterance(spokenText);
        utterance.lang = 'de-DE';
        utterance.rate = 0.92;
        const voices = synth.getVoices();
        const deVoice =
          voices.find((v) => v.lang.toLowerCase() === 'de-de') ||
          voices.find((v) => v.lang.toLowerCase().startsWith('de'));
        if (deVoice) utterance.voice = deVoice;
        synth.speak(utterance);
      };

      if (synth.getVoices().length === 0) {
        const onVoicesChanged = () => {
          synth.removeEventListener?.('voiceschanged', onVoicesChanged);
          speakNow();
        };
        synth.addEventListener?.('voiceschanged', onVoicesChanged);
        // Fallback in case voiceschanged never fires
        window.setTimeout(() => {
          synth.removeEventListener?.('voiceschanged', onVoicesChanged);
          if (!synth.speaking) speakNow();
        }, 250);
      } else {
        speakNow();
      }
    } catch {
      // ignore speech synthesis errors on unsupported WebViews
    }
  });
}
