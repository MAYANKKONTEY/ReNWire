/**
 * Static habit catalog: labels, units, savings type, replacement actions and
 * friction checklists. Pure data — safe to import anywhere (incl. tests).
 */

export const HABIT_KEYS = [
  'porn',
  'masturbation',
  'social_media',
  'smoking_vaping',
  'alcohol',
  'drugs',
  'sugar',
  'fast_food',
  'gaming',
  'doomscrolling',
  'procrastination',
  'custom',
] as const;
export type HabitKey = (typeof HABIT_KEYS)[number];

export type SavingsKind = 'money' | 'time' | null;

export const SUBSTANCES = [
  'benzodiazepines',
  'opioids',
  'barbiturates',
  'ghb',
  'stimulants',
  'cannabis',
  'other',
] as const;
export type Substance = (typeof SUBSTANCES)[number];

export const SUBSTANCE_LABELS: Record<Substance, string> = {
  benzodiazepines: 'Benzodiazepines (e.g. Xanax, Valium)',
  opioids: 'Opioids (e.g. heroin, fentanyl, oxycodone)',
  barbiturates: 'Barbiturates',
  ghb: 'GHB / GBL',
  stimulants: 'Stimulants (e.g. cocaine, meth)',
  cannabis: 'Cannabis',
  other: 'Something else',
};

export interface ReplacementAction {
  key: string;
  label: string;
}

export const REPLACEMENTS: Record<string, ReplacementAction> = {
  walk: { key: 'walk', label: 'Go for a 10-minute walk' },
  cold_water: { key: 'cold_water', label: 'Splash cold water on my face' },
  pushups: { key: 'pushups', label: 'Do 20 push-ups' },
  call: { key: 'call', label: 'Call or text someone I trust' },
  gum: { key: 'gum', label: 'Chew sugar-free gum' },
  leave_room: { key: 'leave_room', label: 'Leave the room' },
  breathe: { key: 'breathe', label: 'Do 2 minutes of slow breathing' },
  shower: { key: 'shower', label: 'Take a quick cold shower' },
  water: { key: 'water', label: 'Drink a full glass of water' },
  phone_away: { key: 'phone_away', label: 'Put my phone in another room' },
  journal: { key: 'journal', label: 'Write down what I’m feeling' },
  tea: { key: 'tea', label: 'Make a cup of tea' },
  stretch: { key: 'stretch', label: 'Stretch for 5 minutes' },
  toothpick: { key: 'toothpick', label: 'Chew on a toothpick or straw' },
  brush_teeth: { key: 'brush_teeth', label: 'Brush my teeth' },
  fruit: { key: 'fruit', label: 'Eat a piece of fruit' },
  read: { key: 'read', label: 'Read 5 pages of a book' },
  five_min_start: { key: 'five_min_start', label: 'Work on it for just 5 minutes' },
  music: { key: 'music', label: 'Put on one song and move' },
  sparkling: { key: 'sparkling', label: 'Have a sparkling water instead' },
  cook: { key: 'cook', label: 'Make something simple at home' },
  outside: { key: 'outside', label: 'Step outside for fresh air' },
  sit_with_others: { key: 'sit_with_others', label: 'Go where other people are' },
  delay_10: { key: 'delay_10', label: 'Wait 10 minutes before deciding' },
};

export interface FrictionTemplate {
  key: string;
  label: string;
}

export interface HabitDefinition {
  key: HabitKey;
  label: string;
  emoji: string;
  /** What "frequency per day" counts, e.g. "cigarettes", "sessions". */
  unit: string;
  savings: SavingsKind;
  /** Label for the per-unit savings input. */
  savingsUnitLabel?: string;
  replacements: string[];
  friction: FrictionTemplate[];
  /** Requires the substance + daily-use questions in onboarding. */
  needsSafetyScreen?: boolean;
}

const f = (key: string, label: string): FrictionTemplate => ({ key, label });

export const HABITS: Record<HabitKey, HabitDefinition> = {
  porn: {
    key: 'porn',
    label: 'Porn',
    emoji: '🔞',
    unit: 'sessions',
    savings: 'time',
    savingsUnitLabel: 'Minutes per session',
    replacements: ['leave_room', 'cold_water', 'pushups', 'phone_away', 'walk', 'call', 'shower'],
    friction: [
      f('content_blocker', 'Install a content blocker on every device'),
      f('screen_time_limits', 'Turn on Screen Time / Digital Wellbeing content limits'),
      f('blocker_password', 'Have someone else hold the blocker password'),
      f('phone_out_of_bedroom', 'Charge your phone outside the bedroom'),
      f('clear_history', 'Clear browser history, bookmarks and autofill'),
      f('delete_accounts', 'Delete saved accounts and unfollow trigger accounts'),
    ],
  },
  masturbation: {
    key: 'masturbation',
    label: 'Compulsive masturbation',
    emoji: '🌀',
    unit: 'times',
    savings: null,
    replacements: ['leave_room', 'cold_water', 'pushups', 'shower', 'walk', 'sit_with_others'],
    friction: [
      f('phone_out_of_bedroom', 'Charge your phone outside the bedroom'),
      f('bed_for_sleep', 'Only go to bed when you’re sleepy'),
      f('content_blocker', 'Install a content blocker'),
      f('screen_time_limits', 'Set late-night screen-time limits'),
      f('morning_routine', 'Get out of bed within 5 minutes of waking'),
    ],
  },
  social_media: {
    key: 'social_media',
    label: 'Social media',
    emoji: '📱',
    unit: 'sessions',
    savings: 'time',
    savingsUnitLabel: 'Minutes per session',
    replacements: ['phone_away', 'walk', 'read', 'call', 'stretch', 'outside'],
    friction: [
      f('uninstall_apps', 'Uninstall the apps (use web only if needed)'),
      f('screen_time_limits', 'Set daily screen-time limits'),
      f('log_out', 'Log out and delete saved passwords'),
      f('home_screen', 'Move remaining apps off the home screen'),
      f('notifications_off', 'Turn off all social notifications'),
      f('grayscale', 'Turn on grayscale mode'),
    ],
  },
  smoking_vaping: {
    key: 'smoking_vaping',
    label: 'Smoking / vaping',
    emoji: '🚬',
    unit: 'cigarettes or sessions',
    savings: 'money',
    savingsUnitLabel: 'Cost per cigarette / session',
    replacements: ['gum', 'toothpick', 'water', 'walk', 'breathe', 'brush_teeth', 'delay_10'],
    friction: [
      f('remove_supply', 'Remove cigarettes, vapes and lighters from home, car and bags'),
      f('tell_people', 'Tell the people close to you'),
      f('stock_alternatives', 'Stock gum, toothpicks or mints'),
      f('change_routes', 'Change routes that pass your usual shop'),
      f('delete_delivery', 'Delete delivery apps and saved payment cards'),
    ],
  },
  alcohol: {
    key: 'alcohol',
    label: 'Alcohol',
    emoji: '🍺',
    unit: 'drinks',
    savings: 'money',
    savingsUnitLabel: 'Cost per drink',
    needsSafetyScreen: true,
    replacements: ['sparkling', 'tea', 'walk', 'call', 'cook', 'delay_10'],
    friction: [
      f('doctor_plan', 'Talk to a doctor about a safe plan'),
      f('remove_alcohol', 'Remove alcohol from your home'),
      f('alcohol_free_options', 'Stock alcohol-free drinks you enjoy'),
      f('delete_delivery', 'Delete alcohol delivery apps and saved cards'),
      f('tell_friends', 'Tell friends you’re cutting back'),
    ],
  },
  drugs: {
    key: 'drugs',
    label: 'Drugs',
    emoji: '💊',
    unit: 'times',
    savings: 'money',
    savingsUnitLabel: 'Cost per use',
    needsSafetyScreen: true,
    replacements: ['call', 'walk', 'shower', 'sit_with_others', 'breathe', 'delay_10'],
    friction: [
      f('doctor_plan', 'Talk to a doctor or counsellor about a safe plan'),
      f('remove_supply', 'Remove supply and equipment from your home'),
      f('delete_contacts', 'Delete and block supplier contacts'),
      f('avoid_places', 'Write down places to avoid for now'),
      f('support_number', 'Save a support line number in your phone'),
    ],
  },
  sugar: {
    key: 'sugar',
    label: 'Sugar',
    emoji: '🍬',
    unit: 'times',
    savings: null,
    replacements: ['fruit', 'water', 'brush_teeth', 'tea', 'walk', 'delay_10'],
    friction: [
      f('remove_sweets', 'Remove sweets and sugary drinks from home'),
      f('shopping_list', 'Shop with a list (skip the snack aisle)'),
      f('stock_fruit', 'Keep fruit visible and ready'),
      f('desk_drawer', 'Clear sweets from your desk or bag'),
    ],
  },
  fast_food: {
    key: 'fast_food',
    label: 'Fast food',
    emoji: '🍔',
    unit: 'meals',
    savings: 'money',
    savingsUnitLabel: 'Cost per meal',
    replacements: ['cook', 'water', 'fruit', 'walk', 'delay_10'],
    friction: [
      f('delete_delivery', 'Delete food delivery apps'),
      f('remove_cards', 'Remove saved payment cards'),
      f('meal_prep', 'Prep 3 easy meals for the week'),
      f('change_routes', 'Change routes that pass your usual places'),
    ],
  },
  gaming: {
    key: 'gaming',
    label: 'Gaming',
    emoji: '🎮',
    unit: 'sessions',
    savings: 'time',
    savingsUnitLabel: 'Minutes per session',
    replacements: ['walk', 'read', 'call', 'stretch', 'outside', 'music'],
    friction: [
      f('uninstall_games', 'Uninstall the games you binge'),
      f('time_limits', 'Set console / PC time limits'),
      f('unplug_console', 'Unplug the console and put it away'),
      f('log_out', 'Log out and delete saved logins'),
      f('notifications_off', 'Turn off game notifications'),
    ],
  },
  doomscrolling: {
    key: 'doomscrolling',
    label: 'Doomscrolling',
    emoji: '📰',
    unit: 'sessions',
    savings: 'time',
    savingsUnitLabel: 'Minutes per session',
    replacements: ['phone_away', 'read', 'walk', 'breathe', 'outside', 'journal'],
    friction: [
      f('screen_time_limits', 'Set daily screen-time limits'),
      f('home_screen', 'Remove news and feed apps from the home screen'),
      f('phone_out_of_bedroom', 'Charge your phone outside the bedroom'),
      f('notifications_off', 'Turn off news notifications'),
      f('grayscale', 'Turn on grayscale mode'),
    ],
  },
  procrastination: {
    key: 'procrastination',
    label: 'Procrastination',
    emoji: '⏳',
    unit: 'times',
    savings: null,
    replacements: ['five_min_start', 'phone_away', 'water', 'stretch', 'journal'],
    friction: [
      f('site_blocker', 'Block distracting sites during work hours'),
      f('phone_away_work', 'Keep your phone in another room while working'),
      f('time_blocks', 'Put your top task in a calendar block'),
      f('clear_desk', 'Clear your desk of everything but the task'),
    ],
  },
  custom: {
    key: 'custom',
    label: 'Something else',
    emoji: '✳️',
    unit: 'times',
    savings: null,
    replacements: ['walk', 'breathe', 'call', 'leave_room', 'water', 'delay_10'],
    friction: [
      f('remove_triggers', 'Remove triggers from your home'),
      f('uninstall_apps', 'Uninstall related apps'),
      f('delete_accounts', 'Delete saved accounts and payment details'),
      f('tell_someone', 'Tell someone you trust'),
    ],
  },
};

export function habitLabel(key: HabitKey, customLabel?: string | null): string {
  if (key === 'custom') return customLabel?.trim() || HABITS.custom.label;
  return HABITS[key].label;
}

export function replacementsFor(key: HabitKey): ReplacementAction[] {
  return HABITS[key].replacements.map((k) => REPLACEMENTS[k]).filter(Boolean);
}

// ---------------------------------------------------------------------------
// Urge-log vocabularies (must match CHECK constraints in the SQL migration)
// ---------------------------------------------------------------------------
export const LOCATIONS = [
  { key: 'home', label: 'Home', emoji: '🏠' },
  { key: 'bedroom', label: 'Bedroom', emoji: '🛏️' },
  { key: 'bathroom', label: 'Bathroom', emoji: '🚿' },
  { key: 'work', label: 'Work', emoji: '💼' },
  { key: 'school', label: 'School', emoji: '🎓' },
  { key: 'commute', label: 'Commute', emoji: '🚌' },
  { key: 'social', label: 'Social', emoji: '🎉' },
  { key: 'outdoors', label: 'Outdoors', emoji: '🌳' },
  { key: 'other', label: 'Other', emoji: '📍' },
] as const;
export type LocationKey = (typeof LOCATIONS)[number]['key'];

export const MOODS = [
  { key: 'stressed', label: 'Stressed', emoji: '😣' },
  { key: 'anxious', label: 'Anxious', emoji: '😰' },
  { key: 'bored', label: 'Bored', emoji: '😐' },
  { key: 'lonely', label: 'Lonely', emoji: '🥺' },
  { key: 'sad', label: 'Sad', emoji: '😔' },
  { key: 'angry', label: 'Angry', emoji: '😠' },
  { key: 'tired', label: 'Tired', emoji: '😴' },
  { key: 'restless', label: 'Restless', emoji: '😬' },
  { key: 'happy', label: 'Happy', emoji: '🙂' },
  { key: 'neutral', label: 'Neutral', emoji: '😶' },
] as const;
export type MoodKey = (typeof MOODS)[number]['key'];

export const ACTIVITIES = [
  { key: 'phone', label: 'On my phone' },
  { key: 'working', label: 'Working' },
  { key: 'studying', label: 'Studying' },
  { key: 'in_bed', label: 'In bed' },
  { key: 'eating', label: 'Eating' },
  { key: 'drinking', label: 'Drinking' },
  { key: 'socializing', label: 'With people' },
  { key: 'alone_idle', label: 'Alone, nothing to do' },
  { key: 'watching', label: 'Watching something' },
  { key: 'gaming', label: 'Gaming' },
  { key: 'commuting', label: 'Commuting' },
  { key: 'other', label: 'Other' },
] as const;
export type ActivityKey = (typeof ACTIVITIES)[number]['key'];

export function labelFor<T extends { key: string; label: string }>(list: readonly T[], key: string | null | undefined) {
  return list.find((x) => x.key === key)?.label ?? '—';
}
