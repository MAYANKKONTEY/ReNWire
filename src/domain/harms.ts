/**
 * What each habit does to your brain, looks, communication and relationships,
 * and what comes back when you stop.
 *
 * Rules for this file:
 * - Only claims with a named source (see `sources`). Each claim carries an
 *   evidence grade, and contested ones say so in the text.
 * - No shaming language (see the test). Shame predicts relapse; facts plus a
 *   way back don't.
 * - A habit with no good evidence for an area says that, instead of padding it.
 */
import type { Day } from './dates';
import type { HabitKey } from './habits';

export type HarmArea = 'brain' | 'looks' | 'communication' | 'relationships';
/** strong: consistent across many studies or stated by major health bodies.
 *  moderate: several studies agree, mostly showing a link rather than cause.
 *  mixed: studies disagree or there is little research. */
export type Evidence = 'strong' | 'moderate' | 'mixed';

export interface Fact {
  text: string;
  evidence: Evidence;
}
export interface Recovery extends Fact {
  area: HarmArea;
  /** Rough timing, e.g. "Within 12 hours". */
  when: string;
}
export interface Myth {
  claim: string;
  truth: string;
}
export interface HabitFacts {
  summary: string;
  /** Shown first, as a warning, when stopping or relapsing has a medical risk. */
  safety?: string;
  areas: Record<HarmArea, Fact[]>;
  better: Recovery[];
  myths?: Myth[];
  sources: string[];
}

export const HARM_AREAS: readonly HarmArea[] = ['brain', 'looks', 'communication', 'relationships'];

export const AREA_META: Record<HarmArea, { label: string; emoji: string }> = {
  brain: { label: 'Brain & mood', emoji: '🧠' },
  looks: { label: 'Looks & body', emoji: '🪞' },
  communication: { label: 'Communication', emoji: '💬' },
  relationships: { label: 'Relationships', emoji: '🤝' },
};

export const EVIDENCE_META: Record<Evidence, { label: string; hint: string }> = {
  strong: { label: 'Strong evidence', hint: 'Consistent across many studies or stated by major health bodies.' },
  moderate: { label: 'Moderate evidence', hint: 'Several studies agree, mostly showing a link rather than proving cause.' },
  mixed: { label: 'Evidence is mixed', hint: 'Studies disagree or there is little research yet.' },
};

const s = (text: string): Fact => ({ text, evidence: 'strong' });
const m = (text: string): Fact => ({ text, evidence: 'moderate' });
const x = (text: string): Fact => ({ text, evidence: 'mixed' });
const back = (area: HarmArea, when: string, f: Fact): Recovery => ({ area, when, ...f });

const SLEEP_LOOKS = 'Sleep-deprived faces are rated as more tired and less attractive, so lost sleep shows.';

export const HARM_FACTS: Partial<Record<HabitKey, HabitFacts>> = {
  porn: {
    summary: 'Watching porn isn’t brain damage. When it turns compulsive, it can take over your reward system, your nights and your closeness with people.',
    areas: {
      brain: [
        m('In people with compulsive use, porn cues trigger reward-related brain activity similar to drug cues in people with addictions.'),
        m('Feeling hooked is strongly tied to shame and moral conflict about porn, not only to how much you watch.'),
      ],
      looks: [m(`No direct effect on how you look. Late-night sessions cut sleep, though. ${SLEEP_LOOKS}`)],
      communication: [x('Porn scripts can set expectations that make it harder to talk openly about real sex, consent and what you and a partner want.')],
      relationships: [
        m('Across studies, more porn use is linked with lower relationship and sexual satisfaction, mostly in men. Most of this research can’t show cause and effect.'),
        m('Secret use is a common source of hurt and broken trust when a partner finds out.'),
      ],
    },
    better: [
      back('brain', 'Over weeks', x('Urges tend to come less often and feel weaker as the cue → urge → watch loop stops being rewarded.')),
      back('looks', 'Within days', m('Nights you skip it are nights you sleep more.')),
      back('relationships', 'Over months', x('Many people report feeling more present and more interested in real-life intimacy. Research on this is still limited.')),
    ],
    myths: [
      { claim: 'Porn causes permanent brain damage.', truth: 'There’s no good evidence of lasting damage. The changes linked to compulsive use are learning, and learning can be unlearned.' },
      {
        claim: 'Porn-induced erectile dysfunction is proven.',
        truth: 'Evidence is mixed: some men report it and improve after stopping, but studies disagree. Ongoing erection problems can have other causes, so see a doctor.',
      },
    ],
    sources: [
      'Voon et al., 2014, PLoS ONE (cue reactivity in compulsive sexual behaviour)',
      'Grubbs et al., 2019, Archives of Sexual Behavior (moral incongruence meta-analysis)',
      'Wright et al., 2017, Human Communication Research (pornography and satisfaction meta-analysis)',
      'Axelsson et al., 2010, BMJ (sleep deprivation and appearance)',
      'WHO ICD-11, 6C72 compulsive sexual behaviour disorder',
    ],
  },

  masturbation: {
    summary: 'Masturbation itself is normal and healthy. The problem is a pattern you can’t control that costs you time, sleep or connection.',
    areas: {
      brain: [
        s('The WHO recognises compulsive sexual behaviour disorder. It’s defined by losing control and carrying on despite harm, not by how often.'),
        m('When it becomes your main way to handle stress or boredom, the urge starts firing automatically whenever those feelings show up.'),
      ],
      looks: [m('No effect on hair, skin, eyesight or muscles. Very frequent or rough sessions can cause skin soreness or irritation.')],
      communication: [x('Hiding the habit, and the shame around it, can make people withdraw and avoid talking about sex or feelings.')],
      relationships: [x('A compulsive pattern can replace time and intimacy with a partner, or become a way to avoid closeness or conflict.')],
    },
    better: [
      back('brain', 'Over weeks', x('Urges loosen as stress gets handled in other ways: moving, talking, sleeping.')),
      back('communication', 'When you’re ready', x('Many people find that talking to a partner, friend or therapist takes away much of the shame that keeps the loop going.')),
    ],
    myths: [
      { claim: 'Masturbation causes hair loss, acne or blindness.', truth: 'No. There’s no good evidence for any of these.' },
      { claim: 'Not masturbating builds testosterone.', truth: 'Small, short-lived changes have been reported, but there’s no evidence of a lasting rise or real-world benefit.' },
    ],
    sources: ['WHO ICD-11, 6C72 compulsive sexual behaviour disorder', 'Sexual-health consensus (WHO, Planned Parenthood): masturbation is normal and safe'],
  },

  social_media: {
    summary: 'Feeds are built to keep you scrolling. Heavy use is linked with worse sleep, focus and body image.',
    areas: {
      brain: [
        m('Likes and new posts arrive unpredictably: the same variable-reward pattern that makes slot machines hard to stop.'),
        m('Screen use late at night is linked with shorter, poorer sleep.'),
        x('Heavy use is linked with more anxiety and depression, especially in teens. Whether social media causes this is still debated.'),
      ],
      looks: [m('Comparing yourself with edited and filtered photos is linked with worse body image, especially for teenage girls and young women.')],
      communication: [m('Checking your phone mid-conversation (“phubbing”) makes the other person feel less heard and less connected.')],
      relationships: [m('When a partner keeps checking their phone, couples report lower relationship satisfaction.')],
    },
    better: [
      back('brain', 'After 3 weeks', m('Students who cut social media to 30 minutes a day for 3 weeks felt less lonely and less depressed.')),
      back('brain', 'After 4 weeks', m('People paid to deactivate Facebook for 4 weeks were slightly happier and gained about an hour a day.')),
      back('looks', 'Within days', m('Less late-night scrolling means more sleep, which shows in your face and energy.')),
      back('relationships', 'Right away', m('Phone-free meals and conversations make the people you’re with feel more listened to.')),
    ],
    sources: [
      'Hunt et al., 2018, Journal of Social and Clinical Psychology',
      'Allcott et al., 2020, American Economic Review',
      'Roberts & David, 2016, Computers in Human Behavior (partner phubbing)',
      'Chotpitayasunondh & Douglas, 2018, Journal of Applied Social Psychology (phubbing)',
      'US Surgeon General, 2023, Social Media and Youth Mental Health advisory',
    ],
  },

  smoking_vaping: {
    summary: 'Nicotine is highly addictive. Smoking harms almost every organ; vaping is less harmful than smoking but not harmless.',
    areas: {
      brain: [
        m('The “stress relief” of a cigarette is mostly relief from the withdrawal the last one caused. Smokers’ stress drops after they quit.'),
        s('Nicotine can affect the developing brain, including attention and learning, in teens and young adults.'),
      ],
      looks: [s('Smoking speeds up skin ageing and wrinkles, stains teeth and fingers, and raises the risk of gum disease and tooth loss.')],
      communication: [
        m('Smoke irritates the vocal cords and can make your voice hoarse over time.'),
        m('Smoke smell clings to breath, hair and clothes, and most non-smokers notice it straight away.'),
      ],
      relationships: [s('Secondhand smoke harms the people you live with, especially children: asthma attacks, ear infections and sudden infant death.')],
    },
    better: [
      back('looks', 'Within 20 minutes', s('Heart rate and blood pressure start to drop.')),
      back('looks', 'Within 12 hours', s('Carbon monoxide in your blood drops to normal.')),
      back('communication', 'Within days', m('Taste and smell start to improve, and your breath and clothes stop smelling of smoke.')),
      back('brain', 'First 2–4 weeks', s('Irritability, restlessness and cravings peak in the first week and mostly fade within 2–4 weeks.')),
      back('looks', '2–12 weeks', s('Circulation and lung function improve.')),
      back('communication', '1–9 months', s('Coughing and shortness of breath decrease.')),
      back('brain', 'Within months', m('People who quit report less anxiety, depression and stress than people who keep smoking.')),
      back('relationships', 'Right away', s('Your home and car are smoke-free for the people you love.')),
    ],
    myths: [{ claim: 'Smoking helps me relax.', truth: 'It relieves nicotine withdrawal, which feels like relaxing. Once withdrawal passes, people who quit are less stressed on average.' }],
    sources: [
      'WHO, Health benefits of smoking cessation',
      'CDC, Health effects of cigarette smoking and secondhand smoke',
      'US Surgeon General, 2016, E-cigarette use among youth and young adults',
      'Taylor et al., 2014, BMJ (mental health after quitting)',
      'NHS / Office for Health Improvement and Disparities: vaping is less harmful than smoking, not risk-free',
    ],
  },

  alcohol: {
    summary: 'Alcohol affects sleep, memory and mood even at moderate levels. Heavy drinking harms the brain and relationships.',
    safety: 'If you drink heavily every day, stopping suddenly can cause dangerous withdrawal, including seizures. Talk to a doctor and taper with medical support.',
    areas: {
      brain: [
        s('Alcohol helps you fall asleep but breaks up sleep later in the night and suppresses REM sleep, so you wake up less rested.'),
        s('Heavy drinking can cause blackouts: gaps in memory for times you were awake and talking.'),
        m('In large brain-scan studies, even moderate drinking is linked with slightly smaller brain volume.'),
      ],
      looks: [s('Alcohol has 7 calories per gram, so regular drinking adds weight easily.'), m('It widens blood vessels, causing facial flushing, and can make rosacea worse.')],
      communication: [s('Alcohol lowers inhibition and judgement: things get said that wouldn’t be said sober, and often aren’t remembered.')],
      relationships: [s('Heavy drinking is a known risk factor for arguments, partner violence and breakups.')],
    },
    better: [
      back('brain', 'Within weeks', m('Sleep usually improves. Heavy drinkers may sleep badly at first while the body adjusts.')),
      back('brain', 'Weeks to months', m('Brain volume lost to heavy drinking partly recovers with abstinence.')),
      back('looks', 'After 1 month', m('In one study, a month without alcohol lowered blood pressure, weight and insulin resistance in moderate-to-heavy drinkers.')),
      back('communication', 'Right away', m('You remember your conversations and you’re fully there for them.')),
    ],
    sources: [
      'NIAAA (US National Institute on Alcohol Abuse and Alcoholism)',
      'WHO, Alcohol fact sheet',
      'Daviet et al., 2022, Nature Communications (UK Biobank brain volumes)',
      'Mehta et al., 2018, BMJ Open (one month of abstinence)',
    ],
  },

  drugs: {
    summary: 'Effects depend on the drug, but most addictive drugs hijack the brain’s reward system and wear down sleep, health and trust.',
    safety:
      'After a break your tolerance drops: using your old amount, especially of opioids, can cause a fatal overdose. Stopping opioids, benzodiazepines or GHB suddenly needs medical support.',
    areas: {
      brain: [
        s('Addictive drugs flood the brain’s reward system. With repeated use the brain adapts, so you need more to feel the same and everyday pleasures feel flatter.'),
        m('Many drugs disrupt sleep, memory and concentration. Heavy use of stimulants, or of high-strength cannabis, can trigger anxiety or paranoia.'),
      ],
      looks: [m('Depends on the drug: stimulants are linked with weight loss, skin picking and serious tooth decay; smoking anything harms skin and lungs.')],
      communication: [x('Being high or coming down changes how you talk and listen. People close to you often say they can’t reach you.')],
      relationships: [m('Hiding use, money problems and broken promises wear down trust with family and partners.')],
    },
    better: [
      back('looks', 'Within weeks', m('Sleep, appetite and energy usually start to return.')),
      back('brain', 'Months to a year', m('Brain scans show reward-system changes partly recover with long abstinence. In one methamphetamine study, after about a year.')),
      back('relationships', 'Over months', x('Trust grows back through consistent behaviour over time, not through one big promise.')),
    ],
    sources: ['NIDA, Drugs, Brains, and Behavior: The Science of Addiction', 'Volkow et al., 2001, Journal of Neuroscience (dopamine transporter recovery)', 'WHO, Opioid overdose fact sheet'],
  },

  sugar: {
    summary: 'Sugar isn’t a drug, but a lot of it harms teeth and long-term health, and the “sugar rush” is mostly a myth.',
    areas: {
      brain: [
        m('Sugar doesn’t lift mood. Within an hour of eating it, people tend to feel more tired and less alert.'),
        x('Whether sugar is addictive like drugs is debated. The habit and the taste for sweetness are real.'),
      ],
      looks: [
        s('Frequent sugar is the main cause of tooth decay.'),
        m('High-glycaemic diets are linked with acne in some people.'),
        m('Sugary drinks add calories without filling you up, which makes weight gain easier.'),
      ],
      communication: [x('No direct effect on how you communicate. Energy dips can make you less patient.')],
      relationships: [x('Little direct evidence. It matters most when eating turns secretive or becomes the main way to cope with feelings.')],
    },
    better: [
      back('looks', 'Right away', m('Every low-sugar day gives your teeth time to recover from acid attacks.')),
      back('brain', 'Over weeks to months', m('After cutting sugar for a while, sweet foods taste sweeter, so less satisfies you.')),
    ],
    myths: [{ claim: 'Sugar gives you an energy boost.', truth: 'A meta-analysis found the opposite: more fatigue and less alertness within an hour.' }],
    sources: [
      'WHO, 2015, Guideline: sugars intake for adults and children',
      'Mantantzis et al., 2019, Neuroscience & Biobehavioral Reviews (sugar and mood meta-analysis)',
      'Wise et al., 2016, American Journal of Clinical Nutrition (sweet taste after reducing sugar)',
      'Smith et al., 2007, American Journal of Clinical Nutrition (low-glycaemic diet and acne)',
    ],
  },

  fast_food: {
    summary: 'Ultra-processed fast food makes it easy to eat more than you need, and diet quality is linked with mood.',
    areas: {
      brain: [m('Poorer diet quality is linked with a higher risk of depression, and in one trial improving diet helped people with depression.')],
      looks: [
        m('In a controlled study, people ate about 500 more calories a day on an ultra-processed diet than on an unprocessed one, and gained weight within 2 weeks.'),
        m('High-glycaemic diets are linked with acne in some people.'),
      ],
      communication: [x('No direct effect on how you communicate that research has shown.')],
      relationships: [x('Eating on the go or alone replaces shared meals, which are linked with closer family bonds. That link may not be cause and effect.')],
    },
    better: [
      back('looks', 'Within 2 weeks', m('On the unprocessed diet in the same study, people ate less without trying and lost weight.')),
      back('brain', 'Over 12 weeks', m('In the SMILES trial, a healthier diet improved depression symptoms.')),
    ],
    sources: [
      'Hall et al., 2019, Cell Metabolism (ultra-processed diet trial)',
      'Jacka et al., 2017, BMC Medicine (SMILES trial)',
      'Smith et al., 2007, American Journal of Clinical Nutrition (low-glycaemic diet and acne)',
    ],
  },

  gaming: {
    summary: 'Most gaming is fine. Problems start when it crowds out sleep, work and people, and you can’t cut back.',
    areas: {
      brain: [
        s('The WHO recognises gaming disorder, but it affects a small minority of players.'),
        m('Late-night gaming delays sleep, and short sleep hurts mood, memory and focus the next day.'),
        m('Not all bad: action games can improve some visual attention skills.'),
      ],
      looks: [m('Long sessions mean hours of sitting, screen eye strain, and often snacking or skipped meals.')],
      communication: [x('Online games can be social. Problems show up when gaming replaces time with people or makes you irritable when interrupted.')],
      relationships: [x('Conflict over time spent gaming is a common sign it has become a problem for families and couples.')],
    },
    better: [
      back('brain', 'Within days', m('Earlier nights mean more sleep and better focus.')),
      back('relationships', 'Right away', m('Hours come back for people and plans you’ve been putting off.')),
    ],
    sources: ['WHO ICD-11, 6C51 gaming disorder', 'Bediou et al., 2018, Psychological Bulletin (action video games and cognition)'],
  },

  doomscrolling: {
    summary: 'Your brain is wired to notice threats, so bad news is hard to stop reading, and it keeps your stress switched on.',
    areas: {
      brain: [
        m('People who followed coverage of the Boston Marathon bombing for 6+ hours a day reported more acute stress than people who were there.'),
        m('Negative news grabs attention more than neutral news, which keeps you scrolling.'),
      ],
      looks: [m('Scrolling in bed delays sleep, and ongoing stress shows up as tension and tiredness.')],
      communication: [x('Constant alarm can make people more irritable and less patient in conversation.')],
      relationships: [x('Time spent scrolling is time not spent with the people in the room.')],
    },
    better: [
      back('looks', 'Within days', m('No phone in bed means falling asleep sooner.')),
      back('brain', 'Within days', x('Checking news once or twice a day, at set times, keeps you informed with less stress.')),
    ],
    sources: ['Holman, Garfin & Silver, 2014, PNAS (media exposure and acute stress)'],
  },

  procrastination: {
    summary: 'Procrastination is mostly an emotion problem, not a time problem: you delay to escape a bad feeling, then pay for it later.',
    areas: {
      brain: [
        m('Putting a task off brings short-term relief from the bad feeling it causes, and that relief makes the habit stronger.'),
        m('In a large study of students, more procrastination predicted later depression, anxiety, stress and poor sleep.'),
      ],
      looks: [m('It’s linked with more stress, poorer sleep and putting off exercise and health check-ups.')],
      communication: [x('Late replies and last-minute excuses can make you seem unreliable, even when you care.')],
      relationships: [m('The same student study linked procrastination with more loneliness later on.')],
    },
    better: [
      back('brain', 'By the next deadline', m('Students who forgave themselves for procrastinating before one exam procrastinated less before the next.')),
      back('brain', 'Right away', x('Starting for just 5 minutes lowers the dread, and most people keep going once they’ve started.')),
    ],
    sources: [
      'Sirois & Pychyl, 2013, Social and Personality Psychology Compass (procrastination as mood repair)',
      'Johansson et al., 2023, JAMA Network Open (procrastination and later health)',
      'Wohl, Pychyl & Bennett, 2010, Personality and Individual Differences (self-forgiveness)',
    ],
  },
};

export function factsFor(key: HabitKey | undefined | null): HabitFacts | null {
  // Own keys only: a route param like "constructor" must not reach Object.prototype.
  return key && Object.prototype.hasOwnProperty.call(HARM_FACTS, key) ? (HARM_FACTS[key] ?? null) : null;
}

export type DailyFact = (Fact & { area: HarmArea; kind: 'harm' }) | (Recovery & { kind: 'better' });

/** All facts for a habit, alternating "what it does" with "what comes back". */
export function factDeck(f: HabitFacts): DailyFact[] {
  const harms: DailyFact[] = HARM_AREAS.flatMap((area) => f.areas[area].map((fact) => ({ ...fact, area, kind: 'harm' as const })));
  const goods: DailyFact[] = f.better.map((b) => ({ ...b, kind: 'better' as const }));
  const deck: DailyFact[] = [];
  for (let i = 0; i < Math.max(harms.length, goods.length); i++) {
    if (harms[i]) deck.push(harms[i]);
    if (goods[i]) deck.push(goods[i]);
  }
  return deck;
}

const dayNumber = (day: Day) => {
  const [y, mo, d] = day.split('-').map(Number);
  return Math.floor(Date.UTC(y, mo - 1, d) / 86_400_000);
};

/** One fact per local day; the same all day, a different one tomorrow. */
export function dailyFact(key: HabitKey | undefined | null, day: Day): DailyFact | null {
  const f = factsFor(key);
  if (!f) return null;
  const deck = factDeck(f);
  const n = dayNumber(day);
  return Number.isFinite(n) ? deck[((n % deck.length) + deck.length) % deck.length] : deck[0];
}

/** A "what comes back" line for SOS, chosen by a seed (e.g. the session start minute). */
export function protectingFact(key: HabitKey | undefined | null, seed: number): Recovery | null {
  const f = factsFor(key);
  if (!f || f.better.length === 0) return null;
  const i = Math.abs(Math.floor(seed)) % f.better.length;
  return f.better[i];
}
