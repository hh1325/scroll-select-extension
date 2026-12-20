#!/usr/bin/env node
/**
 * ScrollSelect — Zero-dependency validator & store zip packager
 *
 * Produces:
 *   dist/scrollselect-chromium-v<version>.zip  (Chrome Web Store & Edge Add-ons)
 *   dist/scrollselect-firefox-v<version>.zip   (Firefox Add-ons / AMO)
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const RUNTIME_FILES = [
  'icons/icon16.png',
  'icons/icon32.png',
  'icons/icon48.png',
  'icons/icon128.png',
  'src/content.js',
  'popup/popup.html',
  'popup/popup.css',
  'popup/popup.js',
  'playground/playground.html',
  'playground/playground.js',
];

// -----------------------------------------------------------------------------
// Validation & Static Checks
// -----------------------------------------------------------------------------

function readManifest() {
  const raw = fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8');
  const manifest = JSON.parse(raw);

  if (manifest.manifest_version !== 3) {
    throw new Error('manifest_version must be 3');
  }
  if (!manifest.version || !/^\d+\.\d+\.\d+$/.test(manifest.version)) {
    throw new Error(`Invalid manifest version: ${manifest.version}`);
  }
  if (!manifest.description || manifest.description.length > 132) {
    throw new Error(
      `Manifest description must be 1..132 chars (got ${manifest.description?.length || 0})`
    );
  }

  const gecko = manifest.browser_specific_settings?.gecko;
  if (!gecko?.id || gecko?.data_collection_permissions?.required?.[0] !== 'none') {
    throw new Error('Missing Firefox gecko id or data_collection_permissions.required: ["none"]');
  }

  return manifest;
}

function validateFiles(manifest) {
  for (const rel of RUNTIME_FILES) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) {
      throw new Error(`Missing required runtime file: ${rel}`);
    }
  }

  // Verify every asset path referenced in manifest.json exists
  const manifestPaths = [
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action?.default_icon || {}),
    manifest.action?.default_popup,
    ...(manifest.content_scripts || []).flatMap((cs) => [...(cs.js || []), ...(cs.css || [])]),
  ].filter(Boolean);

  for (const rel of manifestPaths) {
    if (!fs.existsSync(path.join(ROOT, rel))) {
      throw new Error(`Manifest references missing file: ${rel}`);
    }
  }

  // Syntax & security checks on all JS files
  const forbiddenJsPatterns = [
    { re: /\beval\s*\(/, label: 'eval()' },
    { re: /\bnew\s+Function\s*\(/, label: 'new Function()' },
    { re: /\.innerHTML\s*=/, label: 'innerHTML assignment' },
    { re: /\.outerHTML\s*=/, label: 'outerHTML assignment' },
    { re: /\bdocument\.write\s*\(/, label: 'document.write()' },
    { re: /\bexecCommand\s*\(/, label: 'deprecated execCommand()' },
    { re: /\bfetch\s*\(/, label: 'network fetch()' },
    { re: /\bXMLHttpRequest\b/, label: 'XMLHttpRequest' },
    { re: /\bWebSocket\b/, label: 'WebSocket' },
    { re: /\bsendBeacon\s*\(/, label: 'navigator.sendBeacon()' },
  ];

  for (const rel of RUNTIME_FILES.filter((f) => f.endsWith('.js'))) {
    const abs = path.join(ROOT, rel);
    execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });

    const code = fs.readFileSync(abs, 'utf8');
    for (const { re, label } of forbiddenJsPatterns) {
      if (re.test(code)) {
        throw new Error(`Forbidden pattern (${label}) found in ${rel}`);
      }
    }
  }

  // MV3 CSP checks on HTML files (no inline scripts or inline event handlers)
  for (const rel of RUNTIME_FILES.filter((f) => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html)) {
      throw new Error(`Inline <script> tag found in ${rel} (violates MV3 CSP)`);
    }
    if (/\son[a-z]+\s*=/i.test(html)) {
      throw new Error(`Inline event handler attribute found in ${rel} (violates MV3 CSP)`);
    }
  }
}

// -----------------------------------------------------------------------------
// Minimal POSIX-Path ZIP Writer (guaranteed forward slashes for CWS & AMO)
// -----------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  // Deterministic DOS timestamp (2026-12-20 00:00:00)
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 20;

  for (const { name, data } of entries) {
    const posixName = name.replace(/\\/g, '/');
    const nameBuf = Buffer.from(posixName, 'utf8');
    const crc = crc32(data);
    const compressed = zlib.deflateRawSync(data, { level: 9 });
    const useStore = compressed.length >= data.length;
    const method = useStore ? 0 : 8;
    const payload = useStore ? data : compressed;

    // Local file header (30 bytes + filename)
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); // signature
    local.writeUInt16LE(20, 4);         // version needed (2.0)
    local.writeUInt16LE(0x0800, 6);     // UTF-8 filename flag
    local.writeUInt16LE(method, 8);     // compression method
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    localParts.push(local, nameBuf, payload);

    // Central directory header (46 bytes + filename)
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);       // version made by
    central.writeUInt16LE(20, 6);       // version needed
    central.writeUInt16LE(0x0800, 8);   // UTF-8 flag
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);       // extra len
    central.writeUInt16LE(0, 32);       // comment len
    central.writeUInt16LE(0, 34);       // disk number
    central.writeUInt16LE(0, 36);       // internal attrs
    central.writeUInt32LE(0, 38);       // external attrs
    central.writeUInt32LE(offset, 42);  // relative offset

    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + payload.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function buildTarget(targetName, manifestObj, outFile) {
  const entries = [
    {
      name: 'manifest.json',
      data: Buffer.from(JSON.stringify(manifestObj, null, 2) + '\n', 'utf8'),
    },
    ...RUNTIME_FILES.map((rel) => ({
      name: rel,
      data: fs.readFileSync(path.join(ROOT, rel)),
    })),
  ];

  const zipBuf = createZip(entries);
  fs.writeFileSync(outFile, zipBuf);
  const kb = (zipBuf.length / 1024).toFixed(1);
  console.log(`Built ${targetName}: ${path.relative(ROOT, outFile)} (${kb} KB, ${entries.length} files)`);
}

// -----------------------------------------------------------------------------
// Main
// -----------------------------------------------------------------------------

const manifest = readManifest();
validateFiles(manifest);
console.log('All manifest, syntax, CSP, and privacy/security checks passed.');

fs.mkdirSync(DIST, { recursive: true });

// 1. Chromium / Chrome Web Store / Edge Add-ons build (no Firefox-only keys)
const chromiumManifest = structuredClone(manifest);
delete chromiumManifest.browser_specific_settings;
buildTarget(
  'Chromium (Chrome & Edge)',
  chromiumManifest,
  path.join(DIST, `scrollselect-chromium-v${manifest.version}.zip`)
);

// 2. Firefox Add-ons (AMO) build (keeps browser_specific_settings.gecko)
buildTarget(
  'Firefox (AMO)',
  manifest,
  path.join(DIST, `scrollselect-firefox-v${manifest.version}.zip`)
);
