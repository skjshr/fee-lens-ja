// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { check } from '../scripts/check.mjs';

const root = new URL('../', import.meta.url);
const readCase = name => JSON.parse(readFileSync(new URL('cases/' + name + '.json', root), 'utf8'));
const separate = readCase('separate');
const misread = readCase('separate-misread');
const examples = readCase('examples');
const deducted = examples.find(item => item.id === 'deducted');

function assess(input, status, rule) {
  const result = check(input);
  assert.equal(result.status, status, input.id);
  if (rule) {
    assert.ok(result.rules.includes(rule), input.id + ' should cite ' + rule);
    assert.ok(result.findings.some(f => f.rule === rule && f.message.trim()));
  } else {
    assert.deepEqual(result.rules, []);
  }
  return result.expectedReceive;
}

test('same source, amounts and units, opposite instructions for the fee', () => {
  assert.deepEqual(misread.terms, separate.terms);
  assert.equal(misread.en, separate.en);
  const amounts = text => text.match(/\d+(?:\.\d+)? [A-Z]+/g);
  assert.deepEqual(amounts(misread.ja), amounts(separate.ja));
  assert.equal(assess(separate, 'match'), '24.50 USDC');
  assert.equal(assess(misread, 'mismatch', 'R03'), '24.50 USDC');
});

test('a deduction, a changed promise and insufficient evidence have distinct outcomes', () => {
  const expected = {
    'deducted': ['match'],
    'gross-instead-of-net': ['mismatch', 'R01'],
    'deducted-as-separate': ['mismatch', 'R02'],
    'estimate-promised': ['mismatch', 'R04'],
    'fee-asset-changed': ['mismatch', 'R05'],
    'tenfold-fee': ['mismatch', 'R06'],
    'unclear-fee-treatment': ['review', 'R07'],
    'missing-mode': ['review', 'R07'],
    'source-conflicts-with-terms': ['review', 'R07'],
  };
  assert.deepEqual(examples.map(x => x.id).sort(), Object.keys(expected).sort());
  for (const item of examples) assess(item, ...expected[item.id]);
  assert.equal(check(deducted).expectedReceive, '24.30 USDC');
});

test('field labels matter even if the same two numbers are still present', () => {
  const ja = deducted.ja.replace('送金額', '受取額').replace('受取額：24.30', '送金額：24.30');
  assess({ ...deducted, ja }, 'mismatch', 'R01');
  assess({ ...deducted, ja: deducted.ja.replace('24.30', '24.10') }, 'mismatch', 'R01');
});

test('a separate fee in the transfer asset leaves the recipient amount intact', () => {
  const en = separate.en.replace('0.0004 ETH', '0.20 USDC');
  const ja = separate.ja.replace('0.0004 ETH', '0.20 USDC');
  assert.equal(assess({ ...separate, en, ja }, 'match'), '24.50 USDC');
});

test('compare a fee only when the unit is known and the preview is readable', () => {
  for (const [fee, status, rule] of [
    ['0.0005 ETH', 'mismatch', 'R01'],
    ['0.004 ETH', 'mismatch', 'R06'],
    ['0.004 USDC', 'mismatch', 'R05'],
    ['0.004 USDC\n別の手数料がかかる場合があります。', 'review', 'R07'],
  ]) {
    const ja = separate.ja.replace('0.0004 ETH', fee);
    const result = check({ ...separate, ja });
    assert.equal(result.status, status);
    assert.deepEqual(result.rules, [rule]);
    assert.equal(result.expectedReceive, '24.50 USDC');
  }
});

test('a reversed layout, full-width digits and trailing zeroes preserve the amount', () => {
  const ja = deducted.ja.split('\n').reverse().join('\n')
    .replace('24.50 USDC', '２４．５　ＵＳＤＣ').replace('0.20', '0.200');
  assess({ ...deducted, ja }, 'match');
});

test('a one-unit difference at 18 decimal places survives a large balance', () => {
  const requested = '9007199254740993';
  const net = '9007199254740992.999999999999999999';
  const fee = '0.000000000000000001';
  const change = text => text.replace('24.50', requested).replace('24.30', net).replace('0.20', fee);
  const input = { ...deducted, en: change(deducted.en), ja: change(deducted.ja) };
  assert.equal(assess(input, 'match'), net + ' USDC');
  assess({ ...input, ja: input.ja.replace(net, requested) }, 'mismatch', 'R01');
});

test('unknown syntax, missing units and repeated fields require clarification', () => {
  for (const ja of [
    separate.ja.replace('（概算）', ''),
    separate.ja.replace(' ETH', ''),
    separate.ja.replace('0.0004', '4e-4'),
    separate.ja.replace('0.0004', '0.000④'),
    separate.ja + '\n受取額：24.51 USDC',
  ]) assess({ ...separate, ja }, 'review', 'R07');
});

test('invalid source arithmetic cannot be used to condemn the translation', () => {
  for (const en of [
    deducted.en.replace('0.20 USDC', '0.20 ETH'),
    deducted.en.replace('24.30', '24.31'),
    deducted.en.replace('24.30', '0.00').replace('0.20', '24.50'),
  ]) assert.equal(assess({ ...deducted, en }, 'review', 'R07'), null);
});

test('CLI keeps input shape and separates mismatch, review and unreadable input', () => {
  for (const [name, exit] of [['separate', 0], ['separate-misread', 1], ['examples', 2], ['absent', 3]]) {
    const run = spawnSync(process.execPath, ['scripts/check.mjs', 'cases/' + name + '.json'],
      { cwd: root, encoding: 'utf8' });
    assert.equal(run.status, exit, name);
    if (exit === 3) continue;
    const output = JSON.parse(run.stdout);
    if (name === 'examples') assert.deepEqual(output.map(x => x.id), examples.map(x => x.id));
    else assert.equal(output.id, name);
  }
});
