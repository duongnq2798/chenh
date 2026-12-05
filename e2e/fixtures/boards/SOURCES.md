# Real board fixtures

Three screenshots of public gold price pages, taken by the project owner on 5 Dec 2026 (UTC+7), cropped for the
emulator OCR report (`e2e/fakewallet.sh`, section "OCR on real boards") and transcribed for the offline parser test
(`features/scan/parse-board.boards.test.ts`). Both read the expected values from `expected.json`.

These are **test data only**. They are never bundled into the app, never shown in it, and never signed or reported:
the e2e OCR section stops at Confirm and backs out. They were cropped so that no logo or brand mark is kept (we have
no right to reuse those, and the parser must not lean on them); prices, row names, column heads, unit lines and update
times are kept exactly as published. Resolution is the source's (crop only, no scaling).

## sjc-web-2026-12-05.png (1919 x 953)

- Source: sjc.com.vn/gia-vang-online, in a desktop browser.
- Capture time: the image shows none; sent by the owner 5 Dec 2026 11:46 UTC+7.
- Cropped: the browser bar at the top (rows 0-48 of the source: address bar, extensions, profile). The table shows no
  logo, so nothing else was covered. The last row (NỮ TRANG 41,7%) is cut at the bottom edge in the source as well.
- Prices in đồng per lượng (full numbers, comma thousands separators), columns MUA / BÁN:

| Row                                      | MUA         | BÁN         |
| ---------------------------------------- | ----------- | ----------- |
| VÀNG SJC 1L, 10L, 1KG                    | 134,000,000 | 138,000,000 |
| VÀNG SJC 5 CHỈ                           | 134,000,000 | 138,020,000 |
| VÀNG SJC 0.5 CHỈ, 1 CHỈ, 2 CHỈ           | 134,000,000 | 138,030,000 |
| VÀNG NHẪN SJC 99,99% 1 CHỈ, 2 CHỈ, 5 CHỈ | 133,800,000 | 137,800,000 |
| VÀNG NHẪN SJC 99,99% 0.5 CHỈ, 0.3 CHỈ    | 133,800,000 | 137,900,000 |
| NỮ TRANG 99,99%                          | 133,300,000 | 137,300,000 |
| NỮ TRANG 99%                             | 128,941,000 | 135,941,000 |
| NỮ TRANG 75%                             | 93,335,000  | 103,135,000 |
| NỮ TRANG 68%                             | 83,723,000  | 93,523,000  |
| NỮ TRANG 61%                             | 74,111,000  | 83,911,000  |
| NỮ TRANG 58,3%                           | 70,404,000  | 80,204,000  |
| NỮ TRANG 41,7%                           | 47,610,000  | 57,410,000  |

- Expected on Confirm: per lượng, thousand toggle off. SJC 134,000,000 / 138,000,000 (the first SJC row; the 5 CHỈ
  and small-bar rows are duplicates and must not win), ring 133,800,000 / 137,800,000 (first NHẪN row); by purity also
  24K 133,300,000 / 137,300,000 (NỮ TRANG 99,99%) and 18K 93,335,000 / 103,135,000 (NỮ TRANG 75%). The 99%, 68%, 61%,
  58,3% and 41,7% rows are none of the app's four kinds.

## btmc-table-2026-12-05-1000.png (1170 x 430)

- Source: btmc.vn, the gold and silver price tables side by side.
- Capture time on the image: gold table "Cập nhật lúc 05/12/2026 10:00"; silver table "Cập nhật lúc 05/12/2026 09:29".
- Cropped: the site navigation strip and an advert above the tables (source rows 0-35), the page below them, and a
  margin left and right (crop box 95,36 - 1265,466 of the source).
- Covered with the surrounding colour: the BTMC "B" logo in both table headers, the gold table's brand column (the
  "Vàng Rồng Thăng Long" brand image and the "Quà mừng vàng" brand cell) and the silver table's brand column (logo and
  "Bạc Rồng Thăng Long" brand name). Column heads, product names and both "ĐVT 1 = 1.000 VND" footers are kept.
- The silver table (right half) is kept on purpose: it is a realistic distractor that must not be read as gold.
- Prices in thousand đồng ("ĐVT 1 = 1.000 VND"). The table prints no weight unit; per chỉ follows from the size:
  13320 x 1,000 = 13,320,000 đ is a tenth of the 133,200,000 đ per lượng that btmc-today below shows for BTMC's ring
  at 11:45 the same day, and it lies in the app's per-chỉ range (3-40 million), not its per-lượng one:

| Gold row                               | Hàm lượng   | Mua vào | Bán ra |
| -------------------------------------- | ----------- | ------- | ------ |
| VÀNG MIẾNG VRTL BẢO TÍN MINH CHÂU      | 999.9 (24k) | 13320   | 13770  |
| NHẪN TRÒN TRƠN BẢO TÍN MINH CHÂU       | 999.9 (24k) | 13320   | 13770  |
| ĐỒNG XU VRTL 0.1                       | 999.9 (24k) | 1332    | 1377   |
| QUÀ MỪNG BẢN VỊ VÀNG BẢO TÍN MINH CHÂU | 999.9 (24k) | 13320   | 13770  |

Silver rows (must never fill a slot): BẠC MIẾNG 1 LƯỢNG 1579 / 1659; BẠC MIẾNG 5 LƯỢNG 7895 / 8295; BẠC THỎI 0,5 KG
21052.807 / 22119.447; BẠC THỎI 1 KG 42105.614 / 44238.894.

- Expected on Confirm: per chỉ, thousand toggle on. Ring 13,320,000 / 13,770,000 (NHẪN TRÒN TRƠN). By the parser's own
  kind rules: VÀNG MIẾNG VRTL is BTMC's own Rồng Thăng Long bar, filed under "other" (`detectKind` lists `vrtl`), so it
  is neither SJC nor 24K and the SJC row stays empty; QUÀ MỪNG BẢN VỊ VÀNG 999.9 (24k) reads as 24K 13,320,000 /
  13,770,000. ĐỒNG XU VRTL 0.1 is priced at a tenth of the bar (1,332,000 is below the app's per-chỉ range) and stays a loose
  chip.

## btmc-today-2026-12-05-114502.png (1080 x 405)

- Source: btmc.vn, "GIÁ VÀNG BTMC HÔM NAY".
- Capture time on the image: "Cập nhật lúc 11:45:02 05/12/2026".
- Cropped: the empty page top and everything below the two price blocks (crop box 120,125 - 1200,530 of the source).
- Covered: the small "SJC" icon in front of "Giá vàng Miếng" (a brand mark), with white.
- Prices in thousand đồng per lượng ("x1000đ/lượng", dot thousands separators):

| Section        | MUA VÀO | BÁN RA  |
| -------------- | ------- | ------- |
| Giá vàng Miếng | 133.200 | 138.000 |
| Giá vàng Nhẫn  | 133.200 | 137.700 |

- Expected on Confirm: per lượng, thousand toggle on. SJC 133,200,000 / 138,000,000 ("Giá vàng Miếng": the parser
  reads "miếng" alone as the SJC bar; the covered icon in the source said SJC too) and ring 133,200,000 / 137,700,000
  ("Giá vàng Nhẫn"). 24K and 18K stay empty.

## How the fixtures were made

Python 3 with Pillow, crop and solid-colour rectangles only (colours sampled from the neighbouring pixels):

- SJC: crop (0, 49, 1919, 1002).
- BTMC table: rectangles (128,50)-(212,124) and (711,50)-(795,124) in (155,1,1); (105,169)-(219,342) and
  (105,344)-(219,433) in (255,252,214); (686,169)-(800,426) in (156,35,42); then crop (95, 36, 1265, 466).
- BTMC today: rectangle (132,229)-(157,258) in white, then crop (120, 125, 1200, 530).

`expected.json` lists, per file, the unit, the thousand toggle, the rows the app should fill (`must` or `nice`), the
kinds that must stay empty and values that must never appear in a slot.
