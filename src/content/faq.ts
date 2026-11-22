/**
 * The questions people actually ask, and the answers the family gives.
 *
 * Two surfaces read this file: the section on the landing page (a chosen few)
 * and `/faq` (all of them). Neither restates an answer — both render from here,
 * so the two can never drift.
 *
 * ---------------------------------------------------------------------------
 * Where the answers come from
 * ---------------------------------------------------------------------------
 *
 * Every answer is stated here, as `answer`. A few are template strings so a
 * figure that exists elsewhere (the step count, the shipping terms, the hours)
 * is read from `site` and `process` rather than typed a second time.
 *
 * Twelve of these answers used to live in a separate chat assistant's knowledge
 * base and were read from there at render time. The assistant was removed; its
 * answers were moved here word for word, apart from two written in its own
 * first-person voice ("tell me a budget"), which now speak as the store.
 *
 * ---------------------------------------------------------------------------
 * The editorial rule, and the four questions that were held back under it
 * ---------------------------------------------------------------------------
 *
 * This site states only what is publicly on the record or was given by the
 * store. That rule does not get an exception for a FAQ, which is exactly the
 * page where invented answers are least likely to be noticed and most likely to
 * be believed — somebody reading "do you charge to teach it" is deciding
 * whether to write and ask.
 *
 * Four questions about the household's own motives, history and arrangements
 * were carried here as `draft: true` with no answer, rendering **nowhere**,
 * because nothing in this repository or on the public record answered them.
 * Absent beats invented, for the same reason an unpublished contact channel
 * renders as nothing rather than as a dead `mailto:`.
 *
 * The store answered all four on 2026-08-14 and they are now published — see
 * the note above `why-continue`. That is the mechanism working as intended,
 * not a reason to relax it: the draft state is still here, `resolveFaq` still
 * throws on an entry that is neither answered nor drafted, and the next
 * question nobody has asked the family should be added the same way.
 *
 * To publish one: delete `draft: true` and write the `answer`.
 */

import { site } from './site';
import { naturalDyes, totalSteps, whatWeDoNotUse } from './process';

export type FaqGroup =
  | 'the-craft'
  | 'telling-it-apart'
  | 'buying'
  | 'care'
  | 'the-family'
  | 'visiting';

export const faqGroups: { id: FaqGroup; label: string; blurb: string }[] = [
  {
    id: 'the-craft',
    label: 'The craft',
    blurb: 'What the word means, and what is actually done to the cloth.',
  },
  {
    id: 'telling-it-apart',
    label: 'Telling it apart',
    blurb: 'How to know hand-painted work from the printed cloth sold under the same name.',
  },
  {
    id: 'buying',
    label: 'Buying a piece',
    blurb: 'Price, availability, delivery and what happens after you order.',
  },
  {
    id: 'care',
    label: 'Living with it',
    blurb: 'Washing, wearing, storing, and how naturally dyed cloth ages.',
  },
  {
    id: 'the-family',
    label: 'The family and the work',
    blurb: 'Who does this, how it was learned, and what keeps it going.',
  },
  {
    id: 'visiting',
    label: 'Visiting and commissions',
    blurb: 'Coming to Srikalahasti, and having something painted for you.',
  },
];

export type FaqEntry = {
  id: string;
  group: FaqGroup;
  /** The question as a visitor puts it, not as a shop would file it. */
  question: string;
  /** The family's answer. Required unless the entry is a draft. */
  answer?: string;
  /** Where to go for the long version. */
  link?: { label: string; href: string };
  /**
   * Awaiting the family's own words. Renders nowhere until answered.
   * See the note at the top of this file.
   */
  draft?: true;
};

export const faqs: FaqEntry[] = [
  /* ---- The craft ------------------------------------------------------- */
  {
    id: 'what-is-kalamkari',
    group: 'the-craft',
    question: 'What does “Kalamkari” actually mean?',
    answer:
      `Kalamkari means "pen work" — kalam, a pen; kari, craftsmanship. The pen is a sharpened bamboo stick wrapped with wool that holds the dye like a reservoir. Srikalahasti Kalamkari, which is what we make, grew up around the temple rather than the export trade, so its subjects are narrative: episodes from the epics, deities, stories meant to be read across a room. Every line is drawn freehand, once, with no tracing and no block.`,
    link: { label: 'Read our story', href: '/our-story' },
  },
  {
    id: 'the-process',
    group: 'the-craft',
    question: 'How long does one saree actually take?',
    answer:
      `There are ${totalSteps} steps, and the strangest thing about them is that the artist never touches a red pigment. The reds are painted on as a clear solution of alum, invisible on the cloth; days later the whole piece goes into a boiling bath of madder root, and the colour binds only where the alum went. Between stages the cloth is washed in the river and dried in the sun — up to ${site.craft.washCycles} times, most of them to remove colour rather than add it. A full saree takes ${site.craft.sareeDaysMin} to ${site.craft.sareeDaysMax} days.`,
    link: { label: 'Walk through every step', href: '/process' },
  },
  {
    id: 'natural-dyes',
    group: 'the-craft',
    question: 'Where do the colours come from?',
    answer:
      `Every colour on our cloth comes out of a plant, a bark, a root or rusted iron. ${naturalDyes
        .slice(0, 5)
        .map((d) => `${d.colour} from ${d.source.toLowerCase()}`)
        .join('; ')}. Nothing synthetic is used at any stage — not in the cloth preparation, not in the outline, not in the fixing. That single rule is why a piece takes weeks instead of a day.`,
    link: { label: 'See the full dye list', href: '/process#dyes' },
  },
  {
    id: 'why-23-steps',
    group: 'the-craft',
    question: `Why ${totalSteps} steps? Could it not be done in fewer?`,
    answer:
      `It could be done in fewer, and almost everything sold as Kalamkari is. The ${totalSteps} are not a ritual — each one is either preparing the cloth to accept a colour, applying one, or fixing it. The washing and sun-drying repeat because every colour has to be rinsed clear of what did not bind before the next one goes on, or the second colour lands on the residue of the first. Take out the repetitions and you get a piece that looks the same in the shop and loses its reds in the second wash.`,
    link: { label: 'Walk through every step', href: '/process' },
  },
  {
    id: 'green-routes',
    group: 'the-craft',
    question: 'Is there a green dye?',
    answer:
      'No, and there never has been. Green is always one colour arriving on top of another, and this workshop keeps four ways of reaching it — yellow with kasim, yellow under blue, blue under yellow, and a green from hibiscus. Those are four different greens, not four names for one, and which route is used is decided before either colour goes down. A printer covering the same range would need four separate inks.',
    link: { label: 'See the colours', href: '/process' },
  },
  {
    id: 'indigo-dipped',
    group: 'the-craft',
    question: 'Why is the blue dipped when everything else is painted?',
    answer:
      'Because indigo will not stay where a pen puts it. It only takes hold as the cloth comes out of the vat and meets the air, so the whole piece has to go in — and every area that must stay clear is covered in wax by hand first. That single fact shapes the drawing: a piece with blue in it has to be planned around the vat from the first charcoal line, and cannot be reconsidered later.',
    link: { label: 'See the colours', href: '/process' },
  },

  /* ---- Telling it apart ------------------------------------------------ */
  {
    id: 'block-vs-pen',
    group: 'telling-it-apart',
    question: 'How do I know this one isn’t printed?',
    answer:
      `Most cloth sold as "Kalamkari" is block-printed or screen-printed, and much of it uses chemical colour. There are two genuine traditions behind the name: one carved into wooden blocks and repeated, and one drawn freehand with a bamboo pen. Ours is the second, and it is what Srikalahasti is known for. The tell is repetition — on a printed piece the same motif recurs identically; on ours, two peacocks on the same saree are never the same peacock. Look also at the back of the cloth: hand-drawn dye penetrates the weave, print sits on the surface.`,
    link: { label: 'Telling the difference', href: '/journal' },
  },
  {
    id: 'what-we-avoid',
    group: 'telling-it-apart',
    question: 'Is anything synthetic used at any stage?',
    answer:
      `What we never use is the shorter list, and the more useful one: ${whatWeDoNotUse
        .slice(0, 4)
        .map((item) => item.toLowerCase())
        .join(', ')}, among others. The wash water goes back into the ground, so the rule is not only about the cloth.`,
    link: { label: 'The full process', href: '/process' },
  },
  {
    id: 'irregularities',
    group: 'telling-it-apart',
    question: 'The pattern is not perfectly even. Is that a fault?',
    answer:
      'It is the opposite of one. Nothing in this craft repeats a mark — a border that looks regular was drawn again and again by eye, and small differences in line, colour depth and repeat are how hand-painted work is identified. Srikalahasti Kalamkari holds a registered Geographical Indication on exactly that basis. A piece with a mechanically perfect repeat is a piece that met a block or a screen.',
  },
  {
    id: 'yellow-tell',
    group: 'telling-it-apart',
    question: 'Is there a quick way to spot a fake?',
    answer:
      'Look at the yellow and the back of the cloth. Natural yellow is a soft mustard-gold and never glows acid-lemon; if it does, something has helped it along. Then turn the piece over — because these dyes strike into the fibre rather than sitting on top of it, the drawing reads on the reverse too, softer but present. A screen print stops at the surface.',
    link: { label: 'Hand-painted or printed', href: '/journal' },
  },

  /* ---- Buying ---------------------------------------------------------- */
  {
    id: 'price',
    group: 'buying',
    question: 'Why does it cost what it costs?',
    answer:
      `Price follows hand-hours and cloth, not brand. A stole or a small panel starts low; a fully painted silk saree with a narrative pallu is weeks of one person’s work and is priced as such. Nothing here is discounted seasonally — the cost is what the making cost. If you have a budget in mind, tell the store the kind of piece you want and it will say what fits.`,
    link: { label: 'Browse everything', href: '/' },
  },
  {
    id: 'one-of-one',
    group: 'buying',
    question: 'Can I have the same one again?',
    answer:
      `Each piece is the only one of itself — the same drawing is never made twice, because there is no device in this craft that would let it be. If something has sold and you want its near relative, write to the store with which piece it was and a new one can be drawn in the same subject and cloth. It will be a sibling, not a copy.`,
    link: { label: 'Design a custom piece', href: '/custom' },
  },
  {
    id: 'shipping',
    group: 'buying',
    question: 'Where do you ship, and how long does it take?',
    answer:
      `Within India, ${site.shipping.domesticDays}, flat rate, and free above ₹${(
        site.shipping.freeAbove / 100
      ).toLocaleString('en-IN')}. ${site.shipping.note} For an international address, send us a message with the destination before ordering — we quote it individually rather than averaging it into every price.`,
    link: { label: 'Shipping and returns', href: '/shipping' },
  },
  {
    id: 'colour-on-screen',
    group: 'buying',
    question: 'Will it look like the photograph?',
    answer:
      'Close, but not exact, and the reason is worth knowing. Natural dye shifts with the cloth, the water and the season — the same madder bath gives a warmer red on tussar than on cotton, and no two pieces come out of it identical. Photographs are taken in daylight without colour correction for that reason. Expect the piece in your hands to be within a shade of what you saw, and to be a shade warmer in a lit room than on a screen.',
  },
  {
    id: 'stock',
    group: 'buying',
    question: 'Why is there so little in stock?',
    answer:
      'Because each piece is weeks of one person’s hand, and there is one of everything. The store holds a small number at any time and always has — a large permanent catalogue would mean either repetition, which this craft has no device for, or somebody else’s cloth. If what you wanted has gone, a commission is usually the answer rather than a wait.',
    link: { label: 'Commission a piece', href: '/custom' },
  },
  {
    id: 'payment',
    group: 'buying',
    question: 'How do I pay, and is it safe?',
    answer:
      'Through Razorpay — cards, UPI, net banking and the usual wallets. The card details are entered on Razorpay’s own form and never reach this site or the store; what comes back here is a payment reference, and that is what the order is matched against. If you would rather not pay online at all, write to the store and arrange it directly. A commission takes no payment to begin with either way.',
    link: { label: 'Start a commission', href: '/custom' },
  },
  {
    id: 'returns',
    group: 'buying',
    question: 'What if it arrives and it is not right?',
    answer:
      'Write to the store. Because every piece is one of one, a return is a real loss to the catalogue rather than a restock, so the family would much rather answer questions properly before you order than take a piece back after — ask for more photographs, ask about the cloth, ask what the colour does in daylight. The full terms are on the shipping page.',
    link: { label: 'Shipping and returns', href: '/shipping' },
  },

  /* ---- Care ------------------------------------------------------------ */
  {
    id: 'care',
    group: 'care',
    question: 'Will the colour run when I wash it?',
    answer:
      `Natural dye is fixed, not fragile — but it is fixed by tannin and metal salts rather than by a chemical bond, so treat it gently. Cold water, mild soap, no detergent with bleach or optical brightener, and never wring it. Dry in shade rather than direct sun after the first year. Iron on the reverse. Naturally dyed cloth softens and settles over time; a little mellowing is the cloth behaving correctly, not a defect.`,
    link: { label: 'Full care guide', href: '/care' },
  },
  {
    id: 'first-wash',
    group: 'care',
    question: 'Is there anything special about the first few washes?',
    answer:
      'Wash it separately for the first three. A little unbound dye may still lift — that is the surplus rinsing out, not the colour leaving the cloth, and it stops. Cold water, mild soap, no bleach and no optical brightener at any point. Do not wring it; press the water out.',
    link: { label: 'Full care guide', href: '/care' },
  },
  {
    id: 'ageing',
    group: 'care',
    question: 'How will it look in ten years?',
    answer:
      'Better, if it is cotton and you wear it. Naturally dyed cotton softens with every wash, the colours settle a shade warmer, and the cloth starts to fall rather than sit. Iron black and madder red hold best, because both were fixed into the fibre by a mordant rather than laid on top of it; indigo softens gradually, as indigo has always done on any cloth. The one thing that genuinely damages a piece is direct sunlight over years — natural dye is light-sensitive in a way synthetic dye is not, and a lifted colour cannot be put back.',
    link: { label: 'Full care guide', href: '/care' },
  },
  {
    id: 'framing',
    group: 'care',
    question: 'How should a painting be framed?',
    answer:
      'Behind UV-filtering glass, with a mount that keeps the cloth off the glazing, on a wall that never takes direct sun. Panels are sent unframed unless something else is agreed, because framing is easier to do well locally than to survive a courier. The wall matters more than the frame: no glass will save a piece hung in an afternoon window.',
  },

  /* ---- The family ------------------------------------------------------ */
  {
    id: 'the-family',
    group: 'the-family',
    question: 'Who paints these?',
    answer:
      `The store was founded by M Muni Reddy and M Rajeshwari, and takes its name from their daughter. Their three children — M Muniratnamma, P Vijaya Lakshmi and M Viswanath Reddy — all learned the craft the way it passes through Srikalahasti households: not as a course taken, but by sitting beside it from childhood. M Viswanath Reddy received the National Award for pen Kalamkari in 2008. They work alongside roughly forty other artisans in the town.`,
    link: { label: 'Meet the family', href: '/our-story' },
  },
  {
    id: 'who-started',
    group: 'the-family',
    question: 'Who started this work in your home, and who taught you?',
    answer:
      'It came down from the father of the house. M Muni Reddy trained in the craft under a government programme and brought it home, and the store he and M Rajeshwari founded takes its name from their daughter. Their three children — M Muniratnamma, P Vijaya Lakshmi and M Viswanath Reddy — learned it from him the way the craft passes through Srikalahasti households: not as a course taken, but by sitting beside it from childhood. There was no point at which any of them started; there was a room with work going on in it.',
    link: { label: 'Meet the family', href: '/our-story' },
  },
  {
    id: 'the-cluster',
    group: 'the-family',
    question: 'Is this the only workshop doing it?',
    answer:
      `No, and that matters. The family works alongside roughly forty other artisans in ${site.location.town}. This has always been a town-scale tradition rather than a household one — the dyes, the water, the washing ground and the knowledge itself are shared — and the survival of any one workshop is bound up with the survival of the rest. A store here that claimed to be the last practitioner would be telling you something untrue about its own neighbours.`,
    link: { label: 'Our story', href: '/our-story' },
  },
  /*
    The four below were `draft: true` and rendered nowhere, because nothing in
    this repository or on the public record answered them and a FAQ is the
    worst possible place to invent something. They were answered by the store
    on 2026-08-14, and the answers below are those words — expanded into full
    sentences, but not added to. Where the family gave a reason, it is their
    reason; where they did not, none has been supplied on their behalf.
  */
  {
    id: 'why-continue',
    group: 'the-family',
    question: 'Why do you continue this work even when it is not highly profitable?',
    answer:
      'Because somebody has to keep it going. The work is slow and the return on it is thin — that is simply true, and it is why many households here that once did this now do something else. The family’s own answer is that the tradition is worth holding on to and worth encouraging in other people. That is the reason the work continues. There is not a better one about money.',
    link: { label: 'Our story', href: '/our-story' },
  },
  {
    id: 'teaching',
    group: 'the-family',
    question: 'How does this work help others? Do you charge to teach it?',
    answer:
      'No. Students, people who are simply interested, and visitors from outside India are shown the work free of charge, and whatever they ask about the materials and the sequence is explained. Nothing is charged for a demonstration and nothing is held back. A craft kept secret is a craft with one generation left in it.',
    link: { label: 'Come and see it', href: '/contact' },
  },
  {
    id: 'how-many-at-first',
    group: 'the-family',
    question: 'How many people were involved at the beginning?',
    answer:
      'At the beginning it was a family and nothing more — the household, working in its own front room. Neighbours joined over time, then others from the town, and what began as one house’s work grew into a community of people doing it. That is also why the family will not describe itself as the last of anything.',
    link: { label: 'Our story', href: '/our-story' },
  },
  {
    id: 'when-someone-leaves',
    group: 'the-family',
    question: 'What happens when someone leaves — for marriage, or another reason?',
    answer:
      'They keep working. Somebody who leaves the house, most often after marriage, carries the craft with them and continues it from their own home — and several have gone on to teach their own neighbours, with this family’s guidance when it is wanted. The knowledge is not held in this house. It travels with whoever learned it.',
  },

  /* ---- Visiting and commissions ---------------------------------------- */
  {
    id: 'visit',
    group: 'visiting',
    question: 'Can I come and watch it being made?',
    answer:
      `The store is a working home in ${site.location.town}, ${site.location.district}, ${site.location.state} — a short walk from the ${site.location.river}, where the cloth is washed. ${site.hours.note}`,
    link: { label: 'Plan a visit', href: '/contact' },
  },
  {
    id: 'custom',
    group: 'visiting',
    question: 'Could you paint something for me?',
    answer:
      `Because nothing here is printed, nothing has to be chosen from a catalogue. Tell us what you want painted — a subject, an occasion, a cloth, a rough budget and a timeline — and the store replies to talk it through before anything is agreed. It does not have to be precise; most commissions start vague and get specific in conversation. Two honest warnings: the monsoon stops everything, because every stage ends with the cloth going into the sun; and natural dye is not a colour picker, so we can promise madder red or indigo blue but not an exact paint-chip match.`,
    link: { label: 'Design a custom piece', href: '/custom' },
  },
  {
    id: 'monsoon',
    group: 'visiting',
    question: 'Is there a bad time of year to order or visit?',
    answer:
      'The monsoon. Every stage of this process ends with the cloth going into the sun, so in a wet week there is drawing but very little colour — nothing can be dried, and the dyeing simply stops. If you are travelling specifically to watch the dyeing, send a message first and the family will tell you what is actually going on that week rather than what usually is.',
    link: { label: 'Plan a visit', href: '/contact' },
  },
  {
    id: 'commission-time',
    group: 'visiting',
    question: 'How long does a commission take?',
    answer:
      'Longer than you would like, and the honest answer depends on the piece and the season. The drawing time is set by density rather than size, so a crowded pallu can take longer than a whole sparse saree — and the sun sets the rest of the schedule. The store agrees a timeline in conversation before anything starts, and would rather quote a real date than a short one.',
    link: { label: 'Start a commission', href: '/custom' },
  },
];

/* -------------------------------------------------------------------------- */

/**
 * The published set. Drafts are filtered out here, once, so no surface has to
 * remember to do it.
 */
export const publishedFaqs = faqs.filter((f) => !f.draft);

/**
 * The six shown on the landing page.
 *
 * This set changed, and the change is editorial rather than cosmetic.
 *
 * It used to be the questions that stop somebody *buying* — is this printed,
 * why does it cost that, will it run in the wash. Every one of those is
 * answered at length elsewhere on the same page: "is this printed" is the
 * entire argument of `TwoCrafts` two sections above, and the price and the
 * timings are on every product card. The section was restating the page.
 *
 * What the page did not have anywhere was the household answering questions
 * about *itself* — who taught them, why they keep doing work that pays badly,
 * whether they charge to teach it, what happens to somebody who leaves. Four
 * of those sat in this file as `draft: true` for exactly as long as nobody had
 * asked the family, rendering nowhere. They are the six now, because they are
 * the only thing on this page that no other section can say, and because a
 * stranger who has just read that the craft is dying deserves to hear from the
 * people not letting it.
 *
 * Ordered as a conversation rather than by importance: where it came from, why
 * it continues, who else gets taught, how many there were, where they go, and
 * who else is still doing it.
 */
export const landingFaqIds = [
  'who-started',
  'why-continue',
  'teaching',
  'how-many-at-first',
  'when-someone-leaves',
  'the-cluster',
] as const;

export type ResolvedFaq = Omit<FaqEntry, 'answer'> & {
  /** Always present once resolved: a published entry cannot be blank. */
  answer: string;
};

/**
 * Check that a published entry has an answer.
 *
 * Throws on an entry that is neither answered nor marked draft. A FAQ page
 * that quietly renders twenty-four questions with one of them blank is a page
 * nobody notices is broken.
 */
export function resolveFaq(faq: FaqEntry): ResolvedFaq {
  if (!faq.answer) {
    throw new Error(
      `faq.ts: question "${faq.id}" has no answer. ` +
        `If it is waiting on the family's own words, mark it \`draft: true\`.`,
    );
  }

  return { ...faq, answer: faq.answer };
}

/** Every published question, answered. */
export function resolvedFaqs(): ResolvedFaq[] {
  return publishedFaqs.map(resolveFaq);
}

/** The landing-page subset, in the order given above. */
export function landingFaqs(): ResolvedFaq[] {
  return landingFaqIds.map((id) => {
    const faq = publishedFaqs.find((f) => f.id === id);
    if (!faq) {
      throw new Error(
        `faq.ts: landingFaqIds names "${id}", which is not a published question. ` +
          `A drafted question cannot be featured on the landing page.`,
      );
    }
    return resolveFaq(faq);
  });
}

/** Published questions for one group, in file order. */
export function faqsByGroup(group: FaqGroup): ResolvedFaq[] {
  return publishedFaqs.filter((f) => f.group === group).map(resolveFaq);
}
