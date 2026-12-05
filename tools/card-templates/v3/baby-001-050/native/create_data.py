"""Verified Baby Saga 001–050 source transcription and V3 wording."""
from pathlib import Path
import json,re,hashlib
ROOT=Path(__file__).resolve().parent.parent
# number, title, category, style, Endurance, icon, modern effect, printed cost
rows=[
(1,"Metal Mending","SETUP","Freestyle",1,'power',"Raise your MP to its highest stage. If used by General Rilldo, shuffle 5 cards from your discard pile into your Life Deck.",None),
(2,"Goku's Finger Throw","PHYSICAL COMBAT","Freestyle",1,'attack',"Physical attack. DAMAGE: AT +4 stages. If used by Goku, discard 1 of your opponent's Setups in play.",0),
(3,"Saiyan Lift","ENERGY COMBAT","Saiyan",1,'block',"Stops an energy attack. Stops an energy attack on your opponent's next Attack Phase.",None),
(4,"Orange Double Shot","ENERGY COMBAT","Orange",1,'attack',"Energy attack costing 5 stages. DAMAGE: 8 life cards. This attack deals +1 life card for each stage this personality is above 0.",5),
(5,"Saiyan Soaring Swerve","ENERGY COMBAT","Saiyan",1,'block',"Stops an energy attack. Your opponent's MP loses 3 stages, to a minimum of 0.",None),
(6,"Red Close Call","PHYSICAL COMBAT","Red",2,'block',"Stops a physical attack. You may banish any cards from your discard pile.",None),
(7,"Red Ducking Coverage","PHYSICAL COMBAT","Red",0,'block',"Stops a physical attack. Place the bottom 3 Red Style cards of your discard pile on the bottom of your Life Deck. Banish after use.",None),
(8,"Blue Concentrated Blast","ENERGY COMBAT","Blue",2,'attack',"Energy attack costing 5 stages. DAMAGE: 12 life cards. Place this card on the bottom of your Life Deck after use.",5),
(9,"Orange Close Guard","PHYSICAL COMBAT","Orange",3,'block',"Stops a physical attack.",None),
(10,"Baby Vegeta's Immobile Defense","ENERGY COMBAT","Freestyle",1,'block',"Stops an energy attack. Any stage damage dealt by your next attack this Combat is dealt as life cards instead.",None),
(11,"Baby Vegeta's Viciousness","PHYSICAL COMBAT","Freestyle",3,'attack',"Physical attack. DAMAGE: AT +5 stages.",0),
(12,"Baby's Evil Plans","PHYSICAL COMBAT","Freestyle",1,'attack',"Physical attack. DAMAGE: AT +4 stages. HIT: If you have an Ally in play, your opponent discards 1 life card at the start of each of their Attack Phases for the rest of Combat.",0),
(13,"Black Agile Reaction","PHYSICAL COMBAT","Black",2,'block',"Stops a physical attack. Gain 5 stages.",None),
(14,"Black Buffer","PHYSICAL COMBAT","Black",1,'block',"Stops a physical attack. Your opponent discards 2 life cards.",None),
(15,"Black Combat Defense","ENERGY COMBAT","Black",0,'block',"Stops any attack. Shuffle 1 Black Style card from your discard pile into your Life Deck. Banish after use.",None),
(16,"Black Energy Dodge","ENERGY COMBAT","Black",2,'block',"Stops any attack.",None),
(17,"Black Firebreath","ENERGY COMBAT","Black",2,'attack',"Energy attack costing 3 stages. DAMAGE: 5 life cards. HIT: Your opponent discards the top 4 cards of their Life Deck.",3),
(18,"Black Flight","ENERGY COMBAT","Black",2,'block',"Stops an energy attack. Your opponent discards 1 card from their hand.",None),
(19,"Black Full Force Impact","ENERGY COMBAT","Black",1,'attack',"Energy attack costing 3 stages. DAMAGE: 7 life cards. Your opponent discards 1 card from their hand.",3),
(20,"Black Laser Beams","ENERGY COMBAT","Black",1,'attack',"Energy attack costing 4 stages. DAMAGE: 10 life cards.",4),
(21,"Black Laser Dodge","ENERGY COMBAT","Black",1,'block',"Stops an energy attack. Reveal the top card of your Life Deck, then return it face down. Your opponent discards X life cards. X = the revealed card's Endurance, to a maximum of 10.",None),
(22,"Black Precise Aim","ENERGY COMBAT","Black",2,'attack',"Energy attack costing 2 stages. DAMAGE: 6 life cards. You may instead pay 2 stages to use this card to stop a physical attack.",2),
(23,"Black Robot Wallop","PHYSICAL COMBAT","Black",2,'attack',"Physical attack. DAMAGE: AT +4 stages. Look at and rearrange the top 10 cards of your opponent's Life Deck.",0),
(24,"Black Star Dragon Ball 1","DRAGON BALL","Freestyle",None,'power',"Draw the bottom card of your discard pile. Raise your MP to its highest stage.",None),
(25,"Black Star Dragon Ball 2","DRAGON BALL","Freestyle",None,'power',"Play 1 Setup or Drill from your discard pile. Choose 1 of your opponent's personalities to lose 5 stages, to a minimum of 0.",None),
(26,"Black Thwack","PHYSICAL COMBAT","Black",2,'attack',"Physical attack. DAMAGE: AT +2 stages. Empower 3. HIT: Your opponent discards the bottom 4 cards of their Life Deck.",0),
(27,"Black Torso Shift","PHYSICAL COMBAT","Black",2,'block',"Stops a physical attack. Your opponent cannot advance levels until the end of their next turn.",None),
(28,"Blue Aversion","ENERGY COMBAT","Blue",0,None,"Prevent all damage from an energy attack. You may immediately use 1 of your Blue Style Setups.",None),
(29,"Blue Distorted Knee","PHYSICAL COMBAT","Blue",1,'attack',"Physical attack. DAMAGE: AT +4 stages.",0),
(30,"Blue Double Barrel","ENERGY COMBAT","Blue",1,'attack',"Energy attack costing 0 stages. DAMAGE: 10 life cards.",0),
(31,"Blue Fallback","PHYSICAL COMBAT","Blue",1,None,"Prevent 7 stages of damage from a physical attack. If all damage is prevented, discard 1 of your opponent's Drills in play.",None),
(32,"Blue Forced Impact","ENERGY COMBAT","Blue",1,'attack',"Energy attack costing 4 stages. DAMAGE: 12 life cards. Shuffle your Life Deck or your opponent's Life Deck.",4),
(33,"Blue Full Defense","PHYSICAL COMBAT","Blue",0,None,"Prevent 7 stages of damage from a physical attack. Remain 2.",None),
(34,"Blue Gliding Shirk","ENERGY COMBAT","Blue",1,None,"Prevent 9 life cards of damage from an energy attack. Choose 1 Dragon Ball in play. Your opponent cannot capture it for the rest of Combat.",None),
(35,"Blue Hand Clasp","PHYSICAL COMBAT","Blue",1,None,"Prevent 7 stages of damage from an attack. Reveal your Life Deck's top 5 cards. Your opponent chooses 1 revealed Blue Style Setup. Play it and shuffle the rest into your Life Deck.",None),
(36,"Blue Ki Burst","ENERGY COMBAT","Blue",1,None,"Prevent 1 life card of damage from an energy attack per stage your active personality is above 0. If all damage is prevented, shuffle 4 Blue Style cards from your discard pile into your Life Deck.",None),
(37,"Blue Lofty Finesse","ENERGY COMBAT","Blue",0,None,"Prevent 8 life cards of damage from an energy attack. Remain 100.",None),
(38,"Blue Power Absorption","ENERGY COMBAT","Blue",0,None,"Prevent all damage from an attack. Gain 6 stages. Banish after use.",None),
(39,"Blue Resistance","SETUP","Blue",1,'power',"For the rest of Combat, whenever you prevent damage, prevent +5 damage of the same type(s).",None),
(40,"Elevation","ENERGY COMBAT","Freestyle",1,None,"Prevent 6 stages and 6 life cards of damage from an attack. Remain 1.",None),
(41,"Energy Overload Drill","DRILL","Freestyle",2,'infinity',"When you perform an attack, you may discard any number of cards from your hand. That attack deals +3 life cards of damage per card discarded.",None),
(42,"Fiesta Pan","SETUP","Freestyle",2,'power',"Return 1 of your opponent's Setups or Drills in play to its owner's hand.",None),
(43,"Flying Blades","PHYSICAL COMBAT","Freestyle",3,'attack',"Physical attack. DAMAGE: 5 life cards.",0),
(44,"General Rilldo's Rocket Punch","PHYSICAL COMBAT","Freestyle",1,'attack',"Physical attack. DAMAGE: AT +4 stages. HIT: If used by General Rilldo, your opponent's MP loses 1 stage, to a minimum of 0, at the start of each of their Attack Phases for the rest of Combat.",0),
(45,"Goku to the Rescue","EVENT","Freestyle",2,'power',"Play up to 2 Allies from your discard pile at 5 stages above 0.",None),
(46,"Goku's Chin Break","PHYSICAL COMBAT","Freestyle",1,'attack',"Physical attack. DAMAGE: AT +5 stages. If used by Goku, your opponent's energy attacks cost +2 stages for the rest of Combat.",0),
(47,"Goku's Energy Spray","ENERGY COMBAT","Freestyle",1,'attack',"Energy attack costing 2 stages. DAMAGE: 8 life cards. Your opponent's physical attacks cost +2 stages for the rest of Combat.",2),
(48,"Hidden Power Level","PHYSICAL COMBAT","Freestyle",1,'attack',"Physical attack. DAMAGE: AT stages. Raise your MP to its highest stage.",0),
(49,"Inner Strength Drill","DRILL","Freestyle",1,'infinity',"All of your attacks deal +2 stages of damage.",None),
(50,"Lookin' Pimp-like","SETUP","Freestyle",2,'power',"Look at your opponent's hand. Place the bottom 3 cards of your discard pile on the bottom of your Life Deck.",None),
]
backers={
10:(3,[11600000,10600000,9600000,8600000,7600000,6600000],'Baby Vegeta'),
11:(6,[8920000,8610000,8300000,7990000,7680000,7370000],'Baby Vegeta'),
12:(5,[1300000,1200000,1150000,1100000,1050000,1000000],'Baby'),
42:(7,[1330000,1270000,1210000,1150000,1090000,1030000],'Pan'),
44:(3,[5000000,4900000,4800000,4700000,4600000,4500000],'General Rilldo'),
46:(4,[11600000,11500000,11400000,11300000,11200000,11100000],'Goku'),
47:(6,[7100000,6800000,6500000,6200000,5900000,5600000],'Goku'),
}
products=json.loads((ROOT/'source-products.json').read_text())
if isinstance(products,dict):products=products['products']
cards=[]
for n,name,category,style,endurance,icon,body,cost in rows:
 prefix=f'Endurance {endurance}. ' if endurance is not None else ''
 # Inline bolt for activated powers; infinity for constants; one effect icon per card.
 if icon in ['power',None]:body='POWER: '+body;icon=None
 if icon=='infinity':icon='constant'
 slug=re.sub(r'[^a-z0-9]+','-',name.lower()).strip('-')
 product=next(p for p in products if int(p['title'].split()[0])==n)
 c=dict(number=n,id=f'baby-{n:03d}-{slug}',name=name,set='Baby Saga',game='Dragon Ball GT',category=category,style=style,endurance=endurance,power_icon=icon,icon_prefix=prefix.strip(),modern_rules=prefix+body,printed_cost=cost,rarity='Fixed' if n<=9 else 'Common',rarity_stars=4 if n<=9 else 1,release_status='ready',original_scan=f'originals/{n:03d}.png',source_url='https://dbzoutpost.com/products/'+product['handle'],source_scan_url=product['images'][0]['src'],original_ocr_path=f'review/{n:03d}.txt',artwork_path=f'native/assets/art-{n:03d}.png',wording_review='Manual scan transcription, Expanded CRD and V3 wording',original_printed_rules_ocr=(ROOT/'review'/f'{n:03d}.txt').read_text())
 if n in backers:
  pur,stages,character=backers[n]
  c['backer']={'pur':pur,'stages':stages,'stage_mapping':'top_six_positional','character':character,'style_restriction':None,'verified':True,'power':c['modern_rules'],'cost_stages':cost,'endurance':endurance,'source_card_id':c['id'],'source_scan':c['original_scan']}
  m=re.search(r'DAMAGE: ([^.]+)\.',body)
  c['backer']['attack']={'type':'physical' if category=='PHYSICAL COMBAT' else 'energy','damage':m.group(1),'cost_stages':cost} if m else None
 if n in [24,25]:c['dragon_ball_number']=n-23;c['dragon_ball_family']='Black Star';c['artwork_path']='native/assets/Ultimate-Shenron-Full-Art.png'
 c['crd_review']={'source':'Expanded-CRD.txt','sha256':hashlib.sha256((ROOT/'Expanded-CRD.txt').read_bytes()).hexdigest(),'matching_card_specific_errata':[], 'general_rules_applied':['Card Costs: GT costs are the leading number before a colon; DBZ implicit energy cost does not apply to GT Attack Panels.','Non-Combat family includes Setup and Drill.','Backers: one selection for the MP stack; named/style eligibility; positional top-six stage mapping.']}
 c['corrected_effect']=body
 cards.append(c)
(ROOT/'new-cards.json').write_text(json.dumps(cards,indent=2)+'\n')
(ROOT/'gt-backers.json').write_text(json.dumps({'schema_version':1,'set':'baby-saga','backers':[dict(id=c['id'],number=c['number'],name=c['name'],**c['backer']) for c in cards if 'backer' in c]},indent=2)+'\n')
print('Wrote',len(cards),'cards and',len(backers),'verified backers')
