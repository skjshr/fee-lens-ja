# R02 Deducted fee

R02 applies when the source defines a deducted fee in the transfer asset. In this model there is one deduction and no conversion. The recipient gets the starting amount minus the fee, exactly once.

“Fee deducted from transfer.” corresponds to “手数料は送金額から差し引かれます。” For a transfer of 24.50 USDC and a fee of 0.20 USDC, the two-place calculation is 2450 minus 20, or 2430. The display reads “受取額：24.30 USDC”.

“手数料は別途かかります。” contradicts the source even if the numbers still look right. A double deduction would instead give “受取額：24.10 USDC”, a wrong recipient value under R01.

同じ通貨でも、手数料の引き方は表示額だけでは決まらない。原文の「差し引く」に対応する文言と、差し引いた後の金額の両方が判定の根拠になる。
