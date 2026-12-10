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
