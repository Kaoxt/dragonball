// Explicit identities audited against the published catalog and supplied Expanded CRD.
const action = (key, when, label, limit = '', ops) => ({
  key,
  when,
  label,
  limit,
  ...(ops ? {ops} : {})
});
const rows = [
  ['trunks-144-red-style-mastery', [action('red-trunks', 'attack', 'Raise anger', 'combat')]],
  ['trunks-145-black-style-mastery', []],
  ['trunks-146-orange-style-mastery', []],
  ['trunks-147-namekian-style-mastery', [action('namekian-trunks', 'entry', 'Draw the bottom discard',
    'combat')]],
  ['trunks-148-saiyan-style-mastery', [action('saiyan-trunks', 'entry', 'Draw and reveal', 'combat')]],
  ['trunks-149-blue-style-mastery', []],
  ['cosmic-anthology-ca34-blue-style-mastery', []],
  ['cell-126-blue-style-mastery', [action('blue-cell', 'defense', 'Discard to defend', 'combat')]],
  ['cell-129-black-style-mastery', [action('black-cell', 'attack', 'Discard a card', 'combat')]],
  ['cell-130-saiyan-style-mastery', [action('saiyan-cell', 'entry', 'Discard the top Life Deck card',
    'combat')]],
  ['cell-131-red-style-mastery', [action('red-cell', 'entry', 'Banish for physical damage', 'combat')]],
  ['cell-140-orange-style-mastery', []],
  ['cell-141-namekian-style-mastery', [action('namekian-cell', 'entry', 'Shuffle the top discard',
    'combat')]],
  ['world-games-119-black-style-mastery', []],
  ['world-games-120-blue-style-mastery', []],
  ['world-games-125-east-kai-sensei', [action('east-kai', 'anyPlanning', 'Raise your MP to full power',
    'game')]],
  ['world-games-126-freestyle-mastery', [action('freestyle-world', 'entry', 'Banish and name a card',
    'combat')]],
  ['world-games-139-namekian-style-mastery', [action('namekian-world', 'entry', 'Draw from the bottom',
    'combat')]],
  ['world-games-140-north-kai-sensei', [action('north-kai', 'planning', 'Disable the opposing Mastery',
    'game2')]],
  ['world-games-142-orange-style-mastery', []],
  ['world-games-147-red-style-mastery', []],
  ['world-games-148-saiyan-style-mastery', [action('saiyan-world', 'entry', 'Draw and prepare prevention',
    'combat')]],
  ['world-games-149-south-kai-sensei', [action('south-kai', 'planning', 'Search for a Level 1 Ally',
    'game')]],
  ['world-games-156-west-kai-sensei', [action('west-kai', 'attack', 'Discard opposing Drills', 'game')]],
  ['world-games-lv4-grand-kai-sensei', [
    action('grand-kai', 'defense', 'Prevent 2 stages of damage', 'combat')]],
  ['majin-buu-126-black-style-mastery', [action('black-buu', 'attack',
    'Discard Black to gain anger and stages')]],
  ['majin-buu-128-blue-style-mastery', [action('blue-buu', 'defense',
    'Banish Blue cards to prevent damage')]],
  ['majin-buu-138-elder-kai-sensei', []],
  ['majin-buu-139-namekian-style-mastery', []],
  ['majin-buu-142-orange-style-mastery', [action('orange-buu', 'attack',
    'Trade an Orange Drill for two Drills', 'combat'), action('orange-rejuvenate', 'rejuvenation',
    'Rejuvenate your top discarded Drill', 'turn')]],
  ['majin-buu-144-red-style-mastery', []],
  ['majin-buu-153-master-roshi-sensei', []],
  ['majin-buu-131-freestyle-mastery', [action('freestyle-buu', 'entry', 'Exchange a Named card',
  'combat')]],
  ['majin-buu-146-saiyan-style-mastery', []],
  ['kid-buu-102-goku-sensei', []],
  ['kid-buu-125-piccolo-sensei', []],
  ['kraft-k3-supreme-kai-sensei', [action('supreme-kai', 'planning',
    'Shuffle up to 5 styled discards into your Life Deck', 'game')]],
  ['baby-187-black-science-mastery', []],
  ['baby-188-black-energetic-mastery', []],
  ['baby-196-blue-summoning-mastery', [action('blue-summoning', 'defense',
    'Discard two Blue cards to defend', 'combat')]],
  ['baby-197-blue-destruction-mastery', [action('blue-destruction', 'attack', 'Trade a Blue Setup')]],
  ['baby-220-orange-aura-mastery', [action('orange-aura', 'combat', 'Let an Ally take control', 'combat')]],
  ['baby-221-orange-technique-mastery', []],
  ['baby-229-red-rush-mastery', []],
  ['baby-230-red-blazing-mastery', []],
  ['baby-238-saiyan-blitz-mastery', []],
  ['baby-239-saiyan-supreme-mastery', []],
  ['shadow-dragon-167-black-concealed-mastery', [],
    'Freestyle attacks gain Masked when played. Resolve the Masked keyword at the table. The Arena applies the bonus damage and HIT effect.'],
  ['shadow-dragon-175-black-smoke-dragon-sensei', [
    action('black-smoke-dragon', 'attack', 'Banish 10 opposing discards', 'game', [
      {op:'move', target:'opponent', from:'discard', to:'removed', amount:10, choose:true}
    ])]],
  ['shadow-dragon-177-blue-amplified-mastery', [],
    'The Arena adds 3 PUR to your MP. Use the table search to resolve the printed Augment choice.'],
  ['shadow-dragon-190-eternal-dragon-sensei', [
    action('eternal-dragon', 'planning', 'Play up to two discarded Allies', 'game', [
      {op:'search', from:'discard', to:'play', filter:'Allies', amount:1, optional:true},
      {op:'search', from:'discard', to:'play', filter:'Allies', amount:1, optional:true}
    ])]],
  ['shadow-dragon-191-giru-sensei', [
    action('giru-sensei', 'attack', 'Play a Dragon Ball from hand', 'game', [
      {op:'search', from:'hand', to:'play', filter:'Dragon Ball', amount:1}
    ])], 'Focused Format only. Use once per game during your Attack Phase.'],
  ['shadow-dragon-194-kabito-kai-sensei', []],
  ['shadow-dragon-200-omega-shenron-sensei', []],
  ['shadow-dragon-208-orange-pinpoint-mastery', []],
  ['shadow-dragon-219-red-mentor-mastery', [],
    'At game start choose up to five differently titled Red Style cards from the Sensei Deck to discard. Count cards under the Mastery at the table for the Red Style attack bonus.'],
  ['shadow-dragon-231-saiyan-tactical-mastery', [],
    'Resolve Shifting at the table. You may substitute one of your Saiyan Style Setups or Drills in play for the discard from hand. Your other Saiyan attacks gain 3 stages for the rest of Combat after each Shift.'],
  ['shadow-dragon-234-vegeta-sensei', []],
  ['lost-episodes-127-king-kai-sensei', [],
    'Opposing non-damage effects discard or banish two fewer cards from your discard pile or the top of your Life Deck, to a minimum of one. Apply this reduction to manual effects too.'],
  ['lost-episodes-151-bulma-sensei', [],
    'After Sensei swaps, eligible Main Personalities may inspect the opposing Life Deck and discard up to four differently titled cards. Dragon Balls and Starburst cards are protected.']
];
export const tablePowerRegistry = Object.freeze(Object.fromEntries(rows.map(([id, actions, note]) => [id, Object
  .freeze({
    actions, ...(note ? {note} : {})
  })
])));
