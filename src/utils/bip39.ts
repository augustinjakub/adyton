import bip39WordlistRaw from "../assets/bip39-english.txt?raw";

// A Set: checking a word is one lookup, not a search through 2048
const BIP39_WORDS = new Set(bip39WordlistRaw.trim().split(/\s+/));

// The official list has 2048 different words; any other count means the file changed
if (BIP39_WORDS.size !== 2048) {
  throw new Error(
    `Expected 2048 different BIP-39 words, got ${BIP39_WORDS.size}: the word list file was changed`,
  );
}

export function isBip39Word(word: string): boolean {
  return BIP39_WORDS.has(word.trim().toLowerCase());
}

// Pasted text → lowercase words. Spaces, new lines or dashes may separate them
export function splitRecoveryWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s-]+/)
    .filter(Boolean);
}
