# Builder-signed boards

The Boards feed starts empty: a board reaches it only when someone signs it. Until Chênh has users at shop counters, the builder signs **one board per public shop price page per day** (until 15 Dec 2026), so the feed shows real, current shop prices. These reports are marked as what they are:

- **Who signed:** one fixed builder keypair, `6Ez3ufPTJ1UXioqUSFdBteMz4kjnzX8UnftyfnqUTV6p` (devnet). Every report it signs is the builder's, never presented as a user's.
- **Where the prices come from:** the shop's own public price page, not a counter. The shop name always ends in **(website)**, for example `PNJ (website)`.
- **Evidence:** the page text and a screenshot of the same page load, captured by `tools/daily-gap/gap.mjs --shots`. The screenshot's SHA-256 is the report's `img`, so anyone with the screenshot can match it to the signed report.
- **Same path as the app:** `seed.ts` runs `features/sign/sign-flow.ts` unchanged. The keypair stands in for the phone's wallet: Path A signs the server-built transaction, Path B (`--path B`) signs the report as a message. The production sponsor pays the devnet fee, as it does for every user.

## What may be signed

`guards.ts` decides, and `guards.test.ts` holds it to that. A board is signed only when all of these hold:

- the page prints its unit (lượng or chỉ); the report uses that unit;
- every price in the report appears, as printed, in the saved page text;
- the screenshot on disk still has the hash the report carries;
- the capture is under 6 hours old and not in the future;
- the label ends in ` (website)`;
- the image is never an e2e fixture or a synthetic variant.

A ring row is included only when the page calls it 9999 / 999.9. Before `--send`, the builder also compares every number in the dry run with the screenshot by eye.

## Run

From `apps/chenh`, Node 24+ (it runs the app's TypeScript directly):

```sh
node tools/daily-gap/gap.mjs --shots
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --import ./tools/seed/register.mjs tools/seed/seed.ts \
  --gap ../../marketing/chenh/daily/<date>.json                      # dry run, staging
# then, after checking each number against its screenshot:
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --import ./tools/seed/register.mjs tools/seed/seed.ts \
  --gap ../../marketing/chenh/daily/<date>.json --server production --send
```

The keypair file lives outside the repo (`.secrets/chenh-builder-devnet.json`) and is never printed. Results (signature, explorer link, the canonical report) are written next to the capture as `seed-<server>.json`.
