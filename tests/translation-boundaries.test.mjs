// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { check } from '../scripts/check.mjs';

const preview = JSON.parse(readFileSync(new URL('../cases/separate.json', import.meta.url), 'utf8'));

test('nonbreaking spaces may bind a currency to its amount but cannot join digits', () => {
  for (const space of ['\u00a0', '\u202f']) {
    const en = preview.en.replace('0.0004 ETH', `0.0004${space}ETH`);
    const ja = preview.ja.replace('受取額：24.50 USDC', `受取額：24.50${space}USDC`);
    assert.equal(check({ ...preview, en, ja }).status, 'match');

    const split = ja.replace('受取額：24.50', `受取額：2${space}4.50`);
    const result = check({ ...preview, en, ja: split });
    assert.equal(result.status, 'review');
    assert.deepEqual(result.rules, ['R07']);
  }
});

test('a waived fee still has a payment method and a certainty label', () => {
  const waived = {
    ...preview,
    terms: { ...preview.terms, certainty: 'fixed' },
    en: preview.en.replace('Estimated fee: 0.0004', 'Fixed fee: 0'),
    ja: preview.ja.replace('（概算）：0.0004', '（確定）：０．００'),
  };
  assert.equal(check(waived).status, 'match');

  const ja = waived.ja.replace('確定', '概算')
    .replace('手数料は別途かかります。', '手数料は送金額から差し引かれます。');
  const result = check({ ...waived, ja });
  assert.equal(result.status, 'mismatch');
  assert.deepEqual(result.rules, ['R03', 'R04']);
});

test('a recipient currency error does not hide a hundredfold fee understatement', () => {
  const ja = preview.ja.replace('受取額：24.50 USDC', '受取額：245 USD')
    .replace('0.0004 ETH', '0.000004 ETH');
  const result = check({ ...preview, ja });
  assert.equal(result.status, 'mismatch');
  assert.deepEqual(result.rules, ['R05', 'R06']);
  assert.equal(result.findings.length, 2);

  const feeFixed = ja.replace('0.000004 ETH', '0.0004 ETH');
  assert.deepEqual(check({ ...preview, ja: feeFixed }).rules, ['R05']);
});

test('a stale fixed-fee row alongside an estimate blocks edits until the evidence is clear', () => {
  const ja = preview.ja.replace('受取額：24.50', '受取額：24.10');
  const ambiguous = check({ ...preview, ja: ja + '\n手数料（確定）：0.0004 ETH' });
  assert.equal(ambiguous.status, 'review');
  assert.deepEqual(ambiguous.rules, ['R07']);
  assert.equal(ambiguous.expectedReceive, '24.50 USDC');

  const clarified = check({ ...preview, ja });
  assert.equal(clarified.status, 'mismatch');
  assert.deepEqual(clarified.rules, ['R01']);
});
