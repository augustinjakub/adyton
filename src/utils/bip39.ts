import bip39WordlistRaw from "../assets/bip39-english.txt?raw";

// A Set, so checking a word is one lookup
const BIP39_WORDS = new Set(bip39WordlistRaw.trim().split(/\s+/));

// Any other count means the word list file changed
if (BIP39_WORDS.size !== 2048) {
  throw new Error(
    `Expected 2048 different BIP-39 words, got ${BIP39_WORDS.size}: the word list file was changed`,
  );
}

export function isBip39Word(word: string): boolean {
  return BIP39_WORDS.has(word.trim().toLowerCase());
}

// Words may be separated by spaces, new lines or dashes
export function splitRecoveryWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s-]+/)
    .filter(Boolean);
}
