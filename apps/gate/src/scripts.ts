// What has to happen in one piece in Valkey. Every script also says when its keys may go, in ARGV[1].

const KEEP = `
  for _, key in ipairs(KEYS) do redis.call('PEXPIREAT', key, ARGV[1]) end`;

// KEYS: places, last. ARGV: keep until, buyer. One number for each buyer, however often they ask.
export const JOIN = `
  local known = redis.call('HGET', KEYS[1], ARGV[2])
  if known then return {tonumber(known), 0} end
  local number = redis.call('INCR', KEYS[2])
  redis.call('HSET', KEYS[1], ARGV[2], number)${KEEP}
  return {number, 1}`;

// KEYS: queue, last. ARGV: keep until. Everyone with a number by now is in the draw. Only the first call counts.
export const DRAW = `
  redis.call('HSETNX', KEYS[1], 'size', redis.call('GET', KEYS[2]) or 0)${KEEP}`;

// KEYS: queue, calls. ARGV: keep until, called before, called now, rate, the oldest call to remember, now, this call.
// Only one of two processes that read the same number may raise it.
export const CALL = `
  if (redis.call('HGET', KEYS[1], 'called') or '0') ~= ARGV[2] then return end
  redis.call('HSET', KEYS[1], 'called', ARGV[3], 'rate', ARGV[4])
  redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', ARGV[5])
  redis.call('ZADD', KEYS[2], ARGV[6], ARGV[7])${KEEP}`;

// KEYS: admitted, inside, places, queue. ARGV: keep until, buyer, number, now, until, how many may be inside.
// Answers until when they may choose, or why not. A place lets its buyer in once.
export const ADMIT = `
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
  redis.call('HINCRBY', KEYS[4], 'arrived', 1)${KEEP}
  return ARGV[5]`;
