import type { ArticleNoun, GermanArticle } from '../../shared/articles.ts';
import type { SavedSession, VocabItem } from '../../shared/types.ts';

const VOCAB_STORAGE = 'deutsch_coach_vocab_v1';

export interface PersonalVocabEntry {
  id: string;
  german: string;
  translation: string;
  example: string;
  sourceScenario?: string;
  addedAt: string;
  mastered: boolean;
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
}): PersonalVocabEntry[] {
  const cleaned = payload.german.trim();
  if (!cleaned) return listPersonalVocab();
  const existing = listPersonalVocab();
  const key = normalizeGermanKey(cleaned);
  const filtered = existing.filter((e) => normalizeGermanKey(e.german) !== key);
  const entry: PersonalVocabEntry = {
    id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    german: cleaned,
    translation: payload.translation.trim(),
    example: payload.example?.trim() || '',
    addedAt: new Date().toISOString(),
    mastered: false,
  };
  const next = [entry, ...filtered];
  saveAllVocab(next);
  return next;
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

/** Speak a German word/phrase using browser Web Speech API (if supported) */
export function speakGermanText(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'de-DE';
    utterance.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const deVoice = voices.find((v) => v.lang.toLowerCase().startsWith('de'));
    if (deVoice) utterance.voice = deVoice;
    window.speechSynthesis.speak(utterance);
  } catch {
    // ignore speech synthesis errors on unsupported WebViews
  }
}
