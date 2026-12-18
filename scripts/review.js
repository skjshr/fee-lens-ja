// SPDX-License-Identifier: Apache-2.0
(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const draft = get('draft');
  const withhold = get('withhold');
  const separate = '手数料は別途かかります。';
  const deducted = '手数料は送金額から差し引かれます。';

  // Keep the four fixtures local. Browsers restrict JSON reads from file://.
  const correct = {
    id: 'separate',
    terms: { mode: 'separate', certainty: 'estimate' },
    en: 'You send: 24.50 USDC\nRecipient gets: 24.50 USDC\nEstimated fee: 0.0004 ETH\nFee charged separately.',
    ja: '送金額：24.50 USDC\n受取額：24.50 USDC\n手数料（概算）：0.0004 ETH\n' + separate,
    basis: '0.0004 ETH paid separately',
  };
  const examples = {
    'separate-misread': { ...correct, id: 'separate-misread', ja: correct.ja.replace(separate, deducted) },
    separate: correct,
    deducted: {
      id: 'deducted',
      terms: { mode: 'deducted', certainty: 'fixed' },
      en: 'You send: 24.50 USDC\nRecipient gets: 24.30 USDC\nFixed fee: 0.20 USDC\nFee deducted from transfer.',
      ja: '送金額：24.50 USDC\n受取額：24.30 USDC\n手数料（確定）：0.20 USDC\n' + deducted,
      basis: '24.50 USDC − 0.20 USDC',
    },
    unknown: {
      id: 'unclear-fee-treatment',
      terms: { mode: 'separate', certainty: 'fixed' },
      en: 'You send: 12.00 DAI\nRecipient gets: 12.00 DAI\nFixed fee: 0.05 DAI\nFee charged separately.',
      ja: '送金額：12.00 DAI\n受取額：12.00 DAI\n手数料（確定）：0.05 DAI\n手数料は精算時に処理されます。',
      basis: '0.05 DAI paid separately',
    },
  };
  const rules = {
    R01: ['amount-roles', 'Amount roles'],
    R02: ['deducted-fee', 'Deducted fee'],
    R03: ['separate-fee', 'Separate fee'],
    R04: ['estimate-certainty', 'Estimate certainty'],
    R05: ['asset-units', 'Asset units'],
    R06: ['decimal-place', 'Decimal place'],
    R07: ['evidence-gap', 'Evidence gap'],
  };
  let selected;

  function evidenceRow(id) {
    const [slug, title] = rules[id];
    const row = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = id + ' · ' + title;
    row.append(name);
    const prefix = 'proof/' + slug;
    for (const [label, href] of [
      ['Source', 'skills/' + slug + '/SKILL.md'],
      ['Receipt', prefix + '.receipt.json'],
      ['Verification', prefix + '.verify.txt'],
      ['Citation', prefix + '.cite.json'],
    ]) {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = label;
      link.setAttribute('aria-label', id + ' ' + label + ' (opens a local file)');
      link.target = '_blank';
      link.rel = 'noopener';
      row.append(link);
    }
    return row;
  }

  function review() {
    const { id, terms, en, basis } = examples[selected];
    const result = FeeLensJA.check({ id, terms: withhold.checked ? {} : terms, en, ja: draft.value });
    const isSeparate = terms.mode === 'separate';
    const method = isSeparate ? 'Paid separately' : 'Deducted from transfer';
    get('terms').textContent = withhold.checked ? 'Missing' :
      method + (terms.certainty === 'estimate' ? ' · Estimated' : ' · Fixed');
    get('amount').textContent = result.expectedReceive ?? 'Unknown';
    get('basis').textContent = result.expectedReceive ? basis : 'Confirm the fee policy first';
    get('verdict').dataset.status = result.status;
    get('status').textContent = { match: 'Match', mismatch: 'Mismatch', review: 'Needs review' }[result.status];
    get('jump').textContent = get('status').textContent + ' · View result ↑';
    const findings = get('findings');
    findings.replaceChildren();
    for (const { rule, message } of result.findings) {
      const p = document.createElement('p');
      findings.append(p);
      p.textContent = rule + ' · ' + message;
      if (rule === 'R03' || rule === 'R02') {
        p.textContent = rule + ' · ' + message.split(' Use “')[0];
        const change = document.createElement('div');
        change.className = 'change';
        const original = document.createElement('del');
        original.textContent = isSeparate ? deducted : separate;
        const replacement = document.createElement('ins');
        replacement.textContent = isSeparate ? separate : deducted;
        original.lang = replacement.lang = 'ja';
        change.append('Draft', original, 'Use', replacement);
        findings.append(change);
      }
    }
    if (!result.findings.length) {
      const p = document.createElement('p');
      p.textContent = isSeparate
        ? 'The recipient gets the full transfer. The Japanese draft agrees that the sender pays the fee separately.'
        : 'The Japanese draft shows the amount left after the fixed fee is deducted.';
      findings.append(p);
    }
    get('fix').hidden = !result.rules.includes(isSeparate ? 'R03' : 'R02');
    // The checker reports only issues. Show the applicable fee rule even after a repair.
    const ids = result.rules.length ? result.rules : [isSeparate ? 'R03' : 'R02'];
    get('evidence').replaceChildren(...ids.map(evidenceRow));
  }

  function load(name) {
    selected = name;
    const example = examples[name];
    for (const key of Object.keys(examples)) get(key).setAttribute('aria-pressed', String(key === name));
    withhold.checked = false;
    get('source').textContent = example.en;
    draft.value = example.ja;
    review();
  }

  for (const key of Object.keys(examples)) get(key).addEventListener('click', () => load(key));
  get('reset').addEventListener('click', () => load(selected));
  get('fix').addEventListener('click', () => {
    const isSeparate = examples[selected].terms.mode === 'separate';
    draft.value = isSeparate ? draft.value.replace(deducted, separate) : draft.value.replace(separate, deducted);
    review();
    get('status').focus({ preventScroll: true });
  });
  draft.addEventListener('input', review);
  withhold.addEventListener('change', review);
  load('separate-misread');
})();
