/**
 * ⚠️ DEMO-ONLY password "hashing".
 *
 * This is a plain salted FNV-1a digest so the frontend can demonstrate a
 * login flow with NO backend. It is NOT cryptographically secure and must
 * never protect real credentials — production requires a real backend that
 * stores salted hashes (bcrypt/argon2) server-side.
 */
const SALT = 'campusos.demo.salt';

export function hashPassword(password) {
  const input = `${SALT}:${password}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // second pass with reversed input to widen the digest a little
  let h2 = 0x811c9dc5;
  for (let i = input.length - 1; i >= 0; i -= 1) {
    h2 ^= input.charCodeAt(i);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return `demo$${h.toString(16)}${h2.toString(16)}`;
}

export function verifyPassword(password, hash) {
  if (!hash) return false;
  return hashPassword(password) === hash;
}
