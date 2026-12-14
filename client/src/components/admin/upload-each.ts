/**
 * Sends photos one request each, in order (security audit S14): nginx caps a request at 6 MB, and one refused photo
 * no longer takes the others with it. Stops at the first failure; what was already sent stays.
 */
export async function uploadEach<T>(files: File[], send: (file: File) => Promise<T>, onEach: (result: T) => void) {
  let sent = 0;
  for (const file of files) {
    try {
      onEach(await send(file));
    } catch (error) {
      return { sent, error };
    }
    sent += 1;
  }
  return { sent, error: null };
}
