# Streak grace: a real optional pass, not a fabricated good day

The actual third daily gift may grant one free grace pass, once in the profile's Monday–Sunday week, if the owner has no unused pass. Original gift Coins are retained; no retroactive gift is fabricated. Shop sells the same one-use pass for a provisional 25 virtual Coins at the existing level-5 shop gate, with exact owner, date, expected price and canonical wallet review. Receipt retry cannot debit twice; an unused pass blocks another purchase.

Progress journal → Streak grace displays the factual saved streak and a separately labeled continuity record computed from contiguous saved closed dates, up to 90 days. Neutral empty days do not change the count; unknown history stops it. Only yesterday's actual closed missed day with a prior existing run is eligible, and a pass must have been earned or bought before that day ended. A user reviews the exact date and protected run, then chooses to use one pass. No automatic use or backdated selection. The protected day bridges the display but never counts as a completed good day. Actual streak, best streak, day-closure facts, Trust, XP, Coins and achievement conditions are unchanged by use. The only Coin change is the explicit reviewed shop purchase.

This intentionally avoids treating purchased credits as proof of reliable task completion. The earlier proposed Trust-restoring pardon conflicts with the later rule that Trust cannot be bought directly; do not implement a direct paid Trust refund without a separate owner decision. The price and free gift cap can be balanced later.

## Evidence

- 595 core tests and typechecks; all 40 hosted-workflow isolated SQL smokes passed locally, including actual third gift and canonical good/missed day closures, exact owner, stale/duplicate review, immutable canonical stats, once-only gift/use, virtual wallet purchase/retry and preserved factual Trust. Owner deletion test seeded all 35 owner tables. New token records are included in opt-in progression export.
- Synthetic signed-in phone widths 320/390/430 (plus actual owner export download at all three): actual gift opening and entry to journal, protected continuity review/cancel and lost receipt retry, stale wallet and reviewed shop purchase/retry, account isolation and reload. Narrow card and confirmation visually inspected.
- Concurrent exact purchase and use checks added to hosted PostgreSQL workflow. Exact CI/device/owner acceptance remains pending; no main, live preview or production mutation.
