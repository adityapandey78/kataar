/** The body of an answer, or null when it is longer than `most`, whatever its headers say about it. */
export async function readUpTo(response: Response, most: number): Promise<Uint8Array | null> {
  const parts: Uint8Array[] = [];
  let length = 0;
  for await (const part of response.body ?? []) {
    length += part.length;
    if (length > most) return null; // leaving the loop ends the download
    parts.push(part);
  }
  return new Uint8Array(Buffer.concat(parts));
}
