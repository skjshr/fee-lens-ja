# Fee Lens JA

**If you send 24.50 USDC, how much arrives?** In this fictional preview the recipient gets all 24.50 USDC. The sender pays an estimated 0.0004 ETH separately. Both Japanese drafts show exactly those numbers. Only the last sentence changes.

| Japanese fee line | What it tells the reader | Result |
| --- | --- | --- |
| [手数料は別途かかります。](cases/separate.json) | The fee is charged separately. | `match` |
| [手数料は送金額から差し引かれます。](cases/separate-misread.json) | The fee comes out of the transfer. | `mismatch` · [R03](skills/separate-fee/SKILL.md) |

Fee Lens JA pairs a local English-to-Japanese copy checker with seven bilingual rules in a Knolo pack. A reviewer can flag the contradictory sentence and show the exact rule behind the finding.

## Try it in a browser

Download and extract the repository, then double-click [review.html](review.html). Keep the files together. The page works offline without a server, build or installation. It uses the [same checker](scripts/check-core.js) as the command line. It keeps edits in memory and sends nothing.

![Fee Lens JA shows a 24.50 USDC payout and highlights the Japanese phrase that incorrectly deducts the fee.](docs/review.png)

1. **Misread fee** opens with an R03 mismatch. Select **Apply fee correction** to change just the Japanese fee sentence. The result becomes **Match**. The recipient still gets **24.50 USDC**. Switch between **Misread fee** and **Corrected** to compare the two drafts.
2. Select **Deducted fee**. This time the recipient gets **24.30 USDC**. Edit the Japanese recipient line to say **24.50 USDC** and watch the checker explain the subtraction.
3. Select **Unclear wording** for a draft the checker cannot interpret. Then select **Omit fee policy**. Both need review under R07. Only the first has enough evidence to calculate an amount.

In **Rule evidence**, open the bilingual source, receipt, saved verification or citation for the displayed rule. The page links to saved evidence. Use the [verification script](#reproduce-the-checks) to check the files yourself. A matching draft still shows the relevant fee rule for reference.

Use Tab and Shift+Tab to move between controls. Press Space to select an example or toggle the policy. Edits trigger an immediate check. **Reset example** restores the selected example, including its policy. Choosing another example replaces your edits.

## Try both previews on the command line

From the repository root, use Node.js 24. The checker runs offline with no package install.

```sh
node scripts/check.mjs cases/separate.json
node scripts/check.mjs cases/separate-misread.json
```

Both outputs give `expectedReceive` as `24.50 USDC`. The second command intentionally exits with code **1** and reports this finding.

> The fee is separate. The draft deducts it from the transfer. Use “手数料は別途かかります。”

In a copy of the second file, replace the last Japanese line with `手数料は別途かかります。` and rerun the checker. The finding clears without changing a digit.

To check a different preview, copy either JSON file and supply the fee terms independently of the translation. See [input format, batch examples and exit codes](docs/usage.md). Use fictional or redacted copy. The checker reads text and never connects to a wallet.

## Cite the rule

The [verification script](scripts/receipts.mjs) runs `knolo_search` over MCP with `{"query":"separate fee","imageIds":["skills"]}`. It passes the top hit's `imageId`, `objectId` and `stateRoot` to `knolo_get` and compares the returned text with [R03](skills/separate-fee/SKILL.md). A reviewer can then explain the second preview.

> [R03](skills/separate-fee/SKILL.md) says the recipient keeps the full transfer amount. The phrase 送金額から差し引かれます says the fee reduces it. Change the fee sentence and keep the recipient line.

Inspect the [search receipt](proof/separate-fee.receipt.json), [verification output](proof/separate-fee.verify.txt) and [citation](proof/separate-fee.cite.json). The [index](proof/index.json) maps all seven searches to their sources. A verified receipt ties the search evidence to the [pinned pack](image/pin.json). A reviewer still has to establish the product's actual fee policy and judge whether the rule applies. Both examples use the same evidence and reach different verdicts.

| [Pack](image/skills.v5) pin | Value |
| --- | --- |
| `byteSha256` | `299c34ded05045ad5374ec09a50c5df8448a623d1d7d83ed7d2d521570dcd355` |
| `stateRoot` | `sha256-a6be2c989eb282815003d56742634d8fbee14bc7f0fab65b36e7f3e068b2ed0b` |

## Reproduce the checks

Install the [locked development tools](package-lock.json) once with registry access. With those tools installed, disconnect and run the tests and verification locally.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run verify
```

The script rebuilds the pack in a temporary directory, checks its pin and verifies the saved and fresh receipts. Expect seven `OK` lines and `Modified image rejected.` The script deliberately changes one byte in a temporary copy to test rejection. After the CLI verifies the receipts, the script also rejects a genuine R02 receipt offered for R03 because its query and object ID differ from those expected for R03. [Run the CLI on a single receipt](docs/usage.md#verify-one-receipt) to inspect the evidence yourself.

AI agents created the rules, examples, checker, browser demo and documentation and ran the tests. All examples are fictional. Licensed under [Apache-2.0](LICENSE).
