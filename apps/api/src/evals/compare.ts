/** Settings that differ between two runs. */
export function describeSettings<T>(previous: T, current: T, keys: (keyof T & string)[]): string[] {
  return keys.flatMap((key) => {
    const [before, after] = [JSON.stringify(previous[key]), JSON.stringify(current[key])];
    return before === after ? [] : [`  ${key}: ${before} -> ${after}`];
  });
}

export function describeMetrics<K extends string>(
  previous: Record<K, number>,
  current: Record<K, number>,
  keys: K[],
): string[] {
  return keys.map((key) => {
    const delta = current[key] - previous[key];
    const change = `${delta >= 0 ? '+' : ''}${delta.toFixed(3)}`;
    return `  ${key}: ${previous[key].toFixed(3)} -> ${current[key].toFixed(3)} (${change})`;
  });
}

/** Questions that passed in one run and failed in the other. */
export function describeFlips<T extends { id: string }>(
  previous: T[],
  current: T[],
  passes: (outcome: T) => boolean,
  [fixedLabel, brokenLabel]: [string, string],
): string[] {
  const before = new Map(previous.map((outcome) => [outcome.id, passes(outcome)]));
  const flippedTo = (passed: boolean) =>
    current.filter((o) => passes(o) === passed && before.get(o.id) === !passed).map((o) => o.id);
  const [fixed, broken] = [flippedTo(true), flippedTo(false)];
  return [
    ...(fixed.length ? [`  ${fixedLabel}: ${fixed.join(', ')}`] : []),
    ...(broken.length ? [`  ${brokenLabel}: ${broken.join(', ')}`] : []),
  ];
}
