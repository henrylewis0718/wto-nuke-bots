// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 HenryLewis
//
// 不启动游戏，检查 server/index.ts 的改动：
//   1. 用假匹配器跑 setup + onCataloguesReady，确认只改核战冲突的出战计划；
//   2. 把改后的计划交给启动器自己的 battleMissionSettings，确认下发给游戏的
//      numBotRespawns 与 customBots.numBotRespawnsInVersus / InMultiSlot 都是新值。
//
// 用法：node tools/test.ts
// 需要 Node.js 23.6 以上（直接运行 .ts）和已安装的 WTOffline 启动器。
// 启动器不在默认位置时，用环境变量 WTO_RESOURCES 指向它的 resources 目录。
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const RES = process.env.WTO_RESOURCES
  ?? join(process.env.LOCALAPPDATA ?? '', 'Programs', 'WTOffline Launcher', 'resources');
const SETTINGS_FILE = join(RES, 'runtime', 'apps', 'server', 'src', 'battle', 'battle-mission-settings.ts');
const BLK_FILE = join(RES, 'runtime', 'packages', 'blk', 'src', 'index.ts');
if (!existsSync(SETTINGS_FILE) || !existsSync(BLK_FILE)) {
  console.error(`找不到启动器源码：${RES}\n请设置环境变量 WTO_RESOURCES 指向启动器的 resources 目录。`);
  process.exit(2);
}

const mod = await import(pathToFileURL(join(import.meta.dirname, '..', 'server', 'index.ts')).href);
const settingsLib = await import(pathToFileURL(SETTINGS_FILE).href);
const blk = await import(pathToFileURL(BLK_FILE).href);

let failed = false;
const check = (cond: boolean, msg: string) => {
  if (!cond) failed = true;
  console.log(`  ${cond ? '✓' : '✗'} ${msg}`);
};

// 和真匹配器一样：enqueue 是原型上的普通方法。
class FakeMatchmaker {
  next: unknown;
  enqueue(_input: unknown): unknown {
    return this.next;
  }
}

function plan(modeTag: string | undefined, airBotRespawns: number): Record<string, unknown> {
  return {
    sessionId: 'test', modeId: modeTag ? 103 : 3, modeName: 'air_realistic',
    ...(modeTag ? { modeTag } : {}),
    economicName: 'air_realistic', missionName: 'air_south_eastern_city_nuclear_escalation_Tdm',
    mission: { missionParams: [], difficultyParams: {} },
    missionRuleKeys: [], missionFile: 'x.blk', missionType: 'domination', difficulty: 'realistic',
    country: 'country_usa', playerTeam: 1, countryAllies: 'country_usa', countryAxis: 'country_ussr',
    countriesAllies: ['country_usa'], countriesAxis: ['country_ussr'], symmetricTeams: true,
    minMrank: 30, maxMrank: 36, maxPlayers: 32, maxBots: 31, maxRespawns: -2, allowSpares: false,
    tankBotRespawns: 10, airBotRespawns, useTankBots: true, useShipBots: false, useSpawnScore: false,
    customBots: { tanks: [], aircrafts: [], ships: [] }, extraBattleSlots: [],
  };
}

const logs: string[] = [];
let hook: ((c: { battleMatchmaker: unknown }) => void) | undefined;
const ctx = {
  logger: { info: (m: string) => logs.push(m), warn: (m: string) => logs.push('WARN ' + m) },
  hooks: { onCataloguesReady: (fn: typeof hook) => { hook = fn; } },
};
const mm = new FakeMatchmaker();
mod.default.setup(ctx);
check(hook !== undefined, 'setup 注册了 onCataloguesReady');
hook!({ battleMatchmaker: mm });
check(Object.hasOwn(mm, 'enqueue'), '实例上的 enqueue 已被包装');

console.log('[1] 出战计划改写');
const nuke = plan('nuclear_escalation_air_realistic', 10);
mm.next = { ok: true, launch: nuke };
const out1 = mm.enqueue({}) as { ok: true; launch: Record<string, unknown> };
check(out1.launch.airBotRespawns === 99, `核战冲突：10 → ${out1.launch.airBotRespawns}`);
check(nuke.airBotRespawns === 10, '原计划对象未被就地修改');
check(out1.launch.tankBotRespawns === 10 && out1.launch.sessionId === 'test', '其余字段保持不变');

mm.next = { ok: true, launch: plan(undefined, 10) };
check((mm.enqueue({}) as any).launch.airBotRespawns === 10, '经典空战历史：保持 10');
mm.next = { ok: true, launch: plan('small_teams_air_realistic', 1) };
check((mm.enqueue({}) as any).launch.airBotRespawns === 1, '战术空域（单机位）：保持 1');
mm.next = { ok: true, launch: plan('nuclear_escalation_air_realistic', 150) };
check((mm.enqueue({}) as any).launch.airBotRespawns === 150, '已高于 99 的不降低');
mm.next = { ok: false, error: 'NO_MISSION_FOR_BR' };
check((mm.enqueue({}) as any).error === 'NO_MISSION_FOR_BR', '匹配失败原样返回');

console.log('[2] 启动器 battleMissionSettings 下发值');
const settings = settingsLib.battleMissionSettings(out1.launch, {});
const root = blk.findParam(settings, 'numBotRespawns')?.value?.value;
const rules = settings.blocks.find((b: any) => b.name === 'customRules');
const bots = rules?.blocks.find((b: any) => b.name === 'customBots');
const versus = bots ? blk.findParam(bots, 'numBotRespawnsInVersus')?.value?.value : undefined;
const multi = bots ? blk.findParam(bots, 'numBotRespawnsInMultiSlot')?.value?.value : undefined;
check(root === 99, `任务根 numBotRespawns = ${root}`);
check(versus === 99 && multi === 99, `customBots numBotRespawnsInVersus = ${versus}，InMultiSlot = ${multi}`);
const tank = blk.findParam(settings, 'numTankBotRespawns')?.value?.value;
check(tank === 10, `坦克机器人 numTankBotRespawns 不变 = ${tank}`);

console.log('[日志]');
for (const l of logs) console.log('  ' + l);
console.log(failed ? '\n有检查未通过' : '\n全部通过');
process.exit(failed ? 1 : 0);
