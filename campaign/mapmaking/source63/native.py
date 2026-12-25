"""Read fresh native source evidence without retaining page images or a cache."""
from tempfile import TemporaryDirectory

from .runner import interpret


def read(paths):
    """Use atlas sheet IDs (s1p1, ...) and top-left rendered pixel coordinates."""
    with TemporaryDirectory() as scratch:
        result = interpret(paths, scratch)
    packet = {key: result[key] for key in ('sourceSet', 'engine', 'pages', 'locations',
                                          'unresolved', 'conflicts', 'holds')}
    packet['sources'] = [{k:v for k,v in source.items() if k != 'cache'}
                         for source in result['sources']]
    packet['modelCalls'] = result['metrics']['counts']['modelCalls']
    return packet
