# Plant encyclopaedia coverage

GOM separates a plant's growing requirements, its planting window and fit for a
specific garden place. A published care guide does not by itself establish a
local sowing window or a place recommendation.

Run `node scripts/audit-plant-care.cjs` to count full, partial, and lookup-only
plant groups. Add `--list-incomplete` for the remaining names grouped by status
and category, with reference links where present. The audit counts catalogue
groups rather than aliases or named cultivars. Check named cultivar overrides
separately.

## How to add a guide

1. Confirm what crop or species the name means. Check botanical synonyms and
   shared common names. Never inherit a different species' profile just because
   one name contains the other.
2. Find a primary horticultural source for the exact plant: a government
   growing guide, university extension, botanical garden, trial report, or the
   breeder or nursery's own data for a named selection. Use Australian sources
   for Australian dates where available. Write original short guidance and
   retain the source link.
3. Record what light and water it needs, shelter or support, what happens after
   picking or flowering, and its winter behaviour. Explain consequential
   differences rather than flat claims about an entire genus or every variety.
   Don't give fixed watering days or amounts that ignore pot, heat and soil.
4. Verify establishment separately. Seed, a transplant, a cutting and a bulb
   have different timing. Publish a regional month strip only with a
   corresponding source and starting method. When dates aren't supported, a
   sourced cue such as "while the weather is warm and frost-free" can be more
   useful than a blank chart; don't turn that cue into calendar months.
5. Test the exact search from When to Sow, including no Growing Places and a
   phone-width layout. Confirm genuine unknowns remain labelled and do not
   become a recommendation from the map. Keep cultivar details marked as
   crop-level unless that exact cultivar has its own evidence.

## Order for expansion

Finish frequently grown vegetables, cooking herbs and common backyard fruit
first, while adding specific gaps reported by triallers. Then work through
seasonal flowers and bulbs, Australian natives, tropical ornamentals, and
less-common or specialist entries family by family. Research each group before
publishing its profile, even when a source covers several related plants.
