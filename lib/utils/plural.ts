/** "1 unit", "3 units" — for any regular noun that takes an "s". */
export function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}
