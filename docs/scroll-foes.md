# 长卷关卡的敌人图集

十位人类首领的造型参考本机素材库中的 willYEE [Xianxia Pixel Pack 2.1](https://willyee.itch.io/xianxia-pixel-pack)，原包标注 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。本作用内置 image_gen 按兵器分别重绘动作，每人 12 帧。原生身高为 293 至 349 像素，场上普通敌人高约 108 逻辑像素，首领高约 128 逻辑像素。第四至六号图集额外参考了主角比例，详见各组记录。原作角色、配乐和第三方内容遵守[素材条款](../ASSETS.md)。

| 关次 | 兵器   | 原包文件前缀          | 出手动作           |
| ---- | ------ | --------------------- | ------------------ |
| 一   | 朴刀   | `xf_hero_saber`       | 向后引刀，横劈     |
| 二   | 竹杖   | `xf_hero_staffbeggar` | 两手回收，向前戳杖 |
| 三   | 长弓   | `xf_hero_archer`      | 开弓放箭           |
| 四   | 短剑   | `xf_hero_heroine`     | 过顶蓄势，进步平刺 |
| 五   | 铁棍   | `xf_hero_monk`        | 举棍，沉身横打     |
| 六   | 铁扇   | `xf_hero_fanscholar`  | 展扇，脱手飞掷     |
| 七   | 长枪   | `xf_hero_spearman`    | 收枪出刺           |
| 八   | 双刃   | `xf_hero_twinblade`   | 交刃，双刺接下扫   |
| 九   | 长剑   | `xf_hero_swordsman`   | 高举长剑，纵劈     |
| 十   | 方天戟 | `xf_mob_soldier`      | 横戟突进           |

## 帧序和判定

[敌人渲染](../src/scroll/foes.ts)按兵器编号读取 `src/scroll/foes/0.png` 至 `9.png` 及同名 JSON。每条 `cells` 依次记录源矩形左、上、宽、高和矩形内的脚底锚点横纵坐标。原图面向右方，绘制时按敌人朝向翻转。

第 0 至 3 帧为待机、架势、腾跃、受击，第 4 至 7 帧为跑步，第 8 至 11 帧为蓄力、出手、收招和倒地。近战距离按出手帧从脚底锚点到武器前端的距离标定，突进距离由位移另计。弓箭和飞扇在出手时成为独立投射物。

## 图集、来源与生成提示词

- [朴刀、竹杖、长弓、短剑](scroll-foes-03.md)
- [铁棍、铁扇、长枪](scroll-foes-46.md)
- [双刃、长剑、方天戟](scroll-foes-79.md)

运行 `npm run test:scroll` 校验图集裁切、锚点、武器伸距和十位首领的变招。
