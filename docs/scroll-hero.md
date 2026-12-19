# 红巾侠士的招式与图集

[角色渲染](../src/scroll/hero.ts)使用同一套人物图集与同一个脚底锚点。三门武学切换时，主角的面貌、衣着、比例与朝向保持一致。刀有宽背、曲尖与金色刀镡，剑有中脊、直刃与青玉剑格。两种兵器由代码按像素绘制，围绕每个姿势的手心旋转。拳术直接使用空手图。

## 素材和许可

美术基于 Linzaer 的[《斩夜行》](https://github.com/Linzaer/nightfall-blades)，按 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) 非商业改编。详见[原作素材声明](../ASSETS.md)。角色参照为原 [cast.png](../public/art/cast.png) 第一行。新增动作由 Codex 内置 image_gen 生成，原作角色的改编图沿用上述署名和非商业条件。

| 资源                                        | 用法                                                                                                         |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| [scarf.png](../src/scroll/hero/scarf.png)   | 4×4 空手姿势，取冲刺、待机、起跳、下落、受击与攻击关键帧。第一行仅首格用于闪避。                             |
| [stride.png](../src/scroll/hero/stride.png) | 专用六帧跑步，左右腿交替，每帧 55 毫秒，按从上到下、从左到右读取。                                           |
| [fallen.png](../src/scroll/hero/fallen.png) | 沿用原 [reaction.png](../public/art/reaction.png) 中的倒地姿势，按原图集第 0 行第 9 号矩形裁出，未重绘。     |
| [poses.json](../src/scroll/hero/poses.json) | 先记裁切区左上角和宽高，再记脚底锚点和手心的原图绝对坐标。每张图集有固定参考高度，蹲伏与举手时保持人物比例。 |

[演武场](../src/lab/attack.ts)定义的出手前摇、命中时刻和收招时长驱动动作。刀斩从身后挥出，剑按横斩、撩剑和重劈衔接。独立重击与第三击共用举过头顶后压向地面的动作。拳术依次为直拳、摆拳、升龙拳，重击为双掌。方向翻转同时作用于身体和武器。

## 图集生成提示词

两次均启用透明背景。底图参考原作角色图，跑步图参考本次生成的底图。

### scarf.png

Create a polished transparent PNG sprite sheet for my 2D pixel art game. The reference image is a pre-existing character sheet from this project. Take ONLY the red-scarf black-haired young Chinese male martial artist in the TOP ROW as the reference character. Keep his normal adult proportions, face, black high ponytail, windswept scarlet scarf trailing LEFT, black long tunic with gold edging and red lining, gold forearm guards, black trousers, dark boots. Same high quality hand shaded sprite pixel-art, crisp dark contour, saturated reds, highlights. Remove ALL weapons. Hands are visible bare clenched fists for later weapon attachment. Never include the other two characters.
Generate a precisely aligned four by four grid, 16 isolated full-body sprites in total at identical scale, facing screen RIGHT in every cell, side view. No borders, no labels, no numbers, no words, no cast shadows, no light effects, no speed lines, absolutely nothing outside each sprite. Each occupies the middle 82% of an equal square cell, lots of transparent gutter around each entire body, no overlap, no cropping of feet, hair or scarf. Clear silhouettes, same outfit on every sprite. All bodies from head to toe.
Row 1 from left to right: four successive keyframes of a RUN CYCLE, alternate near and far legs and opposing arm swing! (1) right leg stretched forward, left leg trailing, right fist back. (2) right foot planted beneath hips, left knee passing through, arms passing. (3) left leg stretched forward, right leg trailing, right fist forward. (4) left foot planted, right knee passing, arms passing.
Row 2: (1) standing ready looking right, front fist up and rear fist by hip, wide stance. (2) jumping up one knee tucked, other leg trailing. (3) falling with both feet underneath, arms spread. (4) recoiling to a hit, back arched, head tilted back.
Row 3: (1) coiling into a punch, leaning forward, right fist drawn back behind hip. (2) long low horizontal straight punch fully extended to right, feet apart. (3) powerful bent arm hook punch to the right with turned torso. (4) open-handed double palm strike pushed forward together.
Row 4: (1) very low crouch, front fist low near ground. (2) rising uppercut right fist forward and UP high above head. (3) overhead hammer fist windup with both hands together above head. (4) hard descending punch with fist low to front right and bent front knee, deep lunge, back leg stretched back.
Maintain 4 clearly separated rows by 4 columns on transparent background. This must be a practical animation spritesheet.

### stride.png

Make a new transparent RUN CYCLE sprite sheet from this referenced 2D video game martial artist. Draw exactly SIX new frames in TWO ROWS of THREE columns with generous transparent gutters. Each cell one complete full-body high quality pixel character. Only running poses, identical black haired young male character from the supplied reference, always facing RIGHT, pointing right, red scarf flying behind to the LEFT, gold embroidered black Chinese tunic, black trousers, black boots with gold trim. Empty fists, no weapons, no shading on ground, no glow, no lettering, no grid outlines. Keep camera and body size and proportions identical, each entire figure clearly separated. This is for a real side-scrolling game, use a proper Eadweard Muybridge running cycle. Important: each ROW is a DIFFERENT leg leading. The leg and arm CLOSER to the viewer have bright highlights; shade the far leg and arm darker. Every pose leans dynamically forward, all six heads facing RIGHT.
Read left to right top then bottom.
TOP ROW NEAR leg leading, near arm BACK: 1. Long stride with brightly lit near boot fully outstretched FORWARD to right heel strike; the dark far leg is trailing behind. 2. Weight down, near foot flat under chest, heel of far leg is kicking backward up to bottom. 3. Passing pose, near foot planted behind waist, dark far knee aggressively driving past toward right, body raised.
BOTTOM ROW FAR leg leading, near arm FORWARD: 4. Reverse leg of frame 1! Now the dark far leg fully outstretched forward, and the lit near boot is behind, and near arm is in front, fist held up by face. 5. Far foot touches down under chest, the lit near leg is kicking out behind, near arm swings down. 6. Far foot planted behind waist, near leg passing, bright near knee coming up in front, near arm stretches backwards.
Six full sprites each in its own cell, no overlap or cropping. Same character visible head to toe with uniform height. Ensure half the poses have a different leg extended in front.
