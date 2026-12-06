export function allOrNoneSet(names: readonly string[]): (env: Record<string, string | undefined>) => boolean {
  return (env) => {
    const configuredCount = names.filter((name) => Boolean(env[name])).length;
    return configuredCount === 0 || configuredCount === names.length;
  };
}
