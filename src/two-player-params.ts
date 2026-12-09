// URL parameters for two-player mode, kept apart from the DOM code so they can be tested on their own.

function flag(value: string | null): boolean {
  return value !== null && !['0', 'false', 'no'].includes(value.toLowerCase());
}

/** True when the page was opened with ?twoplayer (or ?twoplayer=1/true). */
export function twoPlayerRequested(search = location.search): boolean {
  return flag(new URLSearchParams(search).get('twoplayer'));
}

/**
 * True for ?twoplayer&maximize (or ?twoplayer=maximize): one full-size screen on the intro and in one-player
 * runs; the split screen only shows for a duel.
 */
export function maximizeRequested(search = location.search): boolean {
  const params = new URLSearchParams(search);
  return twoPlayerRequested(search) && (params.get('twoplayer')?.toLowerCase() === 'maximize' || flag(params.get('maximize')));
}
