const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(id: string): boolean {
  return UUID_RE.test(id);
}

function hex32(n: number): string {
  return (n >>> 0).toString(16).padStart(8, '0');
}

/** Random RFC 4122 v4 UUID (Math.random is fine for row ids). */
export function uuidv4(): string {
  let h = '';
  for (let i = 0; i < 4; i++) h += hex32(Math.floor(Math.random() * 0x100000000));
  return formatUuid(h, '4');
}

function formatUuid(h: string, version: string): string {
  const variant = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${version}${h.slice(13, 16)}-${variant}${h.slice(
    17,
    20,
  )}-${h.slice(20, 32)}`;
}

/** 32-bit FNV-1a with a seed, used to build a stable 128-bit hash. */
function fnv1a(str: string, seed: number): number {
  let h = 0x811c9dc5 ^ seed;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Server ids are UUIDs. Older local ids ("lx3k-ab12cd") are mapped to a
 * stable UUID so the same row always gets the same server id.
 */
export function toUuid(id: string): string {
  if (isUuid(id)) return id.toLowerCase();
  const h =
    hex32(fnv1a(id, 0x1234567)) +
    hex32(fnv1a(id, 0x2468ace)) +
    hex32(fnv1a(id, 0x369cf03)) +
    hex32(fnv1a(id, 0x48d159e));
  return formatUuid(h, '5');
}
