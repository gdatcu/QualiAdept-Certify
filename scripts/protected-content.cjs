/**
 * Protected course content: grading rules (prisma/seed.ts) and tests that contain reference
 * solutions. The plain files are git-ignored; only protected/content.enc is committed.
 *
 * Key: CURRICULUM_KEY (32 random bytes, base64) from the environment or from the local .env file.
 *
 *   node scripts/protected-content.cjs decrypt   write the plain files (refuses to overwrite local edits)
 *   node scripts/protected-content.cjs encrypt   save the plain files back into protected/content.enc
 *   node scripts/protected-content.cjs status    show which plain files differ from the encrypted copy
 *
 * Add --force to decrypt to discard local edits.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const HEADER = 'qualiadept-protected-v1';

function root() {
  return process.env.PROTECTED_ROOT ? path.resolve(process.env.PROTECTED_ROOT) : path.resolve(__dirname, '..');
}

function fail(message) {
  const err = new Error(message);
  err.isProtectedContentError = true;
  throw err;
}

function readManifest() {
  const manifest = JSON.parse(fs.readFileSync(path.join(root(), 'protected', 'manifest.json'), 'utf8'));
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) fail('protected/manifest.json lists no files.');
  for (const rel of manifest.files) {
    const abs = path.resolve(root(), rel);
    if (path.isAbsolute(rel) || rel.includes('..') || !abs.startsWith(root() + path.sep)) {
      fail(`Unsafe path in protected/manifest.json: ${rel}`);
    }
  }
  return manifest.files;
}

function loadKey() {
  let raw = process.env.CURRICULUM_KEY;
  if (!raw) {
    const envPath = path.join(root(), '.env');
    if (fs.existsSync(envPath)) {
      for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*CURRICULUM_KEY\s*=\s*(.*?)\s*$/);
        if (m) raw = m[1].replace(/^['"]|['"]$/g, '');
      }
    }
  }
  if (!raw) fail('CURRICULUM_KEY is not set (environment variable or .env). Without it the protected files cannot be read.');
  const key = Buffer.from(raw.trim(), 'base64');
  if (key.length !== 32) fail('CURRICULUM_KEY must be 32 bytes encoded as base64.');
  return key;
}

const normalize = (text) => text.replace(/\r\n/g, '\n');

function encryptFiles(key, filesMap) {
  const plain = zlib.gzipSync(Buffer.from(JSON.stringify({ version: 1, files: filesMap }), 'utf8'), { level: 9 });
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(HEADER));
  const body = Buffer.concat([cipher.update(plain), cipher.final()]).toString('base64');
  const lines = body.match(/.{1,76}/g) || [];
  return [HEADER, iv.toString('base64'), cipher.getAuthTag().toString('base64'), ...lines].join('\n') + '\n';
}

function decryptBundle(key, text) {
  const lines = normalize(text).split('\n').filter(Boolean);
  if (lines[0] !== HEADER) fail('protected/content.enc has an unknown format.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(lines[1], 'base64'));
  decipher.setAAD(Buffer.from(HEADER));
  decipher.setAuthTag(Buffer.from(lines[2], 'base64'));
  let plain;
  try {
    plain = Buffer.concat([decipher.update(Buffer.from(lines.slice(3).join(''), 'base64')), decipher.final()]);
  } catch {
    fail('Decryption failed: wrong CURRICULUM_KEY or corrupted protected/content.enc.');
  }
  const data = JSON.parse(zlib.gunzipSync(plain).toString('utf8'));
  if (!data || data.version !== 1 || typeof data.files !== 'object') fail('protected/content.enc has unexpected content.');
  return data.files;
}

function bundlePath() {
  return path.join(root(), 'protected', 'content.enc');
}

function readBundle(key) {
  if (!fs.existsSync(bundlePath())) return null;
  return decryptBundle(key, fs.readFileSync(bundlePath(), 'utf8'));
}

function decrypt({ force = false } = {}) {
  const key = loadKey();
  const manifest = readManifest();
  const bundle = readBundle(key);
  if (!bundle) fail('protected/content.enc does not exist.');
  const missing = manifest.filter((rel) => typeof bundle[rel] !== 'string');
  if (missing.length) fail(`protected/content.enc is missing: ${missing.join(', ')}`);

  const conflicts = manifest.filter((rel) => {
    const abs = path.join(root(), rel);
    return fs.existsSync(abs) && normalize(fs.readFileSync(abs, 'utf8')) !== bundle[rel];
  });
  if (conflicts.length && !force) {
    fail(
      `These files have local changes that are not in protected/content.enc:\n  ${conflicts.join('\n  ')}\n` +
        'Run "npm run protected:encrypt" to keep them, or "npm run protected:decrypt -- --force" to discard them.'
    );
  }
  let written = 0;
  for (const rel of manifest) {
    const abs = path.join(root(), rel);
    if (fs.existsSync(abs) && normalize(fs.readFileSync(abs, 'utf8')) === bundle[rel]) continue;
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, bundle[rel]);
    written++;
  }
  return { total: manifest.length, written };
}

function encrypt() {
  const key = loadKey();
  const manifest = readManifest();
  const filesMap = {};
  for (const rel of manifest) {
    const abs = path.join(root(), rel);
    if (!fs.existsSync(abs)) fail(`${rel} is missing. Run "npm run protected:decrypt" first.`);
    filesMap[rel] = normalize(fs.readFileSync(abs, 'utf8'));
  }
  const current = readBundle(key);
  if (current && JSON.stringify(current) === JSON.stringify(filesMap)) return { changed: false, total: manifest.length };
  fs.mkdirSync(path.dirname(bundlePath()), { recursive: true });
  fs.writeFileSync(bundlePath(), encryptFiles(key, filesMap));
  return { changed: true, total: manifest.length };
}

function status() {
  const key = loadKey();
  const bundle = readBundle(key) || {};
  return readManifest().map((rel) => {
    const abs = path.join(root(), rel);
    if (!fs.existsSync(abs)) return { file: rel, state: 'not decrypted' };
    if (typeof bundle[rel] !== 'string') return { file: rel, state: 'new (not encrypted yet)' };
    return { file: rel, state: normalize(fs.readFileSync(abs, 'utf8')) === bundle[rel] ? 'same' : 'changed' };
  });
}

function main(argv) {
  const [command] = argv;
  try {
    if (command === 'decrypt') {
      const r = decrypt({ force: argv.includes('--force') });
      console.log(`🔓 Protected content ready: ${r.written} file(s) written, ${r.total - r.written} already up to date.`);
    } else if (command === 'encrypt') {
      const r = encrypt();
      console.log(r.changed ? `🔒 protected/content.enc updated (${r.total} files). Commit it.` : '🔒 No changes to encrypt.');
    } else if (command === 'status') {
      for (const s of status()) console.log(`${s.state.padEnd(24)} ${s.file}`);
    } else {
      console.log('Usage: node scripts/protected-content.cjs <decrypt|encrypt|status> [--force]');
      process.exitCode = 1;
    }
  } catch (err) {
    if (err && err.isProtectedContentError) {
      console.error(`❌ ${err.message}`);
      process.exitCode = 1;
    } else {
      throw err;
    }
  }
}

if (typeof module !== 'undefined') {
  module.exports = { encryptFiles, decryptBundle, decrypt, encrypt, status, HEADER };
  if (require.main === module) main(process.argv.slice(2));
}
