# Original brand hero recovery

The existing Studio public preview exposed the approved homepage hero image (1376 × 768) and its inline gold TA monogram. The original JPEG and SVG source are preserved. The PNG is a rasterization for portability across Flutter targets without adding a rendering dependency. The image and logo are not regenerated. See app/brand-artwork.json for exact byte provenance.

The layout recreates the approved hero copy, cinematic background, interactive product constellation and AppForge flagship link. Product tiles link to the corresponding details. The approved
slogan describes the vision. The preview explains the current scope before
the buttons. Build My Business opens the contact route and a local project
planner is available there. An enquiry can only be recorded when local intake
is explicitly enabled. Appearance and language choices persist in browser
storage when available. The hero stays dark for contrast.

Flutter, the Studio draft, its published preview and the existing domain
storefront are separate surfaces. A merge does not update a public site.
See the [qualification register](../platform/flagship/RELEASE.md) for what
still needs review, including visual parity, language coverage, real CRM
delivery and legal drafts.

Qualification: run the asset integrity Node test and the Flutter hero widget test for 320, 390, 768 and 1440 widths and 1×/2× text scaling. This is not a full browser/device visual qualification.
