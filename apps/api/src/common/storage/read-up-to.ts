/** The body of an answer, or null when it is longer than `most`, whatever its headers say about it. */
export const readUpTo = async (response: Response, most: number): Promise<Uint8Array | null> => {
  const { parts, isMore } = partsUpTo(response, most);
  const read: Uint8Array[] = [];
  for await (const part of parts) {
    read.push(part);
  }
  return isMore() ? null : new Uint8Array(Buffer.concat(read));
};

/** The body of an answer, part by part, and not one more than fits in `most`. Afterwards `isMore` says whether there was. */
export const partsUpTo = (
  response: Response,
  most: number,
): { parts: AsyncIterable<Uint8Array>; isMore: () => boolean } => {
  let length = 0;
  const parts = async function* () {
    for await (const part of response.body ?? []) {
      length += part.length;
      if (length > most) {
        return;
      } // leaving the loop ends the download
      yield part;
    }
  };
  return { parts: parts(), isMore: () => length > most };
};
