import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildImageRequestBody } from './image-gen.js';

test('buildImageRequestBody usa el modelo y calidad low por defecto', () => {
  const body = buildImageRequestBody('un gato');
  assert.equal(body.model, 'gpt-image-2.5-flare');
  assert.equal(body.prompt, 'un gato');
  assert.equal(body.quality, 'low');
  assert.equal(body.size, '1024x1024');
});

test('buildImageRequestBody respeta size y quality', () => {
  const body = buildImageRequestBody('un gato', { size: '1536x1024', quality: 'high' });
  assert.equal(body.size, '1536x1024');
  assert.equal(body.quality, 'high');
});
