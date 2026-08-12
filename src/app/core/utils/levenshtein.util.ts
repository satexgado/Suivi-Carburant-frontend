/** Classic edit-distance DP, O(m·n) — fine for the short labels this app uses it on (option lists, search terms), never run on large corpora. */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) {
    dp[j] = j;
  }

  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = temp;
    }
  }

  return dp[n];
}

/**
 * Closest candidate to `query` by edit distance, or null when none is close enough to be a
 * useful "Did you mean…?" suggestion — a small absolute distance still isn't meaningful
 * against a very short query (e.g. 1 typo in a 2-letter query is most of the string).
 */
export function closestMatch(query: string, candidates: string[]): string | null {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery || candidates.length === 0) {
    return null;
  }

  let best: string | null = null;
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const distance = levenshteinDistance(normalizedQuery, candidate.toLowerCase());
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }

  const maxUsefulDistance = Math.max(2, Math.ceil(normalizedQuery.length / 2));
  return bestDistance > 0 && bestDistance <= maxUsefulDistance ? best : null;
}
