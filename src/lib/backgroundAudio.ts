import { Capacitor, registerPlugin } from '@capacitor/core';

interface BackgroundAudioPluginInterface {
  start(options: { title: string; text: string }): Promise<{ granted?: boolean }>;
  stop(): Promise<void>;
  ensureMicPermission(): Promise<{ granted: boolean }>;
  speak(options: { text: string; lang?: string; rate?: number }): Promise<{ spoken: boolean }>;
}

const BackgroundAudio = registerPlugin<BackgroundAudioPluginInterface>('BackgroundAudio');

let wakeLockSentinel: WakeLockSentinel | null = null;

export async function ensureNativeMicPermission(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await BackgroundAudio.ensureMicPermission();
  } catch (err) {
    console.warn('[BackgroundAudio] ensureMicPermission failed:', err);
  }
}

export async function speakNativeText(
  text: string,
  lang = 'de-DE',
  rate = 0.92,
): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const res = await BackgroundAudio.speak({ text, lang, rate });
    return Boolean(res?.spoken);
  } catch (err) {
    console.warn('[BackgroundAudio] speak failed:', err);
    return false;
  }
}

export async function startBackgroundVoiceSession(
  title = 'Deutsch Coach — Активна сесія',
  text = 'Голосовий звʼязок активний. Екран можна вимкнути.',
): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await BackgroundAudio.start({ title, text });
    } catch (err) {
      console.warn('[BackgroundAudio] start failed:', err);
    }
    return;
  }

  try {
    if ('wakeLock' in navigator && navigator.wakeLock) {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
    }
  } catch {
    // ignore wake lock errors on desktop/unsupported browsers
  }
}

export async function stopBackgroundVoiceSession(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await BackgroundAudio.stop();
    } catch (err) {
      console.warn('[BackgroundAudio] stop failed:', err);
    }
    return;
  }

  if (wakeLockSentinel) {
    try {
      await wakeLockSentinel.release();
    } catch {
      // ignore
    }
    wakeLockSentinel = null;
  }
}
