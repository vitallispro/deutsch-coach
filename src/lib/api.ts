import type {
  CefrLevel,
  CoachMode,
  PronunciationCheckResult,
  SavedSession,
  SessionReviewReport,
  TranscriptEntry,
  UiLang,
} from '../../shared/types.ts';
import {
  DEFAULT_LIVE_MODEL,
  DEFAULT_REVIEW_MODEL,
  checkPronunciationClientSide,
  deleteLocalSession,
  generateGermanReviewClientSide,
  getLocalApiKey,
  isNativeAndroid,
  listLocalSessions,
  saveLocalSession,
  summarizeSessionForHandoffClientSide,
} from './standalone.ts';

export interface HealthResponse {
  ok: boolean;
  hasApiKey: boolean;
  liveModel: string;
  reviewModel: string;
  standalone: boolean;
}

let useStandaloneMode = isNativeAndroid();

export function isStandaloneMode(): boolean {
  return useStandaloneMode;
}

export async function fetchHealth(): Promise<HealthResponse> {
  if (isNativeAndroid()) {
    useStandaloneMode = true;
    return {
      ok: true,
      hasApiKey: getLocalApiKey().length > 0,
      liveModel: DEFAULT_LIVE_MODEL,
      reviewModel: DEFAULT_REVIEW_MODEL,
      standalone: true,
    };
  }

  try {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error('Server health failed');
    const data = await res.json();
    useStandaloneMode = false;
    return {
      ...data,
      hasApiKey: Boolean(data.hasApiKey || getLocalApiKey()),
      standalone: false,
    };
  } catch {
    useStandaloneMode = true;
    return {
      ok: true,
      hasApiKey: getLocalApiKey().length > 0,
      liveModel: DEFAULT_LIVE_MODEL,
      reviewModel: DEFAULT_REVIEW_MODEL,
      standalone: true,
    };
  }
}

export async function requestLiveToken(): Promise<{
  token: string;
  model: string;
  expiresAt: string;
}> {
  if (useStandaloneMode || isNativeAndroid()) {
    const localKey = getLocalApiKey();
    if (!localKey) {
      throw new Error('NO_API_KEY');
    }
    return {
      token: localKey,
      model: DEFAULT_LIVE_MODEL,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    };
  }

  const res = await fetch('/api/live-token', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) {
    const localKey = getLocalApiKey();
    if (localKey) {
      return {
        token: localKey,
        model: DEFAULT_LIVE_MODEL,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      };
    }
    throw new Error(data.error || 'Token error');
  }
  return data;
}

export async function saveRawSessionApi(session: SavedSession): Promise<SavedSession> {
  // Always persist locally immediately so transcripts are never lost even on network failure
  saveLocalSession(session);
  if (useStandaloneMode || isNativeAndroid()) {
    return session;
  }
  try {
    await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(session),
    });
  } catch {
    // local copy already saved
  }
  return session;
}

export async function requestSessionReview(payload: {
  sessionId?: string;
  createdAt?: string;
  uiLang: UiLang;
  level: CefrLevel;
  mode: CoachMode;
  voiceName: string;
  scenarioId: string;
  scenarioTitle: string;
  customTopic?: string;
  durationSeconds: number;
  transcript: TranscriptEntry[];
}): Promise<{ session: SavedSession; report: SessionReviewReport }> {
  if (useStandaloneMode || isNativeAndroid()) {
    const apiKey = getLocalApiKey();
    if (!apiKey) {
      throw new Error('NO_API_KEY');
    }
    return generateGermanReviewClientSide({ ...payload, apiKey });
  }

  const res = await fetch('/api/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    const localKey = getLocalApiKey();
    if (localKey) {
      return generateGermanReviewClientSide({ ...payload, apiKey: localKey });
    }
    throw new Error(data.error || 'Review error');
  }
  saveLocalSession(data.session);
  return data;
}

export async function requestContextHandoffSummary(payload: {
  uiLang: UiLang;
  level: CefrLevel;
  scenarioTitle: string;
  transcript: TranscriptEntry[];
}): Promise<string> {
  if (useStandaloneMode || isNativeAndroid()) {
    const apiKey = getLocalApiKey();
    if (!apiKey) {
      throw new Error('NO_API_KEY');
    }
    return summarizeSessionForHandoffClientSide({ ...payload, apiKey });
  }

  const res = await fetch('/api/summarize-handoff', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    const localKey = getLocalApiKey();
    if (localKey) {
      return summarizeSessionForHandoffClientSide({ ...payload, apiKey: localKey });
    }
    throw new Error(data.error || 'Summary error');
  }
  return String(data.summary || '');
}

export async function requestPronunciationCheck(payload: {
  targetGerman: string;
  audioWavBase64: string;
  uiLang: UiLang;
}): Promise<PronunciationCheckResult> {
  if (useStandaloneMode || isNativeAndroid()) {
    const apiKey = getLocalApiKey();
    if (!apiKey) {
      throw new Error('NO_API_KEY');
    }
    return checkPronunciationClientSide({ ...payload, apiKey });
  }

  const res = await fetch('/api/check-pronunciation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    const localKey = getLocalApiKey();
    if (localKey) {
      return checkPronunciationClientSide({ ...payload, apiKey: localKey });
    }
    throw new Error(data.error || 'Pronunciation check error');
  }
  return data.result as PronunciationCheckResult;
}

export async function fetchSessions(): Promise<SavedSession[]> {
  const local = listLocalSessions();
  if (useStandaloneMode || isNativeAndroid()) {
    return local;
  }
  try {
    const res = await fetch('/api/sessions');
    if (!res.ok) return local;
    const data = await res.json();
    const serverList = (data.sessions || []) as SavedSession[];
    const byId = new Map<string, SavedSession>();
    for (const s of [...serverList, ...local]) {
      const existing = byId.get(s.id);
      if (!existing || (!existing.report && s.report)) {
        byId.set(s.id, s);
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  } catch {
    return local;
  }
}

export async function deleteSessionApi(id: string): Promise<void> {
  if (useStandaloneMode || isNativeAndroid()) {
    deleteLocalSession(id);
    return;
  }
  await fetch(`/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
