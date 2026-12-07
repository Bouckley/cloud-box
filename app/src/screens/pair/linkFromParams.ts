/**
 * Expo Router opens cloudbox://pair?… at /pair with the query already
 * decoded into params; this rebuilds the link so parsePairLink checks it
 * exactly as it checks a scanned code. Undefined when there is no link.
 */
export function linkFromParams(
  params: Record<string, string | string[] | undefined>,
): string | undefined {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined) continue;
    for (const one of Array.isArray(v) ? v : [v]) {
      parts.push(`${k}=${encodeURIComponent(one)}`);
    }
  }
  return parts.length === 0 ? undefined : `cloudbox://pair?${parts.join('&')}`;
}
