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

# Added 5 Dec 2026 (UTC): more online boards and synthetic photo variants

Captured by Claude Code with headless Edge from the shops' public price pages, the way people check gold prices
online (desktop width, and two at phone width through a CDP script, `tools/phoneshot.mjs`). Every expected number was
copied from the page's own text, saved next to the fixture in `evidence/<fixture>.txt` (the DOM text taken back-to-back
with the screenshot), and an independent reviewer checked image, evidence and kind rules for each one. Same rules as
above: test data only, logos cropped away or covered, prices and labels kept as published, no scaling.

The `-synth-` files are **synthetic**: the three owner screenshots above, distorted by `tools/make_variants.py`
(seeded, reproducible) to look like a phone photo of a monitor, or a tilted print with glare. They are not photos taken
in a shop. Their expected values are the base fixture's.

## pnj-web-2026-12-05-0900.png (714 x 1405)

- Source: giavang.pnj.com.vn ("Bảng giá vàng"), headless Edge with a 1440 x 2000 desktop window.
- Capture time: DOM dump 05 Dec 2026 09:00:10-09:00:14 UTC, then the screenshot 09:00:14-09:00:28 UTC. The screenshot shows
  the same numbers as the DOM. Page time on the image: "Giá vàng ngày: 05/12/2026 09:20:45" (the page's own stamp; it
  gives no time zone).
- Cropped: crop box 363,545 - 1077,1950 of the source. This drops the promotional banner at the top (it holds the PNJ logo),
  the "Trang chủ PNJ" navigation bar, the jewellery photos on the left, the "Lịch sử giá vàng PNJ" date picker on the
  right, and the footnote under the table ("(*) Áp dụng cho các trang sức ngoài PNJ ..."). That footnote was already cut
  off by the bottom edge of the source.
- Covered: nothing. The cropped table holds no logo image. "PNJ" appears only as printed text (a "Loại vàng" value and
  part of "Nhẫn Trơn PNJ 999.9"), and it is kept exactly as published, like the BTMC product names.
- Unit line kept: "(Đơn vị: ngàn đồng/lượng)". Prices are in thousand đồng per lượng, with dot thousands separators.
  Columns: Khu vực | Loại vàng | Giá mua | Giá bán:

| Khu vực                        | Loại vàng               | Giá mua | Giá bán |
| ------------------------------ | ----------------------- | ------- | ------- |
| TPHCM                          | PNJ                     | 129.000 | 135.000 |
|                                | SJC                     | 134.000 | 138.000 |
| Hà Nội                         | PNJ                     | 129.000 | 135.000 |
|                                | SJC                     | 134.000 | 138.000 |
| Đà Nẵng                        | PNJ                     | 129.000 | 135.000 |
|                                | SJC                     | 134.000 | 138.000 |
| Miền Tây                       | PNJ                     | 129.000 | 135.000 |
|                                | SJC                     | 134.000 | 138.000 |
| Tây Nguyên                     | PNJ                     | 129.000 | 135.000 |
|                                | SJC                     | 134.000 | 138.000 |
| Đông Nam Bộ                    | PNJ                     | 129.000 | 135.000 |
|                                | SJC                     | 134.000 | 138.000 |
| Giá vàng nữ trang              | Nhẫn Trơn PNJ 999.9     | 129.000 | 135.000 |
|                                | Vàng Kim Bảo 999.9      | 129.000 | 135.000 |
|                                | Vàng Phúc Lộc Tài 999.9 | 129.000 | 135.000 |
|                                | Vàng nữ trang 999.9     | 128.500 | 133.500 |
|                                | Vàng nữ trang 999       | 128.370 | 133.370 |
|                                | Vàng nữ trang 9920      | 126.230 | 132.430 |
|                                | Vàng nữ trang 99        | 125.970 | 132.170 |
|                                | Vàng 916 (22K)          | 116.090 | 122.290 |
|                                | Vàng 750 (18K)          | 93.930  | 100.130 |
|                                | Vàng 680 (16.3K)        | 84.580  | 90.780  |
|                                | Vàng 650 (15.6K)        | 80.580  | 86.780  |
|                                | Vàng 610 (14.6K)        | 75.240  | 81.440  |
|                                | Vàng 585 (14K)          | 71.900  | 78.100  |
|                                | Vàng 416 (10K)          | 49.340  | 55.540  |
|                                | Vàng 375 (9K)           | 43.860  | 50.060  |
|                                | Vàng 333 (8K)           | 38.260  | 44.460  |
| Giá vàng nguyên liệu mua ngoài | 99.99 (*)               | 120.000 |         |
|                                | 99 (*)                  | 117.550 |         |

- Expected on Confirm: per lượng, thousand toggle on (the unit line says ngàn đồng/lượng).
  - SJC 134,000,000 / 138,000,000 (must). All six regional SJC rows print the same pair, so the first one is the answer.
  - Ring 129,000,000 / 135,000,000 (must), from Nhẫn Trơn PNJ 999.9.
  - 18K 93,930,000 / 100,130,000 (must), from Vàng 750 (18K). The label itself says 18K.
  - 24K 129,000,000 / 135,000,000 (nice), from Vàng Kim Bảo 999.9. By the parser's own rules a bare 999.9 is 24K and
    the first row of a kind wins. Vàng nữ trang 999.9 (128,500,000 / 133,500,000) is also 24K by purity, so it is not
    forbidden.
  - The "PNJ" rows are none of the four kinds (detectKind returns nothing for "pnj").
- Forbidden: the values of the 999, 9920, 99 and 916 (22K) rows. detectKind gives these no kind, because 999 is not 9999. Also the values of the 680 (16.3K) row, which is filed under "other", and 117,550,000, a buy-only raw-material
  price (99, non-PNJ jewellery). The 99.99 (*) buy-only price 120,000,000 is left out of the forbidden list on purpose:
  it is a genuine 99.99 buy quote, even though it should lose to Kim Bảo.
- Parser risk worth knowing: the merged cell "Giá vàng nữ trang" is centred near the line between the 22K row and the
  18K row (about y 983 in the crop, with the two rows at about 963 and 1004). If table mode puts it in the 18K row's
  band, NOT_A_LABEL ("gia vang") would drop that row.
- Fixture made with Pillow: crop (363, 545, 1077, 1950) only, with no rectangles and no scaling.

## doji-web-2026-12-05-0902.png (626 x 687)

- Source: giavang.doji.vn, the "BẢNG GIÁ VÀNG DOJI" panel, headless Edge with a 1440 x 2400 desktop window.
- Capture time: DOM dump 05 Dec 2026 09:01:53-09:02:07 UTC, then the screenshot 09:02:07-09:02:43 UTC. The page's own
  stamp reads "Cập nhật 16:01 ngày 05/12/2026" in the DOM dump and "Cập nhật 16:02 ngày 05/12/2026" on the image.
  The stamp follows the load time; every price is identical in the two.
- Cropped: crop box 441,367 - 1067,1054 of the source. Only the gold panel is kept. This drops the DOJI logo header,
  the world-price panel and the charts on the left, the silver panel above ("BẢNG GIÁ BẠC DOJI", which has its own MUA
  VÀO / BÁN RA header), the advert images on the right and the footer with the DOJI logo.
- Covered: nothing. The kept panel holds no logo image. "DOJI" appears only as printed text in the panel title
  "BẢNG GIÁ VÀNG DOJI" and is kept exactly as published.
- Unit line kept: "Đơn vị: Nghìn VND/chỉ". Prices are in thousand đồng per chỉ, with comma thousands separators.
  Columns: STT | SẢN PHẨM | MUA VÀO | BÁN RA:

| STT | Sản phẩm                        | Mua vào | Bán ra |
| --- | ------------------------------- | ------- | ------ |
| 1   | VÀNG MIẾNG SJC                  | 13,400  | 13,800 |
| 2   | KIM TT/AVPL                     | 13,300  | 13,800 |
| 3   | NHẪN TRÒN 9999 HƯNG THỊNH VƯỢNG | 13,300  | 13,800 |
| 4   | VÀNG NGUYÊN LIỆU 9999           | 12,170  | 12,370 |
| 5   | VÀNG NGUYÊN LIỆU 999            | 12,120  | 12,320 |
| 6   | NỮ TRANG 9999                   | 12,670  | 13,070 |
| 7   | NỮ TRANG 999                    | 12,620  | 13,020 |
| 8   | NỮ TRANG 99                     | 12,340  | 12,770 |
| 9   | GIÁ NGUYÊN LIỆU 18K             | 8,969   |        |
| 10  | GIÁ NGUYÊN LIỆU 14K             | 6,848   |        |
| 11  | GIÁ NGUYÊN LIỆU 10K             | 4,630   |        |

- Expected on Confirm: per chỉ, thousand toggle on (the unit line says Nghìn VND/chỉ).
  - SJC 13,400,000 / 13,800,000 (must), from VÀNG MIẾNG SJC.
  - Ring 13,300,000 / 13,800,000 (must), from NHẪN TRÒN 9999 HƯNG THỊNH VƯỢNG.
  - 24K 12,170,000 / 12,370,000 (nice), from VÀNG NGUYÊN LIỆU 9999. A bare 9999 is 24K by the parser's rules and it is
    the first such row. NỮ TRANG 9999 (12,670,000 / 13,070,000) is also 24K by purity, so it is not forbidden.
  - 18K: buy 8,969,000 only (nice), from GIÁ NGUYÊN LIỆU 18K. The board publishes no sell price for it, so the entry
    has no `s`.
  - KIM TT/AVPL is none of the four kinds (detectKind returns nothing for it). Its 13,300 / 13,800 equal the ring pair,
    so they cannot be forbidden.
- Forbidden: VÀNG NGUYÊN LIỆU 999, NỮ TRANG 999 and NỮ TRANG 99. These rows are 999 or 99, not 9999, and detectKind gives
  them no kind. Also the 14K and 10K raw-material buy prices (6,848,000 and 4,630,000), which are filed under "other".
- Fixture made with Pillow: crop (441, 367, 1067, 1054) only, with no rectangles and no scaling.

## phuquy-web-2026-12-05-0901.png (1020 x 1246)

- Source: phuquygroup.vn (the home page is the price board; page title "Bảng Giá Vàng"), headless Edge, window 1440 x 1400,
  device scale 1.
- Capture time: DOM dump 2026-12-05 09:01:18-09:01:27 UTC, screenshot finished 09:01:32 UTC (16:01 UTC+7). The
  screenshot shows the same numbers as the DOM dump (checked row by row). Time on the image: "Giá vàng cập nhật lần cuối
  lúc 09:22 05/12/2026" (the page's own time, shown as published).
- Cropped: crop box 210,132 - 1230,1378 of the source. This removes the dark red site header with the Phú Quý logo and
  tagline (source rows 0-129), the floating call button at the right edge, and the cut-off second footer line at the
  bottom. The table itself carries no logo, so nothing was covered. Kept: the update line, the date picker and its
  "Xem" button (the empty date field shows the headless browser's "mm/dd/yyyy" placeholder), the whole table and the
  first footer line "- Đơn giá trên đã bao gồm thuế GTGT.".
- Prices in full đồng per chỉ ("(VNĐ/Chỉ)" under Mua vào and Bán ra, comma thousands separators), columns Mua vào /
  Bán ra:

| Loại vàng                                                | Mua vào    | Bán ra     |
| -------------------------------------------------------- | ---------- | ---------- |
| Vàng miếng SJC                                           | 13,250,000 | 13,800,000 |
| Nhẫn tròn Phú Quý 999.9                                  | 13,250,000 | 13,650,000 |
| Phú Quý 1 Lượng 999.9                                    | 13,250,000 | 13,650,000 |
| Phú quý 1 lượng 99.9                                     | 13,240,000 | 13,640,000 |
| Vàng trang sức 999.9                                     | 12,950,000 | 13,450,000 |
| Vàng trang sức 999                                       | 12,940,000 | 13,440,000 |
| Vàng trang sức 99                                        | 12,820,500 | 13,315,500 |
| Vàng trang sức 98                                        | 12,691,000 | 13,181,000 |
| Vàng 999.9 phi SJC                                       | 11,850,000 | (blank)    |
| Vàng 999.0 phi SJC                                       | 11,800,000 | (blank)    |
| Bạc thỏi Phú Quý 999 (1Kilo, 10 lượng, 5 lượng, 1 lượng) | 157,900    | 162,800    |
| Đồng bạc mỹ nghệ 999                                     | 157,900    | 185,800    |

- Expected on Confirm: per chỉ, thousand toggle off (full đồng). SJC 13,250,000 / 13,800,000 (Vàng miếng SJC), ring
  13,250,000 / 13,650,000 (Nhẫn tròn Phú Quý 999.9). By purity also 24K 13,250,000 / 13,650,000 from Phú Quý 1 Lượng
  999.9 (`detectKind` gives 24k at strength 0.6). It is the only 24k row: every "Vàng trang sức" row, the 999.9 one
  included, matches the `vang trang` term in `detectKind`'s other rule and is filed as other. Vàng trang sức 999.9's
  12,950,000 / 13,450,000 is therefore not expected. It is left off the forbidden list on purpose, because that rule
  seems aimed at white gold (vàng trắng) and a later fix could make the row 24k by purity. 18K stays empty: the board
  has no 18K row. Forbidden: the two "phi SJC" buy prices 11,850,000 and 11,800,000 (the label contains "SJC", so
  `detectKind` files them under sjc, but the first SJC row must win and "phi SJC" means non-SJC), and rows that are
  none of the four kinds: 99.9 (13,240,000 / 13,640,000), trang sức 999 (12,940,000 / 13,440,000) and trang sức 98
  (12,691,000 / 13,181,000). The 99 row (12,820,500 / 13,315,500) is not a whole thousand, so it is never a chip value
  (`readingsFor` drops it). Silver is out of range.
- Made with: crop (210, 132, 1230, 1378) of the 1440 x 1400 screenshot; no rectangles.

## btmh-web-2026-12-05-0906.png (1312 x 880)

- Source: baotinmanhhai.vn/bang-gia-vang (the "Bảng giá vàng/ bạc" link in the site navigation), the "Giá vàng hôm nay"
  table, headless Edge, window 1440 x 2000, device scale 1.
- Capture time: DOM dump 2026-12-05 09:06:40-09:06:57 UTC, screenshot finished 09:07:07 UTC (16:06-16:07 UTC+7). The
  screenshot shows the same numbers as the DOM dump (checked row by row). Time on the image: "(Cập nhật lúc 2026-12-05
  10:05:25.0)" (the page's own time, shown as published).
- Cropped: crop box 64,236 - 1376,1116 of the source. This removes the site header with the BTMH logo and the
  "BAO TIN MANH HAI" wordmark, the navigation and the breadcrumb (source rows 0-235), and everything below the gold
  table (the "Mua nhanh" shop block with product photos, the floating Messenger and Zalo buttons, the cookie banner and
  the silver table). Nothing inside the crop is a logo or brand mark, so nothing was covered. Kept: the "Trực tiếp" badge,
  the "Giá vàng hôm nay" title and subtitle, all column heads (Loại vàng, Hàm lượng (%), Đơn giá (nghìn VNĐ) over Mua
  vào / Bán ra, Biến động (VNĐ), Biểu đồ), every row with its sparkline, and the footer "(Cập nhật lúc 2026-12-05
  10:05:25.0) Đơn vị tính (ĐVT): chỉ".
- Prices in thousand đồng ("Đơn giá (nghìn VNĐ)", dot thousands separators) per chỉ ("Đơn vị tính (ĐVT): chỉ"); each price
  is followed by a small green up-arrow:

| Loại vàng                    | Hàm lượng (%) | Mua vào | Bán ra  | Biến động (VNĐ) |
| ---------------------------- | ------------- | ------- | ------- | --------------- |
| Kim Gia Bảo Gift 24K         | 99.99         | 13.770  | 14.270  | +200.000        |
| Kim Gia Bảo 24K              | 99.99         | 13.270  | 13.770  | +200.000        |
| Tiểu Kim Cát 24K             | 99.99         | 1.327   | 1.377   | +20.000         |
| Trang sức - Nhẫn tròn BTMH   | 99.99         | 13.220  | (blank) | (blank)         |
| Vàng trang sức 24K (999.9)   | 99.99         | 13.170  | 13.670  | +200.000        |
| Vàng trang sức 24K 999       | 99.9          | 13.160  | 13.660  | +200.000        |
| Vàng nguyên liệu (999.9)     | 99.99         | 11.700  | (blank) | (blank)         |
| Vàng nguyên liệu (999)       | 99.9          | 11.650  | (blank) | (blank)         |
| Vàng miếng SJC (Cty CP BTMH) | 99.99         | 13.400  | 13.800  | +250.000        |

- Expected on Confirm: per chỉ (footer "ĐVT: chỉ"), thousand toggle on ("nghìn VNĐ"). SJC 13,400,000 / 13,800,000 (Vàng
  miếng SJC, the last gold row). Ring: Mua vào 13,220,000 only (Trang sức - Nhẫn tròn BTMH; the page leaves its Bán ra
  blank, so the ring's sell slot must stay empty and the entry has no `s` key). By purity also 24K 13,770,000 /
  14,270,000 from Kim Gia Bảo Gift 24K, the first row `detectKind` files as 24k. The later 24k rows (Kim Gia Bảo 24K,
  Tiểu Kim Cát 24K, and Vàng nguyên liệu (999.9) through its 999.9 / 99.99 purity) are duplicates and must not win.
  Vàng trang sức 24K (999.9) and 24K 999 are "other" under the parser's own rules (`detectKind` lists `vang trang`), and
  Vàng nguyên liệu (999) at 99.9 matches no kind. 18K stays empty: there is no 18K row. Forbidden: Tiểu Kim Cát
  1,327,000 / 1,377,000 (priced at about a tenth of the per-chỉ rows, below the app's 3-40 million per-chỉ range), the
  buy-only raw-gold prices 11,700,000 and 11,650,000, and the Biến động changes read at the thousand scale (+20.000 =
  20,000,000, which lands in the per-chỉ range; +200.000 = 200,000,000; +250.000 = 250,000,000).
- Harness note: `e2e/fakewallet.sh` `ocr_plan` prints `r.s` for every row, so this one-sided ring row would print
  `undefined` as the wanted sell value; the vitest check (`toEqual({ b, s: undefined })`) already accepts it. Either
  teach `ocr_plan` to emit an "empty" check for a missing side, or drop the ring row to `nice`. A transcription for both
  new files is also needed in `parse-board.boards.test.ts` (its first test requires one per fixture).
- Made with: crop (64, 236, 1376, 1116) of the 1440 x 2000 screenshot; no rectangles.

## mihong-web-2026-12-05-0901.png (1116 x 483)

- Source: mihong.vn/gia-vang-trong-nuoc ("Giá Vàng Trong Nước Hôm Nay | Vàng Mi Hồng"), headless Edge, window 1440 x 1600,
  device scale 1.
- Capture time: DOM dump 5 Dec 2026 09:01:36 UTC, screenshot 09:01:47 UTC, second DOM dump 09:01:51 UTC (same numbers in
  both dumps and in the screenshot). The page's own time on every row: "05/12/2026 08:33".
- Cropped: the left sidebar (Mi Hồng logo and nav icons), the language flags top right and the chart and footer below the
  tables (crop box 300,62 - 1416,545 of the source). No logo or brand mark is inside the crop, so nothing was covered.
- Two tables side by side ("GIÁ VÀNG HIỆN TẠI"), each with heads MUA / BÁN. Every row prints "VND/chỉ" and the update time
  next to its label, and a change line ("▲ 150,000, (1.11%)" or "0, (0%)") under each price. Prices in full đồng per chỉ,
  comma thousands separators:

| Row | MUA        | BÁN        |
| --- | ---------- | ---------- |
| SJC | 13,550,000 | 13,700,000 |
| 999 | 13,550,000 | 13,700,000 |
| 985 | 11,750,000 | 11,950,000 |
| 980 | 11,680,000 | 11,880,000 |
| 950 | 11,340,000 | -          |
| 750 | 8,800,000  | 9,100,000  |
| 680 | 7,650,000  | 7,950,000  |
| 610 | 7,350,000  | 7,650,000  |
| 580 | 6,750,000  | 7,050,000  |
| 410 | 4,200,000  | 4,500,000  |

(SJC to 950 are the left table, 750 to 410 the right one; SJC sits on the same line as 750, 999 as 680, and so on.)

- Expected on Confirm: per chỉ, thousand toggle off. SJC 13,550,000 / 13,700,000 (must). 18K 8,800,000 / 9,100,000 from
  the 750 row (nice: a bare purity code, like SJC's "NỮ TRANG 75%", in the right-hand table that shares OCR lines with
  the left one). The ring stays empty (no nhẫn row). 24K stays empty by the parser's rules (nice): "999" is 99.9%, not the
  app's 99.99%, and detectKind gives a bare 999 no kind, even though its prices equal SJC's. 985, 980, 950, 580, 410 have
  no kind and 680, 610 are "other": none of their prices may fill a slot.
- Made with: crop (300, 62, 1416, 545) only.

## ngoctham-web-2026-12-05-0905.png (1380 x 400)

- Source: ngoctham.com/bang-gia-vang/ ("Bảng Giá Vàng"), headless Edge, window 1440 x 1400, device scale 1.
- Capture time: DOM dump 5 Dec 2026 09:02:56 UTC, screenshot 09:05:23 UTC, second DOM dump 09:06:06 UTC (same numbers in
  both dumps and in the screenshot). The page's own time: "Cập nhật ngày 05/12/2026 9:07 AM" (the shop's clock, no time
  zone shown; read as Vietnam time that is 02:07 UTC, before the capture).
- Cropped: the promo strip, the header with the NGỌC THẨM wordmark and the menu, the breadcrumb, and the red footer with the
  NTJ logo (crop box 20,340 - 1400,740 of the source). No logo or brand mark is inside the crop, so nothing was covered.
- Kept: the "GIÁ VÀNG" heading, column heads LOẠI VÀNG / GIÁ MUA / GIÁ BÁN, and the unit and time block at the bottom left
  ("ĐƠN VỊ TÍNH VND/Chỉ", "Cập nhật ngày 05/12/2026 9:07 AM"), which sits level with the Vàng Trắng row.
- Prices in full đồng per chỉ, dot thousands separators:

| LOẠI VÀNG                    | GIÁ MUA    | GIÁ BÁN    |
| ---------------------------- | ---------- | ---------- |
| Nhẫn Trơn 24K                | 12.200.000 | 12.550.000 |
| Vàng 24K                     | 12.200.000 | 12.550.000 |
| Vàng 990                     | 12.000.000 | 12.400.000 |
| Vàng 18K 750                 | 8.865.000  | 9.415.000  |
| Vàng Trắng AU750             | 8.865.000  | 9.415.000  |
| Vàng Miếng SJC (Loại 10 chỉ) | 13.300.000 | 13.700.000 |

- Expected on Confirm: per chỉ, thousand toggle off. Ring 12,200,000 / 12,550,000 (Nhẫn Trơn 24K: "nhẫn" wins over "24K"),
  24K 12,200,000 / 12,550,000 (Vàng 24K), 18K 8,865,000 / 9,415,000 (Vàng 18K 750), SJC 13,300,000 / 13,700,000 (Vàng
  Miếng SJC, the last row). Vàng 990 has no kind (forbidden: 12,000,000 and 12,400,000). Vàng Trắng AU750 is "other"
  (white gold); its prices equal the 18K row's, so they are not listed as forbidden.
- Made with: crop (20, 340, 1400, 740) only.

## sjc-phone-2026-12-05-0907.png (1082 x 2402)

- Source: https://sjc.com.vn/gia-vang-online, as a phone shows it: headless Edge driven over the DevTools protocol
  with real mobile emulation (412 x 915 CSS px, device scale 2.625, mobile viewport on, touch on, Android Chrome user
  agent), viewport screenshot without scrolling. Plain `--window-size=412,915` was tried first and is not used: it lays
  the page out as a narrow desktop window and cut the BÁN column off at the right edge; with mobile emulation the
  page's own `width=device-width` layout fits the three columns, as on a phone.
- Capture time: DOM (outerHTML and innerText) and screenshot taken from the same page load, 2026-12-05 09:07:52 UTC
  (16:07 UTC+7). The page shows "Cập nhật lúc: 08:18 05/12/2026" and "Đơn vị tính: VNĐ / lượng". The prices are
  identical, digit for digit, to sjc-web-2026-12-05.png (that image shows no update time); the layout differs: phone
  width wraps the long row names onto 2-3 lines.
- Evidence: evidence/sjc-phone-2026-12-05-0907.txt (DOM text of the same load; the full DOM, the uncovered raw shot and the
  capture JSON with times and viewport metrics were kept outside the repo).
- Cropped: nothing (the whole 412 x 915 phone viewport; headless has no status bar or address bar to remove). The
  empty navy page background below the table is kept, as on the phone.
- Covered with the surrounding colour (238,209,134): the round gold-bars symbol icon of the embedded TradingView
  world-price widget, rectangle (322,313)-(405,396), and its attribution line "XAUUSD quote by TradingView",
  rectangle (388,403)-(706,428). The widget's "XAUU... Gold 3,794.590 USD 61.165 +1.64%" is kept as a distractor
  (it is in an iframe, so it is not in the saved DOM text; it is not an expected value). The company title line
  "CTY TNHH MTV VÀNG BẠC ĐÁ QUÝ SÀI GÒN - SJC" is text, not a logo, and is kept.
- Prices in đồng per lượng (full numbers, comma thousands separators), columns MUA / BÁN, as in the DOM:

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

- Expected on Confirm: per lượng (header "VNĐ / lượng"), thousand toggle off. SJC 134,000,000 / 138,000,000 (first
  SJC row; the 5 CHỈ and small-bar rows are duplicates and must not win), ring 133,800,000 / 137,800,000 (first NHẪN
  row; its label now wraps, "VÀNG NHẪN SJC" is on the first line); by purity also 24K 133,300,000 / 137,300,000 (NỮ
  TRANG 99,99%) and 18K 93,335,000 / 103,135,000 (NỮ TRANG 75%). The 99%, 68%, 61%, 58,3% and 41,7% rows are none of
  the app's four kinds. Forbidden: the duplicate-row sells 138,020,000 / 138,030,000 / 137,900,000 and the 99% row.
- Made with: rectangles (322,313)-(405,396) and (388,403)-(706,428) in (238,209,134); no crop, no scaling.

## pnj-phone-2026-12-05-0908.png (1082 x 2402)

- Source: https://giavang.pnj.com.vn/ (PNJ's "BẢNG GIÁ VÀNG" page), as a phone shows it: headless Edge over the
  DevTools protocol with mobile emulation (412 x 915 CSS px, device scale 2.625, mobile viewport, touch, Android
  Chrome user agent). The page opens with a promotional banner (with the PNJ / "PNJ FAST" logo) and the site nav; the
  page was scrolled down 186 CSS px (488 image px) so the price board fills the screen, as a phone user scrolls past
  the banner before taking the screenshot. The banner and its logo are therefore off screen; nothing needed covering.
- Capture time: DOM (outerHTML and innerText) and screenshot from the same page load, 2026-12-05 09:08:58 UTC (16:08
  UTC+7). The page shows "Giá vàng ngày: 05/12/2026 09:20:45" (the price time, UTC+7) and "(Đơn vị: ngàn
  đồng/lượng)".
- Evidence: evidence/pnj-phone-2026-12-05-0908.txt (DOM text of the same load; the full DOM, raw shot and capture JSON were kept
  outside the repo).
- Cropped: nothing (the whole phone viewport). Kept at the top: the bottom 47 px of the navy site bar (the bottom edge
  of the "Trang chủ PNJ" text link and the menu button). Kept at the bottom: the "Vàng Phúc Lộc Tài 999.9" row, whose
  label and prices are fully visible but whose bottom border is cut at the edge. The very last pixel row (y = 2401) is
  a 1 px navy line in the site bar's colours (a few amber text pixels and the menu-button border); it is in the raw
  capture as well and was left as captured. Row names "PNJ" / "SJC" in the Loại vàng column are text row names and
  are kept.
- Prices in thousand đồng per lượng (dot thousands separators), columns Giá mua / Giá bán. On screen:

| Khu vực                                                | Loại vàng               | Giá mua | Giá bán |
| ------------------------------------------------------ | ----------------------- | ------- | ------- |
| TPHCM                                                  | PNJ                     | 129.000 | 135.000 |
|                                                        | SJC                     | 134.000 | 138.000 |
| Hà Nội                                                 | PNJ                     | 129.000 | 135.000 |
|                                                        | SJC                     | 134.000 | 138.000 |
| Đà Nẵng                                                | PNJ                     | 129.000 | 135.000 |
|                                                        | SJC                     | 134.000 | 138.000 |
| Miền Tây                                               | PNJ                     | 129.000 | 135.000 |
|                                                        | SJC                     | 134.000 | 138.000 |
| Tây Nguyên                                             | PNJ                     | 129.000 | 135.000 |
|                                                        | SJC                     | 134.000 | 138.000 |
| Đông Nam Bộ                                            | PNJ                     | 129.000 | 135.000 |
|                                                        | SJC                     | 134.000 | 138.000 |
| (Giá vàng nữ trang, merged cell, label below the fold) | Nhẫn Trơn PNJ 999.9     | 129.000 | 135.000 |
|                                                        | Vàng Kim Bảo 999.9      | 129.000 | 135.000 |
|                                                        | Vàng Phúc Lộc Tài 999.9 | 129.000 | 135.000 |

Below the fold (in the DOM, not in the image, so not expected): Vàng nữ trang 999.9 128.500 / 133.500; 999 128.370 /
133.370; 9920 126.230 / 132.430; 99 125.970 / 132.170; Vàng 916 (22K) 116.090 / 122.290; Vàng 750 (18K) 93.930 /
100.130; 680 (16.3K) 84.580 / 90.780; 650 (15.6K) 80.580 / 86.780; 610 (14.6K) 75.240 / 81.440; 585 (14K) 71.900 /
78.100; 416 (10K) 49.340 / 55.540; 375 (9K) 43.860 / 50.060; 333 (8K) 38.260 / 44.460; Giá vàng nguyên liệu mua
ngoài 99.99 (_) 120.000, 99 (_) 117.550.

- Expected on Confirm: per lượng, thousand toggle on (header "Đơn vị: ngàn đồng/lượng"). SJC 134,000,000 /
  138,000,000 (first "SJC" row; the other regions repeat it). Ring 129,000,000 / 135,000,000 (Nhẫn Trơn PNJ 999.9).
  By the parser's own rules "Vàng Kim Bảo 999.9" is 24k (a 999.9 label without nhẫn, strength 0.6), so 24K 129,000,000
  / 135,000,000 is nice. 18K must stay empty: its row is off screen. The bare "PNJ" rows name no kind (detectKind
  returns null) and stay loose chips; their values equal the ring's, so nothing is forbidden.
- Made with: no rectangles, no crop, no scaling (the screenshot as captured after the scroll; pixel-identical to
  evidence .raw.png).

## sjc-web-2026-12-05-synth-monitor.png (1800 x 1200, SYNTHETIC)

- Not a photo. A synthetic "photo of a monitor" made from `sjc-web-2026-12-05.png` by `make_variants.py` (Python 3, Pillow 12, numpy 2; SEED = 20261205, numpy `default_rng([SEED, 0, 0])`). Running the script again gives the same bytes. Nothing was redrawn or retyped: every price is the base fixture's own pixels, warped, blurred and overlaid.
- Steps (variant A "monitor"): base scaled x0.7817 (LANCZOS) to 1500 x 745; brightness gradient on the screen (x1.04 at the top-left down to x0.80 at the bottom-right); keystone warp (PERSPECTIVE: top edge 9 % narrower than the bottom, right edge 6 % shorter than the left, roughly 8 degrees of camera tilt) into an 1800 x 1200 frame, screen offset jittered up to 20 px by the seed; near-black bezel 18 px (12,12,14); dark surround with a vertical gradient (40,38,36) -> (18,18,20); faint moire on the screen only (2.9 px scanlines x 7.3 px grating at 12 degrees, 3.5 % amplitude, every 3rd row 2.5 % darker); vignette (corners x0.85); GaussianBlur radius 1.0; JPEG quality 80 round trip; saved as PNG.
- Checked by eye after generation: every price, row name and column head is still readable.
- Rows as published: the same table as `sjc-web-2026-12-05.png` above (12 rows, MUA / BÁN, đồng per lượng).
- Expected on Confirm: identical to `sjc-web-2026-12-05.png` (same rows, levels, empty kinds and forbidden values); only `file` changes and `synthetic_of` names the base.

## sjc-web-2026-12-05-synth-tilt.png (2065 x 1169, SYNTHETIC)

- Not a photo. A synthetic tilted shot with lamp glare made from `sjc-web-2026-12-05.png` by `make_variants.py` (SEED = 20261205, numpy `default_rng([SEED, 0, 1])`). Reproducible byte for byte. No scaling; every price is the base fixture's own pixels.
- Steps (variant B "tilted-glare"): 40 px light padding (236,234,229); rotated +3.91 degrees (counter-clockwise; angle drawn by the seed from 3-5 degrees, random sign), expanded, same light fill; strong soft glare (Gaussian, peak alpha 0.60, colour (255,252,244)) centred on base pixel (930,420), radius 200, over the empty right part of the row-name column. It also covers the right ends of the two VÀNG NHẪN labels ("... 2 CHỈ, 5 CHỈ", "... 0.5 CHỈ, 0.3 CHỈ") at about alpha 0.3, and the left end of the NHẪN rows' MUA cells at lower alpha. A milder glare (peak alpha 0.30) is centred on base pixel (1280,760), radius 150, over the MUA column around NỮ TRANG 68% / 61% / 58,3%. Then Gaussian noise sigma 5 per channel and a JPEG quality 70 round trip, saved as PNG.
- Checked by eye after generation (full image and 1:1 crops of both glare areas): every price and both NHẪN labels are still readable.
- Note: the table is 1919 px wide, so a 3.9 degree tilt shifts its right end about 130 px (about 1.7 row heights) against the left end. Each row's label and its prices are no longer on one horizontal line; this is a hard case for row grouping and is the point of the variant.
- Rows as published: the same table as `sjc-web-2026-12-05.png`.
- Expected on Confirm: identical to `sjc-web-2026-12-05.png`; only `file` changes and `synthetic_of` names the base.

## btmc-table-2026-12-05-1000-synth-monitor.png (1800 x 1200, SYNTHETIC)

- Not a photo. A synthetic "photo of a monitor" made from `btmc-table-2026-12-05-1000.png` by `make_variants.py` (SEED = 20261205, numpy `default_rng([SEED, 1, 0])`). Reproducible byte for byte. Every price is the base fixture's own pixels; the logo and brand-column covers of the base are kept as they were.
- Steps (variant A "monitor"): base scaled x1.2821 (LANCZOS) to 1500 x 551; brightness gradient x1.04 -> x0.80 (top-left to bottom-right); keystone warp (top edge 9 % narrower, right edge 6 % shorter, about 8 degrees) into 1800 x 1200, offset jittered up to 20 px by the seed; bezel 18 px (12,12,14); dark surround (40,38,36) -> (18,18,20); moire on the screen (2.9 px scanlines x 7.3 px grating at 12 degrees, 3.5 %; every 3rd row 2.5 % darker); vignette (corners x0.85); GaussianBlur radius 1.0; JPEG quality 80; saved as PNG.
- Checked by eye after generation (full image and a crop of the gold table): all gold and silver prices, the "ĐVT 1 = 1.000 VND" footers and both "Cập nhật lúc" lines are still readable.
- Rows as published: the same gold and silver tables as `btmc-table-2026-12-05-1000.png`.
- Expected on Confirm: identical to `btmc-table-2026-12-05-1000.png` (per chỉ, thousand on; ring must, 24K nice; SJC and 18K must stay empty; silver and ĐỒNG XU values forbidden); only `file` changes and `synthetic_of` names the base.

## btmc-table-2026-12-05-1000-synth-tilt.png (1282 x 592, SYNTHETIC)

- Not a photo. A synthetic tilted shot with lamp glare made from `btmc-table-2026-12-05-1000.png` by `make_variants.py` (SEED = 20261205, numpy `default_rng([SEED, 1, 1])`). Reproducible byte for byte. No scaling; every price is the base fixture's own pixels.
- Steps (variant B "tilted-glare"): 40 px light padding (236,234,229); rotated +3.76 degrees (counter-clockwise), expanded, same fill; strong glare (peak alpha 0.60) centred on base pixel (640,250), radius 110, over the gap between the tables and the silver table's covered brand column (no price there); milder glare (peak alpha 0.30) centred on base pixel (520,330), radius 80, over the gold table's "Bán ra" column at the ĐỒNG XU and QUÀ MỪNG rows; Gaussian noise sigma 5; JPEG quality 70; saved as PNG.
- Checked by eye after generation (full image and a 1:1 crop of the glared "Bán ra" cells): 13770 / 1377 / 13770 under the mild glare and all other prices are still readable.
- Rows as published: the same gold and silver tables as `btmc-table-2026-12-05-1000.png`.
- Expected on Confirm: identical to `btmc-table-2026-12-05-1000.png`; only `file` changes and `synthetic_of` names the base.

## btmc-today-2026-12-05-114502-synth-monitor.png (1800 x 1200, SYNTHETIC)

- Not a photo. A synthetic "photo of a monitor" made from `btmc-today-2026-12-05-114502.png` by `make_variants.py` (SEED = 20261205, numpy `default_rng([SEED, 2, 0])`). Reproducible byte for byte. Every price is the base fixture's own pixels; the base's white cover over the SJC icon is kept.
- Steps (variant A "monitor"): base scaled x1.3889 (LANCZOS) to 1500 x 562; brightness gradient x1.04 -> x0.80; keystone warp (top edge 9 % narrower, right edge 6 % shorter, about 8 degrees) into 1800 x 1200, offset jittered up to 20 px by the seed; bezel 18 px (12,12,14); dark surround (40,38,36) -> (18,18,20); moire on the screen (2.9 px scanlines x 7.3 px grating at 12 degrees, 3.5 %; every 3rd row 2.5 % darker); vignette (corners x0.85); GaussianBlur radius 1.0; JPEG quality 80; saved as PNG.
- Checked by eye after generation: all four prices, the four "x1000đ/lượng" unit lines and "Cập nhật lúc 11:45:02 05/12/2026" are still readable.
- Rows as published: the same two blocks as `btmc-today-2026-12-05-114502.png` (Miếng 133.200 / 138.000, Nhẫn 133.200 / 137.700, x1000đ/lượng).
- Expected on Confirm: identical to `btmc-today-2026-12-05-114502.png` (per lượng, thousand on; SJC and ring must; 24K and 18K must stay empty); only `file` changes and `synthetic_of` names the base.

## btmc-today-2026-12-05-114502-synth-tilt.png (1194 x 573, SYNTHETIC)

- Not a photo. A synthetic tilted shot with lamp glare made from `btmc-today-2026-12-05-114502.png` by `make_variants.py` (SEED = 20261205, numpy `default_rng([SEED, 2, 1])`). Reproducible byte for byte. No scaling; every price is the base fixture's own pixels.
- Steps (variant B "tilted-glare"): 40 px light padding (236,234,229); rotated -4.35 degrees (clockwise), expanded, same fill; strong glare (peak alpha 0.60) centred on base pixel (420,30), radius 150, over the title "BTMC HÔM NAY" (no price; the "Cập nhật lúc" line below stays clear); milder glare (peak alpha 0.30) centred on base pixel (650,365), radius 95, over the lower BÁN RA price 137.700; Gaussian noise sigma 5; JPEG quality 70; saved as PNG. On this white page the glare shows only as lighter text, which is what washout on a white screen looks like.
- Checked by eye after generation: all four prices (137.700 under the mild glare included), the unit lines and the update line are still readable.
- Rows as published: the same two blocks as `btmc-today-2026-12-05-114502.png`.
- Expected on Confirm: identical to `btmc-today-2026-12-05-114502.png`; only `file` changes and `synthetic_of` names the base.
