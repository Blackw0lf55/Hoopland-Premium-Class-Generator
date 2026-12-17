# Hoop Land Premium Generator
Create realistic accurate classes for hoopland that you can upload and use right away! Control every aspect of player generation for easy class creation!

The main screen includes links to the Hoop Land Discord channel and Buy Me a Coffee.

Real-player looks use supplied roster references, imported appearances and
community-approved edits. Features without a reference use neutral placeholders,
not predictions. Review appearances before downloading; preview edits are
included in the export. Awa Fam's source name variations are normalized before
matching.

Fictional players, including fictional fill-ins in real classes, use hairstyle
pools weighted for the selected class year through the 1990s; modern classes
retain the existing pool. For historical men, light skin uses a white-style
pool, bronze and dark skin use a Black-style pool, and medium skin uses shared
styles only. Skin tone is an imperfect visual proxy, not a determination of
race; these are broad approximations, not restrictions on individuals.
Real-player looks from saved references or edits take precedence;
otherwise a neutral, period-aware placeholder is used. Hairstyle history is
informed by [this overview of NBA hairstyles](https://andscape.com/features/haaaaaair-ball-nba-hair/)
and [this general historical overview](https://hairstyleatlas.com/historical-hairstyles).
Fictional players assigned Japan use the curated Japanese hairstyle and facial
hair pools and hair color `201B00`, regardless of year. Country is not a
measure of ethnicity; this is a country-specific generation setting, not a
restriction on the appearance editor or real players. Existing grayscale
export rules still apply to historical classes through 1965.
Fictional players from the Philippines use the three skin tones and dark hair
colors in the supplied class. Men use its hairstyle and facial-hair IDs;
women use the usual hairstyle rules. Real players and manual edits are unaffected.
Indonesia uses the same approach with its supplied skin tones, dark hair colors,
and men's hairstyle and facial-hair IDs. Its name pools are approximations:
many Indonesians do not use hereditary surnames, though the export requires a last name.
Fictional players use broad country/region skin-palette weights, with
variation; East Asian, South Asian, Middle Eastern/North African and Latin
American profiles also favor dark hair. Modern hairstyles include additional
textured styles for darker palettes and favor selected styles for Hong Kong;
both genders retain a variety of styles. These are generator defaults, not
demographic measurements. The appearance editor can change them.

Attribute minimums and actual/potential maximum caps adjust in 0.5 increments.
Minimum defaults follow the approved draft/freshman position-floor tables;
position-specific minimums still apply.
Actual defaults show the normal class ceiling (7 for draft, 5.5 for freshmen,
and 1 for women's dunking). Unchanged maximums retain position, gender, and era
limits; explicitly adjusted maximums override position-specific caps for all
players. GOATs and reported women dunkers retain their exceptions while the
relevant maximum is unchanged. Returning it to its default restores the
exception. Edited minimums and maximums take precedence over conflicting
automatic position floors and overall budgets; potential is raised or lowered
as needed to fit the selected ranges. Explicit minimums also override
conflicting historical attribute bans. GOATs still require five-star potential.
The first adjustment asks for confirmation; canceling leaves the defaults in
place. Returning all limits to their defaults restores the automatic rules.
The left and right halves of each bar segment show the corresponding half-point
limits.

Draft players can receive one level-1 starter skill (HIG, SPA, CLA or DIM),
with higher current ability making a skill more likely. HIG is limited to men
with at least 4 dunk ability. Freshman players receive no starter skills. The
skill objects follow the save-file format; in-game behavior is not verified.
Fictional players have a 33% chance of tattoo-style body colors and a 45%
chance of accessories, including arm or leg sleeves. Sleeve and head accessory
colors use team primary, secondary or tertiary colors. Real-player placeholder
appearances do not invent tattoos or sleeves. Random shoe, lace and sole colors
use a broader palette when random shoe colors are enabled.

The supplied NBA 2027, WNBA 2026 and NCAAW 2025 roster files provide
position-group reference distributions for draft men, draft women and
freshman women, respectively. Their `yrs: 0` players provide approximate
rookie/freshman baselines; the WNBA sample includes some experienced
international players. Current rating budgets, attribute priorities and
tendencies blend those references with tier, archetype and available college
statistics. Dribbling growth uses the group’s observed average instead of
forcing four full rating points of growth; potential remains a separate career estimate. The
editable height and weight limits for fictional players default to the corresponding
gender and class sample's position-group 5th–95th percentiles. Because no men's
college roster was supplied, fictional men's freshmen use the men's draft
rookie ranges as an approximation. The PG minimum defaults to 67 inches for
both genders. Generated heights and weights
stay within those limits, including outliers; an invalid range identifies the
position. Generated dimensions favor the midpoint of the relevant gender and
class position-group reference ranges, becoming less likely farther from it.
For men's generated or estimated heights, the chance of being below 6 feet is
at most 5% when the allowed range includes 6 feet or taller. A custom range
entirely below 6 feet is honored.
These midpoints approximate averages; they are not measured position-specific
means. When custom limits exclude the midpoint, the nearest limit becomes the
most likely value. Edits are retained when switching between class types or genders.
Real classes skip Spec Limits and use available player-specific heights and
weights from class tables, matched ESPN draft identities and basketball
profiles, NBA/WNBA player-ID profiles, or season-matched college rosters. Women's school-roster heights
are also used when the name and season match unambiguously. Profile
measurements may reflect a later season, and source data can be missing or
incorrect; accuracy for every player cannot be guaranteed. When a measurement
is missing, it is estimated from recommended position ranges, marked `est.`
in the player preview, and reported after generation. Missing measurements use
the same center-weighted estimates and men's height rule; supplied real measurements are not altered.
Height (inches) and
weight (pounds) can be corrected in Edit Attributes before download; changes
are local to the class. Freshman ratings are estimates, not verified
freshman-season outcomes.

The compact reference file also stores appearance fields from the supplied
active rosters. Real-player matches require an unambiguous name and gender;
where a name appears in multiple rosters, the 2026 pro rookie draft class,
matching college or 2025 college freshman class can disambiguate it.
Roster appearances are defaults,
not guaranteed likenesses; existing user-provided corrections and
community-approved edits override them. The original
roster files are not included. To rebuild with replacement files, run
`node scripts/build-roster-reference.cjs NBA.json WNBA.json NCAAW.json`.

The country selector includes every named country in the location catalog.
Japan has a dedicated Japanese first- and last-name pool. Existing country
pools have expanded first- and last-name lists. Additional locale pools are
derived from [Faker](https://github.com/faker-js/faker/tree/8d7e0f2e95e5b03f6de9e8fa6d7e87560ff68703/src/locales)
(see `data/FAKER-NAMES-LICENSE.txt`). The remaining selectable countries
use small curated country-specific lists, labeled as approximate; they may
repeat and cannot represent every language or community. Fictional first
names and surnames favor the least-used names in each class, including when
fictional players fill a real class. This reduces repetition without changing
real-player names.
Belgium remains available
from the original selector, but has no catalog location and uses a fallback.
For fictional men's and women's players, country weights use the same
[2026–27 NBA opening-night snapshot](https://pr.nba.com/international-players-2026-27-nba-rosters/)
(including two-way players), not WNBA data or live rosters. The
[519-player total](https://cdn-uat.nba.com/news/2026-27-rosters-by-the-numbers)
minus 125 international players gives the US weight of 394; available
international countries use the NBA's listed counts. Countries with no
listed players receive a small fallback weight of 0.1 player. Counts for
countries unavailable in the selector are excluded. The default ten countries
are the largest listed counts, normalized to 100% across those ten (ties
follow the snapshot ordering). Tap a flag to replace a country, add another
at 0%, or remove one; existing percentages are preserved. Percentages can be
edited to two decimal places and must total exactly 100% before generating.
The selector has its own
screen after Spec Limits; both screens are skipped for
real classes: real players retain their sourced country, and any fictional fill
players use all available country weights.

Fictional players have a mean current-rating adjustment of zero for the US and
-5 export points for other countries; individual offsets vary around that mean, including
occasional positive exceptions. Position, overall and potential limits can
reduce the effective adjustment. These are game-balance estimates, not measured
differences in ability; real players are unaffected.

Fictional height centers shift by half the difference between country and US
adult means, limited to two inches; weight centers adjust proportionally to
height squared. The existing position-specific limits still apply. The inputs
are [NCD-RisC's 1996 birth-cohort estimates](https://github.com/owid/owid-datasets/tree/master/datasets/Human%20Height%20-%20NCD%20RisC%20%282017%29)
via Our World in Data, not basketball-player measurements. Cayman Islands uses
the Bahamas as a regional approximation because it was absent in that dataset.
Sourced real-player dimensions are unchanged.

From the title screen, **Import Data** reads player data from a Hoop Land JSON
or TXT roster or class file (up to 256 MiB and 100,000 listed players). Enter a
league and season such as `NBA 2006-2007` or `WNBA 2026`. Only player data is
imported; teams, logos, courts and other images are not imported. Upload only
files you have permission to share.

**Team Roster Generator** uses the bundled women's college school-roster
snapshot and available NBA, WNBA, NBA G League, Australian NBL and men's and
women's college rosters from ESPN by team and season ending year. The season
selector includes historical years, but selecting a year does not mean that
roster data is available. ESPN team lists can include teams not
active that season. ESPN roster responses may omit team identity and may return
only the current roster for an earlier season request. Responses with a different
reported team or season are rejected. If season metadata is missing, the current
roster is accepted only for the scoreboard's confirmed current season and marked
unverified; historical team lists without season metadata are rejected. The metadata does not independently verify
every roster member. Sources may be incomplete or outdated. The generator estimates
player ratings and missing biographical details using the existing draft or
freshman generator; those are not verified season ratings. Unreferenced
appearances are placeholders, editable before download. Missing or unsupported
countries default to the US and are identified in the generation message.
When ESPN supplies a birth date, roster ages are calculated at an approximate
season end (June 30, or December 31 for the WNBA and NBL through 1998). Present-day ages and
experience and college class standing are not used for historical seasons when
season-specific data is unavailable; missing details remain estimates.
When available, uniquely matched college player-season statistics from the
selected team inform estimated attributes and tendencies. School-name variants
are accepted only when they identify one statistics team, including through
unambiguous player-name matches when multiple team names share a prefix.
When ESPN cannot supply a women's college team list or roster, the bundled
2021–2027 roster snapshot is used where available. Otherwise, bundled college
player-season statistics provide an alternative for available years. Those
lists include players with recorded participation only and may omit team
members who did not play.
Review players and edit appearances and attributes in the class-style preview.
Rosters have at most 13 players. For larger real rosters, the generator ranks
players by season minutes using NBA/WNBA or bundled college statistics. If
fewer than 13 players can be matched unambiguously, or the league's statistics
are unavailable, generation reports the limitation instead of selecting
arbitrarily. Unmatched players are noted and excluded from the ranking.
NBA/WNBA rankings use minutes with the selected team, not a traded player's
combined league-wide total; if team abbreviations or stints cannot be matched,
the affected players are not ranked.
For college teams from 2010 onward, an automatic Bart Torvik check compares
unique player names against that team's season statistics. A name match is not
identity verification, and players without recorded statistics may be absent.
The check requires a uniquely matching team name and an available Bart Torvik
response; it does not verify coaches or replace the source roster.

Real team generation also attempts to apply matching imported player data and
appearance references. Name-based matches require review. In real previews,
fictional replacement players have black borders; real players whose appearance
is unknown remain real players and are not given that border.

Select **Fictional team**, choose gender and level, then enter team details,
attribute limits and country percentages to generate and review a roster. Recommended physical
limits are used. Pro and college players use draft and freshman generation
respectively, so their ratings and ages are prospect-based rather than a
simulation of a full veteran team. Enter a team name, short name and location
from the coordinate catalog; these replace the corresponding template fields.
Strong, Balanced, and Rebuilding use the class generator's Strong, Average,
and Weak distributions; Random chooses one of those distributions.
The fictional head coach's name, archetype, strengths and tendencies are
generated, with ratings as estimates. The new head coach's inherited career
history, awards and progression are cleared. Head- and assistant-coach ages are
randomly generated from 35 through 60 for both real and fictional rosters. The
built-in neutral template supplies coach appearances and remaining staff fields.
Staff league values are set to the chosen level.
For real teams, an explicitly identified head coach from the roster response
supplies the coach's name; otherwise a fictional coach is generated and the app
warns that the coach could not be verified. Coach ratings are estimates.

Download the team directly from the preview as a single team object; no template upload is required.
Real teams without an unambiguous city in the location catalog use placeholder
coordinates and show a warning. Generated team and player IDs may conflict with
an existing league; game import
compatibility is not yet verified. The bundled snapshot's license is in
`data/WOMEN-ROSTERS-LICENSE.txt`.

Supported player appearance fields, attributes, tendencies, age, dimensions,
position, years, number, country and hometown are sent to the shared player
storage, scoped by the selected gender and roster level
and the first year of the entered season, regardless of gender values in the
file. The import screen reports failures
and progress while uploading.
Appearance baselines remain global by name and gender; duplicates
in a file are skipped and existing built-in or imported baselines are never
replaced. Other player data is scoped by gender, pro/college level, year and
name. Duplicate records use the lower current and potential value separately
for each attribute; the first saved biography and tendency fields are retained.
Imports are shared and unmoderated. Name matching can confuse different people,
including across uploads; review players before downloading.

Image storage uses dedicated R2 buckets: `hlimages` (production) and
`hlimagepreview` (previews). Application-managed image reservations are capped
at 9.5 GB and 0.3 GB respectively, in decimal bytes. Reservations are shared
across previews using the same bucket and may remain after a failed upload;
objects written outside this application are not counted. Cloudflare R2
operations and other stored data can still incur charges.

Before downloading, approve the appearances to share manually changed skin,
hair color, hairstyle and facial-hair (men only) selections. Only changed
fields of real players are shared, not unedited placeholders or whole class
files. Future generations match the same name and gender across class types
and years and combine up to five recent approvals per player: the middle skin
shade and most common other selections, with the most recent selection breaking
ties. Shared fields override the imported or built-in baseline; remaining fields
use that baseline or placeholders. Older class-scoped edits remain readable
for their original class and seed the global history when edited there; old
histories from other class years are not automatically merged.
Anyone can contribute; these edits are not moderated or guaranteed accurate.
Same-name duplicates in a class cannot be shared. Edits to fictional players
and other appearance details remain local to the generated class. Shared
storage uses a SQLite-backed Durable Object configured in `wrangler.jsonc`;
if storage is unavailable, an error is shown instead of silently saving.

Click a player in Class Preview to see current and potential stars and edit
attributes, physical ratings and the position-appropriate archetype. Before
download, separate appearance and attribute questions offer Yes (share eligible
edits), No (return to editing), and Skip (continue without sharing that
category). Approved attribute and archetype edits for real players are shared
separately from appearances and reused across years and class types by name
and gender, combining up to five recent edits. For real men's drafts from 2008
and real women's drafts, the 12 core attributes use the repeatable 75% method /
25% community blend described below. Other classes and physical ratings retain
the previous behavior: when both an upload and community ratings are available,
the upload has 60% weight and the median community value 40%. Values are rounded
to the nearest half point. Current rating limits and era restrictions still apply. Historical class eligibility
continues to require independently sourced draft or freshman records.

The class preview lists position, name, jersey number, archetype and stars:
white shows potential and gold overlays current ability. Real players use a
matched college jersey number when available; otherwise a generated number is
used and retained in the export. Generated numbers favor 0, 1, 2, 3, 4, 5, 7,
8, 11, 12, 13, 15, 22, 23, 24 and 35 for every position. Half of generated
numbers come from this group; the rest favor 0–30 for guards (including G/F),
10–50 for forwards (including F/C), and 20–99 for centers. All numbers from
0–99 remain possible. Generation notes are available under the
collapsed **Generation notes** control. The appearance preview shows that jersey number.
Opening a player shows the appearance editor
first; the bottom button switches between appearances and attributes.
In a real class, use each player's ♻ button to select a batch, then choose
**Recycle** to replace them with the next unused candidates from that
year's eligibility-filtered class list. Unselected players and edits stay unchanged;
recycled names cannot reappear in that class. If there are too few eligible
candidates, no players are replaced. Recycling uses the same eligibility
rules and data preparation as the original generation, not a new verification
of whether a selected player appeared in a previous custom class.

The appearance preview is migrating to aligned sprite layers. The supplied
bald full-body base, all 171 hairstyles (including bald), all 31 facial-hair
styles, and all 25 head accessories are available in `assets/`. Their 256×336
canvases share the base's origin and include uniform transparent top padding.
The source screenshots show different players, colors, and animation poses;
these layers are approximations, not pixel-exact game sprites.

`sprite-preview.js` composes the base, hair, facial hair, then accessories. It
recolors each layer while retaining shading and alpha and caches a bounded
number of compositions by appearance. A single packed sprite atlas avoids
per-style image requests while editing. The three asset manifests list available
styles. When a selected layer is unavailable, the editor reports that the
preview is unavailable instead of displaying the old procedural portrait.
This does not change exported values.

To prepare additional candidates, install Pillow and run
`python3 scripts/extract-hair.py --reference bald.png --sources registered/ --masks masks/ --output candidates/`.
Provide same-size, pre-registered PNGs named `style_001.png` through
`style_170.png` and manually reviewed grayscale masks named `mask_001.png`
etc. The utility compares each image to the bald reference, intersects changes
with its mask, and writes full-canvas PNGs and a candidate manifest. It does
not register screenshots or resolve their differing skin tones, poses, or
JPEG artifacts. Review and correct candidates before moving them into
`assets/`; do not deploy the generated manifest as-is. Future layers must use
the same dimensions and origin as the base.
After changing any reviewed layer or manifest, rebuild the deployed atlas with
`python3 scripts/build-sprite-atlas.py`.

Speed, strength and stamina are generated separately from the core attribute
budget and exported in half-point steps. Generated stamina averages about 8
across positions; explicit imported or edited values are preserved. Speed uses position-specific limits,
with rare outliers; a 10 is reserved for PG/G. A 10 strength is rare and
reserved for centers. Classes through 1965 use grayscale player appearances,
including accessories and shoes; their grayscale appearance edits are not
shared as modern color references.

Men's draft classes are selectable from 1947, women's drafts from 1997, and
freshman classes from 1900. Historical real rosters depend on available
sources and are not guaranteed for every year; where a freshman source reports
no class, the generator warns and fills with fictional players. A supplied
1965–66 roster informs estimated early men's draft attributes and matching
appearances; its rookie flags are not independently verified. Before the
league's three-point era, three-point ratings and tendencies are suppressed;
freshman classes during the 1967–75 college dunk ban also suppress dunking.
These are simplified era rules, not a reconstruction of every historical rule.

If the other draft sources return no players, an ESPN draft can also supply
selections when the year matches and every listed pick has a unique valid
selection; incomplete or ambiguous drafts are not used as a fallback.
Draft players with a known college also check that college's ESPN roster for
the draft-year season. The team, season and exact unique player name must match;
unavailable or ambiguous rosters are not used.

For men's and women's freshman classes, an ESPN recruiting commitment (or an
explicit college column in the McDonald's roster) can identify a college team.
The generator checks that team's ESPN roster for one exact player-name match,
the correct team and a plausible season. An
unambiguous college name can be matched against ESPN's team list when no team
ID is supplied. The roster may be current rather than historical, and future
recruits may not appear yet.

For real players in men's and women's draft and freshman classes, a sourced
hometown takes precedence over a birthplace; birthplace is a fallback and is
not necessarily where the player grew up. Explicit hometown and birthplace
columns, ESPN basketball profiles, verified college rosters, and unambiguous
exact-name Wikidata basketball profiles are used where available. Freshman ESPN
profiles require a verified college roster match or draft identity. Name
matching alone cannot guarantee identity, and sources may be missing or wrong.
Olivia Miles's Phillipsburg hometown and Azzi Fudd's Arlington location are
curated from [Miles's biography](https://en.wikipedia.org/wiki/Olivia_Miles)
and [Fudd's ESPN bio](https://www.espn.com/wnba/player/bio/_/id/4433790/azzi-fudd).

Open-Meteo coordinates must match the stated city and, when provided, state
and country. The export uses the nearest available Hoop Land catalog location
in the resolved country, not necessarily the exact city. If no reliable
coordinates or exact catalog city are found, a catalog point is assigned as an
approximation rather than `0,0`; it is not a verified hometown location. Where
the country is unavailable in the catalog, the fallback may be elsewhere.
If the catalog or location assignment cannot be loaded, the app stops rather
than exporting unlisted coordinates.

Ratings are estimates, not measured pro-level ability. Each of the 12 core
attributes starts at 1 (export value 2), and added points use the export's
2–20 scale. Potential tiers of 2, 2.5, 3, 3.5, 4, 4.5 and 5 stars cap added
points at 60, 74, 88, 102, 116, 130 and 144 respectively, except for the rare
GOAT archetype described below. Potential stars use the lowest tier whose cap
can hold the assigned potential points, including after edits. Gold actual
stars use a continuous scale of one half-star per 14.4 added points. The gold
fill is the current points divided by 144, rounded to the nearest whole percent
and capped at 100%; it is independent of the potential display. The precise
in-game threshold is not verified.
Growth is the assigned potential points minus current points. Tier names refer
to potential, not guaranteed careers.

For men's and women's draft classes, real and fictional players' current
ratings use 60–115 distributable points (41.7–79.9%, displayed as 42–80%).
Draft GOAT archetypes can reach 122 points (84.7%, displayed as 85%).
Potential remains a separate career estimate. Position, era, gender and custom
limits can prevent a player from reaching the overall maximum. Low potential
can also limit growth; a 2-star potential is 60 points, so a player at the
current minimum has no remaining growth. Shared and imported ratings are
adjusted to applicable limits; incompatible edits are reported. Manual edits
outside the range are rejected.

Freshman classes use 36–86 current points (25–60%), with five-star prospects
eligible for up to 93 points (65%). Five-star prospects normally start at
92–93 points before fictional country adjustments; custom, positional, gender,
era, or potential limits can reduce that figure. Current attributes are 2–5.5, or up to 6 for GOATs, subject to
stricter position and custom limits. Women's dunking can be 1, and era-banned
attributes remain 1. These limits apply to generated, imported, shared and
manually edited ratings; potential limits remain separate.

Current attributes have a baseline minimum of 2, except women's dunking and
era-banned attributes, which can be 1. Position-specific minimums (draft /
freshman, on the displayed 1–10 scale) are:

| Position | LAY | INS | DRB | PAS | ORE | DRE | STL | BLK |
|---|---|---|---|---|---|---|---|---|
| PG | 4 / 3 | 2 / 2 | 5 / 4 | 4 / 3 | 2 / 2 | 2 / 2 | 3 / 2.5 | 2 / 2 |
| G, SG | 4 / 3 | 2 / 2 | 4 / 3 | 3 / 2.5 | 2 / 2 | 2 / 2 | 3 / 2.5 | 2 / 2 |
| GF, SF | 3.5 / 3 | 3 / 2.5 | 3 / 2.5 | 3 / 2.5 | 2 / 2 | 3 / 2.5 | 2.5 / 2 | 2 / 2 |
| F, PF | 3 / 2.5 | 3.5 / 3 | 2 / 2 | 2 / 2 | 3 / 2.5 | 3.5 / 3 | 2 / 2 | 2.5 / 2 |
| FC, C | 3 / 2.5 | 4 / 3 | 2 / 2 | 2 / 2 | 3.5 / 2.5 | 4 / 3 | 2 / 2 | 3 / 2.5 |

Other attributes use the baseline. Regular players have these position-specific
maximums on the displayed 1–10 scale. GOAT current attributes can reach 8
instead; existing women's dunk and historical restrictions still apply.

| Position | LAY | DNK | INS | MID | TPT | FTS | DRB | PAS | ORE | DRE | STL | BLK |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| PG | 7 | 6 | 6 | 7 | 7 | 7 | 7 | 7 | 5 | 6 | 7 | 5 |
| G | 7 | 7 | 6 | 7 | 7 | 7 | 7 | 7 | 5 | 6 | 7 | 5 |
| SG | 7 | 7 | 7 | 7 | 7 | 7 | 7 | 6 | 6 | 7 | 7 | 5 |
| GF | 7 | 7 | 7 | 7 | 7 | 7 | 6 | 6 | 6 | 7 | 7 | 6 |
| SF | 7 | 7 | 7 | 7 | 7 | 7 | 5 | 6 | 7 | 7 | 7 | 7 |
| F | 7 | 7 | 7 | 7 | 7 | 7 | 4 | 6 | 7 | 7 | 6 | 7 |
| PF | 7 | 7 | 7 | 7 | 6 | 7 | 4 | 6 | 7 | 7 | 6 | 7 |
| FC | 7 | 7 | 7 | 6 | 6 | 7 | 4 | 5 | 7 | 7 | 6 | 7 |
| C | 7 | 7 | 7 | 6 | 5 | 7 | 4 | 5 | 7 | 7 | 5 | 7 |

For past NBA and WNBA draft and freshman classes, the generator looks up professional
regular-season player impact estimate (PIE) and ranks each qualifying season
against its own league and year. The comparison group requires 400 NBA or 200
WNBA minutes; smaller samples are shrunk toward a low baseline and flagged in
the preview. It averages the percentile ranks of the best two available
seasons (or one if that is all that qualifies) to estimate potential; the
preview shows the seasons and flags incomplete history. Traded players use a
combined season row, or a minutes-weighted approximation if only team stints
are available. The search covers
completed seasons from the class year through 32 years after it. Freshman
matches must also have a reported professional-season age consistent with
being 16–21 in the freshman year; ambiguous or unverifiable matches use a tier
estimate instead. For NBA seasons
before 1996–97, when NBA advanced stats are unavailable, it instead uses a
Game Score-style box-score impact per 36 minutes, omitting steals, blocks and
offensive rebound splits before 1973–74 and turnovers before 1977–78. That is
less complete than PIE and is labeled separately. The earliest NBA seasons may
also lack minutes or other required data.

For retired draft or freshman players with consistent reported season ages and complete
history, regression age uses the last season near the best two-year sustained
peak followed by two consecutive seasons below 90% of that peak. Only seasons
meeting the minutes thresholds are used; PIE and the older box-score proxy are
never mixed in one calculation. Without sufficient evidence, regression age
remains a generated estimate. Players with fewer than five NBA or WNBA seasons
use fictional regression-age rules unless a peak ending by age 26 is followed
by two consecutive qualifying seasons at least 20% below that peak.
Uploaded regression ages are not stored or used. Generated regression ages are
random whole numbers from 25 to 32; historical results are never below 25.

Generated tendencies start from the attribute ratings, then shift by archetype
(for example, sharpshooters favor three-pointers and post scorers favor post and
hook moves) with a random strength and small variation per player. Tendencies
are whole numbers from -5 to 5. Women's dunk tendency is -5 unless the player is
a documented dunker, in which case it is at most 0.

The mapping from percentile to potential is 97th: 5 stars, 90th: 4.5, 75th:
4, 55th: 3.5, 30th: 3 and below: 2.5. These are estimates, not a validated
prediction or a direct conversion from PIE to Hoop Land stars. Active players'
future peaks are unknown. Missing or ambiguous identities, insufficient
minutes data, incomplete data, and unavailable services can prevent a peak match;
the preview then identifies the draft-pick/tier fallback. Projected future
drafts use draft-order tiers, with earlier picks never assigned lower potential
than later picks. Real players and fictional draft players have a minimum
potential of 2.5 stars; fictional freshmen have a minimum of 2 stars.

Projected drafts exclude names found in the prior four draft years. If a
needed year's results cannot be verified, men's generation stops with an error;
women's generation warns that previously drafted players may remain.
Men's projections also check the current NBA season's player list; if it is
unavailable, generation warns that undrafted NBA players might remain. These
name-based checks can mistake different players with the same name.

Class-source requests time out after eight seconds and log endpoint timings
in the worker logs. Independent projected-class lookups run concurrently;
missing sources may produce warnings or prevent generation where eligibility
cannot be verified. Complete, verified class lists are cached at the Cloudflare
edge for seven days for past years and one hour for current or future years.
Incomplete or warning-bearing results are not cached. Cache availability varies
by edge location, so the first request can still take longer. Uploaded and
community player details are loaded separately after the class list.

For projected women's drafts and the 2026 prospect board, US prospects must be
verified as seniors on their college roster for the draft season; prospects
identified by the source as foreign can be included without senior status.
Unverified US prospects are excluded, not assumed to be seniors. Actual draft
selections are included without requiring historical college roster verification.
The bundled
[Sports Roster Data](https://github.com/Sports-Roster-Data/womens-college-basketball)
Division I rosters for 2020–21 through 2026–27 (snapshot from November 19,
2026) provide school-sourced class years and jersey numbers; matching requires
an unambiguous player name.
Roster class labels can reflect either academic year or eligibility and are
not guaranteed current. ESPN's matching season roster is a fallback. When
recruiting lists are incomplete, verified seniors matching the same school's
college-statistics data supplement projections, ordered by playing time, not
by an independently verified draft ranking. Missing seasons or unmatched
players can reduce the real class; fictional fill is reported. This is a
generator rule, not the WNBA's complete eligibility criteria. The projected
2027 class places JuJu Watkins and Hannah Hidalgo first and second; their
schools list both as 2026–27 seniors.

The bundled roster snapshot can be rebuilt with
`python scripts/build-women-rosters.py DIRECTORY`, where DIRECTORY contains
the upstream season CSVs. The upstream MIT license is in
`data/WOMEN-ROSTERS-LICENSE.txt`.

For current ability, where college stats are available, a composite of era-relative shooting, passing,
rebounding, steals and blocks estimates current ability and prioritizes
attributes. It is not PIE, win shares, or a validated prediction. It shrinks
toward average for small samples (up to 600 minutes), excludes dribbling and
dunking from the composite, and excludes shot-zone attributes when those data
are absent. Players without usable stats fall back to the fictional tier
estimate, as indicated in the preview.

Real men's drafts from 2008 and all real women's drafts use a repeatable
core-attribute method. The starting-point estimate uses draft or projected pick,
position-group roster calibration and available college statistics; the
position-appropriate archetype and allocation use deterministic tie-breaking.
If position is missing, small forward is used with a warning. Without a pick,
the draft-position bonus is zero. Without college stats, the estimate falls back
to pick and positional calibration. The stats percentiles use seasons in the
same era through the draft year, never later seasons. Bundled men's college
statistics begin in 2008 and women's in 2014; ambiguous same-name college
records are skipped and reported.

For each core attribute, a matching uploaded value is the method value when
available; otherwise the generated estimate is used. If community edits exist,
the final value is 75% method and 25% the upper-middle median of up to five
recent valid edits, rounded to the nearest export point. This applies to both
current and potential values. Limits and overall budgets can adjust the result,
and incompatible inputs are reported. Uploads and community edits are
unmoderated and are not verified as draft-time observations; community edits
are matched by name and gender across years and can include hindsight.
Professional career results do not affect the generated starting estimate,
but inform potential when available. If the potential budget cannot accommodate
the starting ratings and required minimums, it is raised and reported rather
than lowering the starting ratings; non-GOAT potential still cannot exceed 144
added points. Custom limits that make this impossible produce an error.
These formulas are initial estimates, not validated player projections;
physical ratings, appearances, age and other generated details are not part of
the repeatability guarantee.

Each generated player receives an archetype, also exported in `arc`: Floor
General, Scoring Guard, Sharpshooter, Slasher, 3-and-D Wing, Shot-Creating
Wing, Point Forward, Stretch Big, Post Scorer, Rim Runner, Rim Protector,
Playmaking Big or GOAT. Position-appropriate archetypes prioritize different
attributes within the player's tier budget; reliable college statistics help
choose an archetype for real players, otherwise the choice is an estimate.
Each fictional draft or freshman player has a 0.75% chance of receiving the GOAT
archetype, regardless of position or initial tier, provided the selected
attribute limits permit it, including in historical eras. GOATs automatically
receive five-star potential and can exceed the normal 144-point
limit; their generated potential varies rather than being fixed at 192. They
have at least 8/10 in each non-exempt potential attribute and, in draft
classes, at least 4/10 current ability; freshman minimums are position-specific.
Women's dunk and historical restrictions still apply. Their exported `pot`
remains 5 stars.
Real LeBron James, Michael Jordan, Kobe Bryant, A'ja Wilson, and Diana Taurasi default to
GOAT and five-star potential in draft and freshman classes, even if a pro
estimate is unavailable; conflicting shared archetypes do not override this.
GOAT appears in the preview's archetype field and its player's name is
highlighted. It cannot be assigned manually or via shared ratings to a
non-GOAT player.
Compatibility of over-144-point players with Hoop Land has not been verified.

Maximum dribbling potential on the displayed 1–10 scale is PG 10, G 9, SG 8,
GF 7, SF 6, and F/PF/FC/C 5. Point Forwards and Playmaking Bigs can exceed
their position limit by one displayed point, up to 10; GOATs can reach 10.
The generator reserves up to four displayed points
of dribbling growth, subject to the selected limits. Women receive no added
dunk points unless they match a small, sourced list of players reported to
have dunked in a college game; in that case dunk potential is capped at 5
displayed. The list is incomplete, and absence is not proof a player has
never dunked. The exceptions use player name and school, based on reports
from [NCAA.com](https://www.ncaa.com/news/basketball-women/article/2023-02-15/every-womens-college-basketball-player-dunk-game)
and [ESPN](https://www.espn.com/womens-college-basketball/story/_/id/42896118/how-many-women-dunked-college-basketball).
The women's dunk controls default to 1 actual and potential. A listed dunker
can exceed that untouched default automatically; manually adjusted limits
apply to them too.
