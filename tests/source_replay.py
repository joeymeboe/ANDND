"""Independent acceptance controls. No saved play, filesystem inputs or private data."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.source_replay import audit, fingerprint, throw, modifier


class Replay(unittest.TestCase):
    def setUp(self):
        area = dict(format=1, campaign='sample', area='orchard', revision=1, startLevel=1, clock=None,
                    title='Orchard', rules='5e-2014', entry='shed',
                    places=[dict(id=n, name=n, text='An old path.') for n in ['orchard', 'shed']],
                    routes=[{'id': 'path', 'from': 'shed', 'to': 'orchard', 'label': 'Enter',
                             'back': 'Leave', 'needs': ['sign']}],
                    facts=[dict(id='sign', text='A footprint points east.', knows=[])],
                    events=[dict(id='look', on='check', at='shed', label='Look at the dirt',
                                 skill='Perception', dc=17, fact='sign')],
                    people=[], items=[])
        self.area = dict(area, digest=fingerprint(area))
        base = dict(campaign='sample', area='orchard', digest=self.area['digest'], play='review',
                    seed=19, rng=2, version=1, writer='app', epoch=0)
        sequence = [
            ({'verb': 'check', 'id': 'look'}, 'hero', ['hero']),
            ({'verb': 'confirm'}, 'hero', ['hero']),
            ({'verb': 'group'}, 'hero', ['hero', 'ally']),
            ({'verb': 'go', 'id': 'path'}, 'hero', ['hero', 'ally']),
            ({'verb': 'group'}, 'hero', ['hero', 'ally']),
            ({'verb': 'switch'}, 'hero', []),
            ({'verb': 'go', 'id': 'path'}, 'ally', ['ally'])
        ]
        log = []
        for i, (action, actor, audience) in enumerate(sequence):
            cmd = dict(campaign='sample', digest=self.area['digest'], play='review', writer='app',
                       id=str(i), head=i, epoch=0, actor=actor, action=action)
            log.append(dict(id=str(i), action=action, actor=actor, turn=i + 1, words='',
                            audience=audience, body=fingerprint(cmd)))
        roll = dict(id='1', actor='hero', event='look', value=13, sides=20, add=4, success=True)
        self.play = dict(base, at={'hero': 'orchard', 'ally': 'shed'}, owners={}, grouped=False,
                         known={'hero': ['sign'], 'ally': []}, actor='ally', attempts=['hero/look'],
                         sharedRoutes=['path'], rolls=[roll], memory=[], tick=0, random=2654435788,
                         ending=None, ended=None, scheduled=[], cancelled=[], revision=len(log),
                         history=log, pending=None)

    def test_both_streams(self):
        for version, values in [(1, [19, 6, 13, 8, 19, 18]), (2, [13, 2, 19, 6, 4, 7])]:
            seed = 19
            for expected in values:
                seed, actual = throw(seed, 20, version)
                self.assertEqual(actual, expected)
        self.assertEqual(modifier(1, 'hero', 'Insight'), 4)
        self.assertEqual(modifier(5, 'hero', 'Insight'), 5)
        self.assertEqual(modifier(1, 'ally', 'Perception'), 3)
        with self.assertRaises(ValueError):
            throw(19, 20, 3)

    def test_follower_witness(self):
        snapshot = deepcopy(self.play)
        out = audit(self.area, self.play)
        self.assertEqual(self.play, snapshot)
        self.assertEqual(out['moves'], 2)
        self.assertEqual(out['rolls'], 1)

    def test_denials(self):
        for mutate in (lambda d: d['known']['ally'].append('sign'),
                       lambda d: d['sharedRoutes'].clear(),
                       lambda d: d['history'][0]['audience'].append('ally'),
                       lambda d: d['history'][-1]['action'].update(id='other'),
                       lambda d: d['rolls'][0].update(value=12),
                       lambda d: d['rolls'][0].update(success=False),
                       lambda d: d['at'].update(hero='shed'),
                       lambda d: d.update(digest='changed'),
                       lambda d: d.update(rng=1),
                       lambda d: d.update(ending='unknown')):
            trial = deepcopy(self.play)
            mutate(trial)
            with self.assertRaises(ValueError):
                audit(self.area, trial)
        altered = deepcopy(self.area)
        altered['routes'][0]['back'] = None
        with self.assertRaises(ValueError):
            audit(altered, self.play)


if __name__ == '__main__':
    unittest.main()
