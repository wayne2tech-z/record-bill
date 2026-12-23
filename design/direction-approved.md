# 方向选定

> **部分过时**：颜色和字体仍然有效；胶囊时间线、4 个标签和「账户」标签已经不用了。现状看 [ARCHITECTURE.md](../ARCHITECTURE.md)。

## 展示了哪几版
| 方向 | 文件 | 截图（打磨后 r2） |
|---|---|---|
| 1「计算器」 | design-demos/dir-1.html | shots/dir-1-r2-board.png, shots/dir-1-r2-dark-board.png |
| 2「红格账簿」 | design-demos/dir-2.html | shots/dir-2-r2-board.png, shots/dir-2-r2-dark-board.png |
| 3「钱有形状」 | design-demos/dir-3.html | shots/dir-3-r2-board.png, shots/dir-3-r2-dark-board.png |

备选（未做完整版）：卡 5「玩味 3D 材质」、卡 6「民国书衣」。

## 用户的选择（原话）
> design/design-demos/dir-3.html 这个我觉得可以（原话里是这个文件在本机的完整路径）

选定：**方向 3「钱有形状」**，整体采用，没有混搭。日期：2026-12-21。

## 带进正式实现的设计决定（从 dir-3.html 提取）

**颜色只回答两件事**：暖橙 = 花出去的量（胶囊、进度、分类深浅）；薄荷绿 = 进账（数字前永远带 +）。其余都是墨蓝和它的明暗。分类不用彩虹色，用暖橙的深浅梯度。

| Token | 浅色 | 深色 |
|---|---|---|
| bg（页面底） | #F2F4F7 | #0E1626 |
| surface（卡片/面板） | #FFFFFF | #172236 |
| surface2（次级面） | #E9EDF3 | #213049 |
| rail（时间线竖线） | #C3CCD9 | #2E3E5A |
| hair（分隔线） | rgba(15,26,44,.10) | rgba(255,255,255,.08) |
| text | #0F1A2C | #ECEFF5 |
| muted | #566377 | #9AA6BB |
| orange（胶囊、进度填充） | #E0640A | #FF9F45 |
| orangeText（橙色文字，满足 4.5:1） | #B0510A | #FFB066 |
| mint（收入图形） | #2FB487 | #5ED6A6 |
| mintText（收入文字） | #0C7A52 | #6FE0B2 |
| track（进度轨道） | #E1E6EE | #22314A |
| key（键盘数字键） | #EDF0F5 | #22324C |
| inverse（"记下"键等反色块） | bg #0F1A2C / text #FFFFFF | bg #ECEFF5 / text #0E1626 |

**字体**：数字与西文用 Archivo（可变字体，宽度 78–92% 做大数，等宽数字 tabular-nums），中文用系统苹方 PingFang SC。正式实现时 Archivo 自托管（woff2 打进 PWA 离线缓存），不依赖 Google Fonts。

**签名处**：账单页的胶囊时间线。一条贯穿竖线，每天一个节点，每笔一颗暖橙胶囊，高度 = 6 + 30·lg(金额)，封顶 120，宽 20px（原型是 4 + 46·lg、封顶 200，S5 打磨时因列表太稀疏而收小）；金额文字永远在旁边。转账是空心胶囊、不带符号、不计入"本月已花"。

**账单页顶部**：一个大数「本月已花」+ 小字参照值 + 进度胶囊（并标出本月已过天数）。参照值在正式版里要用真实可算的数（上月全月或上月同期），并在字面上写清楚是哪个。

## 原型打磨记录里留到正式版的问题（polish-log-dir-3.md）
1. 记一笔面板：键盘下方约 100px 空白。
2. 账户：小额余额的进度条缩成一个点，像显示错误。
3. 近 6 个月图：收入胶囊比支出更高更亮，抢了支出的注意力。

## 未执行的技能步骤
- `learn.py add --kind preference`（记录品味偏好）、`design_lint.py ledger add`（外观账本）：本机无 Python，未执行。
