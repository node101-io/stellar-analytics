/**
 * Password hashing sits behind this interface because the right algorithm
 * depends on where the code runs (Node: scrypt from node:crypto; Workers: Web
 * Crypto PBKDF2 or an argon2 module). A stored hash starts with the algorithm
 * name, so a new implementation can recognise hashes it did not make and
 * rehash on the next successful login.
 */
export interface PasswordHasher {
  hash: (password: string) => Promise<string>
  verify: (password: string, stored: string) => Promise<boolean>
}
