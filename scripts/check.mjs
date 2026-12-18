// SPDX-License-Identifier: Apache-2.0
// The receipt authenticates a rule. Only the terms and the two previews enter this check.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const labels = {
  en: {
    'You send': 'send', 'Recipient gets': 'receive',
    'Estimated fee': 'estimate', 'Fixed fee': 'fixed',
  },
  ja: {
    '送金額': 'send', '受取額': 'receive',
    '手数料(概算)': 'estimate', '手数料(確定)': 'fixed',
  },
};

const methods = {
  en: { 'Fee charged separately.': 'separate', 'Fee deducted from transfer.': 'deducted' },
  ja: {
    '手数料は別途かかります。': 'separate',
    '手数料は送金額から差し引かれます。': 'deducted',
  },
};

// Never parse money as a JS Number. Keep the precision of the original quote.
function money(text) {
  const parts = /^(0|[1-9][0-9]{0,35})(?:\.([0-9]{1,18}))? ([A-Z][A-Z0-9]{1,11})$/.exec(text);
  if (!parts) return null;
  const [, whole, fraction = '', asset] = parts;
  return { units: BigInt(whole + fraction), scale: fraction.length, asset };
}

function format({ units, scale, asset }) {
  const digits = units.toString().padStart(scale + 1, '0');
  const number = scale ? digits.slice(0, -scale) + '.' + digits.slice(-scale) : digits;
  return number + ' ' + asset;
}

function atScale(value, scale) {
  return value.units * 10n ** BigInt(scale - value.scale);
}

function parsePreview(text, language) {
  if (typeof text !== 'string') return { error: 'Missing ' + language + ' preview.' };
  const fields = {};
  const rows = text.split(/\r\n?|\n/);
  for (const [i, raw] of rows.entries()) {
    // Narrow full-width ASCII only. Broad compatibility folding can silently turn ² into 2.
    const line = raw.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .replace(/[ \t　]+/g, ' ').replace(/^ | $/g, '');
    if (!line) continue;
    const location = language + ' line ' + (i + 1);
    if (Object.hasOwn(methods[language], line)) {
      if (fields.mode) return { error: location + ' repeats the fee method.' };
      fields.mode = methods[language][line];
      continue;
    }
    const match = /^([^:]+?) *: *([^:]+)$/.exec(line);
    if (!match || !Object.hasOwn(labels[language], match[1])) {
      return { error: location + ' uses an unsupported label or sentence.' };
    }
    const role = labels[language][match[1]];
    const isFee = role === 'estimate' || role === 'fixed';
    const key = isFee ? 'fee' : role;
    if (fields[key]) return { error: location + ' repeats the ' + key + ' field.' };
    fields[key] = money(match[2]);
    if (!fields[key]) return { error: location + ' needs a decimal amount and asset code.' };
    if (isFee) fields.certainty = role;
  }
  for (const key of ['send', 'receive', 'fee', 'mode']) {
    if (!fields[key]) return { error: language + ' preview is missing ' + key + '.' };
  }
  return fields;
}

function expectedAmount({ send, fee, mode }) {
  if (mode === 'separate') return send;
  if (send.asset !== fee.asset) return null;
  const scale = Math.max(send.scale, fee.scale);
  return { units: atScale(send, scale) - atScale(fee, scale), scale, asset: send.asset };
}

function compareMoney(role, expected, shown, calculation = '') {
  if (expected.asset !== shown.asset) {
    return { rule: 'R05', message: role + ' requires ' + expected.asset + ', found ' + shown.asset + '.' };
  }
  const scale = Math.max(expected.scale, shown.scale);
  const a = atScale(expected, scale);
  const b = atScale(shown, scale);
  if (a === b) return null;
  const [high, low] = a > b ? [a, b] : [b, a];
  const shifted = low !== 0n && high % low === 0n && /^10+$/.test(String(high / low));
  return {
    rule: shifted ? 'R06' : 'R01',
    message: role + ' should be ' + format(expected) + ', found ' + format(shown) + '.' + calculation,
  };
}

export function check(input) {
  const id = typeof input?.id === 'string' ? input.id : null;
  function result(status, expectedReceive, findings) {
    const rules = [...new Set(findings.map(f => f.rule))].sort();
    return { id, status, expectedReceive, rules, findings };
  }
  function review(message, amount = null) {
    return result('review', amount, [{ rule: 'R07', message }]);
  }

  // Establish a single defensible source amount before grading any Japanese text.
  const terms = input?.terms;
  if (!['separate', 'deducted'].includes(terms?.mode)) return review('Missing or unknown terms.mode.');
  if (!['estimate', 'fixed'].includes(terms.certainty)) return review('Missing or unknown terms.certainty.');
  const en = parsePreview(input.en, 'en');
  if (en.error) return review(en.error);
  if (terms.mode !== en.mode) return review('English fee method conflicts with terms.mode.');
  if (terms.certainty !== en.certainty) return review('English fee certainty conflicts with terms.certainty.');
  const amount = expectedAmount(en);
  if (!amount) return review('A deduction requires the transfer and fee to use the same asset.');
  if (amount.units <= 0n) return review('The recipient amount must be positive.');
  if (compareMoney('Recipient amount', amount, en.receive)) {
    return review('English recipient amount conflicts with the calculation of ' + format(amount) + '.');
  }
  const expected = format(amount);
  const ja = parsePreview(input.ja, 'ja');
  if (ja.error) return review(ja.error, expected);
  const calculation = en.mode === 'deducted'
    ? ' ' + format(en.send) + ' − ' + format(en.fee) + ' = ' + expected + '.'
    : ' A separate fee leaves the recipient amount unchanged.';
  const findings = [
    compareMoney('Transfer amount', en.send, ja.send),
    compareMoney('Recipient amount', amount, ja.receive, calculation),
    compareMoney('Fee', en.fee, ja.fee),
  ].filter(Boolean);
  if (ja.mode !== en.mode) {
    findings.push(en.mode === 'deducted'
      ? { rule: 'R02', message: 'The fee comes out of the transfer. The draft charges it separately. Use “手数料は送金額から差し引かれます。”' }
      : { rule: 'R03', message: 'The fee is separate. The draft deducts it from the transfer. Use “手数料は別途かかります。”' });
  }
  if (ja.certainty !== en.certainty) {
    findings.push({
      rule: 'R04',
      message: en.certainty === 'estimate'
        ? 'The draft promises a fixed fee. Keep the estimate label “手数料（概算）”.'
        : 'The draft calls a fixed fee an estimate. Use “手数料（確定）”.',
    });
  }
  return result(findings.length ? 'mismatch' : 'match', expected, findings);
}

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
