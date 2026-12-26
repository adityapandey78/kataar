import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { HTTP_METHOD, type Json, type OnSaleOverview } from '@kataar/shared';
import { ROUTE } from '@/common/constants/routes';
import { WEB_URL } from '@/common/constants/web-url';
import { api } from '@/common/services/api';
import { listsForSearchEngines } from '@/modules/explore/helpers/search-engines';

/**
 * Every page that somebody could be looking for. What is over is not in it, and its page stays.
 * When the API does not answer this fails as well, and search engines come back later. An empty list would tell them that everything is gone.
 */
const sitemap = async (): Promise<MetadataRoute.Sitemap> => {
  await connection();
  const { groups, events } = await api<Json<OnSaleOverview>>(
    HTTP_METHOD.GET,
    '/v1/discover/overview',
  );
  const stores = new Set(events.map(({ store }) => store));
  const paths = [
    '/',
    ROUTE.FOR_ORGANIZERS,
    ...listsForSearchEngines(groups),
    ...[...stores].map((store) => `/${store}`),
    ...events.map(({ store, id }) => `/${store}/events/${id}`),
  ];
  return paths.map((path) => ({ url: WEB_URL + path }));
};

export default sitemap;
