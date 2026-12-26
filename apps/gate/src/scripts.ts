// What has to happen in one piece in Valkey. Every script also says when its keys may go: in ARGV[1], and for the waits in ARGV[8] of ADMIT.

const RENEW_EXPIRY = `
  for _, key in ipairs(KEYS) do redis.call('PEXPIREAT', key, ARGV[1]) end`;

// KEYS: places, last, admitted. ARGV: keep until, buyer, now. One number for each buyer, however often they ask, and a new one
// after their turn.
export const JOIN = `
  local ends = redis.call('HGET', KEYS[3], ARGV[2])
  if ends and tonumber(ends) <= tonumber(ARGV[3]) then
    redis.call('HDEL', KEYS[3], ARGV[2])
    redis.call('HDEL', KEYS[1], ARGV[2])
  end
  local known = redis.call('HGET', KEYS[1], ARGV[2])
  if known then return {tonumber(known), 0} end
  local number = redis.call('INCR', KEYS[2])
  redis.call('HSET', KEYS[1], ARGV[2], number)${RENEW_EXPIRY}
  return {number, 1}`;

// KEYS: queue, last. ARGV: keep until. Everyone with a number by now is in the draw. Only the first call counts.
export const DRAW = `
  redis.call('HSETNX', KEYS[1], 'size', redis.call('GET', KEYS[2]) or 0)${RENEW_EXPIRY}`;

// KEYS: queue, event, admitted, inside, calls, waits, places, last. ARGV: now, how far a gate's clock may be behind. For an opening that was
// moved after the draw: everyone who has a number by then is to be in the next one. The seed stays, so that nobody's place becomes worthless.
// When it opens again after having sold, for the next batch, the queue starts anew: everybody knows the old seed, and most have gone.
export const UNDO_DRAW = `
  local event = redis.call('GET', KEYS[2])
  event = event and cjson.decode(event)
  local opensAt = event and event.opensAt
  if type(opensAt) ~= 'number' or opensAt <= tonumber(ARGV[1]) + tonumber(ARGV[2]) then return end
  redis.call('HDEL', KEYS[1], 'size', 'called', 'arrived', 'rate')
  redis.call('DEL', KEYS[3], KEYS[4], KEYS[5])
  if event.opensAgain then
    redis.call('HDEL', KEYS[1], 'seed')
    redis.call('DEL', KEYS[7], KEYS[8])
  else
    redis.call('DEL', KEYS[6])
  end`;

// KEYS: queue, calls. ARGV: keep until, called before, called now, rate, the oldest call to remember, now, this call.
// Only one of two processes that read the same number may raise it.
export const CALL = `
  if (redis.call('HGET', KEYS[1], 'called') or '0') ~= ARGV[2] then return end
  redis.call('HSET', KEYS[1], 'called', ARGV[3], 'rate', ARGV[4])
  redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', ARGV[5])
  redis.call('ZADD', KEYS[2], ARGV[6], ARGV[7])${RENEW_EXPIRY}`;

// KEYS: admitted, inside, places, queue, waits. ARGV: keep until, buyer, number, now, until, how many may be inside, how many minutes
// they have waited since the opening (empty for whoever was not in the draw), until when to keep the waits.
// Answers until when they may choose, or why not. A place lets its buyer in once. Another process may have undone the draw.
export const ADMIT = `
  if redis.call('HEXISTS', KEYS[4], 'size') == 0 then return 'not_called' end
  local ends = redis.call('HGET', KEYS[1], ARGV[2])
  if ends and tonumber(ends) > tonumber(ARGV[4]) then return ends end
  if redis.call('HGET', KEYS[3], ARGV[2]) ~= ARGV[3] then return 'used' end
  if ends then
    redis.call('HDEL', KEYS[1], ARGV[2])
    redis.call('HDEL', KEYS[3], ARGV[2])
    return 'used'
  end
  if redis.call('ZCOUNT', KEYS[2], '(' .. ARGV[4], '+inf') >= tonumber(ARGV[6]) then return 'full' end
  redis.call('HSET', KEYS[1], ARGV[2], ARGV[5])
  redis.call('ZADD', KEYS[2], ARGV[5], ARGV[2])
  redis.call('HINCRBY', KEYS[4], 'arrived', 1)${RENEW_EXPIRY}
  if ARGV[7] ~= '' then redis.call('HINCRBY', KEYS[5], ARGV[7], 1) end
  redis.call('PEXPIREAT', KEYS[5], ARGV[8])
  return ARGV[5]`;
