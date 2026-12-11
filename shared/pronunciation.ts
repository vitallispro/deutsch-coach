import type { PronunciationCheckResult, UiLang } from './types.ts';

function stripPluralSuffix(text: string): string {
  return text.replace(/,\s*-[^\s,;]*\s*$/, '').trim();
}

function tokenizeGerman(text: string): Array<{ raw: string; norm: string }> {
  const cleaned = stripPluralSuffix(text)
    .replace(/[«»„“"().,!?;:…–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  return cleaned.split(' ').map((raw) => ({
    raw,
    norm: raw.toLowerCase().replace(/ß/g, 'ss'),
  }));
}

export function comparePronunciationVerbatim(
  targetGerman: string,
  heardTranscript: string,
  uiLang: UiLang,
): PronunciationCheckResult {
  const targetTokens = tokenizeGerman(targetGerman);
  const heardTokens = tokenizeGerman(heardTranscript);

  if (heardTokens.length === 0) {
    return {
      heardTranscript: '',
      isExactMatch: false,
      accuracyScore: 0,
      missingWords: targetTokens.map((t) => t.raw),
      wrongWords: [],
      feedback:
        uiLang === 'uk'
          ? 'Не вдалося почути слова. Говори трохи голосніше й ближче до мікрофона.'
          : 'Не удалось расслышать слова. Говори чуть громче и ближе к микрофону.',
    };
  }

  // Ordered LCS-style greedy matching with multiset fallback so missing/wrong words are accurate
  const remainingHeard = new Map<string, number>();
  for (const h of heardTokens) {
    remainingHeard.set(h.norm, (remainingHeard.get(h.norm) || 0) + 1);
  }

  const missingWords: string[] = [];
  let matchedCount = 0;

  for (const t of targetTokens) {
    const count = remainingHeard.get(t.norm) || 0;
    if (count > 0) {
      matchedCount += 1;
      remainingHeard.set(t.norm, count - 1);
    } else {
      missingWords.push(t.raw);
    }
  }

  // Remaining heard tokens that didn't match any target word
  const targetRemaining = new Map<string, number>();
  for (const t of targetTokens) {
    targetRemaining.set(t.norm, (targetRemaining.get(t.norm) || 0) + 1);
  }
  const wrongWords: string[] = [];
  for (const h of heardTokens) {
    const count = targetRemaining.get(h.norm) || 0;
    if (count > 0) {
      targetRemaining.set(h.norm, count - 1);
    } else {
      wrongWords.push(h.raw);
    }
  }

  const totalTarget = Math.max(1, targetTokens.length);
  const baseRatio = matchedCount / totalTarget;
  const penalty = Math.min(0.25, (wrongWords.length / totalTarget) * 0.15);
  const accuracyScore = Math.max(0, Math.min(100, Math.round((baseRatio - penalty) * 100)));
  const isExactMatch = missingWords.length === 0 && wrongWords.length === 0;

  let feedback: string;
  if (isExactMatch) {
    feedback =
      uiLang === 'uk'
        ? 'Ідеально! Усі слова прозвучали чітко без жодного пропуску.'
        : 'Идеально! Все слова прозвучали чётко без единого пропуска.';
  } else if (missingWords.length > 0 && wrongWords.length > 0) {
    feedback =
      uiLang === 'uk'
        ? `Пропущено слова (${missingWords.join(', ')}) і почуто неточності (${wrongWords.join(', ')}). Спробуй ще раз повільніше.`
        : `Пропущены слова (${missingWords.join(', ')}) и услышаны неточности (${wrongWords.join(', ')}). Попробуй ещё раз медленнее.`;
  } else if (missingWords.length > 0) {
    feedback =
      uiLang === 'uk'
        ? `Пропущено: ${missingWords.join(', ')}. Повтори фразу повністю, не ковтаючи ці слова.`
        : `Пропущено: ${missingWords.join(', ')}. Повтори фразу полностью, не проглатывая эти слова.`;
  } else {
    feedback =
      uiLang === 'uk'
        ? `Усі потрібні слова є, але почуто зайві/інші слова: ${wrongWords.join(', ')}.`
        : `Все нужные слова есть, но услышаны лишние/другие слова: ${wrongWords.join(', ')}.`;
  }

  return {
    heardTranscript: heardTranscript.trim(),
    isExactMatch,
    accuracyScore,
    missingWords,
    wrongWords,
    feedback,
  };
}
