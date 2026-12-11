import {
  Behavior,
  EndSensitivity,
  FunctionResponseScheduling,
  GoogleGenAI,
  Modality,
  StartSensitivity,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import type { UiLang } from '../../shared/types.ts';
import { MicRecorder, PcmPlayer } from './audio.ts';
import { requestLiveToken } from './api.ts';
import {
  ensureNativeMicPermission,
  startBackgroundVoiceSession,
  stopBackgroundVoiceSession,
} from './backgroundAudio.ts';

export type LiveConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'paused'
  | 'error'
  | 'closed';

export interface SaveVocabCardPayload {
  german: string;
  translation: string;
  example?: string;
  kind: 'word' | 'phrase';
}

export interface LiveSessionCallbacks {
  onStateChange: (state: LiveConnectionState, message?: string) => void;
  onTranscriptDelta: (speaker: 'user' | 'coach', text: string) => void;
  onCoachSpeaking: (speaking: boolean) => void;
  onMicLevel: (level: number) => void;
  onSaveVocabCard?: (card: SaveVocabCardPayload) => { saved: boolean; alreadyExisted?: boolean } | void;
  onUsageUpdate?: (totalTokens: number) => void;
}

export interface ConnectOptions {
  systemInstruction: string;
  voiceName: string;
  uiLang: UiLang;
  startWithMic: boolean;
  notificationTitle?: string;
  notificationText?: string;
  initialTranscript?: Array<{ speaker: 'user' | 'coach'; text: string }>;
}

interface InternalTurn {
  speaker: 'user' | 'coach';
  text: string;
  timestamp: number;
}

const MAX_AUTO_RECONNECT_ATTEMPTS = 3;
const MAX_FALLBACK_TURNS = 26;
const ECHO_BARGE_IN_RMS_THRESHOLD = 0.045;
const ECHO_TAIL_GUARD_MS = 250;
const BARGE_IN_HOLD_MS = 1500;

const SAVE_VOCAB_CARD_TOOL: FunctionDeclaration = {
  name: 'save_vocab_card',
  description:
    'Save a German word or a complete German phrase/sentence to the learner personal flashcards/study list whenever the learner asks to remember, save, or add it.',
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      german: {
        type: Type.STRING,
        description:
          'Clean, grammatically correct German word (with article if noun, e.g. "das Viertel") or full German phrase/sentence (e.g. "Wie lange wirst du noch hier sein?").',
      },
      translation: {
        type: Type.STRING,
        description:
          'Natural translation into the learner native language (Ukrainian or Russian).',
      },
      example: {
        type: Type.STRING,
        description:
          'Optional short German example sentence if saving a single word; leave empty if the saved item is already a full sentence.',
      },
      kind: {
        type: Type.STRING,
        description: 'Use "phrase" for a multi-word sentence/expression, or "word" for a single vocabulary word.',
      },
    },
    required: ['german', 'translation', 'kind'],
  },
};

function isExpiredSessionError(code?: number, reason?: string): boolean {
  if (code === 1008) return true;
  if (!reason) return false;
  return /1008|session not found|expired|closed before setup completed|resumption/i.test(reason);
}

export class GeminiLiveCoachClient {
  private session: Session | null = null;
  private mic: MicRecorder | null = null;
  private player: PcmPlayer | null = null;
  private callbacks: LiveSessionCallbacks;
  private micEnabled = false;

  private connectOptions: ConnectOptions | null = null;
  private resumptionHandle: string | null = null;
  private manualDisconnect = false;
  private reconnecting = false;
  private setupCompleted = false;
  private connectionGen = 0;
  private handledFailureGen = -1;
  private consecutiveFailures = 0;
  private goAwayPending = false;
  private goAwayTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private isCoachSpeakingNow = false;
  private coachStoppedAt = 0;
  private bargeInUntil = 0;

  private transcriptHistory: InternalTurn[] = [];
  private lastConnectMode: 'initial' | 'resume' | 'fresh_fallback' = 'initial';
  private pendingInitialText: string | null = null;

  constructor(callbacks: LiveSessionCallbacks) {
    this.callbacks = callbacks;
  }

  async connect(options: ConnectOptions): Promise<void> {
    this.connectOptions = options;
    this.manualDisconnect = false;
    this.reconnecting = false;
    this.setupCompleted = false;
    this.consecutiveFailures = 0;
    this.goAwayPending = false;
    this.resumptionHandle = null;
    this.transcriptHistory = (options.initialTranscript || []).map((t) => ({
      speaker: t.speaker,
      text: t.text,
      timestamp: Date.now(),
    }));
    this.lastConnectMode = this.transcriptHistory.length > 0 ? 'fresh_fallback' : 'initial';

    this.callbacks.onStateChange('connecting');

    try {
      if (!this.player) {
        this.player = new PcmPlayer((speaking) => {
          const wasSpeaking = this.isCoachSpeakingNow;
          this.isCoachSpeakingNow = speaking;
          if (wasSpeaking && !speaking) {
            this.coachStoppedAt = Date.now();
          }
          this.callbacks.onCoachSpeaking(speaking);
          if (!speaking && this.goAwayPending && !this.reconnecting && !this.manualDisconnect) {
            void this.performSeamlessReconnect(false);
          }
        });
      }

      if (options.startWithMic) {
        await ensureNativeMicPermission();
      }

      await this.openLiveWebSocket(false);

      if (options.startWithMic && !this.mic) {
        await this.startMic();
      }

      await startBackgroundVoiceSession(
        options.notificationTitle || 'Deutsch Coach — Live',
        options.notificationText || 'Voice session active. You can turn off the screen.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed.';
      this.callbacks.onStateChange('error', msg);
      await this.disconnect();
      throw err;
    }
  }

  /** Mid-session live instruction update (Gemini 4 Live) without disconnecting! */
  updateSystemInstruction(newInstruction: string): void {
    if (!this.connectOptions) return;
    this.connectOptions = {
      ...this.connectOptions,
      systemInstruction: newInstruction,
    };

    if (this.session && this.setupCompleted && !this.reconnecting) {
      try {
        const sessionWithContext = this.session as Session & {
          sendContextUpdate?: (params: {
            systemInstruction?: { parts: Array<{ text: string }> };
          }) => void;
        };
        if (typeof sessionWithContext.sendContextUpdate === 'function') {
          sessionWithContext.sendContextUpdate({
            systemInstruction: {
              parts: [{ text: newInstruction }],
            },
          });
        }
      } catch (err) {
        console.warn('[Gemini Live] sendContextUpdate fallback:', err);
      }
    }
  }

  private buildSystemInstructionWithFallback(includeTranscriptContext: boolean): string {
    const base = this.connectOptions?.systemInstruction ?? '';
    if (!includeTranscriptContext || this.transcriptHistory.length === 0) {
      return base;
    }

    const recent = this.transcriptHistory.slice(-MAX_FALLBACK_TURNS);
    const formatted = recent
      .map((t, i) => `${i + 1}. [${t.speaker === 'user' ? 'LEARNER' : 'COACH'}]: ${t.text}`)
      .join('\n');

    return [
      base,
      '',
      'PREVIOUS CONTEXT OF THIS VOICE SESSION (connection was just refreshed):',
      'Continue naturally from where we left off. Do NOT greet again or restart the roleplay.',
      formatted,
    ].join('\n');
  }

  private recordTurn(speaker: 'user' | 'coach', chunk: string) {
    if (!chunk.trim()) return;
    const last = this.transcriptHistory[this.transcriptHistory.length - 1];
    if (last && last.speaker === speaker && Date.now() - last.timestamp < 12000) {
      const needsSpace =
        !last.text.endsWith(' ') && !chunk.startsWith(' ') && !/^[,.;:!?]/.test(chunk);
      last.text = `${last.text}${needsSpace ? ' ' : ''}${chunk}`;
      last.timestamp = Date.now();
    } else {
      this.transcriptHistory.push({
        speaker,
        text: chunk.trimStart(),
        timestamp: Date.now(),
      });
      if (this.transcriptHistory.length > 80) {
        this.transcriptHistory = this.transcriptHistory.slice(-60);
      }
    }
  }

  private async openLiveWebSocket(isReconnect: boolean): Promise<void> {
    if (!this.connectOptions) {
      throw new Error('Session options missing.');
    }

    const gen = ++this.connectionGen;
    this.setupCompleted = false;

    const { token, model } = await requestLiveToken();
    if (gen !== this.connectionGen || this.manualDisconnect) {
      return;
    }

    const ai = new GoogleGenAI({
      apiKey: token,
      httpOptions: { apiVersion: 'v1beta' },
    });

    const useResumeHandle = Boolean(isReconnect && this.resumptionHandle);
    const useTranscriptFallback = Boolean(
      !useResumeHandle && this.transcriptHistory.length > 0,
    );
    this.lastConnectMode = useResumeHandle
      ? 'resume'
      : useTranscriptFallback
        ? 'fresh_fallback'
        : 'initial';

    const systemText = this.buildSystemInstructionWithFallback(useTranscriptFallback);
    const nativeCode = this.connectOptions.uiLang === 'ru' ? 'ru-RU' : 'uk-UA';

    const session = await ai.live.connect({
      model,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: this.connectOptions.voiceName,
            },
          },
        },
        systemInstruction: {
          parts: [{ text: systemText }],
        },
        tools: [
          {
            functionDeclarations: [SAVE_VOCAB_CARD_TOOL],
          },
        ],
        realtimeInputConfig: {
          automaticActivityDetection: {
            disabled: false,
            startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
            endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW,
            prefixPaddingMs: 120,
            silenceDurationMs: 1900,
          },
        },
        inputAudioTranscription: {
          languageCodes: ['de-DE', nativeCode],
        },
        outputAudioTranscription: {
          languageCodes: ['de-DE', nativeCode],
        },
        contextWindowCompression: {
          slidingWindow: {},
        },
        sessionResumption:
          useResumeHandle && this.resumptionHandle ? { handle: this.resumptionHandle } : {},
      },
      callbacks: {
        onopen: () => {
          if (gen !== this.connectionGen || this.manualDisconnect) return;
          console.info('[Gemini 4 Live WS open, awaiting setupComplete]');
        },
        onmessage: (msg: LiveServerMessage) => {
          if (gen !== this.connectionGen || this.manualDisconnect) return;
          this.handleServerMessage(msg);
        },
        onerror: (err: ErrorEvent) => {
          if (gen !== this.connectionGen || this.manualDisconnect) return;
          console.error('[Gemini 4 Live error]', err);
        },
        onclose: (event: CloseEvent) => {
          if (gen !== this.connectionGen || this.manualDisconnect) return;
          console.info('[Gemini 4 Live closed]', event.code, event.reason);
          this.session = null;
          this.setupCompleted = false;
          this.handleConnectionFailure(gen, event.code, event.reason, useResumeHandle);
        },
      },
    });

    if (gen !== this.connectionGen || this.manualDisconnect) {
      try {
        session.close();
      } catch {
        // ignore
      }
      return;
    }

    this.session = session;
  }

  private handleConnectionFailure(
    gen: number,
    code?: number,
    reason?: string,
    wasResumeAttempt = false,
  ) {
    if (this.manualDisconnect || gen !== this.connectionGen) return;
    if (this.handledFailureGen === gen) return;
    this.handledFailureGen = gen;
    this.reconnecting = false;
    this.clearTimers();

    if ((wasResumeAttempt || this.resumptionHandle) && isExpiredSessionError(code, reason)) {
      this.resumptionHandle = null;
      if (this.consecutiveFailures < MAX_AUTO_RECONNECT_ATTEMPTS) {
        this.consecutiveFailures += 1;
        this.callbacks.onStateChange('reconnecting');
        this.reconnectTimer = window.setTimeout(() => {
          if (!this.manualDisconnect) {
            void this.performSeamlessReconnect(true);
          }
        }, 600);
        return;
      }
    }

    if (this.consecutiveFailures < MAX_AUTO_RECONNECT_ATTEMPTS) {
      this.scheduleAutoReconnect(reason);
    } else {
      this.callbacks.onStateChange('closed', reason);
    }
  }

  private handleServerMessage(msg: LiveServerMessage) {
    if (msg.setupComplete && !this.setupCompleted) {
      this.setupCompleted = true;
      this.reconnecting = false;
      this.goAwayPending = false;
      this.consecutiveFailures = 0;

      this.callbacks.onStateChange('connected', this.lastConnectMode);

      if (this.pendingInitialText && this.session) {
        const queued = this.pendingInitialText;
        this.pendingInitialText = null;
        this.session.sendRealtimeInput({ text: queued });
      }
    }

    if (msg.usageMetadata?.totalTokenCount) {
      this.callbacks.onUsageUpdate?.(msg.usageMetadata.totalTokenCount);
    }

    if (msg.sessionResumptionUpdate?.resumable && msg.sessionResumptionUpdate.newHandle) {
      this.resumptionHandle = msg.sessionResumptionUpdate.newHandle;
    }

    if (msg.goAway && !this.goAwayPending && !this.manualDisconnect) {
      this.goAwayPending = true;
      if (!this.isCoachSpeakingNow) {
        void this.performSeamlessReconnect(false);
      } else {
        this.clearTimers();
        this.goAwayTimer = window.setTimeout(() => {
          if (this.goAwayPending && !this.reconnecting && !this.manualDisconnect) {
            void this.performSeamlessReconnect(false);
          }
        }, 15000);
      }
    }

    if (msg.toolCall?.functionCalls?.length) {
      const responses = msg.toolCall.functionCalls.map((call) => {
        if (call.name === 'save_vocab_card') {
          const args = (call.args ?? {}) as Record<string, unknown>;
          const german = typeof args.german === 'string' ? args.german.trim() : '';
          const translation = typeof args.translation === 'string' ? args.translation.trim() : '';
          const example = typeof args.example === 'string' ? args.example.trim() : '';
          const rawKind = typeof args.kind === 'string' ? args.kind.toLowerCase() : '';
          const kind: 'word' | 'phrase' =
            rawKind === 'phrase' || german.split(/\s+/).length >= 4 || /[.?!]$/.test(german)
              ? 'phrase'
              : 'word';

          if (!german) {
            return {
              id: call.id,
              name: call.name,
              response: { saved: false, error: 'Missing german text' },
              scheduling: FunctionResponseScheduling.WHEN_IDLE,
            };
          }

          const result = this.callbacks.onSaveVocabCard?.({
            german,
            translation,
            example,
            kind,
          });

          return {
            id: call.id,
            name: call.name,
            response: {
              saved: result?.saved ?? true,
              alreadyExisted: result?.alreadyExisted ?? false,
              german,
              kind,
            },
            scheduling: FunctionResponseScheduling.WHEN_IDLE,
          };
        }

        return {
          id: call.id,
          name: call.name,
          response: { error: `Unknown function: ${call.name}` },
          scheduling: FunctionResponseScheduling.WHEN_IDLE,
        };
      });

      if (this.session && responses.length > 0) {
        try {
          this.session.sendToolResponse({ functionResponses: responses });
        } catch (err) {
          console.warn('[Gemini Live] sendToolResponse error:', err);
        }
      }
    }

    const content = msg.serverContent;
    if (!content) return;

    if (content.interrupted) {
      this.player?.interrupt();
    }

    if (content.modelTurn?.parts) {
      for (const part of content.modelTurn.parts) {
        if (part.inlineData?.data) {
          this.player?.enqueueBase64Pcm(part.inlineData.data);
        }
      }
    }

    if (content.inputTranscription?.text) {
      this.recordTurn('user', content.inputTranscription.text);
      this.callbacks.onTranscriptDelta('user', content.inputTranscription.text);
    }

    if (content.outputTranscription?.text) {
      this.recordTurn('coach', content.outputTranscription.text);
      this.callbacks.onTranscriptDelta('coach', content.outputTranscription.text);
    }
  }

  private scheduleAutoReconnect(reason?: string) {
    this.consecutiveFailures += 1;
    const delayMs = Math.min(4000, 1000 * Math.pow(2, this.consecutiveFailures - 1));
    this.callbacks.onStateChange('reconnecting', reason);

    this.clearTimers();
    this.reconnectTimer = window.setTimeout(() => {
      if (!this.manualDisconnect) {
        void this.performSeamlessReconnect(false);
      }
    }, delayMs);
  }

  private async performSeamlessReconnect(forceFreshSession: boolean): Promise<void> {
    if (this.reconnecting || this.manualDisconnect) return;
    this.reconnecting = true;
    this.setupCompleted = false;
    this.goAwayPending = false;
    this.clearTimers();

    if (forceFreshSession) {
      this.resumptionHandle = null;
    }

    this.callbacks.onStateChange('reconnecting');

    const closingGen = ++this.connectionGen;
    const oldSession = this.session;
    this.session = null;
    if (oldSession) {
      try {
        oldSession.close();
      } catch {
        // ignore
      }
    }

    const wasResume = Boolean(this.resumptionHandle);
    try {
      await this.openLiveWebSocket(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Reconnect failed.';
      const activeGen = Math.max(this.connectionGen, closingGen);
      this.handleConnectionFailure(activeGen, undefined, msg, wasResume);
    }
  }

  async reconnectManually(): Promise<void> {
    if (!this.connectOptions) return;
    this.manualDisconnect = false;
    this.reconnecting = false;
    this.consecutiveFailures = 0;
    this.handledFailureGen = -1;
    await this.performSeamlessReconnect(false);
  }

  /** Pause the live session cleanly: closes WebSocket & mic to avoid 120s inactivity timeout while keeping transcript context */
  async pause(): Promise<void> {
    this.manualDisconnect = true;
    this.reconnecting = false;
    this.setupCompleted = false;
    this.goAwayPending = false;
    this.connectionGen += 1;
    this.clearTimers();

    await stopBackgroundVoiceSession();

    if (this.mic) {
      await this.mic.stop();
      this.mic = null;
    }
    this.micEnabled = false;
    this.callbacks.onMicLevel(0);

    this.player?.interrupt();

    if (this.session) {
      try {
        this.session.close();
      } catch {
        // ignore
      }
      this.session = null;
    }

    this.callbacks.onStateChange('paused');
  }

  /** Resume a paused session seamlessly with preserved transcript context */
  async resume(startWithMic = true): Promise<void> {
    if (!this.connectOptions) return;
    this.manualDisconnect = false;
    this.reconnecting = false;
    this.setupCompleted = false;
    this.consecutiveFailures = 0;
    this.handledFailureGen = -1;
    this.goAwayPending = false;

    this.callbacks.onStateChange('connecting');

    try {
      if (!this.player) {
        this.player = new PcmPlayer((speaking) => {
          const wasSpeaking = this.isCoachSpeakingNow;
          this.isCoachSpeakingNow = speaking;
          if (wasSpeaking && !speaking) {
            this.coachStoppedAt = Date.now();
          }
          this.callbacks.onCoachSpeaking(speaking);
          if (!speaking && this.goAwayPending && !this.reconnecting && !this.manualDisconnect) {
            void this.performSeamlessReconnect(false);
          }
        });
      }

      if (startWithMic) {
        await ensureNativeMicPermission();
      }

      // Force fresh WebSocket with transcript fallback if paused for a while (resumption handle may expire)
      await this.openLiveWebSocket(false);

      if (startWithMic && !this.mic) {
        await this.startMic();
      }

      await startBackgroundVoiceSession(
        this.connectOptions.notificationTitle || 'Deutsch Coach — Live',
        this.connectOptions.notificationText || 'Voice session active. You can turn off the screen.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Resume failed.';
      this.callbacks.onStateChange('error', msg);
      throw err;
    }
  }

  async startMic(): Promise<void> {
    if (this.mic) {
      this.mic.setMuted(false);
      this.micEnabled = true;
      return;
    }
    this.mic = new MicRecorder();
    await this.mic.start((base64Pcm, rms) => {
      const now = Date.now();
      const inEchoWindow =
        this.isCoachSpeakingNow || now - this.coachStoppedAt < ECHO_TAIL_GUARD_MS;

      if (inEchoWindow) {
        if (rms >= ECHO_BARGE_IN_RMS_THRESHOLD) {
          this.bargeInUntil = now + BARGE_IN_HOLD_MS;
        }
        if (now >= this.bargeInUntil) {
          this.callbacks.onMicLevel(0);
          return;
        }
      }

      this.callbacks.onMicLevel(Math.min(1, rms * 6));
      if (this.session && this.setupCompleted && !this.reconnecting) {
        this.session.sendRealtimeInput({
          audio: {
            data: base64Pcm,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      }
    });
    this.micEnabled = true;
  }

  setMicMuted(muted: boolean) {
    if (!this.mic) return;
    this.mic.setMuted(muted);
    this.micEnabled = !muted;
    this.callbacks.onMicLevel(0);
    if (muted && this.session && this.setupCompleted && !this.reconnecting) {
      this.session.sendRealtimeInput({ audioStreamEnd: true });
    }
  }

  isMicActive(): boolean {
    return this.micEnabled;
  }

  sendText(text: string, recordAsUser = true) {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (this.session && this.setupCompleted && !this.reconnecting) {
      if (recordAsUser) {
        this.recordTurn('user', trimmed);
      }
      this.session.sendRealtimeInput({ text: trimmed });
      return;
    }
    if (this.session && !this.setupCompleted && !this.reconnecting) {
      this.pendingInitialText = trimmed;
    }
  }

  private clearTimers() {
    if (this.goAwayTimer !== null) {
      window.clearTimeout(this.goAwayTimer);
      this.goAwayTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  async disconnect(): Promise<void> {
    this.manualDisconnect = true;
    this.reconnecting = false;
    this.setupCompleted = false;
    this.goAwayPending = false;
    this.connectionGen += 1;
    this.clearTimers();

    await stopBackgroundVoiceSession();

    if (this.mic) {
      await this.mic.stop();
      this.mic = null;
    }
    this.micEnabled = false;
    this.callbacks.onMicLevel(0);

    if (this.session) {
      try {
        this.session.close();
      } catch {
        // ignore
      }
      this.session = null;
    }

    if (this.player) {
      await this.player.close();
      this.player = null;
    }
  }
}
