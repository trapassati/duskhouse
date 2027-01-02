const TRIES = 5;

/**
 * Asks until Home Assistant answers, as the connection can drop right at the
 * start. What it does not know gets `otherwise`: the version before the last
 * update of Duskhouse runs until Home Assistant restarts.
 */
export async function insist<T>(ask: () => Promise<T>, otherwise: T, wait = 2000): Promise<T> {
  for (let left = TRIES; left > 0; left--) {
    try {
      return await ask();
    } catch (error) {
      if ((error as { code?: unknown } | null)?.code === "unknown_command") break;
      if (left > 1) await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  return otherwise;
}
