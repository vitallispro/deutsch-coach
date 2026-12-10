import { useMemo, useState } from 'react';
import { ArrowRight, Flame, Mic, RotateCcw, Volume2 } from 'lucide-react';
import {
  BUILTIN_ARTICLE_NOUNS,
  type ArticleNoun,
  type GermanArticle,
} from '../../shared/articles.ts';
import type { CefrLevel, UiLang } from '../../shared/types.ts';
import { t } from '../lib/i18n.ts';
import {
  extractArticleNounsFromVocab,
  speakGermanText,
  type PersonalVocabEntry,
} from '../lib/vocabStore.ts';

interface ArticleTrainerViewProps {
  uiLang: UiLang;
  vocabEntries: PersonalVocabEntry[];
  onPracticeArticlesByVoice: (nouns: ArticleNoun[]) => void;
}

type DeckFilter = 'ALL' | CefrLevel | 'MY_VOCAB' | 'MISTAKES';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function ArticleTrainerView({
  uiLang,
  vocabEntries,
  onPracticeArticlesByVoice,
}: ArticleTrainerViewProps) {
  const dict = t(uiLang);
  const [filter, setFilter] = useState<DeckFilter>('ALL');
  const [mistakeIds, setMistakeIds] = useState<string[]>([]);
  const [seed, setSeed] = useState(0);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<GermanArticle | null>(null);
  const [streak, setStreak] = useState(0);
  const [correctTotal, setCorrectTotal] = useState(0);
  const [answeredTotal, setAnsweredTotal] = useState(0);

  const userArticleNouns = useMemo(
    () => extractArticleNounsFromVocab(vocabEntries),
    [vocabEntries],
  );

  const allNouns = useMemo(() => {
    const seen = new Set<string>();
    const combined: ArticleNoun[] = [];
    for (const item of [...userArticleNouns, ...BUILTIN_ARTICLE_NOUNS]) {
      const key = item.noun.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(item);
    }
    return combined;
  }, [userArticleNouns]);

  const deck = useMemo(() => {
    void seed;
    let list = allNouns;
    if (filter === 'MY_VOCAB') {
      list = userArticleNouns;
    } else if (filter === 'MISTAKES') {
      list = allNouns.filter((n) => mistakeIds.includes(n.id));
    } else if (filter !== 'ALL') {
      list = BUILTIN_ARTICLE_NOUNS.filter((n) => n.level === filter);
    }
    return shuffle(list);
  }, [allNouns, userArticleNouns, filter, mistakeIds, seed]);

  const current = deck[index] || null;
  const accuracy = answeredTotal > 0 ? Math.round((correctTotal / answeredTotal) * 100) : 0;

  const handleFilterChange = (nextFilter: DeckFilter) => {
    setFilter(nextFilter);
    setIndex(0);
    setPicked(null);
    setSeed((s) => s + 1);
  };

  const handlePick = (article: GermanArticle) => {
    if (!current || picked !== null) return;
    setPicked(article);
    setAnsweredTotal((n) => n + 1);

    const isRight = article === current.article;
    if (isRight) {
      setCorrectTotal((n) => n + 1);
      setStreak((s) => s + 1);
      setMistakeIds((prev) => prev.filter((id) => id !== current.id));
    } else {
      setStreak(0);
      setMistakeIds((prev) => (prev.includes(current.id) ? prev : [...prev, current.id]));
    }

    speakGermanText(`${current.article} ${current.noun}`);
  };

  const handleNext = () => {
    setPicked(null);
    if (index + 1 < deck.length) {
      setIndex((i) => i + 1);
    } else {
      setIndex(0);
      setSeed((s) => s + 1);
    }
  };

  const handleVoiceDrill = () => {
    const mistakeNouns = allNouns.filter((n) => mistakeIds.includes(n.id));
    const target = (mistakeNouns.length > 0 ? mistakeNouns : deck).slice(0, 8);
    if (target.length === 0) return;
    onPracticeArticlesByVoice(target);
  };

  const isCorrect = current && picked === current.article;

  return (
    <div>
      <div className="card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            marginBottom: 14,
          }}
        >
          <div>
            <p className="section-label" style={{ marginBottom: 4 }}>
              {dict.articlesTitle}
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13.5, color: 'var(--text-muted)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--amber)', fontWeight: 700 }}>
                <Flame size={15} />
                {dict.articlesStreak}: {streak}
              </span>
              <span>
                {dict.articlesAccuracy}: <strong>{accuracy}%</strong> ({correctTotal}/{answeredTotal})
              </span>
            </div>
          </div>

          <button
            type="button"
            className="pill-btn active"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 13px', fontSize: 13 }}
            onClick={handleVoiceDrill}
            disabled={deck.length === 0}
          >
            <Mic size={15} />
            {dict.articlesPracticeVoice}
          </button>
        </div>

        <div className="pill-group" style={{ marginBottom: 16 }}>
          {(['ALL', 'A1', 'A2', 'B1', 'B2'] as const).map((f) => (
            <button
              key={f}
              type="button"
              className={`pill-btn ${filter === f ? 'active' : ''}`}
              style={{ padding: '6px 12px', fontSize: 13 }}
              onClick={() => handleFilterChange(f)}
            >
              {f === 'ALL' ? dict.vocabFilterAll : f}
            </button>
          ))}
          <button
            type="button"
            className={`pill-btn ${filter === 'MY_VOCAB' ? 'active' : ''}`}
            style={{ padding: '6px 12px', fontSize: 13 }}
            onClick={() => handleFilterChange('MY_VOCAB')}
          >
            {dict.articlesMyWords} ({userArticleNouns.length})
          </button>
          {mistakeIds.length > 0 && (
            <button
              type="button"
              className={`pill-btn ${filter === 'MISTAKES' ? 'active' : ''}`}
              style={{ padding: '6px 12px', fontSize: 13 }}
              onClick={() => handleFilterChange('MISTAKES')}
            >
              {dict.articlesMistakes} ({mistakeIds.length})
            </button>
          )}
        </div>

        {!current ? (
          <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--text-muted)' }}>
            <p style={{ margin: '0 0 12px', fontSize: 14 }}>{dict.articlesEmptyDeck}</p>
            <button
              type="button"
              className="icon-btn"
              onClick={() => handleFilterChange('ALL')}
            >
              <RotateCcw size={15} />
              {dict.articlesShowAll}
            </button>
          </div>
        ) : (
          <div className="article-stage">
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
              {index + 1} / {deck.length} · {current.fromUserVocab ? dict.articlesMyWords : current.level}
            </div>

            <div className="article-word-display">
              {picked ? (
                <span className={`article-badge ${current.article}`}>{current.article}</span>
              ) : (
                <span className="article-badge blank">___</span>
              )}{' '}
              <span>{current.noun}</span>
            </div>

            <div style={{ fontSize: 15, color: 'var(--text-muted)', marginBottom: 18 }}>
              {current.translation[uiLang]}
            </div>

            <div className="article-btn-row">
              {(['der', 'die', 'das'] as const).map((art) => {
                let stateClass = '';
                if (picked !== null) {
                  if (art === current.article) stateClass = 'correct';
                  else if (art === picked) stateClass = 'wrong';
                  else stateClass = 'dim';
                }
                return (
                  <button
                    key={art}
                    type="button"
                    className={`article-choice-btn ${art} ${stateClass}`}
                    onClick={() => handlePick(art)}
                    disabled={picked !== null}
                  >
                    {art}
                  </button>
                );
              })}
            </div>

            {picked !== null && (
              <div className={`article-feedback ${isCorrect ? 'ok' : 'err'}`}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginBottom: 6,
                  }}
                >
                  <strong>
                    {isCorrect ? dict.articlesCorrect : dict.articlesWrong}: {current.article}{' '}
                    {current.noun}
                    {current.plural ? ` (${current.plural})` : ''}
                  </strong>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 30, padding: '0 8px' }}
                    onClick={() => speakGermanText(`${current.article} ${current.noun}`)}
                  >
                    <Volume2 size={14} />
                  </button>
                </div>

                {current.hint && (
                  <p style={{ margin: '0 0 12px', fontSize: 13.5 }}>{current.hint[uiLang]}</p>
                )}

                <button
                  type="button"
                  className="primary-cta"
                  style={{ padding: '11px 16px', fontSize: 15 }}
                  onClick={handleNext}
                >
                  {dict.articlesNext}
                  <ArrowRight size={17} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
