#!/usr/bin/env python3
import json
import hashlib
import gzip
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from check_card_type_references import inspect_file, inspect_json, review

ROOT = Path(__file__).resolve().parents[1]


class CardTypeReferences(unittest.TestCase):
    def test_standalone_and_explicit_list(self):
        for text in ['Name any Combat, Physical Combat or Energy Combat card.',
                     'Search your Life Deck for 1 Combat card.',
                     'Each Combat card you play gains damage.',
                     'This Combat card remains in play.',
                     'Discard any number of Combat cards.',
                     'Your next Combat card cannot be stopped.',
                     'This attack cannot be stopped by combat card defenses.']:
            with self.subTest(text=text):
                self.assertTrue(review(text))
        self.assertFalse(review('Name an Event, Physical Combat, or Energy Combat card.'))

    def test_timing_and_current_categories(self):
        for text in ['HIT: No other Physical Combat cards can be played for the rest of this Combat.',
                     'Once per Combat. Entering Combat. End of Combat.',
                     'During Combat cards in your hand cannot be discarded.',
                     'During the Non-Combat Step, play a Setup or Drill.',
                     'Search for an Energy Combat or Physical Combat card.']:
            with self.subTest(text=text):
                self.assertFalse(review(text))
        self.assertEqual(len(review('Name a Non-Combat card.')), 1)

    def test_legacy_public_types_and_source_exclusions(self):
        for category in ['Combat', 'Event Combat', 'Non-Combat', 'Non-Combat Drill']:
            self.assertTrue(inspect_json({'type': category}))
        self.assertFalse(inspect_json({'rules': 'Search for an Event.',
            'original_rules': 'Search for a Combat card.',
            'crd_entry': 'Name a Combat card.',
            'history': {'rules': 'Name a Non-Combat card.'}}))

    def test_explicit_non_combat_family_keeps_one_grouped_choice(self):
        self.assertFalse(review('Choose Non-Combat (Setups and Drills), Ally, Battleground, Location, or Sensei.'))
        for text in ['Choose Non-Combat, Ally, or Sensei.',
                     'Choose Non-Combat (Setups), Ally, or Sensei.',
                     'Choose Non-Combat (Setups or Drills), Ally, or Sensei.',
                     'Non-Combat (Setups and Drills). Search for a Non-Combat card.']:
            with self.subTest(text=text):
                self.assertTrue(review(text))
        self.assertTrue(inspect_json({'type': 'Non-Combat', 'rules': 'Non-Combat (Setups and Drills).'}))

    def test_power_fields_and_coverage(self):
        for record in [{'power': 'Name a Combat card.'}, {'powers': [{'text': 'Name a Combat card.'}]}]:
            counts = {'rule_fields': 0, 'category_fields': 0}
            self.assertTrue(inspect_json(record, coverage=counts))
            self.assertEqual(counts['rule_fields'], 1)
        counts = {'rule_fields': 0, 'category_fields': 0}
        self.assertFalse(inspect_json({'unknown_text': 'Name a Combat card.'}, coverage=counts))
        self.assertEqual(counts['rule_fields'], 0)

    def test_svg_identifiers_and_empty_extraction(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'card.svg'
            for ident in ['rules-line-1', 'power-line-1', 'rules-text', 'power-text']:
                path.write_text(f'<svg><path id="{ident}" aria-label="Name a Combat card."/></svg>')
                counts = {'rule_fields': 0, 'category_fields': 0}
                self.assertTrue(inspect_file(path, counts))
                self.assertEqual(counts['rule_fields'], 1)
            path.write_text('<svg><path id="unknown"/></svg>')
            counts = {'rule_fields': 0, 'category_fields': 0}
            self.assertFalse(inspect_file(path, counts))
            self.assertEqual(counts['rule_fields'], 0)

    def test_catalog_has_no_unreviewed_legacy_terms(self):
        text = (ROOT / 'public/cards/catalog.js').read_text()
        cards = json.loads(text.split('=', 1)[1].strip().removesuffix(';'))
        audit = json.loads((ROOT / 'docs/card-type-audit-2026-10-25.json').read_text())
        exceptions = {item['id']: item for item in [*audit['unresolved_references'], *audit.get('reviewed_references', [])]}
        image_reviews = {item['id']: item['image'] for item in audit['missing_rules_image_reviewed']}
        # Elder Kai Sensei has a printed deck capacity and an intentionally blank power panel.
        sensei_audit = json.loads((ROOT / 'tools/card-templates/v3/majin-buu-101-150/audit/138.json').read_text())
        sensei_image = next(row for row in sensei_audit['exports'] if row['path'].startswith('display/'))
        image_reviews[sensei_audit['id']] = '/assets/cards/' + Path(sensei_image['path']).name + '?v=' + sensei_image['sha256'][:12]
        portraits = ROOT / 'tools/card-corrections/v3-gt-portrait-pur'
        portrait_cards = json.loads((portraits / 'release.json').read_text())['cards']
        portrait_history = {row['path']: row for row in json.loads((portraits / 'integration-files.json').read_text())}
        printed_cards = {row['id']: row for row in json.loads((portraits / 'printed-game-fields.json').read_text())}
        batch_history_path = ROOT / 'tools/card-corrections/v3-gt-baby-batch-02-review/integration-files.json'
        batch_history = {row['path']: row for row in json.loads(batch_history_path.read_text())}

        batch03_index = ROOT / 'tools/card-corrections/v3-gt-baby-batch-03/integration-files.json'
        batch03_history = {row['path']: row for row in json.loads(batch03_index.read_text())}

        final_three_index = ROOT / 'tools/card-corrections/v3-gt-baby-final-three/integration-files.json'
        final_three_history = {row['path']: row for row in json.loads(final_three_index.read_text())}

        batch04_index = ROOT / 'tools/card-corrections/v3-gt-baby-batch-04/integration-files.json'
        batch04_history = {row['path']: row for row in json.loads(batch04_index.read_text())}

        numbered_index = ROOT / 'tools/card-corrections/v3-gt-baby-numbered-001-050/integration-files.json'
        numbered_history = {row['path']: row for row in json.loads(numbered_index.read_text())}

        next_numbered_index = ROOT / 'tools/card-corrections/v3-gt-baby-numbered-051-100/integration-files.json'
        next_numbered_history = {row['path']: row for row in json.loads(next_numbered_index.read_text())}

        reviewed_index = ROOT / 'tools/card-corrections/v3-baby-101-150-reviewed/integration-files.json'
        reviewed_history = {row['path']: row for row in json.loads(reviewed_index.read_text())}

        batch151_index = ROOT / 'tools/card-corrections/v3-baby-151-200-reviewed/integration-files.json'
        batch151_history = {row['path']: row for row in json.loads(batch151_index.read_text())}

        batch201_index = ROOT / 'tools/card-corrections/v3-baby-201-250-reviewed/integration-files.json'
        batch201_history = {row['path']: row for row in json.loads(batch201_index.read_text())}

        batch251 = ROOT / 'tools/card-corrections/v3-baby-251-300-reviewed'
        batch251_history = {row['path']: row for row in json.loads((batch251 / 'integration-files.json').read_text())}
        batch251_images = {row['id']: row for row in json.loads((batch251 / 'image-versions.json').read_text())
                           if row['key'] == 'image'}
        batch251_backers = {row['id']: row for row in json.loads((batch251 / 'backer-render-versions.json').read_text())}

        extras_index = ROOT / 'tools/card-corrections/v3-baby-301-extras-reviewed/integration-files.json'
        extras_history = {row['path']: row for row in json.loads(extras_index.read_text())}

        dbz = ROOT / 'tools/card-corrections/dbz-hi-tech-no-silhouettes'
        dbz_history = {row['path']: row for row in json.loads((dbz / 'integration-files.json').read_text())}
        dbz_images = {card['id']: next(e for e in card['exports'] if e['field'] == 'image')
                      for card in json.loads((dbz / 'release.json').read_text())['cards']}

        gt_review = ROOT / 'tools/card-corrections/v3-gt-op2-super17-print-review'
        gt_history = {row['path']: row for row in json.loads((gt_review / 'integration-files.json').read_text())}
        gt_blanks = {row['id']: row for row in json.loads((gt_review / 'release.json').read_text()) if 'previousHiTechRevision' in row}

        super17_review = ROOT / 'tools/card-corrections/v3-super17-030-079-print-review/integration-files.json'
        super17_history = {row['path']: row for row in json.loads(super17_review.read_text())}

        super17_next_index = ROOT / 'tools/card-corrections/v3-super17-080-129-print-review/integration-files.json'
        super17_next_history = {row['path']: row for row in json.loads(super17_next_index.read_text())}

        super17_final_index = ROOT / 'tools/card-corrections/v3-super17-130-150-print-review/integration-files.json'
        super17_final_history = {row['path']: row for row in json.loads(super17_final_index.read_text())}

        qc_index = ROOT / 'tools/card-corrections/artwork-qc/integration-files.json'
        qc_history = {row['path']: row for row in json.loads(qc_index.read_text())}
        solid_index = ROOT / 'tools/card-corrections/solid-starbursts-161/integration-files.json'
        solid_history = {row['path']: row for row in json.loads(solid_index.read_text())}
        unreleased7_batch = ROOT / 'tools/card-corrections/v3-score-unreleased-7-r02/integration-files.json'
        unreleased7_history = {row['path']: row for row in json.loads(unreleased7_batch.read_text())}
        z50_batch = ROOT / 'tools/card-corrections/v3-score-z-50-r04/integration-files.json'
        z50_history = {row['path']: row for row in json.loads(z50_batch.read_text())}
        z78_batch = ROOT / 'tools/card-corrections/v3-score-z-78/integration-files.json'
        z78_history = {row['path']: row for row in json.loads(z78_batch.read_text())}
        op60_batch = ROOT / 'tools/card-corrections/v3-score-op60-r2/integration-files.json'
        op60_history = {row['path']: row for row in json.loads(op60_batch.read_text())}
        score_gt_batch = ROOT / 'tools/card-corrections/v3-score-z-gt-83/integration-files.json'
        score_gt_history = {row['path']: row for row in json.loads(score_gt_batch.read_text())}
        starburst_batch = ROOT / 'tools/card-corrections/gt-inline-starburst'
        starburst_history = {row['path']: row for row in json.loads((starburst_batch / 'integration-files.json').read_text())}
        starburst_edits = {row['id']: row for row in json.loads((starburst_batch / 'catalog-edits.json').read_text())}
        league_batch = ROOT / 'tools/card-corrections/v3-league-final-40/integration-files.json'
        league_history = {row['path']: row for row in json.loads(league_batch.read_text())}
        shading_batch = ROOT / 'tools/card-corrections/majin-buu-116-cel-shading/integration-files.json'
        shading_history = {row['path']: row for row in json.loads(shading_batch.read_text())}
        cosmic_batch = ROOT / 'tools/card-corrections/v3-cosmic-anthology-completion/integration-files.json'
        cosmic_history = {row['path']: row for row in json.loads(cosmic_batch.read_text())}
        score_batch = ROOT / 'tools/card-corrections/v3-score-50-op37-gold/integration-files.json'
        score_history = {row['path']: row for row in json.loads(score_batch.read_text())}
        completion_batch = ROOT / 'tools/card-corrections/v3-lost-episodes-completion/integration-files.json'
        completion_history = {row['path']: row for row in json.loads(completion_batch.read_text())}
        trunks_batch = ROOT / 'tools/card-corrections/v3-lost-episodes-trunks-153-p5/integration-files.json'
        trunks_history = {row['path']: row for row in json.loads(trunks_batch.read_text())}
        third_batch = ROOT / 'tools/card-corrections/v3-lost-episodes-101-150/integration-files.json'
        third_history = {row['path']: row for row in json.loads(third_batch.read_text())}
        second_batch = ROOT / 'tools/card-corrections/v3-lost-episodes-051-100/integration-files.json'
        second_history = {row['path']: row for row in json.loads(second_batch.read_text())}
        lost_episodes = ROOT / 'tools/card-corrections/v3-lost-episodes-001-050/integration-files.json'
        lost_history = {row['path']: row for row in json.loads(lost_episodes.read_text())}
        buu_revisions = [
            {row['path']: row for row in json.loads((ROOT / 'tools/card-corrections' / folder / 'integration-files.json').read_text())}
            for folder in ('z-hi-tech-paint-repair', 'buu-open-portraits', 'buu-hi-tech-powers')
        ]

        gatefold_index = ROOT / 'tools/card-corrections/portrait-gatefold-20261212/integration-files.json'
        gatefold_history = {row['path']: row for row in json.loads(gatefold_index.read_text())}

        emblem_index = ROOT / 'tools/card-corrections/shadow-dragon-complete-emblem/integration-files.json'
        emblem_history = {row['path']: row for row in json.loads(emblem_index.read_text())}

        hi_tech_batch = ROOT / 'tools/card-corrections/gt-hi-tech-artwork-61'
        hi_tech_history = {row['path']: row for row in json.loads((hi_tech_batch / 'integration-files.json').read_text())}
        hi_tech_fronts = {row['id']: row for row in json.loads((hi_tech_batch / 'site/export-audit.json').read_text())}

        shadow_fifth_index = ROOT / 'tools/card-corrections/v3-shadow-dragon-201-250/integration-files.json'
        shadow_fifth_history = {row['path']: row for row in json.loads(shadow_fifth_index.read_text())}

        shadow_fourth_index = ROOT / 'tools/card-corrections/v3-shadow-dragon-151-200/integration-files.json'
        shadow_fourth_history = {row['path']: row for row in json.loads(shadow_fourth_index.read_text())}

        gt_art_index = ROOT / 'tools/card-corrections/gt-artwork-review-49/integration-files.json'
        gt_art_history = {row['path']: row for row in json.loads(gt_art_index.read_text())}
        gt_art_patches = {row['id']: row['fields']['image'] for row in
                          json.loads((gt_art_index.parent / 'site/catalog-image-patch.json').read_text()) if 'image' in row['fields']}
        gt_art_checks = {row['id']: row for row in json.loads((gt_art_index.parent / 'verification.json').read_text())['cards']}


        shadow_dragon_third_index = ROOT / 'tools/card-corrections/v3-shadow-dragon-101-150/integration-files.json'
        shadow_dragon_third_history = {row['path']: row for row in json.loads(shadow_dragon_third_index.read_text())}

        shadow_dragon_second_index = ROOT / 'tools/card-corrections/v3-shadow-dragon-051-100/integration-files.json'
        shadow_dragon_second_history = {row['path']: row for row in json.loads(shadow_dragon_second_index.read_text())}

        shadow_dragon_index = ROOT / 'tools/card-corrections/v3-shadow-dragon-001-050/integration-files.json'
        shadow_dragon_history = {row['path']: row for row in json.loads(shadow_dragon_index.read_text())}

        def before_portrait(name):
            current = (ROOT / name).read_bytes()
            for revision in (qc_history, solid_history, unreleased7_history, z50_history, z78_history, op60_history, score_gt_history, starburst_history, league_history, shading_history, cosmic_history, score_history, completion_history, trunks_history, third_history, second_history, lost_history, *buu_revisions, gatefold_history, emblem_history, hi_tech_history, shadow_fifth_history, shadow_fourth_history, gt_art_history, shadow_dragon_third_history, shadow_dragon_second_history, shadow_dragon_history, super17_final_history, super17_next_history, super17_history, gt_history, dbz_history, extras_history, batch251_history, batch201_history, batch151_history, reviewed_history, next_numbered_history, numbered_history, batch04_history, final_three_history, batch03_history, batch_history, portrait_history):
                history = revision.get(name)
                if history is None:
                    continue
                self.assertEqual(hashlib.sha256(current).hexdigest(), history['after_sha256'], name)
                self.assertIn(history['before_encoding'], ('raw', 'gzip'))
                current = (ROOT / history['before_file']).read_bytes()
                if history['before_encoding'] == 'gzip':
                    current = gzip.decompress(current)
                self.assertEqual(hashlib.sha256(current).hexdigest(), history['before_sha256'], name)
            return current

        prior_catalog = before_portrait('public/cards/catalog.js').decode()
        prior_cards = json.loads(prior_catalog.split('=', 1)[1].strip().removesuffix(';'))
        # These three supplied GT bases intentionally inherit their entire power.
        # Preserve the original review through the verified later image history.
        blank_powers = json.loads((ROOT / 'tools/card-corrections/v3-baby-additional-promos/blank-power-review.json').read_text())
        poses = ROOT / 'tools/card-corrections/v3-gt-hi-tech-poses-20261207'
        pose_cards = {row['id']: row for row in json.loads((poses / 'release.json').read_text())['cards']}
        pose_sources = {row['id']: row for row in json.loads((poses / 'sources/manifest.json').read_text())['cards']}
        pose_patches = {row['id']: row for row in json.loads((poses / 'catalog-image-patch.json').read_text())}
        pose_history = {row['path']: row for row in json.loads((poses / 'integration-files.json').read_text())}
        self.assertEqual(len(blank_powers), 3)
        for blank in blank_powers:
            card = next(card for card in prior_cards if card['id'] == blank['id'])
            pose = pose_cards[card['id']]
            image = pose['assets']['image']
            source = pose_sources[card['id']]
            # Retain the original blank-power review and prove its exact image history.
            previous = pose_patches[card['id']]['previous']
            self.assertEqual(previous['image'], blank['image'])
            self.assertEqual(previous['gtHiTech.revision'], blank['hiTechRevision'])
            history = pose_history['public/' + image['path']]
            self.assertEqual(history['before_sha256'], blank['imageSha256'])
            self.assertEqual(history['after_sha256'], image['sha256'])
            self.assertEqual(hashlib.sha256((ROOT / history['before_file']).read_bytes()).hexdigest(), blank['imageSha256'])
            self.assertEqual(card['image'], '/' + image['path'] + '?v=' + image['sha256'][:12])
            self.assertEqual(card['gtHiTech']['revision'], pose['revision'])
            self.assertTrue(card['gtHiTech']['inherit']['power'])
            self.assertEqual(card['rules'], '')
            self.assertEqual(card['gtHiTech']['power']['rules'], '')
            self.assertEqual(hashlib.sha256((ROOT / blank['native']).read_bytes()).hexdigest(), blank['nativeSha256'])
            self.assertEqual(json.loads((ROOT / blank['audit']).read_text())['rules'], [])
            # Check the current clean site master, not the filled standalone example.
            native = (poses / 'sources' / source['siteMaster']).read_bytes()
            self.assertEqual(hashlib.sha256(native).hexdigest(), source['siteMasterSHA256'])
            rules = ET.fromstring(native).find(".//*[@id='rules']")
            self.assertIsNotNone(rules)
            self.assertEqual(rules.get('aria-label'), 'Power supplied by selected GT backer')
            self.assertEqual(len(rules), 0)
            self.assertEqual((rules.text or '').strip(), '')
            self.assertEqual(hashlib.sha256(before_portrait('public/' + image['path'])).hexdigest(), image['sha256'])
            image_reviews[blank['id']] = card['image']
        # The printed-card review adds fifteen numbered blank powers and revises HT2.
        # Accept only the reviewed image and an explicitly empty native power layer.
        reviewed_blanks = {str(n) for n in [280, 281, 283, 285, 286, 287, 289, 291, 292, 293, 294, 295, 297, 300, 301]} | {'HT2'}
        checked_blanks = set()
        for revision in portrait_cards:
            printed = printed_cards[revision['id']]
            if not printed['printedPowerIsBlank']:
                continue
            card = next(card for card in cards if card['id'] == revision['id'])
            self.assertEqual(card['set'], 'Baby Saga')
            self.assertIn(card['number'], reviewed_blanks)
            self.assertEqual(card['rules'], '')
            self.assertEqual(card['gtHiTech']['power'], printed['printedPower'])
            self.assertEqual(card['gtHiTech']['power']['rules'], '')
            self.assertTrue(card['gtHiTech']['inherit']['power'])
            self.assertEqual(batch251_backers[card['id']]['before'], revision['revision'])
            image = next(row for row in revision['exports'] if row['field'] == 'image')
            self.assertEqual(hashlib.sha256(before_portrait(image['path'])).hexdigest(), image['before'])
            self.assertEqual(batch251_history[image['path']]['before_sha256'], image['after'])
            native = (ROOT / revision['siteMaster']).read_bytes()
            self.assertEqual(hashlib.sha256(native).hexdigest(), revision['siteMasterSha256'])
            rules = ET.fromstring(native).find(".//*[@id='rules']")
            self.assertIsNotNone(rules)
            self.assertEqual(rules.get('data-state'), 'backer')
            self.assertEqual(len(rules), 0)
            self.assertEqual((rules.text or '').strip(), '')
            image_reviews[card['id']] = image['path'].removeprefix('public') + '?v=' + image['after'][:12]
            checked_blanks.add(card['number'])
        self.assertEqual(checked_blanks, reviewed_blanks)
        def reviewed_front(card):
            reviewed_image = card['image']
            image_path = reviewed_image.split('?', 1)[0].removeprefix('/')
            current_hash = hashlib.sha256((ROOT / 'public' / image_path).read_bytes()).hexdigest()
            # Trace the approved QC export back to the image whose power was reviewed.
            repair = qc_history.get('public/' + image_path)
            if repair:
                self.assertEqual(current_hash, repair['after_sha256'])
                self.assertEqual(reviewed_image, '/' + image_path + '?v=' + current_hash[:12])
                self.assertEqual(repair['before_encoding'], 'raw')
                current_hash = hashlib.sha256((ROOT / repair['before_file']).read_bytes()).hexdigest()
                self.assertEqual(current_hash, repair['before_sha256'])
                reviewed_image = '/' + image_path + '?v=' + current_hash[:12]
            return reviewed_image, image_path, current_hash

        # The Score promo masters leave the complete power panel to the selected GT Backer.
        for code in ('HT4', 'HT5'):
            proof = json.loads((score_batch.parent / 'audit' / f'{code}.json').read_text())
            card = next(c for c in cards if c['id'] == proof['id'])
            self.assertEqual((card['set'], card['number']), ('Shadow Dragon Saga', code))
            self.assertTrue(card['gtHiTech']['inherit']['power'])
            self.assertEqual((card['rules'], card['gtHiTech']['power']['rules'], proof['rules']), ('', '', []))
            master = ROOT / 'tools/card-templates/v3/score-50-op37-gold/editable/native/masters' / (card['id'] + '.svg')
            self.assertEqual(hashlib.sha256(master.read_bytes()).hexdigest(), proof['svg_sha256'])
            rules = ET.parse(master).find(".//*[@id='rules']")
            self.assertIsNotNone(rules)
            self.assertFalse(len(rules) or (rules.text or '').strip() or rules.get('aria-label'))
            image = f"/assets/cards/{card['id']}.webp"
            digest = proof['exports']['image']['sha256']
            # The audit pins the Score master. Check both the current front and its retained original.
            reviewed_url, path, original_digest = reviewed_front(card)
            self.assertEqual('/' + path, image)
            self.assertEqual(original_digest, digest)
            self.assertEqual(reviewed_url, image + '?v=' + digest[:12])
            image_reviews[card['id']] = reviewed_url
        remaining_base = ROOT / 'tools/card-corrections/remaining-personality-fixes-20261115'
        remaining_release = json.loads((remaining_base / 'manifest.json').read_text())
        remaining_revisions = {row['id']: row for row in remaining_release['cards'] if row.get('exports')}
        remaining_checks = {row['path']: row for row in json.loads((remaining_base / 'pixel-verification.json').read_text())}
        stars = ROOT / 'tools/card-corrections/v3-cell-eyes-dragon-balls-20261205/audit/dragon-balls/release.json'
        star_images = {row['id']: next(e for e in row['exports'] if e['field'] == 'image')
                       for row in json.loads(stars.read_text())['cards']}
        title_release = ROOT / 'tools/card-corrections/v3-title-footer-width/release.json'
        title_revisions = {row['id']: row for row in json.loads(title_release.read_text())['cards']} if title_release.exists() else {}
        stroke_release = ROOT / 'tools/card-corrections/v3-saiyan-stroke-weight/release.json'
        stroke_revisions = {row['id']: row for row in json.loads(stroke_release.read_text())['cards']} if stroke_release.exists() else {}
        freestyle_release = ROOT / 'tools/card-corrections/v3-freestyle-stroke-weight/release.json'
        freestyle_revisions = {row['id']: row for row in json.loads(freestyle_release.read_text())['cards']} if freestyle_release.exists() else {}
        black_release = ROOT / 'tools/card-corrections/v3-black-stroke-weight/release.json'
        black_revisions = {row['id']: row for row in json.loads(black_release.read_text())['cards']} if black_release.exists() else {}
        additional_symbol_revisions = {}
        for style in ['Blue', 'Orange']:
            release_path = ROOT / f'tools/card-corrections/v3-{style.lower()}-stroke-weight/release.json'
            if release_path.exists():
                for row in json.loads(release_path.read_text())['cards']:
                    self.assertNotIn(row['id'], additional_symbol_revisions)
                    additional_symbol_revisions[row['id']] = (style, row)
        paint_release = ROOT / 'tools/card-corrections/z-hi-tech-paint-repair/exports.json'
        paint_displays = {row['id']: row for row in json.loads(paint_release.read_text())
                          if row['field'] == 'image'}
        for card in cards:
            with self.subTest(card=card['id']):
                self.assertFalse(inspect_json({'type': card['type']}))
                if not card.get('rules'):
                    reviewed_image, image_path, current_hash = reviewed_front(card)
                    hi_revision = card.get('gtHiTech', {}).get('revision')
                    if card['id'] in paint_displays:
                        paint = paint_displays[card['id']]
                        self.assertEqual((reviewed_image, current_hash), (paint['after'], paint['afterSha256']))
                        self.assertEqual(paint['changedOutsideMask'], 0)
                        self.assertLessEqual(paint['bounds'][3], 852, 'Background repair must preserve rules lettering.')
                        reviewed_image = paint['before']
                        image_path = reviewed_image.split('?', 1)[0].removeprefix('/')
                        current_hash = hashlib.sha256((ROOT / 'public' / image_path).read_bytes()).hexdigest()
                        self.assertEqual(current_hash, paint['beforeSha256'])
                    if card['id'] in hi_tech_fronts:
                        front = hi_tech_fronts[card['id']]
                        proof = front['versions']['image']
                        self.assertTrue(front['hiTech'] and card['gtHiTech']['inherit']['power'])
                        self.assertEqual(card['gtHiTech']['power']['rules'], '')
                        self.assertEqual((proof['path'], proof['sha256']), ('public/' + image_path, current_hash))
                        self.assertEqual(reviewed_image, '/' + image_path + '?v=' + current_hash[:12])
                        prior = hi_tech_history.get(proof['path'])
                        if prior:
                            self.assertEqual(current_hash, prior['after_sha256'])
                            current_hash = hashlib.sha256((ROOT / prior['before_file']).read_bytes()).hexdigest()
                            self.assertEqual(current_hash, prior['before_sha256'])
                            reviewed_image = '/' + image_path + '?v=' + current_hash[:12]
                        else:
                            # A new, intentionally blank printed panel inherits the selected Backer's power.
                            self.assertEqual(card['set'], 'Shadow Dragon Saga')
                            rules = ET.parse(hi_tech_batch / front['editableFront']).find(".//*[@id='rules']")
                            self.assertIsNotNone(rules)
                            self.assertEqual(len(rules), 0)
                            self.assertFalse((rules.text or '').strip())
                            image_reviews[card['id']] = reviewed_image
                    if card['id'] in gt_art_patches:
                        export = gt_art_patches[card['id']]
                        evidence = gt_art_checks[card['id']]
                        self.assertEqual((reviewed_image, current_hash), (export['after'], export['after_sha256']))
                        self.assertLessEqual(evidence['asset_checks']['image']['bounds'][3], 852)
                        self.assertEqual(evidence['asset_checks']['image']['pixels_changed_outside_allowed_area'], 0)
                        rules = ET.parse(gt_art_index.parent / evidence['master']).find(".//*[@id='rules']")
                        self.assertIsNotNone(rules)
                        self.assertEqual(rules.get('data-state'), 'backer')
                        self.assertEqual(len(rules), 0)
                        self.assertFalse((rules.text or '').strip())
                        reviewed_image = export['before']
                        image_path = reviewed_image.split('?', 1)[0].removeprefix('/')
                        current_hash = hashlib.sha256((ROOT / 'public' / image_path).read_bytes()).hexdigest()
                        self.assertEqual(current_hash, export['before_sha256'])
                    if card['id'] in gt_blanks:
                        entry = gt_blanks[card['id']]
                        front = next(img for img in entry['images'] if img['field'] == 'image')
                        self.assertEqual(reviewed_image, front['after'])
                        self.assertEqual(current_hash, front['sha256'])
                        self.assertEqual(hi_revision, entry['edits']['gtHiTech']['revision'])
                        self.assertEqual(front['protected_pixels_changed'], 0)
                        reviewed_image, current_hash = front['before'], front['before_sha256']
                        hi_revision = entry['previousHiTechRevision']
                    if card['id'] in dbz_images:
                        export = dbz_images[card['id']]
                        self.assertEqual(reviewed_image, export['after_url'])
                        self.assertEqual('public/' + image_path, export['after'])
                        self.assertEqual(current_hash, export['after_sha256'])
                        with (ROOT / export['before']).open('rb') as old_image:
                            current_hash = hashlib.file_digest(old_image, 'sha256').hexdigest()
                        self.assertEqual(current_hash, export['before_sha256'])
                        self.assertEqual(export['changed_outside_allowed'], 0)
                        image_path = export['before'].removeprefix('public/')
                        reviewed_image = '/' + image_path + '?v=' + current_hash[:12]
                        self.assertEqual(reviewed_image, export['before_url'])
                    if card['id'] in batch251_images:
                        # Trace the changed artwork back to the image whose blank power was reviewed.
                        export = batch251_images[card['id']]
                        self.assertEqual('public/' + image_path, export['file'])
                        self.assertEqual(current_hash, export['after_sha256'])
                        self.assertEqual(reviewed_image, export['after_url'])
                        self.assertEqual(export['before_sha256'], batch251_history[export['file']]['before_sha256'])
                        self.assertLessEqual(export['changed_bounds'][3], 852, 'Artwork must stay above the power panel.')
                        self.assertTrue(card['gtHiTech']['inherit']['power'])
                        self.assertEqual(card['gtHiTech']['power']['rules'], '')
                        self.assertEqual(hi_revision, batch251_backers[card['id']]['after'])
                        master = batch251 / 'native' / 'masters' / (card['id'] + '.svg')
                        rules = ET.parse(master).find(".//*[@id='rules']")
                        self.assertIsNotNone(rules)
                        self.assertEqual(rules.get('data-state'), 'backer')
                        self.assertEqual(len(rules), 0)
                        self.assertEqual((rules.text or '').strip(), '')
                        current_hash, reviewed_image = export['before_sha256'], export['before_url']
                    if card['id'] in star_images:
                        export = star_images[card['id']]
                        self.assertEqual(current_hash, export['after_sha256'])
                        self.assertEqual(reviewed_image, '/' + image_path + '?v=' + current_hash[:12])
                        self.assertEqual(export['pixels_changed_outside_star_delta'], 0)
                        current_hash, reviewed_image = export['before_sha256'], export['before_url']
                    if card['id'] in remaining_revisions:
                        revision = remaining_revisions[card['id']]
                        export = next(e for e in revision['exports'] if e['scale'] == 1)
                        self.assertEqual(current_hash, export['sha256'])
                        self.assertEqual(reviewed_image, export['path'].removeprefix('public') + '?v=' + export['sha256'][:12])
                        self.assertEqual(remaining_checks[export['path']]['protected_pixels_changed'], 0)
                        if export.get('wording'):
                            self.assertEqual(card['id'], 'saiyan-184-vegeta-lvl-1-ht')
                            self.assertEqual(export['wording'], 'Stops an energy attack.')
                            self.assertIn('aria-label="Stops an energy attack."', (ROOT / export['native']).read_text())
                        current_hash = export['baseline_sha256']
                        reviewed_image = revision['before_card']['image']
                    if card['id'] in additional_symbol_revisions:
                        style, revision = additional_symbol_revisions[card['id']]
                        export = next(e for e in revision['exports'] if e['field'] == 'image')
                        self.assertEqual(card['style'], style)
                        self.assertEqual(export['pixels_changed_outside_symbol_delta'], 0)
                        self.assertLessEqual(export['changed_bounds'][3], 985,
                            'Symbol revision must not reach the reviewed rules lettering.')
                        self.assertEqual(current_hash, export['after_sha256'])
                        self.assertEqual(reviewed_image, export['path'].removeprefix('public') + '?v=' + export['after_sha256'][:12])
                        current_hash = export['before_sha256']
                        reviewed_image = export['path'].removeprefix('public') + '?v=' + export['before_sha256'][:12]
                    if card['id'] in black_revisions:
                        revision = black_revisions[card['id']]
                        export = next(e for e in revision['exports'] if e['field'] == 'image')
                        self.assertEqual(card['style'], 'Black')
                        self.assertEqual(export['pixels_changed_outside_symbol_delta'], 0)
                        self.assertLessEqual(export['changed_bounds'][3], 985,
                            'Symbol revision must not reach the reviewed rules lettering.')
                        self.assertEqual(current_hash, export['after_sha256'])
                        self.assertEqual(reviewed_image, export['path'].removeprefix('public') + '?v=' + export['after_sha256'][:12])
                        current_hash = export['before_sha256']
                        reviewed_image = export['path'].removeprefix('public') + '?v=' + export['before_sha256'][:12]
                    if card['id'] in freestyle_revisions:
                        revision = freestyle_revisions[card['id']]
                        export = next(e for e in revision['exports'] if e['field'] == 'image')
                        self.assertEqual(card['style'], 'Freestyle')
                        self.assertEqual(export['pixels_changed_outside_symbol_delta'], 0)
                        self.assertLessEqual(export['changed_bounds'][3], 985)
                        self.assertEqual(current_hash, export['after_sha256'])
                        self.assertEqual(reviewed_image, export['path'].removeprefix('public') + '?v=' + export['after_sha256'][:12])
                        current_hash = export['before_sha256']
                        reviewed_image = export['path'].removeprefix('public') + '?v=' + export['before_sha256'][:12]
                    if card['id'] in stroke_revisions:
                        revision = stroke_revisions[card['id']]
                        export = next(e for e in revision['exports'] if e['field'] == 'image')
                        self.assertEqual(card['style'], 'Saiyan')
                        self.assertEqual(export['pixels_changed_outside_symbol_delta'], 0)
                        self.assertLessEqual(export['changed_bounds'][3], 985,
                            'Symbol revision must not reach the reviewed rules lettering.')
                        self.assertEqual(current_hash, export['after_sha256'])
                        self.assertEqual(reviewed_image, export['path'].removeprefix('public') + '?v=' + export['after_sha256'][:12])
                        current_hash = export['before_sha256']
                        reviewed_image = export['path'].removeprefix('public') + '?v=' + export['before_sha256'][:12]
                    if card['id'] in title_revisions:
                        revision = title_revisions[card['id']]
                        export = next(e for e in revision['exports'] if e['field'] == 'image')
                        self.assertEqual(export['pixels_changed_below_header'], 0, 'Title revision must preserve the reviewed rules pixels.')
                        self.assertEqual(export['pixels_changed_outside_native_header_delta'], 0)
                        self.assertEqual(current_hash, export['after_sha256'])
                        self.assertEqual(reviewed_image, export['path'].removeprefix('public') + '?v=' + export['after_sha256'][:12])
                        reviewed_image = export['path'].removeprefix('public') + '?v=' + export['before_sha256'][:12]
                    self.assertEqual(reviewed_image, image_reviews.get(card['id']),
                        'Add current rules to the catalog or record an image wording review.')
                findings = inspect_json(card)
                edit = starburst_edits.get(card['id'])
                if findings or (edit and card['id'] in exceptions):
                    self.assertIn(card['id'], exceptions, 'Resolve new legacy references before publishing.')
                    reviewed_rules = exceptions[card['id']]['rules']
                    if edit:
                        # Only the printed Starburst marker moved from the reviewed text to the symbol.
                        self.assertIs(card.get('starburst'), True)
                        self.assertEqual(edit['beforeRules'], reviewed_rules)
                        self.assertEqual(reviewed_rules.count('Starburst. '), 1)
                        self.assertEqual(edit['afterRules'], reviewed_rules.replace('Starburst. ', '', 1))
                        reviewed_rules = edit['afterRules']
                    self.assertEqual(card['rules'], reviewed_rules,
                        'Changed reviewed powers require a fresh semantic review.')
        self.assertTrue(set(exceptions).issubset({c['id'] for c in cards}))


if __name__ == '__main__':
    unittest.main()
