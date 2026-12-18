# R05 Asset units

R05 checks asset units beside each amount. In these examples the asset codes are part of the quoted values. The decimal digits alone do not identify what the fee costs.

| English source | Japanese draft | Finding |
| --- | --- | --- |
| Recipient gets: 24.50 USDC | 受取額：24.50 USD | Asset changed |
| Estimated fee: 0.0004 ETH | 手数料（概算）：0.0004 USDC | Fee unit changed |
| Estimated fee: 0.0004 ETH | 手数料（概算）：0.0004 | Unit missing, review under R07 |

The last line needs context. A clear unit in the same field can supply the missing evidence. A nearby amount in another field cannot establish it.

送金額と手数料の単位は別々に確認する。USDCとUSDは文字列が似ていても区別が必要で、換算条件のない画面から別の単位での金額を推定することはできない。
