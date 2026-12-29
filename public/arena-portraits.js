import {personalityCharacter} from './cards/personality-identity.js';

// Only presentation is shared. Stack legality still uses personalityCharacter.
export function portraitCharacter(card) {
  const character = personalityCharacter(card);
  return /^cell jr\. [12]$/.test(character) ? 'cell jr.' : character;
}

// Keep the base filename stable for existing decks. A form is a cosmetic
// choice for this character, independent of the starting level or format.
const forms = new Map([
  ['android-13', [['android-13', 'Android 13'], ['android-13-super', 'Super Android 13']]],
  ['android-15', [['android-15', 'Cool'], ['android-15-combat', 'On Guard']]],
  ['android-16', [['android-16', 'Protector'], ['android-16-damaged', 'Battle Damaged']]],
  ['android-17', [['android-17', 'Android 17 · Z'], ['android-17-gt', 'Android 17 · GT']]],
  ['android-18', [['android-18', 'Denim · Z'], ['android-18-buu', 'Buu Saga']]],
  ['android-19', [['android-19', 'Red Ribbon'], ['android-19-brain', 'Exposed Core']]],
  ['android-20', [['android-20', 'Dr. Gero'], ['android-20-brain', 'Exposed Brain']]],
  ['arqua', [['arqua', 'Surprised'], ['arqua-deep', 'Underwater']]],
  ['baby', [['baby', 'Armored'], ['baby-parasite', 'Parasite']]],
  ['baby-vegeta', [
    ['baby-vegeta', 'Super Baby 2'],
    ['baby-vegeta-first', 'Baby Vegeta'],
    ['baby-vegeta-super', 'Super Baby 1'],
    ['baby-vegeta-ape', 'Golden Great Ape']
  ]],
  ['bardock', [['bardock', 'Scouter'], ['bardock-last', 'Last Stand']]],
  ['bojack', [['bojack', 'Full Power'], ['bojack-base', 'Base']]],
  ['bon-para-para', [['bon-para-para', 'Para Para Brothers'], ['bon-para-para-dance', 'Dance']]],
  ['broly', [['broly', 'Legendary Super Saiyan'], ['broly-base', 'Base · Z'], ['broly-ssj', 'Super Saiyan · Z']]],
  ['bubbles', [['bubbles', 'Resting'], ['bubbles-speed', 'Training']]],
  ['bulma', [['bulma', 'Adventure'], ['bulma-z', 'Capsule Corp · Z'], ['bulma-namek', 'Namek Saga']]],
  ['captain-ginyu', [['captain-ginyu', 'Captain'], ['captain-ginyu-change', 'Body Change']]],
  ['caterpy', [['caterpy', 'Grinning'], ['caterpy-angry', 'Fury']]],
  ['cell', [
    ['cell', 'Perfect Cell'],
    ['cell-first', 'Imperfect Cell'],
    ['cell-second', 'Semi-Perfect Cell'],
    ['cell-perfect', 'Super Perfect Cell']
  ]],
  ['chapuchai', [['chapuchai', 'Other World'], ['chapuchai-duel', 'Battle Cry']]],
  ['chi-chi', [['chi-chi', 'Martial Artist'], ['chi-chi-mother', 'Mother · Z']]],
  ['chiaotzu', [['chiaotzu', 'Cheerful'], ['chiaotzu-focused', 'Focused']]],
  ['cooler', [['cooler', 'Fifth Form'], ['cooler-fourth', 'Fourth Form']]],
  ['dende', [['dende', 'Guardian'], ['dende-child', 'Child · Namek']]],
  ['dodoria', [['dodoria', 'Scouter'], ['dodoria-rage', 'Enraged']]],
  ['dr-myuu', [['dr-myuu', 'Scientist'], ['dr-myuu-plot', 'Master Plan']]],
  ['dr-willow', [['dr-willow', 'Dr. Willow'], ['dr-willow-cyborg', 'Mechanical Body']]],
  ['eis-shenron', [['eis-shenron', 'Eis Shenron'], ['eis-shenron-ice', 'Ice Ray']]],
  ['emperor-pilaf', [['emperor-pilaf', 'Emperor'], ['emperor-pilaf-plot', 'Master Plan']]],
  ['frieza', [
    ['frieza', 'Final Form'],
    ['frieza-first', 'First Form'],
    ['frieza-second', 'Second Form'],
    ['frieza-third', 'Third Form'],
    ['frieza-full', '100% Power'],
    ['frieza-mecha', 'Mecha Frieza']
  ]],
  ['froug', [['froug', 'Relaxed'], ['froug-jump', 'Leaping']]],
  ['future-gohan', [['future-gohan', 'Base · Z'], ['future-gohan-ssj', 'Super Saiyan · Z']]],
  ['garlic-jr', [['garlic-jr', 'Base'], ['garlic-jr-monster', 'Transformed']]],
  ['general-rilldo', [['general-rilldo', 'Hyper Meta-Rilldo'], ['general-rilldo-metal', 'Metal Rilldo']]],
  ['ginyu-force', [['ginyu-force', 'Squad'], ['ginyu-force-captain', 'Captain’s Lead']]],
  ['giru', [['giru', 'Companion'], ['giru-scan', 'Scanning']]],
  ['gohan', [
    ['gohan', 'Super Saiyan 2 · Z'],
    ['gohan-kid', 'Kid Gohan · Z'],
    ['gohan-ssj-z', 'Super Saiyan · Z'],
    ['gohan-ultimate', 'Ultimate Gohan · Z'],
    ['gohan-saiyaman', 'Great Saiyaman'],
    ['gohan-gt', 'Gohan · GT']
  ]],
  ['goku', [
    ['goku', 'Goku · Z'],
    ['goku-kaioken', 'Kaio-ken · Z'],
    ['goku-ssj-z', 'Super Saiyan · Z'],
    ['goku-ssj2-z', 'Super Saiyan 2 · Z'],
    ['goku-ssj3-z', 'Super Saiyan 3 · Z'],
    ['goku-gt', 'Kid Goku · GT'],
    ['goku-ssj-gt', 'Super Saiyan · GT'],
    ['goku-ssj3-gt', 'Super Saiyan 3 · GT'],
    ['goku-ape-gt', 'Golden Great Ape · GT'],
    ['goku-ssj4-gt', 'Super Saiyan 4 · GT']
  ]],
  ['goten', [['goten', 'Goten · Z'], ['goten-ssj', 'Super Saiyan · Z'], ['goten-gt', 'Goten · GT']]],
  ['gotenks', [['gotenks', 'Super Saiyan · Z'], ['gotenks-ssj3', 'Super Saiyan 3 · Z'], ['gotenks-base', 'Base · Z']]],
  ['guldo', [['guldo', 'Ginyu Force'], ['guldo-psychic', 'Time Freeze']]],
  ['haze-shenron', [['haze-shenron', 'Haze Shenron'], ['haze-shenron-smog', 'Poison Smog']]],
  ['hercule', [['hercule', 'World Champion · Z'], ['hercule-gt', 'Hercule · GT']]],
  ['jeice', [['jeice', 'Scouter'], ['jeice-elite', 'Elite Fighter']]],
  ['kid-trunks', [['kid-trunks', 'Kid Trunks · Z'], ['kid-trunks-ssj', 'Super Saiyan · Z']]],
  ['king-cold', [['king-cold', 'King Cold'], ['king-cold-emperor', 'Fury']]],
  ['king-kai', [['king-kai', 'Laughing'], ['king-kai-teach', 'Mentor']]],
  ['krillin', [
    ['krillin', 'Namek Armor'],
    ['krillin-gi', 'Turtle School'],
    ['krillin-buu', 'Buu Saga'],
    ['krillin-police', 'Officer']
  ]],
  ['ledgic', [['ledgic', 'Bodyguard'], ['ledgic-assassin', 'Assassin']]],
  ['lord-slug', [['lord-slug', 'Armored'], ['lord-slug-giant', 'Giant Namekian']]],
  ['luud', [['luud', 'Machine Mutant'], ['luud-fury', 'Full Power']]],
  ['mai', [['mai', 'Pilaf Gang'], ['mai-agent', 'Secret Agent']]],
  ['majin-babidi', [['majin-babidi', 'Laughing'], ['majin-babidi-spell', 'Dark Magic']]],
  ['majin-buu', [
    ['majin-buu', 'Majin Buu'],
    ['majin-buu-evil', 'Evil Buu'],
    ['majin-buu-super', 'Super Buu'],
    ['majin-buu-piccolo', 'Piccolo Absorbed'],
    ['majin-buu-gotenks', 'Gotenks Absorbed'],
    ['majin-buu-gohan', 'Gohan Absorbed'],
    ['majin-buu-kid', 'Kid Buu']
  ]],
  ['majin-dabura', [['majin-dabura', 'Demon King'], ['majin-dabura-stone', 'Stone Spit']]],
  ['majin-pui-pui', [['majin-pui-pui', 'Majin Warrior'], ['majin-pui-pui-attack', 'Battle Cry']]],
  ['majin-spopovich', [['majin-spopovich', 'Battle Cry'], ['majin-spopovich-smirk', 'World Tournament']]],
  ['majin-vegeta', [['majin-vegeta', 'Majin Vegeta'], ['majin-vegeta-pride', 'Final Atonement']]],
  ['majin-yakon', [['majin-yakon', 'Hunter'], ['majin-yakon-light', 'Light Eater']]],
  ['maraikoh', [['maraikoh', 'Other World'], ['maraikoh-fight', 'Battle Cry']]],
  ['master-roshi', [['master-roshi', 'Turtle Hermit'], ['master-roshi-max', 'Max Power']]],
  ['meta-cooler', [['meta-cooler', 'Metal Body'], ['meta-cooler-damaged', 'Battle Damaged']]],
  ['mighty-mask', [['mighty-mask', 'Battle Cry'], ['mighty-mask-tournament', 'World Tournament']]],
  ['mr-popo', [['mr-popo', 'Surprised'], ['mr-popo-smile', 'Lookout']]],
  ['nail', [['nail', 'Guardian'], ['nail-fight', 'Last Stand']]],
  ['nappa', [['nappa', 'Saiyan Warrior'], ['nappa-scouter', 'Scouter']]],
  ['naturon-shenron', [['naturon-shenron', 'Burrowing'], ['naturon-shenron-absorbed', 'Pan Absorbed']]],
  ['nouva-shenron', [['nouva-shenron', 'True Form'], ['nouva-shenron-shell', 'Outer Shell']]],
  ['oceanus-shenron', [['oceanus-shenron', 'Dragon Form'], ['oceanus-shenron-princess', 'Princess Oto']]],
  ['olibu', [['olibu', 'Champion'], ['olibu-halo', 'Other World']]],
  ['omega-shenron', [['omega-shenron', 'Omega Shenron'], ['omega-shenron-syn', 'Syn Shenron']]],
  ['pan', [['pan', 'Pan · GT'], ['pan-z', 'World Tournament · Z']]],
  ['piccolo', [
    ['piccolo', 'Weighted Clothing'],
    ['piccolo-warrior', 'Battle Gear'],
    ['piccolo-driving', 'Driving School']
  ]],
  ['pikkon', [['pikkon', 'Weighted Clothing'], ['pikkon-warrior', 'Without Weights']]],
  ['raditz', [['raditz', 'Scouter'], ['raditz-rage', 'Battle Cry']]],
  ['rage-shenron', [['rage-shenron', 'Rage Shenron'], ['rage-shenron-electric', 'Electric Slime']]],
  ['saibaimen', [['saibaimen', 'Ambush'], ['saibaimen-rage', 'Attack']]],
  ['spice', [['spice', 'Spice Boys'], ['spice-charge', 'Full Power']]],
  ['super-android-17', [['super-android-17', 'Fusion'], ['super-android-17-absorb', 'Energy Absorption']]],
  ['supreme-west-kai', [['supreme-west-kai', 'Supreme West Kai'], ['supreme-west-kai-battle', 'Battle Cry']]],
  ['tapkar', [['tapkar', 'Other World'], ['tapkar-speed', 'Full Speed']]],
  ['tien', [['tien', 'Z Fighter'], ['tien-dojo', 'Buu Saga']]],
  ['torbie', [['torbie', 'Other World'], ['torbie-warrior', 'Fighting Stance']]],
  ['trunks', [
    ['trunks', 'Future Trunks · Z'],
    ['trunks-ssj-z', 'Super Saiyan · Z'],
    ['trunks-gt', 'Trunks · GT'],
    ['trunks-ssj-gt', 'Super Saiyan · GT']
  ]],
  ['turles', [['turles', 'Scouter'], ['turles-fruit', 'Tree of Might']]],
  ['uub', [['uub', 'Uub · GT'], ['uub-majuub', 'Majuub · GT'], ['uub-papayaman', 'Papayaman · GT']]],
  ['vegeta', [
    ['vegeta', 'Vegeta · Z'],
    ['vegeta-scouter', 'Scouter · Z'],
    ['vegeta-ape', 'Great Ape · Z'],
    ['vegeta-ssj-z', 'Super Saiyan · Z'],
    ['majin-vegeta', 'Majin Vegeta · Z'],
    ['vegeta-gt', 'Vegeta · GT'],
    ['vegeta-ssj4-gt', 'Super Saiyan 4 · GT']
  ]],
  ['videl', [['videl', 'Short Hair'], ['videl-school', 'Pigtails'], ['videl-hero', 'Great Saiyaman 2']]],
  ['vinegar', [['vinegar', 'Spice Boys'], ['vinegar-power', 'Full Power']]],
  ['yajirobe', [['yajirobe', 'Yajirobe'], ['yajirobe-sword', 'Swordsman']]],
  ['yamcha', [['yamcha', 'Long Hair'], ['yamcha-short', 'Short Hair'], ['yamcha-ball', 'Baseball']]],
  ['zarbon', [['zarbon', 'Base'], ['zarbon-monster', 'Transformed']]],
  ['zoonama', [['zoonama', 'Mischief'], ['zoonama-cry', 'Whisker Quake']]]
]);

// Single portraits for other characters while a deck is under construction.
// Build URLs exclusively from local IDs, never persisted values.
const defaults = new Set(`
android-14 baby-gohan baby-goten bee bido bujin bulla cardinal-mutchy-mutchy cell-jr den-goku dolltaki
don-para-para elder-kai gogeta grand-kai hercule-goku icarus jewel kabito-kai kogu korin majin-bibidi
majin-buus-kamikaze-ghost maron mutant-robot mutchy oolong paragus shu shusugoro sigma-force son-para-para sugoro
supreme-kai turtle valese vegito zangya
`.trim().split(/\s+/));

function options(character) {
  if (typeof character !== 'string') return [];
  const slug = character.replace(/[.']/g,'').replace(/ /g,'-');
  if (forms.has(slug)) return forms.get(slug);
  if (!defaults.has(slug)) return [];
  return [[slug, character.replace(/\b\w/g, c => c.toUpperCase())]];
}

function url(id, hd) {
  return id ? `/arena/portraits/${hd ? 'hd/' : ''}${id}.webp` : null;
}

export function portraitChoices(card) {
  return options(portraitCharacter(card)).map(([id, label]) => ({id, label, url: url(id, false)}));
}

export function validPortraitId(card, id) {
  if (typeof id !== 'string') return null;
  return options(portraitCharacter(card)).find(([key]) => key === id)?.[0] ?? null;
}

export function portraitUrl(character, avatarId, {hd = false} = {}) {
  const choices = options(character);
  const choice = choices.find(([id]) => id === avatarId) ?? choices[0];
  return url(choice?.[0], hd);
}
