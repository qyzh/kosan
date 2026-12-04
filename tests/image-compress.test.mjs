import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTargetDimensions,
  compressImage,
  formatByteSize,
  formatOptimizationNote,
  getCompressionPolicy,
  normalizeCompressedFilename,
  shouldCompressImage,
  shouldKeepOriginalFile,
} from '../src/lib/image-compress.ts';

test('compression presets define expected HD-preserving dimensions and quality', () => {
  assert.deepEqual(getCompressionPolicy('ticket'), {
    maxEdge: 1920,
    quality: 0.85,
    preferredMimeType: 'image/webp',
    fallbackMimeType: 'image/jpeg',
  });
  assert.deepEqual(getCompressionPolicy('document'), {
    maxEdge: 1920,
    quality: 0.85,
    preferredMimeType: 'image/webp',
    fallbackMimeType: 'image/jpeg',
  });
  assert.deepEqual(getCompressionPolicy('avatar'), {
    maxEdge: 512,
    quality: 0.82,
    preferredMimeType: 'image/webp',
    fallbackMimeType: 'image/jpeg',
  });
});

test('shouldCompressImage accepts raster photos and skips GIF, PDF, SVG, and non-raster files', () => {
  assert.equal(shouldCompressImage({ name: 'photo.jpg', type: 'image/jpeg' }), true);
  assert.equal(shouldCompressImage({ name: 'scan.PNG', type: 'image/png' }), true);
  assert.equal(shouldCompressImage({ name: 'receipt.webp', type: 'image/webp' }), true);
  assert.equal(shouldCompressImage({ name: 'fallback.jpeg', type: '' }), true);

  assert.equal(shouldCompressImage({ name: 'anim.gif', type: 'image/gif' }), false);
  assert.equal(shouldCompressImage({ name: 'renamed.gif', type: 'image/jpeg' }), false);
  assert.equal(shouldCompressImage({ name: 'invoice.pdf', type: 'application/pdf' }), false);
  assert.equal(shouldCompressImage({ name: 'doc.pdf', type: '' }), false);
  assert.equal(shouldCompressImage({ name: 'diagram.svg', type: 'image/svg+xml' }), false);
  assert.equal(shouldCompressImage({ name: 'notes.txt', type: 'text/plain' }), false);
});

test('calculateTargetDimensions scales down proportionally above maxEdge and never upscales', () => {
  assert.deepEqual(calculateTargetDimensions(3840, 2160, 1920), {
    width: 1920,
    height: 1080,
    resized: true,
  });
  assert.deepEqual(calculateTargetDimensions(2400, 3200, 1920), {
    width: 1440,
    height: 1920,
    resized: true,
  });
  assert.deepEqual(calculateTargetDimensions(1024, 1024, 512), {
    width: 512,
    height: 512,
    resized: true,
  });

  // Never upscale smaller or exact-edge images
  assert.deepEqual(calculateTargetDimensions(1920, 1080, 1920), {
    width: 1920,
    height: 1080,
    resized: false,
  });
  assert.deepEqual(calculateTargetDimensions(800, 600, 1920), {
    width: 800,
    height: 600,
    resized: false,
  });
  assert.deepEqual(calculateTargetDimensions(320, 320, 512), {
    width: 320,
    height: 320,
    resized: false,
  });
});

test('normalizeCompressedFilename replaces extensions cleanly when MIME changes', () => {
  assert.equal(normalizeCompressedFilename('ktp.jpg', 'image/webp'), 'ktp.webp');
  assert.equal(normalizeCompressedFilename('receipt.JPEG', 'image/webp'), 'receipt.webp');
  assert.equal(normalizeCompressedFilename('my.photo.png', 'image/jpeg'), 'my.photo.jpg');
  assert.equal(normalizeCompressedFilename('scan', 'image/webp'), 'scan.webp');
  assert.equal(normalizeCompressedFilename('  ', 'image/webp'), 'image.webp');
});

test('shouldKeepOriginalFile prevents size bloat when compressed output is >= original', () => {
  assert.equal(shouldKeepOriginalFile(1000, 999), false);
  assert.equal(shouldKeepOriginalFile(1000, 1000), true);
  assert.equal(shouldKeepOriginalFile(1000, 1250), true);
  assert.equal(shouldKeepOriginalFile(1000, 0), true);
});

test('compressImage falls back gracefully in Node without browser DOM/Canvas', async () => {
  const original = new File([new Uint8Array(128)], 'ktp.jpg', { type: 'image/jpeg' });
  const result = await compressImage(original, 'document');
  assert.equal(result.file, original);
  assert.equal(result.compressed, false);
  assert.equal(result.originalBytes, 128);
  assert.equal(result.outputBytes, 128);
  assert.equal(result.reason, 'environment-unavailable');

  const pdf = new File([new Uint8Array(64)], 'doc.pdf', { type: 'application/pdf' });
  const pdfResult = await compressImage(pdf, 'document');
  assert.equal(pdfResult.file, pdf);
  assert.equal(pdfResult.reason, 'unsupported-type');
});

test('formatByteSize formats bytes, kilobytes, and megabytes', () => {
  assert.equal(formatByteSize(500), '500 B');
  assert.equal(formatByteSize(15360), '15 KB');
  assert.equal(formatByteSize(2 * 1024 * 1024), '2.0 MB');
});

test('formatOptimizationNote summarizes savings only when output is smaller', () => {
  assert.equal(
    formatOptimizationNote({ compressed: true, originalBytes: 2 * 1024 * 1024, outputBytes: 300 * 1024 }),
    'optimized 2.0 MB → 300 KB'
  );
  assert.equal(
    formatOptimizationNote({ compressed: false, originalBytes: 1024, outputBytes: 1024 }),
    null
  );
  assert.equal(
    formatOptimizationNote({ compressed: true, originalBytes: 1024, outputBytes: 1024 }),
    null
  );
});
