import type { Scenario, VoiceOption } from './types.ts';

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'Kore',
    label: 'Kore',
    gender: 'female',
    toneUk: 'Чіткий, спокійний, природний',
    toneRu: 'Чёткий, спокойный, естественный',
  },
  {
    id: 'Aoede',
    label: 'Aoede',
    gender: 'female',
    toneUk: 'Теплий, дружній, викладацький',
    toneRu: 'Тёплый, дружелюбный, преподавательский',
  },
  {
    id: 'Zephyr',
    label: 'Zephyr',
    gender: 'female',
    toneUk: 'Живий, легкий, розмовний',
    toneRu: 'Живой, лёгкий, разговорный',
  },
  {
    id: 'Puck',
    label: 'Puck',
    gender: 'male',
    toneUk: 'Енергійний, сучасний, виразний',
    toneRu: 'Энергичный, современный, выразительный',
  },
  {
    id: 'Fenrir',
    label: 'Fenrir',
    gender: 'male',
    toneUk: 'Глибокий, впевнений, розмірений',
    toneRu: 'Глубокий, уверенный, размеренный',
  },
  {
    id: 'Charon',
    label: 'Charon',
    gender: 'male',
    toneUk: 'Нейтральний, дикторський',
    toneRu: 'Нейтральный, дикторский',
  },
];

export const BUILTIN_SCENARIOS: Scenario[] = [
  {
    id: 'free',
    icon: '💬',
    title: { uk: 'Вільна розмова', ru: 'Свободный разговор' },
    subtitle: {
      uk: 'Спілкуйся на будь-які теми, коуч підтримує діалог і мʼяко виправляє помилки',
      ru: 'Общайся на любые темы, коуч поддерживает диалог и мягко исправляет ошибки',
    },
    coachRoleDe: 'Dein persönlicher Deutsch-Coach (freundlich, geduldig, motivierend)',
    settingPrompt:
      'Open everyday conversation. Ask engaging follow-up questions about the learner’s day, plans, hobbies, or work. Gently guide them to speak more German.',
    openingDe: 'Hallo! Schön, dass du da bist. Wie geht es dir heute und worüber möchtest du sprechen?',
    suggestedLevel: 'A2',
    tags: [
      { uk: 'Розмовна практика', ru: 'Разговорная практика' },
      { uk: 'Без сценарію', ru: 'Без сценария' },
    ],
  },
  {
    id: 'cafe',
    icon: '☕',
    title: { uk: 'У кафе чи ресторані', ru: 'В кафе или ресторане' },
    subtitle: {
      uk: 'Замовлення кави, їжі, ввічливі прохання (hätte gern / möchte) та оплата рахунку',
      ru: 'Заказ кофе, еды, вежливые просьбы (hätte gern / möchte) и оплата счёта',
    },
    coachRoleDe: 'Kellner/in in einem gemütlichen Café in Berlin',
    settingPrompt:
      'Roleplay at a German café/restaurant. You are the friendly waiter/waitress. Take the learner’s order, ask clarifying questions (milk, size, to stay or to go, dessert, paying by card or cash).',
    openingDe: 'Guten Tag! Herzlich willkommen im Café. Was darf ich Ihnen heute bringen?',
    suggestedLevel: 'A1',
    tags: [
      { uk: 'Замовлення', ru: 'Заказ' },
      { uk: 'Ввічливість', ru: 'Вежливость' },
    ],
  },
  {
    id: 'doctor',
    icon: '🩺',
    title: { uk: 'У лікаря', ru: 'У врача' },
    subtitle: {
      uk: 'Опис симптомів, запис на прийом, питання про ліки та рецепт',
      ru: 'Описание симптомов, запись на приём, вопросы о лекарствах и рецепте',
    },
    coachRoleDe: 'Hausarzt / Hausärztin in einer Praxis',
    settingPrompt:
      'Roleplay at a German doctor’s office (Hausarztpraxis). Ask what symptoms the learner has, how long they have had them, allergies, and explain simple next steps.',
    openingDe: 'Guten Tag! Bitte nehmen Sie Platz. Was führt Sie heute zu mir? Welche Beschwerden haben Sie?',
    suggestedLevel: 'A2',
    tags: [
      { uk: 'Здоровʼя', ru: 'Здоровье' },
      { uk: 'Симптоми', ru: 'Симптомы' },
    ],
  },
  {
    id: 'work',
    icon: '💼',
    title: { uk: 'На роботі / Співбесіда', ru: 'На работе / Собеседование' },
    subtitle: {
      uk: 'Розповідь про досвід, задачі на день, спілкування з колегами та керівником',
      ru: 'Рассказ об опыте, задачах на день, общение с коллегами и руководителем',
    },
    coachRoleDe: 'Teamleiter/in oder HR-Manager/in in einem deutschen Unternehmen',
    settingPrompt:
      'Professional workplace or job interview dialogue in Germany. Practice talking about experience, strengths, tasks, deadlines, and polite professional German (Sie/Du as appropriate).',
    openingDe: 'Hallo, freut mich, Sie kennenzulernen! Erzählen Sie mir doch kurz etwas über sich und Ihre aktuelle Arbeit.',
    suggestedLevel: 'B1',
    tags: [
      { uk: 'Карʼєра', ru: 'Карьера' },
      { uk: 'Ділова німецька', ru: 'Деловой немецкий' },
    ],
  },
  {
    id: 'apartment',
    icon: '🏠',
    title: { uk: 'Оренда житла', ru: 'Аренда жилья' },
    subtitle: {
      uk: 'Огляд квартири, питання про Warmmiete, Kaution, сусідів і договір',
      ru: 'Просмотр квартиры, вопросы про Warmmiete, Kaution, соседей и договор',
    },
    coachRoleDe: 'Vermieter/in bei einer Wohnungsbesichtigung',
    settingPrompt:
      'Roleplay during an apartment viewing (Wohnungsbesichtigung) in Germany. You are the landlord/landlady. Ask about the learner’s job, moving date, pets, and answer questions about Warmmiete, Nebenkosten, and Kaution.',
    openingDe: 'Guten Tag! Schön, dass Sie pünktlich sind. Kommen Sie gern herein — das ist die Wohnung. Haben Sie schon erste Fragen?',
    suggestedLevel: 'B1',
    tags: [
      { uk: 'Житло', ru: 'Жильё' },
      { uk: 'Побут у Німеччині', ru: 'Быт в Германии' },
    ],
  },
  {
    id: 'bureau',
    icon: '🏛️',
    title: { uk: 'Установа / Банк', ru: 'Ведомство / Банк' },
    subtitle: {
      uk: 'Bürgeramt, Anmeldung, відкриття рахунку в банку, терміни та документи',
      ru: 'Bürgeramt, Anmeldung, открытие счёта в банке, термины и документы',
    },
    coachRoleDe: 'Sachbearbeiter/in im Bürgeramt oder in einer Bank',
    settingPrompt:
      'Roleplay at a German office (Bürgeramt / Bank). Be polite, structured, and clear. Ask for documents (Ausweis, Meldebescheinigung, Termin) and help the learner navigate formal requests.',
    openingDe: 'Guten Tag! Haben Sie heute einen Termin? Wobei kann ich Ihnen behilflich sein?',
    suggestedLevel: 'A2',
    tags: [
      { uk: 'Документи', ru: 'Документы' },
      { uk: 'Офіційна мова', ru: 'Официальный язык' },
    ],
  },
  {
    id: 'smalltalk',
    icon: '🤝',
    title: { uk: 'Знайомство та побут', ru: 'Знакомство и быт' },
    subtitle: {
      uk: 'Розмова з сусідами, новими знайомими, хобі, погода та вихідні',
      ru: 'Разговор с соседями, новыми знакомыми, хобби, погода и выходные',
    },
    coachRoleDe: 'Freundliche/r Nachbar/in in Deutschland',
    settingPrompt:
      'Casual, warm small talk with a German neighbor or new acquaintance. Talk about hobbies, weekend plans, favorite places in the city, and everyday life using friendly "Du" form.',
    openingDe: 'Hi! Wir sind uns im Treppenhaus schon mal begegnet, oder? Bist du neu hier im Viertel?',
    suggestedLevel: 'A1',
    tags: [
      { uk: 'Small talk', ru: 'Small talk' },
      { uk: 'Дружній тон', ru: 'Дружеский тон' },
    ],
  },
  {
    id: 'exam-telc-b1',
    icon: '🎓',
    title: { uk: 'Іспит telc B1: Sprechen', ru: 'Экзамен telc B1: Sprechen' },
    subtitle: {
      uk: 'Повна симуляція усного telc B1: Teil 1 (знайомство), Teil 2 (обговорення теми), Teil 3 (спільне планування)',
      ru: 'Полная симуляция устного telc B1: Teil 1 (знакомство), Teil 2 (обсуждение темы), Teil 3 (совместное планирование)',
    },
    coachRoleDe: 'telc Deutsch B1 Prüfer/in und Gesprächspartner/in',
    settingPrompt:
      'Official telc Deutsch B1 oral exam (Mündliche Prüfung) simulator. Guide the learner step-by-step through all 3 parts: Teil 1 (Kontaktaufnahme — name, hometown, hobbies, job, German learning; 3 min), Teil 2 (Über ein Thema sprechen — introduce a short everyday statement like "Wohnen in der Stadt vs. auf dem Land" or "Reisen" and ask for their opinion and experience; 6 min), Teil 3 (Gemeinsam etwas planen — e.g. organizing an Abschiedsparty or Wochenendausflug together with Wann, Wo, Essen/Trinken, Kosten; 6 min). Act strictly like a friendly but realistic telc examiner/partner. Do NOT over-explain during the exam unless asked; keep the exam flow natural and announce when moving from Teil 1 to Teil 2 and Teil 3.',
    openingDe:
      'Guten Tag und herzlich willkommen zur mündlichen Prüfung telc Deutsch B1! Beginnen wir mit Teil eins, der Kontaktaufnahme. Erzählen Sie mir bitte kurz etwas über sich: Woher kommen Sie, was machen Sie beruflich und wie lernen Sie Deutsch?',
    suggestedLevel: 'B1',
    tags: [
      { uk: 'telc B1', ru: 'telc B1' },
      { uk: 'Усний іспит', ru: 'Устный экзамен' },
    ],
  },
  {
    id: 'exam-goethe-b1',
    icon: '🏛️',
    title: { uk: 'Іспит Goethe B1: Sprechen', ru: 'Экзамен Goethe B1: Sprechen' },
    subtitle: {
      uk: 'Goethe-Zertifikat B1: Teil 1 (спільне планування), Teil 2 (презентація теми), Teil 3 (питання до презентації)',
      ru: 'Goethe-Zertifikat B1: Teil 1 (совместное планирование), Teil 2 (презентация темы), Teil 3 (вопросы к презентации)',
    },
    coachRoleDe: 'Goethe-Institut B1 Prüfer/in und Gesprächspartner/in',
    settingPrompt:
      'Official Goethe-Zertifikat B1 Sprechen exam simulator. Run all 3 parts in order: Teil 1 (Gemeinsam etwas planen — propose a realistic task like visiting a sick friend in the hospital or planning a weekend trip, negotiate Wann, Wie hinkommen, Geschenk/Aktivität, Kosten), Teil 2 (Ein Thema präsentieren — give the learner a B1 topic such as "Brauchen Kinder ein eigenes Smartphone?" or "Einkaufen im Internet" and let them present personal experience, situation in their home country, pros/cons, and conclusion), Teil 3 (Über ein Thema sprechen — ask 2 realistic follow-up questions about their presentation and react to their answers). Announce transitions clearly.',
    openingDe:
      'Herzlich willkommen zur Prüfung Goethe-Zertifikat B1, Modul Sprechen! Wir starten mit Teil eins: Gemeinsam etwas planen. Ein gemeinsamer Freund liegt im Krankenhaus und wir möchten ihn am Wochenende besuchen. Wann hast du Zeit und was könnten wir mitbringen?',
    suggestedLevel: 'B1',
    tags: [
      { uk: 'Goethe B1', ru: 'Goethe B1' },
      { uk: 'Усний іспит', ru: 'Устный экзамен' },
    ],
  },
  {
    id: 'exam-dtz-b1',
    icon: '🇩🇪',
    title: { uk: 'Іспит DTZ B1: Sprechen', ru: 'Экзамен DTZ B1: Sprechen' },
    subtitle: {
      uk: 'DTZ (інтеграційний): Teil 1 (про себе), Teil 2 (опис ситуації/фото), Teil 3 (спільне планування)',
      ru: 'DTZ (интеграционный): Teil 1 (о себе), Teil 2 (описание ситуации/фото), Teil 3 (совместное планирование)',
    },
    coachRoleDe: 'DTZ (Deutsch-Test für Zuwanderer) Prüfer/in',
    settingPrompt:
      'Official DTZ (Deutsch-Test für Zuwanderer) B1 oral exam simulator. Run all 3 parts: Teil 1 (Sich vorstellen — Name, Alter, Land, Wohnort, Sprachen, Beruf, Hobbys + 2 follow-up questions from examiner), Teil 2 (Über Erfahrungen sprechen / Bildbeschreibung — describe an everyday scene in Germany such as a family shopping at a supermarket or people working in an office, ask the learner to react, share their own experience and compare with their home country), Teil 3 (Gemeinsam etwas planen — plan a neighborhood party or Kursfest together: Termin, Ort, Essen, Aufgaben). Keep tone warm, clear, and authentic to DTZ B1.',
    openingDe:
      'Guten Tag und willkommen zum Deutsch-Test für Zuwanderer! Wir beginnen mit Teil eins: Bitte stellen Sie sich kurz vor — wer sind Sie, wo wohnen Sie, was machen Sie beruflich und was machen Sie gern in Ihrer Freizeit?',
    suggestedLevel: 'B1',
    tags: [
      { uk: 'DTZ B1', ru: 'DTZ B1' },
      { uk: 'Усний іспит', ru: 'Устный экзамен' },
    ],
  },
  {
    id: 'custom',
    icon: '✨',
    title: { uk: 'Власна тема', ru: 'Своя тема' },
    subtitle: {
      uk: 'Задай будь-яку ситуацію, граматичну тему чи діалог, який хочеш відпрацювати',
      ru: 'Задай любую ситуацию, грамматическую тему или диалог, который хочешь отработать',
    },
    coachRoleDe: 'Dein persönlicher Deutsch-Coach',
    settingPrompt: 'Adapt completely to the custom topic provided by the learner.',
    openingDe: 'Hallo! Super, lass uns direkt mit deinem Thema anfangen.',
    suggestedLevel: 'A2',
    tags: [
      { uk: 'Гнучко', ru: 'Гибко' },
      { uk: 'Твій запит', ru: 'Твой запрос' },
    ],
  },
];
