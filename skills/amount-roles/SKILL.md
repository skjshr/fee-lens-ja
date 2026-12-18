# R01 Amount roles

R01 checks amount roles in a fictional English and Japanese transfer preview. The transfer amount is the starting figure. The recipient amount is what reaches the other person. A label determines which figure a reader will rely on.

| English field | Japanese label | Example |
| --- | --- | --- |
| You send | 送金額 | 24.50 USDC |
| Recipient gets | 受取額 | 24.30 USDC |

Swapping the values to “受取額：24.50 USDC” and “送金額：24.30 USDC” preserves both numbers and reverses their meaning. A search for missing numbers alone would pass it.

送金額は送り出す金額、受取額は相手に届く金額。この例では、受取額を24.50 USDCと書くと、相手に0.20 USDC多く届くと伝わる。両方の金額が同じ場合も、見出しが誰の金額を指すかは独立した確認項目になる。
