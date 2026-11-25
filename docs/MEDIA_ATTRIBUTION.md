# Phase 2 media records

All photography below is illustrative stock photography from Unsplash, downloaded
24 November 2026. None depicts an APEX development, employee or construction site.
Visible third-party brands and buildings are not endorsements. Captions, badges,
project pages, the footer, and `/disclosures` distinguish fictional concepts from
real developments. No imagery from Emaar or DAMAC is used.

License: https://unsplash.com/license (reviewed 24 November 2026). The standard
Unsplash License permits downloading, modifying and using these images for
commercial and noncommercial uses without required attribution. It excludes
selling substantially unmodified images and compiling a competing image service.
This project uses the images as architectural references within a demonstration.
Do not imply ownership of photographed architecture or endorsement by subjects.

The original source identifiers and exact download URLs are retained here; no
photographer identity is asserted without verification. These are standard
`images.unsplash.com/photo-*` assets, not Unsplash+ subscription assets.

| Local file (under `apps/web/public/images`) | Reference subject                 | Source / exact download URL                                                                   |
| ------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------- |
| villa.jpg                                   | Contemporary house exterior       | https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1920&q=85 |
| residences.jpg                              | Contemporary residential interior | https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1920&q=85 |
| business.jpg                                | Commercial glass towers           | https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1920&q=85 |
| mall.jpg                                    | Multi-level shopping atrium       | https://images.unsplash.com/photo-1519567241046-7f570eee3ce6?auto=format&fit=crop&w=1920&q=85 |
| architecture.jpg                            | Symmetrical glass office facades  | https://images.unsplash.com/photo-1511818966892-d7d671e672a2?auto=format&fit=crop&w=1920&q=85 |
| interior.jpg                                | Warm residential living room      | https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1920&q=85 |
| construction.jpg                            | Architectural drawing process     | https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1920&q=85    |

Source copies are capped at 1920 pixels wide. Next.js Image serves responsive,
optimized derivatives with explicit `sizes`; only the page's primary hero is
preloaded. Other images load lazily. No client-side image-host request is needed.

The APEX wordmark, line-art brand symbol and favicon are original SVG/CSS work for
this demo. Typography uses Manrope and Cormorant Garamond via `next/font/local`,
self-hosted from checked-in Latin WOFF2 subsets. These are unchanged Google Fonts
files recovered from the existing successful build cache, allowing development
and production to work without font downloads. Their copyright notices and full
license are in `apps/web/src/assets/fonts/OFL.txt`.
Their Google Fonts distributions use the SIL Open Font
License; font project records: https://github.com/sharanda/manrope and
https://github.com/CatharsisFonts/Cormorant. Existing starter SVG assets remain
unused and have not been deleted.
