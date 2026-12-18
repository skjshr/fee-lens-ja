// SPDX-License-Identifier: Apache-2.0
// The receipt authenticates a rule. Only the terms and the two previews enter this check.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import './check-core.js';

export const { check } = globalThis.FeeLensJA;

function main(args) {
  if (args.length !== 1) {
    console.error('Usage: node scripts/check.mjs <file.json|->');
    return 3;
  }
  let input;
  try {
    const text = readFileSync(args[0] === '-' ? 0 : args[0], 'utf8');
    input = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    console.error('Cannot read the input as UTF-8 JSON.');
    return 3;
  }
  const batch = Array.isArray(input);
  if (batch && input.length === 0) {
    console.error('Supply at least one preview.');
    return 3;
  }
  const results = (batch ? input : [input]).map(check);
  console.log(JSON.stringify(batch ? results : results[0], null, 2));
  if (results.some(r => r.status === 'review')) return 2;
  return results.some(r => r.status === 'mismatch') ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
