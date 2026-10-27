import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../apps/api/src/origins.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { webOrigins } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);

test('development accepts the equivalent loopback hostname, preserving port and scheme', () => {
  assert.deepEqual(webOrigins('http://localhost:3000', false), [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  assert.deepEqual(webOrigins('http://127.0.0.1:3001', false), [
    'http://127.0.0.1:3001',
    'http://localhost:3001',
  ]);
});
test('production and external origins are never expanded', () => {
  assert.deepEqual(webOrigins('http://localhost:3000', true), ['http://localhost:3000']);
  assert.deepEqual(webOrigins('https://qolym.example', false), ['https://qolym.example']);
  assert.deepEqual(webOrigins('https://localhost.attacker.test', false), [
    'https://localhost.attacker.test',
  ]);
});
