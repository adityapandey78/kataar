import { setTimeout as sleep } from 'node:timers/promises';
import type { Json, NewPicture, PictureFile } from '@kataar/shared';
import type { openLocalDatabase } from '../../api/test/fakes/local-database.ts';
import { drawPoster } from '../../api/test/fakes/posters.ts';
import type { Person } from './client.ts';

/** Gives every so manieth of these events a picture of its own, once. The others keep the poster that we draw, and so does whatever somebody added by hand. */
export const hangPosters = async (
  db: ReturnType<typeof openLocalDatabase>,
  owner: Person,
  slug: string,
  names: string[],
  every: number,
): Promise<void> => {
  const { rows: events } = await db.query<{
    id: string;
    name: string;
    place: string;
    has: boolean;
  }>(
    `select events.id, events.name, venues.name as place, events.poster_id is not null as has
     from events join venues on venues.id = events.venue_id join organization on organization.id = events.org_id where slug = $1 and events.name = any($2) and starts_at > now() order by starts_at, events.id`,
    [slug, names],
  );
  if (events.length === 0 || events.some(({ has }) => has)) {
    return;
  }
  await owner.signIn();
  for (const [nth, { id, name, place }] of events.filter((_, at) => at % every === 0).entries()) {
    await owner.call(
      `/v1/events/${id}/poster`,
      { pictureId: await send(owner, await drawPoster(nth + slug.length, name, place)) },
      'PUT',
    );
  }
};

const send = async (owner: Person, picture: Buffer): Promise<string> => {
  const { id, upload } = await owner.call<Json<NewPicture>>('/v1/pictures', {
    type: 'image/jpeg',
    bytes: picture.length,
  });
  const sent = await fetch(upload.url, {
    method: 'PUT',
    headers: upload.headers,
    body: new Uint8Array(picture),
  });
  if (!sent.ok) {
    throw new Error(`The storage answered ${sent.status}`);
  }
  await owner.call(`/v1/pictures/${id}/sent`, {});
  for (;;) {
    await sleep(500);
    const { status, problem } = await owner.call<Json<PictureFile>>(`/v1/pictures/${id}`);
    if (status === 'ready') {
      return id;
    }
    if (status === 'refused') {
      throw new Error(`A picture of the demo was refused: ${problem}`);
    }
  }
};
