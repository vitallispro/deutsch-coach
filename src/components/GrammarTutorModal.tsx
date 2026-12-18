import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  GraduationCap,
  Loader2,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type {
  TutorChatMessage,
  TutorLessonContext,
  TutorMiniLesson,
  UiLang,
} from '../../shared/types.ts';
import { requestTutorChatReply, requestTutorLesson } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { speakGermanText } from '../lib/vocabStore.ts';

interface GrammarTutorModalProps {
  uiLang: UiLang;
  context: TutorLessonContext;
  onClose: () => void;
  onMissingApiKey: () => void;
}

export function GrammarTutorModal({
  uiLang,
  context,
  onClose,
  onMissingApiKey,
}: GrammarTutorModalProps) {
  const dict = t(uiLang);
  const isUk = uiLang === 'uk';

  const [loadingLesson, setLoadingLesson] = useState(true);
  const [lesson, setLesson] = useState<TutorMiniLesson | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<TutorChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingLesson(true);
    setLesson(null);
    setMessages([]);
    setErrorMsg(null);

    void requestTutorLesson({ context, uiLang })
      .then((res) => {
        if (cancelled) return;
        setLesson(res);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Failed to load lesson';
        if (msg === 'NO_API_KEY') {
          setErrorMsg(dict.noApiKeyError);
          onMissingApiKey();
        } else {
          setErrorMsg(msg);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingLesson(false);
      });

    return () => {
      cancelled = true;
    };
  }, [context, uiLang]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendMessage = async (textToSend?: string) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || sending) return;
    setInput('');
    setErrorMsg(null);
    const nextHistory: TutorChatMessage[] = [...messages, { role: 'user', text: clean }];
    setMessages(nextHistory);
    setSending(true);
    try {
      const reply = await requestTutorChatReply({
        context,
        lesson,
        history: messages,
        userMessage: clean,
        uiLang,
      });
      setMessages([...nextHistory, { role: 'tutor', text: reply }]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Chat error';
      if (msg === 'NO_API_KEY') {
        setErrorMsg(dict.noApiKeyError);
        onMissingApiKey();
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSending(false);
    }
  };

  const quickPrompts = isUk
    ? [
        'Поясни ще простіше на прикладах',
        'Дай мені 3 речення з пропусками на перевірку',
        'Яка різниця з подібним правилом на B1?',
      ]
    : [
        'Объясни ещё проще на примерах',
        'Дай мне 3 предложения с пропусками на проверку',
        'Какая разница с похожим правилом на B1?',
      ];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(18, 22, 20, 0.56)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 740,
          maxHeight: '90dvh',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 18,
          boxShadow: 'var(--shadow-md)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '14px 16px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: 'var(--accent)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <GraduationCap size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                {isUk ? 'Репетитор B1 · Міні-урок і чат' : 'Репетитор B1 · Мини-урок и чат'}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                {context.category ? `[${context.category}] ` : ''}
                {context.topic}
              </div>
            </div>
          </div>

          <button type="button" className="icon-btn" onClick={onClose} aria-label={dict.closeBtn}>
            <X size={16} />
          </button>
        </div>

        {/* Scrollable body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
          {context.wrongExample && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                marginBottom: 14,
                fontSize: 13.5,
              }}
            >
              <div style={{ color: 'var(--danger)', textDecoration: 'line-through' }}>
                {context.wrongExample}
              </div>
              {context.correctGerman && (
                <div style={{ color: 'var(--accent)', fontWeight: 700, marginTop: 2 }}>
                  → {context.correctGerman}
                </div>
              )}
            </div>
          )}

          {errorMsg && <div className="error-banner">{errorMsg}</div>}

          {loadingLesson ? (
            <div style={{ textAlign: 'center', padding: '36px 12px', color: 'var(--text-muted)' }}>
              <Loader2 size={28} className="spin-icon" style={{ color: 'var(--accent)', marginBottom: 8 }} />
              <div style={{ fontSize: 14 }}>
                {isUk
                  ? 'Репетитор готує міні-урок і таблицю саме під твою тему...'
                  : 'Репетитор готовит мини-урок и таблицу именно под твою тему...'}
              </div>
            </div>
          ) : (
            lesson && (
              <div style={{ display: 'grid', gap: 14, marginBottom: 16 }}>
                <div>
                  <h3 style={{ margin: '0 0 6px', fontSize: 17 }}>{lesson.title}</h3>
                  <p style={{ margin: 0, fontSize: 14, color: 'var(--text)' }}>{lesson.whyItHappened}</p>
                </div>

                <div
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: 'var(--accent-soft)',
                    border: '1px solid var(--accent)',
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', marginBottom: 4 }}>
                    {isUk ? 'Правило простими словами' : 'Правило простыми словами'}
                  </div>
                  <div style={{ fontSize: 14, lineHeight: 1.5 }}>{lesson.ruleSummary}</div>
                </div>

                {/* Cheat table */}
                {lesson.cheatTable.length > 0 && (
                  <div>
                    <p className="section-label" style={{ marginBottom: 6 }}>
                      {isUk ? 'Шпаргалка' : 'Шпаргалка'}
                    </p>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {lesson.cheatTable.map((row, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'minmax(90px, 1fr) minmax(110px, 1.1fr) minmax(140px, 1.6fr) auto',
                            gap: 8,
                            alignItems: 'center',
                            padding: '8px 10px',
                            borderRadius: 9,
                            background: 'var(--bg)',
                            border: '1px solid var(--border)',
                            fontSize: 13,
                          }}
                        >
                          <strong>{row.label}</strong>
                          <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{row.pattern}</span>
                          <span>{row.exampleDe}</span>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ height: 28, padding: '0 7px' }}
                            onClick={() => speakGermanText(row.exampleDe)}
                            aria-label={dict.vocabListen}
                          >
                            <Volume2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Examples */}
                {lesson.examplesDe.length > 0 && (
                  <div>
                    <p className="section-label" style={{ marginBottom: 6 }}>
                      {isUk ? 'Приклади рівня B1' : 'Примеры уровня B1'}
                    </p>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {lesson.examplesDe.map((ex, i) => (
                        <div
                          key={i}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            padding: '8px 10px',
                            borderRadius: 9,
                            border: '1px solid var(--border)',
                            fontSize: 13.5,
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600 }}>{ex.german}</div>
                            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                              {ex.translation}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ height: 30, padding: '0 8px', flexShrink: 0 }}
                            onClick={() => speakGermanText(ex.german)}
                            aria-label={dict.vocabListen}
                          >
                            <Volume2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Trap */}
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--amber-soft)',
                    border: '1px solid #fcd34d',
                    fontSize: 13.5,
                    display: 'flex',
                    gap: 8,
                    alignItems: 'flex-start',
                  }}
                >
                  <AlertTriangle size={16} style={{ color: 'var(--amber)', flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong style={{ color: 'var(--amber)' }}>
                      {isUk ? 'Типова пастка на B1: ' : 'Типичная ловушка на B1: '}
                    </strong>
                    {lesson.commonTrap}
                  </div>
                </div>

                {/* Quick check prompt */}
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--bg)',
                    border: '1.5px dashed var(--accent)',
                    fontSize: 13.5,
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--accent)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Sparkles size={14} />
                    {isUk ? 'Міні-перевірка (напиши відповідь у чат нижче):' : 'Мини-проверка (напиши ответ в чат ниже):'}
                  </div>
                  <div>{lesson.quickCheckQuestionDe}</div>
                </div>
              </div>
            )
          )}

          {/* Chat messages */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <p className="section-label" style={{ marginBottom: 8 }}>
              {isUk ? 'Запитай репетитора або відповідай тут' : 'Спроси репетитора или отвечай здесь'}
            </p>

            {messages.length === 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {quickPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="icon-btn"
                    style={{ height: 'auto', padding: '6px 10px', fontSize: 12.5 }}
                    onClick={() => void sendMessage(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            <div style={{ display: 'grid', gap: 8 }}>
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  style={{
                    alignSelf: m.role === 'user' ? 'end' : 'start',
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: m.role === 'user' ? 'var(--accent)' : 'var(--bg)',
                    color: m.role === 'user' ? '#fff' : 'var(--text)',
                    border: m.role === 'user' ? 'none' : '1px solid var(--border)',
                    fontSize: 13.5,
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.5,
                  }}
                >
                  {m.text}
                </div>
              ))}
              {sending && (
                <div style={{ fontSize: 13, color: 'var(--text-muted)', display: 'flex', gap: 6, alignItems: 'center' }}>
                  <Loader2 size={14} className="spin-icon" />
                  {isUk ? 'Репетитор пише...' : 'Репетитор пишет...'}
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
          </div>
        </div>

        {/* Chat input footer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          style={{
            display: 'flex',
            gap: 8,
            padding: '12px 16px',
            borderTop: '1px solid var(--border)',
            background: 'var(--bg)',
          }}
        >
          <input
            type="text"
            className="text-input"
            style={{ flex: 1 }}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
            placeholder={
              isUk
                ? 'Напиши відповідь або запитай «чому так?»...'
                : 'Напиши ответ или спроси «почему так?»...'
            }
          />
          <button
            type="submit"
            className="pill-btn active"
            disabled={sending || !input.trim()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 14px' }}
          >
            <Send size={15} />
            {dict.sendBtn}
          </button>
        </form>
      </div>
      <style>{`.spin-icon { animation: spin 1s linear infinite; } @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
