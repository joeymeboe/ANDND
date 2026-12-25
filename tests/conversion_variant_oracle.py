"""Independent level-one arithmetic for the narrow conditional check trial."""

# Fixed introductory sheets in Strength, Dexterity, Constitution, Intelligence,
# Wisdom and Charisma order. Trained saves already include +2 proficiency.
_ABILITIES = ('str', 'dex', 'con', 'int', 'wis', 'cha')
_SHEETS = {
    'mage': {'ability': (-1, 2, 2, 3, 2, 0), 'save': (-1, 2, 2, 5, 4, 0)},
    'guard': {'ability': (3, 2, 2, -1, 1, 0), 'save': (5, 2, 4, -1, 1, 0)},
}


def _require(ok):
    if not ok:
        raise ValueError('Variant verification failed')


def verify_variant(spec, actor, active, help_or_bless, faces, result, *, trained_tool=False):
    """Verify one supplied result without reading any campaign or engine data."""
    _require(type(spec) is dict and set(spec) == {'ability', 'kind', 'dc'})
    _require(type(actor) is str and actor in _SHEETS)
    _require(type(active) is bool and type(help_or_bless) is bool)
    _require(type(result) is dict)
    kind, ability, dc = spec['kind'], spec['ability'], spec['dc']
    _require(kind in ('ability', 'save') and ability in _ABILITIES)
    _require(type(trained_tool) is bool and (not trained_tool or kind == 'ability'))
    _require(type(dc) is int and 1 <= dc <= 30)
    modifier = _SHEETS[actor][kind][_ABILITIES.index(ability)]
    if trained_tool:
        modifier += 2  # Host-attested tool training at level one.

    # Only Help changes the d20 count. Bless adds a known face after selection.
    help_active = kind == 'ability' and help_or_bless
    if active == help_active:
        mode, dice, select = 'normal', 1, min
    elif active:
        mode, dice, select = 'disadvantage', 2, min
    else:
        mode, dice, select = 'advantage', 2, max
    _require(type(faces) is list and len(faces) == dice)
    _require(all(type(face) is int and 1 <= face <= 20 for face in faces))
    selected = select(faces)
    total = selected + modifier + (2 if kind == 'save' and help_or_bless else 0)
    expected = dict(modifier=modifier, mode=mode, dice=dice, selected=selected,
                    total=total, success=total >= dc)
    for key, value in expected.items():
        _require(type(result.get(key)) is type(value) and result[key] == value)


def _self_check():
    rows = [
        ('mage', 'ability', 'str', False, True, [4, 15], -1, 'advantage', 15, 14, True),
        ('guard', 'ability', 'wis', True, True, [12], 1, 'normal', 12, 13, False),
        ('guard', 'save', 'con', True, True, [16, 8], 4, 'disadvantage', 8, 14, True),
        ('mage', 'save', 'int', False, True, [6], 5, 'normal', 6, 13, False),
        ('mage', 'save', 'wis', True, False, [10, 18], 4, 'disadvantage', 10, 14, True),
    ]
    for actor, kind, ability, active, aid, faces, mod, mode, die, total, success in rows:
        spec = dict(kind=kind, ability=ability, dc=14)
        result = dict(modifier=mod, mode=mode, dice=len(faces), selected=die,
                      total=total, success=success)
        verify_variant(spec, actor, active, aid, faces, result)
        for field, forged in [('total', total + 1), ('success', int(success))]:
            try:
                verify_variant(spec, actor, active, aid, faces, {**result, field: forged})
            except ValueError:
                continue
            raise AssertionError('Invalid result accepted')

    # A trained level-one Dexterity check adds +2 training to +2 Dexterity.
    spec = dict(kind='ability', ability='dex', dc=14)
    result = dict(modifier=4, mode='normal', dice=1, selected=10, total=14, success=True)
    verify_variant(spec, 'guard', False, False, [10], result, trained_tool=True)
    for variant, trained in [(spec, False), (spec, 1), ({**spec, 'kind':'save'}, True)]:
        try:
            verify_variant(variant, 'guard', False, False, [10], result, trained_tool=trained)
        except ValueError:
            continue
        raise AssertionError('Invalid tool claim accepted')


if __name__ == '__main__':
    _self_check()
    print('PASS 6 synthetic results and 13 rejected mutations.')
