# 核战冲突：机器人持续出机（wto-nuke-bots）

[WTOffline](https://wto-project.net/)（战争雷霆离线版）的模组。修复「核战冲突」（Nuclear Escalation）模式里机器人打到中后期就不再出飞机、对局提前结束的问题。

[English](#english)

## 问题出在哪

- 核战冲突的时间上限是 90 分钟，每方 9000 票。
- 启动器把「数值」里的机器人重生次数（`airBotRespawns`，只能设 1–10）原样下发成任务参数 `numBotRespawns`。游戏把它理解成**每个机器人一共能出生几次**（包括第一次出生）。
- 机器人平均约 2.8 分钟阵亡一次，10 次出生大约 25 分钟就用完了，之后整队不再出飞机。一方没有可用的飞机时，游戏会把它的票数瞬间清零，对局提前结束。

## 模组做了什么

- 只有一个服务端脚本 [`server/index.ts`](server/index.ts)，不改任何游戏文件。
- 启动器的本地服务器为核战冲突安排对局时，模组把每个机器人的出生次数上限提高到 99，足够撑满 90 分钟。
- 其他模式、玩家自己的重生规则、坦克机器人和地图上的防空单位都不受影响。

## 实测效果

启动器 0.1.5，游戏 2.61.0.64：

| | 不装模组（上限 10） | 装模组（上限 99） |
|---|---|---|
| 每个机器人的出生次数 | 最多 10 次 | 36 分钟内 5–17 次 |
| 每 2 分钟新出的飞机 | 24 分钟后依次降到 14、8、2、0 | 全程 13–24 架 |
| 票数 | 一方没飞机后瞬间清零 | 平稳下降 |

## 安装

1. 在 [Releases](../../releases) 页面下载 `wto-nuke-bots-<版本>.zip`，解压后得到 `wto-nuke-bots` 文件夹。
2. 打开启动器的「模组」页，点「打开模组目录」（默认是 `%APPDATA%\WTOffline Launcher\mods`），把整个 `wto-nuke-bots` 文件夹放进去。
3. 回到「模组」页点「刷新」，启用「核战冲突：机器人持续出机」。
4. 如果游戏开着，先关掉，再在启动器里重新点「启动游戏」。服务端脚本只在启动时加载。

也可以直接把本仓库 `git clone` 到模组目录里。

启动器会把本模组标记为含「服务端脚本」。全部代码都在 [`server/index.ts`](server/index.ts) 这一个文件里，可以自己检查。

卸载：在「模组」页停用，或者删掉模组目录里的 `wto-nuke-bots` 文件夹。

## 确认已经生效

在启动器的「设置 → 诊断」里点「打开日志文件夹」，打开 `launcher.log`，能找到这两行：

```
[mod:wto-nuke-bots] 已接管匹配：核战冲突机器人出生次数上限 = 99
[mod:wto-nuke-bots] <任务名>：机器人出生次数上限 10 → 99
```

第一行在启动游戏时出现，第二行在每次进入核战冲突对局时出现。

## 调整

修改 [`server/index.ts`](server/index.ts) 顶部的两个常量，然后重新启动游戏：

- `BOT_SPAWNS_PER_BOT`：每个机器人的出生次数上限，默认 99。
- `TARGET_MODE_TAGS`：对哪些子模式生效，默认只有核战冲突 `nuclear_escalation_air_realistic`。

## 兼容性

- 模组接口 `0.1-experimental`，游戏版本 `2.61.0.*`，在启动器 0.1.5 上测试通过。
- 模组依赖启动器内部的匹配器（`battleMatchmaker.enqueue`）。如果启动器更新后这个接口变了，日志里会出现警告「没找到 battleMatchmaker.enqueue，启动器版本可能变了，本模组未生效」，游戏的其他部分不受影响。
- 目前没发现和其他模组冲突。

## 开发

```
node tools/test.ts
```

不启动游戏，用假匹配器和启动器自己的下发代码检查改动是否正确。需要 Node.js 23.6 以上（可以直接运行 `.ts`）和已安装的启动器。启动器不在默认位置时，用环境变量 `WTO_RESOURCES` 指向它的 `resources` 目录。

## 更新记录

- 0.1.0（2026-12-05）：第一个版本。

## 许可

[AGPL-3.0-or-later](LICENSE)，与 WTOffline 启动器相同。

---

## English

A [WTOffline](https://wto-project.net/) mod that keeps AI aircraft spawning for the whole battle in **Nuclear Escalation** (`nuclear_escalation_air_realistic`).

**The problem.** The launcher sends its bot respawn setting (`airBotRespawns`, limited to 1–10) to the game as `numBotRespawns`, which the game treats as the *total number of spawns per bot*. Nuclear Escalation battles last up to 90 minutes with 9000 tickets per team, while a bot dies about every 2.8 minutes, so the bots run out of spawns after roughly 25 minutes. Once a team has no aircraft left, its tickets drop to zero at once and the battle ends early.

**The fix.** A single server script ([`server/index.ts`](server/index.ts)) raises the per-bot spawn limit to 99, only for Nuclear Escalation. No game files are changed. Other modes, player respawn rules and tank bots are not affected. In testing (launcher 0.1.5, game 2.61.0.64), bots spawned 5–17 times each in 36 minutes and 13–24 new aircraft appeared every 2 minutes until the end, instead of dropping to zero after 24 minutes.

**Install.** Download the zip from [Releases](../../releases), extract it, and put the `wto-nuke-bots` folder into the launcher's mods folder (Mods page → "Open mods folder", by default `%APPDATA%\WTOffline Launcher\mods`). Click "Refresh", enable the mod, then restart the game from the launcher. `launcher.log` should then contain `[mod:wto-nuke-bots] ... 10 → 99` for each Nuclear Escalation battle.

**Tuning.** Edit `BOT_SPAWNS_PER_BOT` and `TARGET_MODE_TAGS` at the top of `server/index.ts`.

**Testing.** `node tools/test.ts` (Node.js 23.6+, launcher installed; set `WTO_RESOURCES` if it is not in the default location).

**License.** [AGPL-3.0-or-later](LICENSE), same as the WTOffline launcher.
