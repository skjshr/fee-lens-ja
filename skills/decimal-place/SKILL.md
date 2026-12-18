# R06 Decimal place

R06 catches a decimal place shift by comparing exact amounts in the same asset. At four decimal places, 0.0004 ETH represents 4 units of 0.0001 ETH. The string “0.004 ETH” represents 40 of those units.

“Estimated fee: 0.0004 ETH” translated as “手数料（概算）：0.004 ETH” makes the fee ten times larger. Both the asset and the estimate qualifier survived the translation. A power-of-ten ratio flags a possible shift. It cannot explain why the difference occurred.

Trailing zeros can change formatting without changing value. For example, 24.50 and 24.5 name the same quantity. A separate display requirement may still specify two places.

「24.50」と「245.0」は同じ数字が同じ順番で並ぶ。小数点を取り除いて比べると、10倍の差を見落とす。丸める前に単位と小数点の位置をそろえると、差の大きさが分かる。
