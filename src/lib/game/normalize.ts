// Must mirror public.nb_norm / nb_is_correct in the database.
const FROM = "åäàáâãæçèéêëìíîïñòóôõöøùúûüýÿ";
const TO = "aaaaaaaceeeeiiiinoooooouuuuyy";

export function normalizeAnswer(t: string): string {
  let out = "";
  for (const ch of t.toLowerCase()) {
    const i = FROM.indexOf(ch);
    out += i >= 0 ? (TO[i] ?? "") : ch;
  }
  return out.replace(/[^a-z0-9]/g, "");
}

export function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0] ?? 0;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j] ?? 0;
      prev[j] = Math.min((prev[j] ?? 0) + 1, (prev[j - 1] ?? 0) + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length] ?? 0;
}

export function isCorrect(answer: string, accepts: string[]): boolean {
  const n = normalizeAnswer(answer);
  if (!n) return false;
  return accepts.some((a) => {
    const t = normalizeAnswer(a);
    const max = t.length <= 3 ? 0 : t.length <= 6 ? 1 : 2;
    return levenshtein(n, t) <= max;
  });
}
