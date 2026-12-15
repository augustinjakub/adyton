import effWordlistRaw from "../assets/eff-wordlist.txt?raw";
import { randomInt } from "./randomInt";
import type { StrengthSummary } from "../types/vault";

const EFF_WORDS = effWordlistRaw.trim().split(/\s+/);

const LABELS = { 1: "Weak", 2: "Fair", 3: "Good", 4: "Strong" } as const;

// Only score and label: entropyBits stays in here, it would hint at the length
export function evaluatePasswordStrength(password: string): StrengthSummary {
  if (!password) return { score: 1, label: "Weak" };

  let pool = 0;
  let classes = 0;

  if (/[a-z]/.test(password)) {
    pool += 26;
    classes += 1;
  }
  if (/[A-Z]/.test(password)) {
    pool += 26;
    classes += 1;
  }
  if (/\d/.test(password)) {
    pool += 10;
    classes += 1;
  }
  if (/[^a-zA-Z0-9]/.test(password)) {
    pool += 32;
    classes += 1;
  }

  // Characters, not UTF-16 units (an emoji is 1, not 2), like Rust's chars()
  const length = Array.from(password).length;
  const effectiveLength = Math.min(length, new Set(password).size * 1.4);
  const entropyBits = Math.round(effectiveLength * Math.log2(pool));

  let score: 1 | 2 | 3 | 4;

  if (length < 10 || (length < 16 && classes < 2)) {
    score = 1;
  } else if (length >= 14 && entropyBits >= 72) {
    score = 4;
  } else if (length >= 12 && entropyBits >= 56) {
    score = 3;
  } else {
    score = 2;
  }

  return { score, label: LABELS[score] };
}

// Each word gets a digit or symbol after it, at least one of each,
// so the passphrase passes most sites' password rules
export function generatePassphrase(wordCount: number): string {
  const digits = "0123456789";
  const symbols = "!@#$%&*?";
  const extras = digits + symbols;

  const words = Array.from(
    { length: wordCount },
    () => EFF_WORDS[randomInt(EFF_WORDS.length)],
  );

  const suffixes = words.map(() => extras[randomInt(extras.length)]);

  if (wordCount >= 2) {
    const digitIdx = randomInt(wordCount);
    let symbolIdx = randomInt(wordCount);

    if (digitIdx === symbolIdx) symbolIdx = (digitIdx + 1) % wordCount;
    suffixes[digitIdx] = digits[randomInt(digits.length)];
    suffixes[symbolIdx] = symbols[randomInt(symbols.length)];
  }

  return words.map((word, i) => word + suffixes[i]).join("-");
}
