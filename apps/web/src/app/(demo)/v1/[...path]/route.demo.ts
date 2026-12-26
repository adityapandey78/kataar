import { answer } from '@kataar/demo';

/** Stands where the API, the gate and the payment provider would be. */
const respond = (request: Request): Promise<Response> => answer(request);

export { respond as DELETE, respond as GET, respond as PATCH, respond as POST, respond as PUT };
