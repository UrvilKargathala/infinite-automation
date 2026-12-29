/** A short random id for quote sections and lines made in the browser. */
export function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}
