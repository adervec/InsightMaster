// tools/motions.mjs — give every practice a `motion` for the shared gold figure (GymTracker's figure.js).
// A motion is "name[:opt[=value][,opt…]]", with up to three fallbacks joined by "|": the app shows the first
// one the figure can do, so a movement GymTracker has not made yet ("mudra:kind=jnana") lights up by itself
// once it ships, while today's nearest stand-in ("seat") shows meanwhile. WANTED lists what was asked for.
//   node tools/motions.mjs <content-folder> [--write] [--list]
// A practice that already has a motion keeps it. A content folder may hold its own motion-rules.json
// ({ "overrides": { id: motion }, "rules": [[regex, motion], …] }), tried before the rules here.
import fs from 'node:fs';
import path from 'node:path';

// movements asked of GymTracker (OVERLAPS.md), with the options each would take
export const WANTED = {
  mudra: 'seated, the hands in a gesture; kind = jnana | dhyana | anjali | heart (palms on the chest) | hug (arms crossed, tapping) | palming (palms over the eyes) | vishnu (fingers at the nose) | trace (a finger tracing the other hand) | prana | apana | shuni | surya | buddhi | ganesha | kali | lotus | hakini | raised (arms up, fingers laced or thumbs up); the seat options as for seat',
  breathe: 'seated, the belly working; kind = pump (fast belly pumping) | nauli (standing, hands on the knees, the belly rolling)',
  chant: 'seated, voicing (mouth and chest move with the sound); kind = om | hum (lips closed) | sitali (tongue curled, breathing in) | mala (beads turning in the right hand)',
  gaze: 'seated, eyes steady; kind = candle | mirror | sky (looking up) | point (a spot on the wall) | far (into the distance, eyes soft)',
  listen: 'seated, eyes closed, wearing headphones',
  prostrate: 'a bow to the floor and back up; kind = full (lying flat, arms forward) | kneel (forehead to the floor) | bow (standing bow)',
  dance: 'free movement on the spot; kind = free | sway | whirl (turning with the arms out) | shake (whole-body shaking)',
  drum: 'seated, playing; kind = frame (frame drum) | rattle',
  walk: 'a slow walk on the spot; kind = kinhin (hands at the chest, very slow) | labyrinth (turning as it walks)',
  write: 'seated at a table; kind = journal | draw',
  read: 'seated, holding a book, turning a page now and then',
  eat: 'seated at a table; kind = meal | tea (cup in both hands)',
  table: 'seated at a table, laying out small things; kind = cards | coins | stones | pendulum | chart',
  chore: 'standing at a counter; kind = dishes | cook | wash (hand washing)',
  trace: 'standing, the arms tracing; kind = shape (a figure drawn in the air) | cross (head, chest, shoulders) | raise (arms up and open)',
};

const R = (re, m) => [re, m];
const MUDRA_NAMED = /\b(prana|apana|shuni|surya|buddhi|ganesha|kali|hakini|dhyana|jnana|gyan|chin|lotus) mudra/i;
// first match wins; tested against the id, the title and the tag after its school
const RULES = [
  R(/vishnu mudra|alternate.nostril|nadi shodhana|anulom/i, 'mudra:kind=vishnu|seat'),
  R(/butterfly.hug|self.hug/i, 'mudra:kind=hug|seat'),
  R(/hand.on.heart|hands.on.heart|heart.hands|soothing.touch/i, 'mudra:kind=heart|seat'),
  R(/palming/i, 'mudra:kind=palming|seat'),
  R(/\b(anjali|namaste|gassho)\b/i, 'mudra:kind=anjali|seat'),
  R(MUDRA_NAMED, (s) => 'mudra:kind=' + MUDRA_NAMED.exec(s)[1].toLowerCase().replace(/^(gyan|chin)$/, 'jnana') + '|seat'),
  R(/mudra/i, 'mudra:kind=jnana|seat'),
  R(/prostrat|full.length bow/i, 'prostrate:kind=full|quadruped:child=1'),
  R(/\bbow(s|ing)?\b/i, 'prostrate:kind=kneel|quadruped:child=1'),
  R(/whirl|spinning dance/i, 'dance:kind=whirl|taichi:form=flow'),
  R(/shak(e|ing)|tremor|bouncing/i, 'dance:kind=shake|mobility'),
  R(/danc|five rhythms|ecstatic/i, 'dance:kind=free|taichi:form=flow'),
  R(/rattl/i, 'drum:kind=rattle|seat'),
  R(/drumm|frame drum|\bdrums?\b/i, 'drum:kind=frame|seat'),
  R(/kinhin|slow walk/i, 'walk:kind=kinhin|run:walk'),
  R(/labyrinth/i, 'walk:kind=labyrinth|run:walk'),
  R(/\bwalk|pilgrim|forest bath|commute|hike/i, 'run:walk'),
  R(/trataka|candle/i, 'gaze:kind=candle|seat'),
  R(/mirror/i, 'gaze:kind=mirror|seat'),
  R(/sky.gaz|cloud.gaz|star.gaz/i, 'gaze:kind=sky|seat'),
  R(/journal|writ|letter|morning pages|brain.dump|three good things|\blists?\b|doodl|colou?r|draw/i, (s) => /doodl|colou?r|draw/i.test(s) ? 'write:kind=draw|seat:chair' : 'write:kind=journal|seat:chair'),
  R(/\bread(ing)?\b|\blectio|scripture|\bstudy/i, 'read|seat:chair'),
  R(/\btea\b/i, 'eat:kind=tea|seat:chair'),
  R(/\b(eat|eating|meal|raisin|chocolate)\b/i, 'eat:kind=meal|seat:chair'),
  R(/\b(dish\w*|cook\w*|chores?|hand.wash\w*|washing)\b/i, (s) => `chore:kind=${/cook/i.test(s) ? 'cook' : /hand/i.test(s) ? 'wash' : 'dishes'}|taichi:form=post`),
  R(/chant|\bjapa\b|mantra|\bom\b|\baum\b|kirtan|\bsing(ing)?\b|humming|bhramari|toning|recitation/i, (s) => /\bjapa\b|\bmala\b|bead|rosary/i.test(s) ? 'chant:kind=mala|seat' : 'chant:kind=om|seat'),
  R(/cloud hands/i, 'taichi:form=cloud'), R(/push hands/i, 'taichi:form=push'), R(/brush knee/i, 'taichi:form=brush'),
  R(/sparrow/i, 'taichi:form=sparrow'), R(/zhan zhuang|standing post|wuji|tree.hug|standing meditation|stand(ing)? still/i, 'taichi:form=post'),
  R(/tai.?chi|taiji|qi.?gong|chi.?kung|ba duan jin|eight brocade|five animal|silk reeling/i, 'taichi:form=flow'),
  R(/savasana|corpse|nidra|body.scan|lying|supine|reclin|sleep|\bbed\b|dream|lucid|hypnagog|\bnap\b|\brest\b|relax|autogenic|legs.up/i, 'rest'),
  R(/massage|myofascial|tapping|acupressure|trigger.point/i, 'smash'),
  R(/split/i, 'floor-stretch:fsKind=splits'),
  R(/stretch|forward fold/i, 'floor-stretch'),
  R(/sun salut|surya namaskar/i, 'down-dog'),
  R(/child.?s pose/i, 'quadruped:child=1'), R(/cat.?cow/i, 'quadruped'),
  R(/standing|mountain pose|tadasana|tree pose|warrior|balance/i, 'balance'),
  R(/posture|desk|neck|shoulder|mobil|joint/i, 'mobility'),
];
const MOVING_SCHOOL = /movement|mobility|pilates|yoga|stretch|martial|flow|taichi/i;

export function makeMotionFor(local) {
  const own = ((local && local.rules) || []).map(([re, m]) => [new RegExp(re, 'i'), m]);
  const over = (local && local.overrides) || {};
  return (ex, school) => {
    if (over[ex.id]) return over[ex.id];
    const s = [ex.id, ex.title, String(ex.tag || '').split('•').slice(1).join(' ')].filter(Boolean).join(' ').replace(/[-_•·]/g, ' ');
    for (const [re, m] of own.concat(RULES)) if (re.test(s)) return typeof m === 'function' ? m(s) : m;
    if (MOVING_SCHOOL.test(ex.mega || '') || MOVING_SCHOOL.test(school || '')) return 'mobility';
    return /\bchair\b/i.test(s) ? 'seat:chair' : 'seat'; // a sitting practice: the figure breathing in its seat
  };
}

const RE_ALT = /^[a-z-]{1,40}(:[a-zA-Z]{1,20}(=[a-z0-9-]{1,20})?(,[a-zA-Z]{1,20}(=[a-z0-9-]{1,20})?){0,3})?$/;
export const validMotion = (m) => typeof m === 'string' && m.length <= 160 && m.split('|').length <= 3 && m.split('|').every((a) => RE_ALT.test(a));

if ((process.argv[1] || '').replace(/\\/g, '/').endsWith('tools/motions.mjs')) {
  const root = process.argv[2] || 'content', dir = path.join(root, 'practices'), write = process.argv.includes('--write');
  const rulesFile = path.join(root, 'motion-rules.json');
  const forEx = makeMotionFor(fs.existsSync(rulesFile) ? JSON.parse(fs.readFileSync(rulesFile, 'utf8')) : null);
  const tally = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const file = path.join(dir, f), text = fs.readFileSync(file, 'utf8'), j = JSON.parse(text);
    let out = text;
    for (const ex of j.exercises) {
      const m = ex.motion || forEx(ex, f);
      if (!validMotion(m)) throw new Error(`bad motion "${m}" for ${ex.id}`);
      tally[m] = (tally[m] || 0) + 1;
      if (process.argv.includes('--list')) console.log(m.padEnd(40), ex.id, ex.motion ? '(kept)' : '');
      if (ex.motion || !write) continue;
      const re = new RegExp(`(\\n([ \\t]*)"id": ${JSON.stringify(ex.id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')},)`); // after the id line, keeping the file's layout
      if (!re.test(out)) throw new Error('no id line for ' + ex.id + ' in ' + f);
      out = out.replace(re, `$1\n$2"motion": ${JSON.stringify(m)},`);
    }
    if (write && out !== text) { JSON.parse(out); fs.writeFileSync(file, out); }
  }
  if (!process.argv.includes('--list')) console.log(Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v}\t${k}`).join('\n'));
}
