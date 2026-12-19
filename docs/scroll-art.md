# 汴京侠影场景制作记录

用 Codex 内置 image_gen 生成。十张关卡远景分别以张择端[《清明上河图》对应画段](https://commons.wikimedia.org/wiki/File:Alongtheriver_QingMing.jpg)为构图参考。各段画面改为便于横版移动的视点，人物和建筑有取舍。下方列出实际采用的提示词，依次拼接通用段、关卡段与道路段，虹桥仅用通用段和关卡段。

## 通用段

Use the attached historical crop as the geography and point of interest guide. Reconstruct its inhabited space as a scene the player can actually walk through, in rich crisp hand-pixelled 2.5D. ONE seamless ULTRAWIDE PANORAMA, widest possible landscape image 3:1 aspect ratio horizontal. Full bleed actual in-game environment art, not a screenshot or framed scroll. Northern Song China, Zhang Zeduan's Riverside Scene at Qingming Festival, beautiful morning spring sunlight, teal-grey and amber tiled roofs, russet timbers, jade willow green, muted rustic scarlet accents, lively and particular, warm limited ink-and-wash palette, chunky art-directed 16-bit pixel clusters with crisp dark outlines. Legible handcrafted silhouettes and square pixel edges, no blur or smooth painting. This is for a premium Chinese side-scrolling action RPG. Oblique 2.5D slightly elevated camera sees tops of the roofs and sides of buildings. Crowds of small detailed merchants and villagers in Song hanfu going about their business, donkeys, goods; fine detail in architecture, side paths, asymmetry. No giant protagonist, no close up, no fantasy, no modern elements, no lettering, UI, border, seals, sky text, menus or collage.

## 关卡段

### [1　郊野春行](../src/scroll/views/0.webp)

A rural open landscape at the beginning of the scroll. RIGHT a little pack donkey train carrying charcoal bundles and a pale pink blossoming fruit tree; centre a rustic thatched country farmhouse and fenced kitchen garden, winding stream, bare gnarled early spring willow trees, furrowed fields, birds and pale celadon hills in airy mist. LEFT a low wooden footbridge over a creek beyond the road and more twisted willow trees. No city.

### [2　柳堤驿路](../src/scroll/views/1.webp)

On the country post road by the willow embankment. From right to left, immense old willow trunks with pale new green branches; a festive group carrying a small covered sedan chair decorated with flowers; rough timber and thatch roadside tea-house with wine jars, handcart and market square under shade. On the far left the river comes into view with the first small skiff. Countryside, intimate and lush.

### [3　汴水初渡](../src/scroll/views/2.webp)

First bend of the Bian River. On right a rustic riverside village opens onto an embankment with a grimy little ferry landing and several oared wooden ferries unloading grain, center clear blue-green sparkling water and long timber canal barges moored by old willow; on the left bank a modest waterside Song inn with striped roof shade and fishing boats. Near shore road is dusty paved earth.

### [4　漕舟竞发](../src/scroll/views/3.webp)

Great Song grain transport wharf, view across the river from a tawny paved stone embankment road. Multiple large distinct wooden river barges with curved bamboo roofs, furled ochre sails and detailed ropes, busy barge haulers and dock porters unloading bundles and stacked grain sacks. Deep jade rippling water, left turning river, lively timber warehouse docks and far-bank tiled shops and trees. No great bridge yet.

### [5　虹桥风波](../src/scroll/views/4.webp)

2.5D pixel art, Northern Song dynasty Riverside Scene at Qingming Festival, arched wooden Rainbow Bridge crowded with pedestrians and carts, wooden boats on river, crisp pixel edges, limited warm ink-and-wash palette, no blur. Beautiful overhead oblique view of the iconic single huge self-supporting crescent long-span rainbow arch of interwoven wood logs without piers across the Bian River in the MIDDLE DISTANCE; ONE big ship with lowered mast being towed underneath as in the reference. Teeming with a market on the bridge with ochre umbrellas, people looking over railings. Show bridge ONCE clearly silhouetted across the center in TOP 60% of image. Shops and willow trees on both banks. LOWER 40% should be entirely glittering jade-turquoise water with ripples, a few small boats, enough open water for the near crossing game layer. No road or bank or big boats in foreground.

### [6　桥头百货](../src/scroll/views/5.webp)

An immensely busy bridgehead bazaar. Far right the end of the wooden rainbow arch crowded with travelers. Center fabric umbrellas, flower vendors, jugglers, seafood stalls and hanging silk, densely packed pedestrians, water and boats beyond. Left a traditional tall timber scaffolding decorative market gate made from many bamboo spars with flags, beyond it the district of merchants' tiled houses. Tawny paved street.

### [7　十字街口](../src/scroll/views/6.webp)

Street crossroads of the inn keepers. Warm sun, a small branch road between two high-roofed traditional Chinese Song era courtyard buildings, first hints of city wall at far left, a water carrier, two old spreading trees with shade, large harnessed ox cart, hawkers selling baskets and provisions. Distinct blue sky light reflected off grey tiled roofs. Pedestrians gathered at a roadside storyteller.

### [8　东角子门](../src/scroll/views/7.webp)

Approach to Bianjing's city gate, a crowded footbridge over a moat BEHIND the road at right, pack CAMELS, wooden carts and groups of traders, banners and trees beneath a towering authentic Northern Song Chinese fortified rammed-earth city gate at left, a massive rectangular dark tunnel through a tall thick earth wall with a wooden two storey guardhouse sitting on top of it. Wide dusty stone road.

### [9　市楼寻踪](../src/scroll/views/8.webp)

Within city walls. Enormous Song Chinese rammed-earth wall and a tall rectangular gate tunnel crowned by wooden gate-house on far RIGHT, from right to left a camel caravan, busy stone street, wealthy district of beautiful two-storey teahouses with balustrades and people upstairs, grey layered tiled roofs, ancient market street hanging shop banners, stalls with pots and cloth, isometric view, clean outlines, late afternoon.

### [10　汴京长街](../src/scroll/views/9.webp)

Grand final Bianjing high street inside the city, monumental colorful two-storey traditional Song wooden restaurant with elaborate many tiered ceremonial shop facade of lashed pole gate and flags in centre. Rows of prosperous pharmacy and silk shops, ceramic stalls and rich two-story mansions with bluish tiles. Crowded market of tradespeople, wooden carts, fluttering banners, baskets and festive lanterns beginning to glow, rich amber late afternoon light.

## 道路段

Composition strictly for a SIDE-SCROLLING street game: a broad level sunlit warm ochre ROAD running exactly horizontally from the extreme left to the extreme right across the ENTIRE BOTTOM 28% of the image. The foreground road must be EMPTY, open for players; a few scattered stones and cart ruts. No railing in front, no foreground occluders, no obstacles and no cliffs on this road. Absolutely no perspective vanishing road towards horizon. All the activity, people, props and story are in the upper 72%, just behind the playable lane.

## [标题画面](../src/scroll/dusk.png)

Create the gorgeous finished key art BACKGROUND ONLY for the title screen of a premium Chinese wuxia pixel-art video game. Widescreen landscape EXACT 16:9, edge to edge. A dramatic view over Bianjing on the Bian River in Northern Song China, Qingming in spring at golden hour. On the far RIGHT third of the frame an adult heroic Chinese martial swordsman in black robes trimmed with restrained rich gold, high black ponytail, vivid scarlet red scarf streaming in the wind off to the right, one hand holding a curved silver dao sabre angled down toward lower left, stands on ornate dark blue-black tiled Chinese eaves looking away towards the left over the river. Hero seen full body from back three-quarter view, powerful readable silhouette, his head at 77% across and 23% down, feet at 82% down. Wind catches his cloak. Lower half a fantastically rich, layered panoramic Song-dynasty town of tiled gabled shop roofs with a few glowing cinnabar lanterns, river barges and a single beautiful ACTUALLY WOODEN BOWED RAINBOW BRIDGE over a luminous golden river, tightly clustered tiny figures, merchant boats with furled sails, distant city gate and pagoda receding into luminous mist, like Zhang Zeduan's Along the River During the Qingming Festival come to life. Soft layered celadon mountain silhouettes, brilliant pale yellow sun near 60% across, a pair of tiny dark swallows. VERY IMPORTANT: the upper LEFT 50% should have a quiet open light apricot parchment sky with minimal detail, suitable for adding a dark title later. Darker terrain at bottom left. A few graceful weeping willow branches at extreme top-right only. Carefully crafted hand-placed SQUARE PIXEL ART, visibly stepped edges, rich dark teal shadows, dusty jade, coral, pale apricot with bright golden sunlight, spectacular atmospheric perspective and reflections. Pixel clusters like a lovingly detailed 480x270 16-bit adventure game landscape at 4x nearest-neighbor upscale. No painterly smudging. No text of any kind, no logos, no UI, no border, no frame, no numbers, no stamps.

## [街边道具](../src/scroll/riverside.png)

Asset atlas for a side-on 16-bit pixel art action game in Northern Song China. Transparent PNG. Exact landscape aspect ratio 3:2, EXACTLY SIX very beautiful fully separated individual prop sprites, arranged on a neat 3 column by 2 row grid with invisible equal cells. Each sprite sits on its own baseline, all objects viewed from the SIDE and FRONT, NOT isometric nor top down. Beautiful crisp square chunky pixel clusters, true pixel art, dark ink plum outlines, warm clear golden late afternoon light from upper left, saturated scarlet lanterns, dark pine teal and jade foliage and shadow, honey oak and brown wood. The palette of premium handcrafted 16 bit arcade games. Each object entirely visible with generous empty transparent margins on all sides. One sprite per cell. TOP ROW: left: full spreading Chinese weeping willow tree, dark gnarled bending trunk with lush layered dangling strands of fresh green leaves. center: a small open-air wooden Song market stall, with faded striped coral and linen awning, a few ceramic wine barrels, low counter, reed baskets and a bright red lantern. right: a brown wooden ornate wayside lamp post with curved tiled mini eave and ONE very luminous red hanging Chinese lantern with tassel, simple square stone foot. BOTTOM ROW: left: pile of two big tan woven straw wrapped bundles and clay wine jugs with red tied cloth covers. center: side view of a small parked ancient wooden wheelbarrow hand cart with large spoke wheel and sacks. right: a wild leafy peach tree in full bloom, a long graceful curving dark gnarled brown trunk, detailed dense clusters of warm pink and cream cherry-like blossoms intermingled with tiny sage leaves and a few grasses around root. NO characters at all, no lettering, no text, no words, no effects, no ground, no shadows under sprites, no background, no frame.

[商铺、摊位、行人、牛车和漕船](scroll-town.md)另有图集及坐标说明。
