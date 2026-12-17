# KentBildir · WP3

Satırlar hakem uzlaşısını, sütunlar tahmini gösterir. Hücreler adet / satır toplamı ve satır yüzdesidir.
İlk hakem uyumu = 20/30 (%66,67)
LLM kapsamı = 30/30 (%100,00). Yerel kurala dönüş sayısı = 0.
Gerçek yükseklerde LLM kapsamı = 9/9 (%100,00)

## Yerel kural (n = 30)

| Gerçek / Tahmin | Rutin | Orta | Yüksek |
|---|---:|---:|---:|
| Rutin | 10/11 (%90,91) | 0/11 (%0,00) | 1/11 (%9,09) |
| Orta | 0/10 (%0,00) | 10/10 (%100,00) | 0/10 (%0,00) |
| Yüksek | 0/9 (%0,00) | 2/9 (%22,22) | 7/9 (%77,78) |

- High recall = 7/9 (%77,78)
- High precision = 7/8 (%87,50)

## LLM · gemini-3.5-flash-lite (n = 30)

| Gerçek / Tahmin | Rutin | Orta | Yüksek |
|---|---:|---:|---:|
| Rutin | 11/11 (%100,00) | 0/11 (%0,00) | 0/11 (%0,00) |
| Orta | 7/10 (%70,00) | 2/10 (%20,00) | 1/10 (%10,00) |
| Yüksek | 0/9 (%0,00) | 0/9 (%0,00) | 9/9 (%100,00) |

- High recall = 9/9 (%100,00)
- High precision = 9/10 (%90,00)
