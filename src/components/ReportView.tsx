import { useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, GraduationCap, Sparkles, MessageSquareText } from 'lucide-react';
import type { SavedSession, TutorLessonContext, UiLang } from '../../shared/types.ts';
import { t } from '../lib/i18n.ts';

interface ReportViewProps {
  uiLang: UiLang;
  session: SavedSession;
  onBack: () => void;
  onAnalyze?: (session: SavedSession) => void;
  onOpenTutor?: (ctx: TutorLessonContext) => void;
}

export function ReportView({ uiLang, session, onBack, onAnalyze, onOpenTutor }: ReportViewProps) {
  const dict = t(uiLang);
  const [showTranscript, setShowTranscript] = useState(false);
  const report = session.report;

  if (!report) {
    return (
      <div>
        <div style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <button type="button" className="icon-btn" onClick={onBack}>
            <ArrowLeft size={16} />
            {dict.backToHome}
          </button>
          {onAnalyze && (
            <button
              type="button"
              className="pill-btn active"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', fontSize: 13.5 }}
              onClick={() => onAnalyze(session)}
            >
              <Sparkles size={15} />
              {dict.analyzeSessionBtn}
            </button>
          )}
        </div>
        <div className="card">
          <p className="section-label">{session.scenarioTitle} · {session.level}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {session.transcript.map((entry) => (
              <div key={entry.id} className={`bubble ${entry.speaker}`}>
                <div className="bubble-speaker">
                  {entry.speaker === 'user' ? dict.youLabel : dict.coachLabel}
                </div>
                {entry.text}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button type="button" className="icon-btn" onClick={onBack}>
          <ArrowLeft size={16} />
          {dict.backToHome}
        </button>
        <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          {session.scenarioTitle} · {session.level} · {Math.max(1, Math.round(session.durationSeconds / 60))}{' '}
          {dict.minutesShort}
        </span>
      </div>

      <div className="card">
        <div className="score-hero">
          <div className="score-circle">{Math.round(report.overallScore)}</div>
          <div style={{ flex: 1 }}>
            <p className="section-label" style={{ marginBottom: 4 }}>
              {dict.reportTitle} · {dict.levelEstimate}: {report.estimatedLevel}
            </p>
            <p style={{ margin: 0, fontSize: 15 }}>{report.summary}</p>
          </div>
        </div>
      </div>

      {report.strengths.length > 0 && (
        <div className="card">
          <p className="section-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={14} />
            {dict.strengthsTitle}
          </p>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {report.strengths.map((item, idx) => (
              <li key={idx} style={{ fontSize: 14 }}>
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <p className="section-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Sparkles size={14} />
          {dict.correctionsTitle}
        </p>
        {report.corrections.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: 'var(--accent)' }}>{dict.noCorrections}</p>
        ) : (
          report.corrections.map((c, idx) => (
            <div key={idx} className="correction-item">
              <span className="correction-cat">{c.category}</span>
              <p className="correction-bad">
                {dict.youSaid}: «{c.whatYouSaid}»
              </p>
              <p className="correction-good">→ {c.betterGerman}</p>
              <p className="correction-exp">{c.explanation}</p>
              {onOpenTutor && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ marginTop: 8, height: 30, fontSize: 12.5, color: 'var(--accent)', fontWeight: 600 }}
                  onClick={() =>
                    onOpenTutor({
                      topic: c.category || 'Deutsch B1 Grammatik',
                      category: c.category,
                      wrongExample: c.whatYouSaid,
                      correctGerman: c.betterGerman,
                      explanation: c.explanation,
                    })
                  }
                >
                  <GraduationCap size={14} />
                  {uiLang === 'uk' ? 'Розібрати з репетитором' : 'Разобрать с репетитором'}
                </button>
              )}
            </div>
          ))
        )}
      </div>

      {report.vocabulary.length > 0 && (
        <div className="card">
          <p className="section-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <BookOpen size={14} />
            {dict.vocabTitle}
          </p>
          <div className="vocab-grid">
            {report.vocabulary.map((v, idx) => (
              <div key={idx} className="vocab-card">
                <div className="vocab-de">{v.german}</div>
                <div className="vocab-tr">{v.translation}</div>
                <div className="vocab-ex">«{v.example}»</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card" style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent)' }}>
        <p className="section-label" style={{ color: 'var(--accent)' }}>
          {dict.nextStepTitle}
        </p>
        <p style={{ margin: 0, fontSize: 14.5, fontWeight: 500 }}>{report.nextStep}</p>
      </div>

      <div className="card">
        <button
          type="button"
          className="icon-btn"
          onClick={() => setShowTranscript((v) => !v)}
        >
          <MessageSquareText size={16} />
          {showTranscript ? dict.hideTranscript : dict.transcriptToggle}
        </button>

        {showTranscript && (
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {session.transcript.map((entry) => (
              <div key={entry.id} className={`bubble ${entry.speaker}`}>
                <div className="bubble-speaker">
                  {entry.speaker === 'user' ? dict.youLabel : dict.coachLabel}
                </div>
                {entry.text}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
