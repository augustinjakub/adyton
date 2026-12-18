// 0 to max - 1 from the OS generator. Values past the last whole block of max
// are drawn again, so there's no modulo bias (like random_below in generator.rs)
export function randomInt(max: number): number {
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const randomValue = new Uint32Array(1);
  do {
    crypto.getRandomValues(randomValue);
  } while (randomValue[0] >= limit);

  return randomValue[0] % max;
}
