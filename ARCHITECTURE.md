# 架构说明

给第一次接触这个项目的工程师。先读这一页，再看代码；这里只写代码里看不出来、或者要读很多文件才能拼出来的东西。

## 这是什么

「记一笔」是一个装在 iPhone 主屏幕上的个人记账网页应用（PWA）。没有服务器，没有登录，账单只存在各自手机的浏览器数据库里。托管在 GitHub Pages，不花钱。

由此带来三个约束，很多设计都是从这里来的：

- **到点自动做事是做不到的。** App 打开、切回前台或跨过零点时，才去检查该记的固定账单。
- **数据丢了就找不回来。** 数据库结构只能往上加，备份文件要一直能恢复。
- **App 很少真正重启。** 用户只是切走再切回来，所以「今天」不能只算一次。

## 目录

依赖只能往下走，前两层由 ESLint 强制。

| 目录 | 放什么 | 不许做什么 |
|---|---|---|
| `src/app` | 启动、路由、全局服务、「今天」 | |
| `src/features` | 页面和组件，一个功能一个文件夹 | |
| `src/shared` | 数据库的实时查询（`data.ts`）、文案、图标、格式化 | |
| `src/persistence` | 读写 IndexedDB（Dexie），每张表一个 `*Repository.ts` | 不许依赖界面 |
| `src/domain` | 金额、日期、统计、预算、固定账单的规则，全是纯函数 | 不许依赖数据库、界面、浏览器接口 |

## 一笔账怎么走

1. 点加号，`EntryComposer` 打开。面板里的状态和规则在 `composerState.ts`，是一个可以单独测试的 reducer。
2. 保存时调用 `addEntry`（`entryRepository.ts`），它先用 `domain/validation.ts` 检查，再写进数据库。
3. 页面用 `shared/data.ts` 里的 `useXxx` 查询，数据库一变就自动重画。**没有全局状态库，也不用手动刷新。**
4. 统计、余额、预算都不存结果，每次从账单重新算。

## 必须守的规则

| 规则 | 说明 | 在哪 |
|---|---|---|
| 金额是整数 | 单位是「分」（sen），类型 `Minor`。不用小数，不用 `parseFloat` | `domain/money.ts` |
| 金额永远是正数 | 收还是支看 `type`，不看正负号 | `domain/types.ts` |
| 日期按 UTC+8 | 不管手机在哪个时区。不许用 `getDate()` 这类方法，ESLint 会报错 | `domain/time.ts` |
| 「今天」用 `useToday()` | 渲染时自己用 `ctx.now()` 算，过夜就会停在昨天 | `app/today.ts` |
| 删除是软删除 | 写 `deletedAt`，30 天后启动时才真正清掉 | `entryRepository.ts` |
| 数据库只加新版本 | 不改已发布的 `version()`，新增一个往后排 | `persistence/db.ts` |
| 加字段要改备份 | `domain/backup.ts` 逐个字段检查，漏了的字段恢复后会丢 | `domain/backup.ts` |
| 图标的 key 不能改名 | 它存在用户的数据库里 | `shared/icons.ts` |
| 预置数据的 id 是固定的 | 测试和备份都依赖它 | `domain/seed.ts` |

## 词汇表

同一个东西在界面、代码和样式里的叫法。

| 界面 | 代码 | 样式前缀 | 注意 |
|---|---|---|---|
| 账单（一笔账） | `Entry` | `entry-` | |
| 账单页 | `EntriesPage` | 手机 `entries-`，电脑 `desk-` | 数据在 `useEntriesView`，两种屏幕分别是 `EntriesPhone`、`EntriesDesktop`，两边都用的部分在 `EntriesParts` |
| 固定账单 | `Recurring`，到期的叫 `DueRecurring` | `recurring-`，账单页上的到期卡片 `recurring-due-` | 代码注释里的 bill 指固定账单 |
| 记一笔面板 | `EntryComposer` | `composer-` | 预算面板也用它的键盘和样式 |
| 日历页（手机） | `CalendarPage` | `calendar-` | |
| 月历（电脑，在账单页右边） | `MonthCalendar` | `monthcal-` | 和上面是两个组件 |
| 预算 | `Budget` | `budget-` | |
| 每天还能花 | `budgetPace().spendablePerDay` | | 剩下的预算除以剩下的天数 |
| 平均每天 | `calendarFacts().spentPerDay` | | 已经花的除以过了的天数 |
| 账户 | `Account` | 列表 `account-`，详情 `account-detail-` | |
| 编辑面板 | `AccountEditor`、`RecurringEditor` | `editor-` | 两个共用 |
| 账本 | `Ledger` | | 只有「个人账本」一个 |

测试用的 `data-testid` 和数据库、备份里的名字没有跟着改（比如 `due-row`、`cal-day`、`recurrings` 表）。

## 容易踩的地方

- **iPhone 和电脑用的路由不一样**（`App.tsx`）。iPhone 上用内存路由，因为系统的边缘滑动会在浏览历史里来回跳；电脑上用 `#` 地址，后退键才有用。
- **电脑版（宽 1024px 以上）没有日历标签和加号标签**，这两样都在账单页里。判断用 `useWide()`；CSS 里也写了同样的 1024px，要一起改。
- **每个有账单列表的页面都自己挂了一个记一笔面板**（`useEntryActions`），标签栏的加号另有一个（`NewEntry.tsx`）。Ionic 会让切走的页面留在 DOM 里，所以测试选元素时要加 `visible: true`。
- **账单页启动时只读本月和上个月**，翻到更早的月份或搜索时才读全部。`useEntriesView.ts` 里的 `wantAll` 和 `shownMonth` 是为这个服务的，去掉的话账单多了启动会变慢（可用 `tests/perf/startup.mjs` 量）。
- **预算会一直往后沿用**，直到后面某个月另设。金额 0 的意思是「从这个月起不设」，不是「预算为零」。
- **固定账单记出来的账没有链接回去**。年度回顾靠「分类 + 备注」认出它们，所以改了备注就认不出来（`domain/year.ts`）。
- **样式是全局的**，没有做隔离。新类名要带上功能的前缀。

## 只有一个人、一个账本

这个 App 不做家庭账本，也没有「成员」。数据里还留着几个字段：`Ledger`（永远只有 `kind: 'personal'` 这一个）、账单上的 `payerMemberId`、`payerNameSnapshot`、`createdByMemberId`、`deletedByMemberId`。它们每笔都填固定值（`domain/types.ts` 里的 `SELF_MEMBER_ID`、`SELF_PAYER_NAME`），界面不显示。**不要删**：已经存在手机里的数据和备份文件都是这个形状，备份恢复会逐个检查这些字段。

## 测试和发布

| 命令 | 做什么 |
|---|---|
| `npm run dev` | 本地开发 |
| `npm test` | 单元测试，几秒 |
| `npm run build && npm run e2e` | 端到端测试，约两分钟。测的是 `dist`，**改了代码要先构建** |
| `npm run format` | 统一 TypeScript 代码格式，`npm run lint` 会检查 |
| `npm run check` | 全部检查，推送前跑 |

- 端到端测试用 WebKit 模拟 iPhone 15，只在本地跑。GitHub Actions 只跑 lint、类型检查、单元测试和一个冒烟测试。
- `tests/e2e/audit.ts` 检查每一页的按钮不小于 44pt、有名字、放大字号不溢出。
- 推送到 `main` 就会自动发布，约两分钟生效。

## 哪些文档还有效

`design/` 是设计过程的记录，不是现状说明。以代码和这一页为准。

| 文件 | 状态 |
|---|---|
| `design/polish-log-app.md` | 按时间记的界面改动和原因，**越往下越新**。想知道某处为什么长这样，来这里找 |
| `design/direction-approved.md` | 颜色和字体仍然有效；胶囊时间线、4 个标签已经不用了 |
| `design/spec.md`、`design/directions.md`、`design/polish-log-dir-*.md`、`design/design-demos/` | 历史，最初选方向时的材料。`spec.md` 里那份 12 月账单仍是测试和截图用的数据 |
| `design/tools/` | 截图脚本。`s5` 到 `s11` 是当时的开发步骤编号，没有别的含义 |
