# R04 Estimate certainty

R04 checks estimate certainty for the fee field. “Estimated fee” describes a provisional charge. “Fixed fee” states that the charge has been set. The two labels make different promises even at identical values.

| Source | Faithful example | Changed meaning |
| --- | --- | --- |
| Estimated fee | 手数料（概算） | 手数料（確定） |
| Fixed fee | 手数料（確定） | 手数料（概算） |

“手数料（概算）：0.0004 ETH” marks the fee as approximate. Moving the qualifier to the recipient line changes which number the reader can rely on.

「概算」は対象の項目に結び付く。「手数料：0.0004 ETH」だけの表示から、確定済みかどうかは判断できない。この場合はR07の要確認に当たる。
