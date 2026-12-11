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
