# Lantern Ward and Tideglass Works

The Citaadel entrance has a public walk from Lantern Court along Survey Row to Canal Walk. The open gate at Tideglass Works leads into a long working parcel where the cross-aisle passes the pumps, their reservoirs and a central Aaltar. An explorer can take the public streets all the way around the site or use its north exit. A short viewing stair opposite the gate faces the long frontage and its raised tank.

## Historical geography

The official district map depicts the Citaadel as a fortified landholding system. The wiki defines districts as groups of nearby parcels. It lists Humble at 8 by 8 pixels, Reasonably Sized at 16 by 16, and Spacious at 32 by 64. We retain those proportions and dimensions at a local scale of one native voxel per map pixel. [District map](https://wiki.aavegotchi.com/gotchiverse/gotchiverse-map-with-districts.png) · [Gotchiverse Wiki, Districts and REALM Parcel Sizes](https://wiki.aavegotchi.com/en/gotchiverse)

An Aaltar is the parcel's channeling installation. The historical production system couples resource-specific Haarvesters with reservoirs. The four visible machine pairs use this relationship to explain the layout of the farm. [Wiki, Installations](https://wiki.aavegotchi.com/en/gotchiverse) · [Gotchiverse Game Bible, harvesting and reservoirs](https://github.com/aavegotchi/gotchiverse-bible/blob/main/gotchiversebible.md)

The published Estaate rules describe connected parcels and keeping an access opening where enclosure would trap a parcel. This informed the open frontage of Tideglass Works. [Chapter 4, Estaate links and Waalls](https://blog.aavegotchi.com/gotchiverse-bible-chapter-4/)

## Local adaptation

Lantern Ward, Tideglass Works, the individual plots, street names, wall heights, colours and buildings are authored for this prototype. The viewport covers five humble frontages, four reasonable courtyards and one spacious farm. The district reuses the existing homes, orchard-side workshop, merchant and foundry. Eastern homestead registration still uses the local plot table. Public streets, courtyard markers and farm installations supply navigation and scenery. They do not grant land, mint assets or distribute Alchemica.

The surveyed footprint is shared between voxel ground, rendering and the atlas in `server/layer/citaadel-parcels.mjs`. Masonry, pumps and tanks use the same instanced native model geometry as the other district architecture. Source data describe public street and parcel boundaries separately. The farm's eastern gate faces Canal Walk; its second opening connects to the northern public street.

## Verification

Geometry tests check the size and shape of every plot, ownership separation and the connected gate/cross-street routes. The browser collision audit also checks the existing market and harbour route using the native avatar's horizontal radius. The farm and street images in `evidence/parcel-farm.png` and `evidence/parcel-row.png` use the native exploration renderer with fixed QA viewpoints. The higher view in `evidence/parcel-district.png` projects the same native city and chunk geometry through an orthographic review camera.
