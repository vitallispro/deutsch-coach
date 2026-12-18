import type { ExamFormat, FehlerEntry, UiLang, WritingPromptTask } from './types.ts';

export interface ExamFormatInfo {
  id: ExamFormat;
  label: string;
  fullName: string;
  sprechenScenarioId: string;
  passThresholdText: { uk: string; ru: string };
  writingSpec: {
    timeLimitMinutes: number;
    minWords: number;
    maxPoints: number;
    passPoints: number;
    summaryUk: string;
    summaryRu: string;
    criteriaList: string[];
  };
  lesenSpec: {
    timeLimitMinutes: number;
    summaryUk: string;
    summaryRu: string;
  };
  sprachbausteineSpec: {
    timeLimitMinutes: number;
    summaryUk: string;
    summaryRu: string;
  };
}

export const EXAM_FORMATS: Record<ExamFormat, ExamFormatInfo> = {
  'telc-b1': {
    id: 'telc-b1',
    label: 'telc B1',
    fullName: 'telc Deutsch B1 (Zertifikat Deutsch)',
    sprechenScenarioId: 'exam-telc-b1',
    passThresholdText: {
      uk: 'Потрібно ≥60% у письмовій (135/225) та усній (45/75) частинах',
      ru: 'Нужно ≥60% в письменной (135/225) и устной (45/75) частях',
    },
    writingSpec: {
      timeLimitMinutes: 30,
      minWords: 80,
      maxPoints: 45,
      passPoints: 27,
      summaryUk: 'Напівформальний або особистий лист/e-mail із 4 обовʼязковими пунктами (Leitpunkte), 30 хв.',
      summaryRu: 'Полуофициальное или личное письмо/e-mail с 4 обязательными пунктами (Leitpunkte), 30 мин.',
      criteriaList: [
        'Aufgabenbewältigung (Behandlung der 4 Leitpunkte)',
        'Kommunikative Gestaltung (Aufbau, Verknüpfung, Register)',
        'Formale Richtigkeit (Grammatik, Syntax, Orthografie)',
      ],
    },
    lesenSpec: {
      timeLimitMinutes: 20,
      summaryUk: 'Розуміння текстів, заголовків та деталей (Global-, Detail- і Selektivverstehen).',
      summaryRu: 'Понимание текстов, заголовков и деталей (Global-, Detail- и Selektivverstehen).',
    },
    sprachbausteineSpec: {
      timeLimitMinutes: 15,
      summaryUk: 'Граматичний і лексичний Lückentext (відмінки, сполучники, прийменники, дієслова).',
      summaryRu: 'Грамматический и лексический Lückentext (падежи, союзы, предлоги, глаголы).',
    },
  },
  'goethe-b1': {
    id: 'goethe-b1',
    label: 'Goethe B1',
    fullName: 'Goethe-Zertifikat B1',
    sprechenScenarioId: 'exam-goethe-b1',
    passThresholdText: {
      uk: 'Кожен модуль здається окремо: ≥60 балів зі 100 (Lesen, Hören, Schreiben, Sprechen)',
      ru: 'Каждый модуль сдаётся отдельно: ≥60 баллов из 100 (Lesen, Hören, Schreiben, Sprechen)',
    },
    writingSpec: {
      timeLimitMinutes: 25,
      minWords: 80,
      maxPoints: 40,
      passPoints: 24,
      summaryUk: 'Особистий e-mail (~80 слів), допис на форум (~80 слів) або офіційне повідомлення (~40 слів).',
      summaryRu: 'Личный e-mail (~80 слов), пост на форум (~80 слов) или официальное сообщение (~40 слов).',
      criteriaList: [
        'Erfüllung (Inhalt & alle Leitpunkte)',
        'Kohärenz (Textaufbau & Konnektoren)',
        'Wortschatz (Spektrum & Beherrschung)',
        'Strukturen (Grammatik, Satzbau, Orthografie)',
      ],
    },
    lesenSpec: {
      timeLimitMinutes: 20,
      summaryUk: 'Блог, газетна стаття або коментарі читачів — питання Richtig/Falsch та вибір a/b/c.',
      summaryRu: 'Блог, газетная статья или комментарии читателей — вопросы Richtig/Falsch и выбор a/b/c.',
    },
    sprachbausteineSpec: {
      timeLimitMinutes: 15,
      summaryUk: 'Цільова граматика Goethe B1: Nebensätze (weil/obwohl/damit), Passiv, Konjunktiv II, відмінки.',
      summaryRu: 'Целевая грамматика Goethe B1: Nebensätze (weil/obwohl/damit), Passiv, Konjunktiv II, падежи.',
    },
  },
  dtz: {
    id: 'dtz',
    label: 'DTZ B1',
    fullName: 'Deutsch-Test für Zuwanderer (DTZ A2–B1)',
    sprechenScenarioId: 'exam-dtz-b1',
    passThresholdText: {
      uk: 'Для сертифіката B1 потрібно досягти B1 у Sprechen + хоча б в одному з блоків (Hören/Lesen або Schreiben)',
      ru: 'Для сертификата B1 нужно достичь B1 в Sprechen + хотя бы в одном из блоков (Hören/Lesen или Schreiben)',
    },
    writingSpec: {
      timeLimitMinutes: 30,
      minWords: 80,
      maxPoints: 20,
      passPoints: 15,
      summaryUk: 'Офіційний або напівофіційний лист (скарга, запит до орендодавця/школи/установи, 4 пункти), 30 хв.',
      summaryRu: 'Официальное или полуофициальное письмо (жалоба, запрос арендодателю/школе/ведомству, 4 пункта), 30 мин.',
      criteriaList: [
        'Aufgabenbewältigung (alle 4 Leitpunkte klar behandelt)',
        'Kommunikative Gestaltung (Anrede, Schluss, Textlogik)',
        'Formale Richtigkeit (Grammatik, Wortschatz, Rechtschreibung)',
      ],
    },
    lesenSpec: {
      timeLimitMinutes: 20,
      summaryUk: 'Побутові ситуації в Німеччині: оголошення, листи від установ, правила будинку, розклади.',
      summaryRu: 'Бытовые ситуации в Германии: объявления, письма из ведомств, правила дома, расписания.',
    },
    sprachbausteineSpec: {
      timeLimitMinutes: 15,
      summaryUk: 'Типові конструкції DTZ B1: прийменники місця/часу, офіційні формули, відмінювання прикметників.',
      summaryRu: 'Типичные конструкции DTZ B1: предлоги места/времени, официальные формулы, склонение прилагательных.',
    },
  },
};

export function buildGenerateMcqExamPrompt(params: {
  examFormat: ExamFormat;
  skillType: 'lesen' | 'sprachbausteine';
  uiLang: UiLang;
  weakCategories?: string[];
}): string {
  const info = EXAM_FORMATS[params.examFormat];
  const langLabel = params.uiLang === 'uk' ? 'українською мовою' : 'на русском языке';
  const weakHint =
    params.weakCategories && params.weakCategories.length > 0
      ? `Prioritize testing these learner weak areas where natural: ${params.weakCategories.join(', ')}.`
      : '';

  if (params.skillType === 'lesen') {
    return `You are an official German B1 exam author for ${info.fullName}.
Create ONE authentic, original CEFR B1 reading comprehension test (Leseverstehen) with 6 multiple-choice questions.
Write the reading passage, title, and questions in natural, authentic German (Hochdeutsch, B1 level).
Write instructions and each question's "explanation" strictly ${langLabel}.
${weakHint}

REQUIREMENTS:
- Passage length: 220–300 words, realistic everyday German topic (e.g. Arbeit/Homeoffice, Wohnen, Gesundheit, Medien, Reisen, Ehrenamt, Behörden/Alltag in Deutschland).
- Include 6 questions with 3 options each (A, B, C) testing detail comprehension, inference, and main idea (just like real ${info.label} Lesen).
- Exactly one option is unambiguously correct (correctIndex: 0, 1, or 2).
- Never copy an entire sentence verbatim as the answer; use B1 paraphrasing like real exams.
- Return strictly valid JSON matching the schema.`;
  }

  return `You are an official German B1 exam author for ${info.fullName}.
Create ONE authentic CEFR B1 Sprachbausteine (grammar & vocabulary cloze test / Lückentext) in the form of a realistic German email or short article (170–230 words) containing 8 numbered gaps marked exactly as [1], [2], [3], [4], [5], [6], [7], [8].
Write the German passage and options in clean B1 Hochdeutsch.
Write instructions and each question's "explanation" strictly ${langLabel}.
${weakHint}

REQUIREMENTS:
- Test high-yield B1 grammar: Kasus (Akkusativ/Dativ/Genitiv), Wechselpräpositionen, Konnektoren (weil, obwohl, trotzdem, deshalb, damit, wenn/als), Relativpronomen, Adjektivendungen, Konjunktiv II, Passiv, Trennbare Verben.
- Provide 8 questions (one for each gap [1]..[8]), each with 3 plausible options (correctIndex: 0, 1, or 2).
- The explanation must concisely explain WHY the correct answer works grammatically ${langLabel}.
- Return strictly valid JSON matching the schema.`;
}

export function buildGenerateWritingTaskPrompt(params: {
  examFormat: ExamFormat;
  uiLang: UiLang;
}): string {
  const info = EXAM_FORMATS[params.examFormat];
  return `You are an official German B1 exam author for ${info.fullName}.
Generate ONE authentic, original B1 Schreiben (writing) prompt strictly matching the real ${info.label} format.

FORMAT RULES:
- For telc-b1: Semi-formal or personal email/letter (30 min, min 80 words) with a realistic scenario and 4 clear Leitpunkte (bullet points).
- For goethe-b1: Either Aufgabe 1 (personal email ~80 words, 3 Leitpunkte), Aufgabe 2 (forum post expressing opinion ~80 words, 3 Leitpunkte), or Aufgabe 3 (short formal email ~40–60 words, 2–3 Leitpunkte). Prefer Aufgabe 1 or 2 (min 80 words).
- For dtz: Realistic everyday/formal letter in Germany (complaint to Vermieter, excuse to Schule/Kurs, request to Stadt/Arbeitgeber; 30 min, min 80 words) with 4 clear Leitpunkte.

Keep situationDe and bulletPointsDe in clear, authentic exam-style German.
Return strictly valid JSON matching the schema.`;
}

export function buildGradeWritingPrompt(params: {
  task: WritingPromptTask;
  submissionText: string;
  uiLang: UiLang;
}): string {
  const info = EXAM_FORMATS[params.task.examFormat];
  const langLabel = params.uiLang === 'uk' ? 'українською мовою' : 'на русском языке';
  const wordCount = params.submissionText.trim().split(/\s+/).filter(Boolean).length;

  return `You are a strict, certified German B1 examiner for ${info.fullName}.
Evaluate the learner's German text strictly according to official ${info.label} B1 Schreiben criteria.
Write summary, criteria comments, correction explanations, and nextStep strictly ${langLabel}.
Keep all German corrections and improvedVersionDe in natural, idiomatic B1 Hochdeutsch.

EXAM TASK (${info.label}):
- Title: ${params.task.title}
- Register required: ${params.task.register}
- Minimum words: ${params.task.minWords} (learner wrote: ${wordCount} words)
- Situation: ${params.task.situationDe}
- Required bullet points (Leitpunkte):
${params.task.bulletPointsDe.map((b, i) => `  ${i + 1}. ${b}`).join('\n')}

OFFICIAL CRITERIA TO SCORE (max total points = ${info.writingSpec.maxPoints}, pass threshold = ${info.writingSpec.passPoints}):
${info.writingSpec.criteriaList.map((c, i) => `${i + 1}. ${c}`).join('\n')}

STRICT GRADING RULES:
- Check if EVERY Leitpunkt was genuinely addressed (not just mentioned in 2 words).
- Check appropriate Anrede and Grußformel for the required register (${params.task.register}).
- Assign grade A (full/near-full), B (solid B1), C (A2/borderline), or D (insufficient) for each criterion, and realistic points summing to totalPoints (out of ${info.writingSpec.maxPoints}).
- passed = true ONLY if totalPoints >= ${info.writingSpec.passPoints}.
- List concrete grammar/lexis/register mistakes in "corrections" with concise category tags like "Artikel", "Kasus", "Wortstellung", "Verb / Zeitform", "Präpositionen", "Konnektoren", "Register", "Wortschatz".
- Provide "improvedVersionDe": a clean, natural B1-level rewrite preserving the learner's ideas.

LEARNER SUBMISSION:
"""
${params.submissionText}
"""

Return strictly valid JSON matching the schema.`;
}

export function buildFehlerDrillsPrompt(params: {
  entries: FehlerEntry[];
  uiLang: UiLang;
}): string {
  const langLabel = params.uiLang === 'uk' ? 'українською мовою' : 'на русском языке';
  const list = params.entries
    .slice(0, 6)
    .map(
      (e, i) =>
        `${i + 1}. [id=${e.id}] Category: ${e.category} | Learner wrote/said: "${e.wrongExample}" -> Correct: "${e.correctGerman}" | Note: ${e.explanation}`,
    )
    .join('\n');

  return `You are a sharp German B1 tutor implementing the FehlerDNA method (bringing each learner mistake back in a brand-new realistic German sentence until the mistake stops).
Create 1 targeted fill-in-the-blank drill per mistake below (up to 6 drills total).
Write hintNative and explanation strictly ${langLabel}.

LEARNER'S RECURRING MISTAKES:
${list}

RULES:
- Do NOT reuse the exact old sentence. Create a NEW, natural B1 everyday German sentence that tests the EXACT same grammar/vocabulary trap.
- Put "___" in sentenceWithBlankDe where the learner must type 1–3 German words (the exact grammatical trigger: article, case ending, preposition, verb form, connector, or word order piece).
- expectedAnswerDe must be the exact short German text that fills "___" (1–3 words).
- fullCorrectSentenceDe must be the complete correct German sentence.
- Keep fehlerId matching the exact [id=...] from the list above.
- Return strictly valid JSON matching the schema.`;
}

export function buildGenerateHoerenPrompt(params: {
  examFormat: ExamFormat;
  uiLang: UiLang;
}): string {
  const info = EXAM_FORMATS[params.examFormat];
  const langLabel = params.uiLang === 'uk' ? 'українською мовою' : 'на русском языке';

  return `You are an official German B1 exam author for ${info.fullName}.
Create ONE authentic CEFR B1 listening comprehension test (Hörverstehen) featuring a crisp, natural 2-speaker German dialogue (8 to 10 short turns total, ~110–150 words total) between Speaker A (female, e.g. Anna, Lisa, Frau Weber) and Speaker B (male, e.g. Markus, Lukas, Herr Klein), plus 5 multiple-choice questions.
Write the dialogue, title, and questions in natural spoken B1 Standard German (Hochdeutsch).
Write instructions and each question's "explanation" strictly ${langLabel}.

REQUIREMENTS:
- Realistic everyday Germany B1 topic matching ${info.label} (e.g. Wohnungssuche, Arzttermin, Zugverspätung, Kursanmeldung, Arbeitsplatz/Homeoffice, Urlaubsplanung, Reklamation im Geschäft).
- Each turn must be concise spoken German (1–2 sentences per turn), natural and clear, with a short English style hint for TTS acting (e.g. "friendly and natural", "slightly surprised", "polite and helpful").
- Include 5 questions with 3 options each (A, B, C) testing detail comprehension, numbers/times, intentions, and conclusions — with exactly one unambiguously correct option (correctIndex: 0, 1, or 2).
- Return strictly valid JSON matching the schema.`;
}
