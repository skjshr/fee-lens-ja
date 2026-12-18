# Review a transfer preview

Work from the repository root. Start with a copy of [the example](../cases/separate.json) and enter the product's fee terms, the English preview and its Japanese translation separately. Keep credentials, addresses and customer records out of the file.

## Input

The checker reads UTF-8 JSON. Supply one object or a nonempty array of objects. The optional string `id` identifies the case in the result. This example deducts a fixed fee from the transfer.

```json
{
  "id": "deducted",
  "terms": { "mode": "deducted", "certainty": "fixed" },
  "en": "You send: 24.50 USDC\nRecipient gets: 24.30 USDC\nFixed fee: 0.20 USDC\nFee deducted from transfer.",
  "ja": "送金額：24.50 USDC\n受取額：24.30 USDC\n手数料（確定）：0.20 USDC\n手数料は送金額から差し引かれます。"
}
```

Save it as `preview.json` and run `node scripts/check.mjs preview.json`. You should see `match` with `expectedReceive` of `24.30 USDC`. Change just the Japanese recipient amount to `24.50` and rerun to see the error.

Use four lines in each language, in any order. Replace the example amounts and units with your own. Keep the labels and fee wording in the supported forms below.

| Field or term | English | Japanese |
| --- | --- | --- |
| Send amount | You send: 24.50 USDC | 送金額：24.50 USDC |
| Recipient amount | Recipient gets: 24.30 USDC | 受取額：24.30 USDC |
| `certainty: fixed` | Fixed fee: 0.20 USDC | 手数料（確定）：0.20 USDC |
| `certainty: estimate` | Estimated fee: 0.20 USDC | 手数料（概算）：0.20 USDC |
| `mode: deducted` | Fee deducted from transfer. | 手数料は送金額から差し引かれます。 |
| `mode: separate` | Fee charged separately. | 手数料は別途かかります。 |

Under [R02](../skills/deducted-fee/SKILL.md), deduct one fee in the same asset. Under [R03](../skills/separate-fee/SKILL.md), leave the full amount with the recipient and show the fee separately. No currency conversion is assumed. Keep the English amounts consistent with the supplied policy.

Use unsigned decimal amounts with up to 36 integer digits and 18 fractional digits. The English send and recipient amounts must be positive. A zero fee is valid. Omit grouping commas, exponents and extra leading zeros. Separate each amount from its asset code with a space. Codes use 2–12 uppercase letters or digits and begin with a letter. The checker normalizes full-width ASCII and horizontal spaces. It compares amounts using scaled integers, so `24.5` and `24.50` agree.

## Results

```sh
node scripts/check.mjs cases/examples.json
```

The [batch](../cases/examples.json) returns one match, five mismatches and three cases for review. Each output carries the case `id`, `status`, `expectedReceive` when known, `rules` and `findings`. Use `-` in place of a file path to read JSON from standard input.

| Exit | Status | Reviewer action |
| --- | --- | --- |
| 0 | `match` | The supported fields agree. Check the rendered screen separately. |
| 1 | `mismatch` | Inspect the cited difference in the Japanese preview and retest the correction. |
| 2 | `review` | Resolve the missing fact, unsupported wording or conflicting evidence before changing the translation. |
| 3 | Input error | Check the arguments, file path, JSON syntax and batch size. |

For a mixed batch, `review` takes precedence over `mismatch`. The checker cannot establish that a transfer settled or that either screen reflects a live system.

**A review applies to the entire preview.** An unsupported paraphrase, missing field or repeated line in either language yields only `review` under R07, even if another line has a wrong amount. Resolve the ambiguity and rerun to expose other differences.

For the transfer amount, recipient amount and fee, the checker compares units first. A change of unit yields R05 and skips the numeric comparison for that field. With matching units, a factor of ten, a hundred or another exact power of ten yields R06. Other numeric differences yield R01, including a fee changing from `0.0004 ETH` to `0.0005 ETH`.

### Follow a finding to its rule

| Example | Rule | What to inspect |
| --- | --- | --- |
| `gross-instead-of-net` | [R01](../skills/amount-roles/SKILL.md) | The draft repeats the send amount in the recipient field. |
| `deducted-as-separate` | [R02](../skills/deducted-fee/SKILL.md) | The draft adds a separate charge where the fee comes out of the transfer. |
| [`separate-misread` (standalone)](../cases/separate-misread.json) | [R03](../skills/separate-fee/SKILL.md) | The draft deducts a separate charge. |
| `estimate-promised` | [R04](../skills/estimate-certainty/SKILL.md) | An estimate became a fixed fee. |
| `fee-asset-changed` | [R05](../skills/asset-units/SKILL.md) | The number stayed the same but ETH became EURC. |
| `tenfold-fee` | [R06](../skills/decimal-place/SKILL.md) | A tenfold difference suggests a misplaced decimal point. |
| `source-conflicts-with-terms` | [R07](../skills/evidence-gap/SKILL.md) | The English source conflicts with the supplied fee policy. Confirm the policy before editing. |

## Verify one receipt

After the [development tools are installed](../README.md#reproduce-the-checks), use the local CLI to verify the receipt and display its citation.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify proof/separate-fee.receipt.json --pack image/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite proof/separate-fee.receipt.json --pack image/skills.v5
```

The [saved verification](../proof/separate-fee.verify.txt) reports `ok: true`, `integrity: record-and-replay` and `decision: allow`. That decision refers to the reader's access to the rule. The [citation](../proof/separate-fee.cite.json) records the bundle digest and pack pin. Compare `byteSha256` and `stateRoot` against a [pin](../image/pin.json) from a revision you trust. A copied pack and pin alone cannot authenticate the publisher.

To produce fresh evidence without replacing the saved files, run `node scripts/receipts.mjs --out new-evidence` with an unused directory name. Fresh receipts can have different identifiers. Review the query, top result and pack pin in the new `proof/index.json`.
