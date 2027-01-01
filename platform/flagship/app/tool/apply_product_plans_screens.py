#!/usr/bin/env python3
"""Wire the shared subscription plans into screens.dart.

Deterministic, one-shot integration script. It refuses to run unless the input
file is exactly the revision it was authored against, and it refuses to guess:
every anchor must occur exactly once.

Run from the repository root:

    python3 platform/flagship/app/tool/apply_product_plans_screens.py

It edits only platform/flagship/app/lib/screens.dart.
"""

from __future__ import annotations

import hashlib
import pathlib
import sys

TARGET = pathlib.Path("platform/flagship/app/lib/screens.dart")
EXPECTED_BLOB_SHA = "2fda55b3c77439789d4df4a936765bbc8c2c253b"

IMPORT_ANCHOR = "import 'service_finder.dart';"
READMORE_NEEDLE = "copy.action('readMore', 'Read more')"
AVAILABILITY_NEEDLE = "s.heading('availability', 'Availability')"


def blob_sha(data: bytes) -> str:
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def add_import(src: str) -> str:
    if "import 'product_plans.dart';" in src:
        return src
    if src.count(IMPORT_ANCHOR) != 1:
        raise SystemExit(
            f"import anchor occurs {src.count(IMPORT_ANCHOR)} times, expected 1"
        )
    return src.replace(
        IMPORT_ANCHOR, "import 'product_plans.dart';\n" + IMPORT_ANCHOR, 1
    )


def add_listing_summary(src: str) -> str:
    """ProductsScreen: one compact price summary under each product's copy."""
    hits = []
    start = 0
    while True:
        i = src.find(READMORE_NEEDLE, start)
        if i < 0:
            break
        window = src[max(0, i - 300) : i]
        if "const SizedBox(height: 12)," in window and "Text(" in window:
            hits.append(i)
        start = i + 1
    if len(hits) != 1:
        raise SystemExit(
            f"ProductsScreen readMore anchor occurs {len(hits)} times, expected 1"
        )
    i = hits[0]
    t = src.rfind("Text(", 0, i)
    if t < 0:
        raise SystemExit("could not locate the enclosing Text( call")
    line_start = src.rfind("\n", 0, t) + 1
    indent = src[line_start:t]
    insert = f"{indent}PlanSummaryLine(slug: p.slug),\n"
    return src[:line_start] + insert + src[line_start:]


def add_detail_section(src: str) -> str:
    """ProductScreen: the comparison trigger above the availability block."""
    if src.count(AVAILABILITY_NEEDLE) != 1:
        raise SystemExit(
            f"availability anchor occurs {src.count(AVAILABILITY_NEEDLE)} times, expected 1"
        )
    i = src.index(AVAILABILITY_NEEDLE)
    t = src.rfind("SectionHeading(", 0, i)
    if t < 0:
        raise SystemExit("could not locate the enclosing SectionHeading( call")
    line_start = src.rfind("\n", 0, t) + 1
    indent = src[line_start:t]
    block = (
        f"{indent}SectionHeading(s.heading('plans', 'Subscription options')),\n"
        f"{indent}PlanComparisonButton(slug: product.slug),\n"
        f"{indent}const SizedBox(height: 8),\n"
        f"{indent}Text(planNotForSale(s.isTranslated),\n"
        f"{indent}    style: Theme.of(context).textTheme.bodyMedium),\n"
    )
    return src[:line_start] + block + src[line_start:]


def main() -> int:
    if not TARGET.exists():
        print(f"missing {TARGET}", file=sys.stderr)
        return 1
    raw = TARGET.read_bytes()
    actual = blob_sha(raw)
    if actual != EXPECTED_BLOB_SHA:
        print(
            f"{TARGET} blob is {actual}, expected {EXPECTED_BLOB_SHA}. "
            "Refusing to edit a revision this script was not authored against.",
            file=sys.stderr,
        )
        return 2

    src = raw.decode("utf-8")
    src = add_import(src)
    src = add_listing_summary(src)
    src = add_detail_section(src)

    TARGET.write_text(src, encoding="utf-8")
    print(f"updated {TARGET} ({len(src)} chars)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
