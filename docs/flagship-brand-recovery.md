# Original brand hero recovery

The existing Studio public preview exposed the approved homepage hero image (1376 × 768) and its inline gold TA monogram. The original JPEG and SVG source are preserved. The PNG is a rasterization for portability across Flutter targets without adding a rendering dependency. The image and logo are not regenerated. See app/brand-artwork.json for exact byte provenance.

The layout recreates the approved hero copy, cinematic background, interactive product constellation and AppForge flagship link. Product tiles scroll to the corresponding loaded catalogue card, or the catalogue section when data is not loaded. Build My Business uses the existing consent-gated enquiry form only when intake is confirmed enabled; otherwise it displays a clear closed-preview message and accepts no data. A light/dark theme switch changes the app theme, with the original hero retained dark for contrast. The theme is session-scoped, and exact typography and visual parity are not yet qualified. No external AI calls, payment collection, new project, or publication are enabled.

The public preview remains as it was. Remaining work includes other home sections, product pages, routes, language-selector coverage, full interaction parity, verified real CRM delivery and owner-reviewed legal copy.

Qualification: run the asset integrity Node test and the Flutter hero widget test for 320, 390, 768 and 1440 widths and 1×/2× text scaling. This is not a full browser/device visual qualification.
