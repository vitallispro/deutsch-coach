import type {
  CefrLevel,
  CoachMode,
  SavedSession,
  SessionReviewReport,
  TranscriptEntry,
  UiLang,
} from '../../shared/types.ts';
import {
  DEFAULT_LIVE_MODEL,
  DEFAULT_REVIEW_MODEL,
  deleteLocalSession,
  generateGermanReviewClientSide,
  getLocalApiKey,
  isNativeAndroid,
  listLocalSessions,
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

export async function requestSessionReview(payload: {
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
  return data;
}

export async function fetchSessions(): Promise<SavedSession[]> {
  if (useStandaloneMode || isNativeAndroid()) {
    return listLocalSessions();
  }
  try {
    const res = await fetch('/api/sessions');
    if (!res.ok) return listLocalSessions();
    const data = await res.json();
    return data.sessions;
  } catch {
    return listLocalSessions();
  }
}

export async function deleteSessionApi(id: string): Promise<void> {
  if (useStandaloneMode || isNativeAndroid()) {
    deleteLocalSession(id);
    return;
  }
  await fetch(`/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
