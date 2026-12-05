// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 HenryLewis

/**
 * 核战冲突（空战历史子模式 103，标签 nuclear_escalation_air_realistic）：让机器人一直出飞机。
 *
 * 根因（2026-12-04 的 6 局核战日志）：
 * - 启动器把调参 airBotRespawns 原样写进任务根的 numBotRespawns
 *   （battle-matchmaker.ts 第 288 行 → battle-mission-settings.ts 第 82 行），调参只允许 1–10。
 * - 引擎把 numBotRespawns 当作"每个机器人一共能出生几次"：设 2 时每架恰好出 2 次，
 *   设 10 时每架恰好出 10 次（按 mission_name t1_playerNN 统计 create_unit_entity）。
 * - 核战任务 timeLimit=90 分钟、scoreLimit=9000；机器人约 2.8 分钟阵亡一次，
 *   10 次在 24 分钟左右用完，之后出机数降到 0；一方没有可用飞机时票数被瞬间清零，对局结束。
 *
 * 做法：服务器建好匹配器后（onCataloguesReady），给同一个实例的 enqueue 包一层，
 * 只对核战冲突把出战计划里的 airBotRespawns 提高到 BOT_SPAWNS_PER_BOT。
 * 不改启动器文件，不影响其他模式、玩家自己的重生规则和地面单位。
 *
 * 只用可擦除的 TypeScript 写法（启动器用 Node 24 直接剥离类型后运行）。
 */

/** 每个机器人一共能出生的次数（引擎参数 numBotRespawns）。99 足够撑满 90 分钟。 */
const BOT_SPAWNS_PER_BOT = 99;

/** 生效的子模式标签（出战计划的 modeTag）。 */
const TARGET_MODE_TAGS: ReadonlySet<string> = new Set(['nuclear_escalation_air_realistic']);

interface LaunchPlanLike {
  readonly modeTag?: string;
  readonly missionName?: string;
  readonly airBotRespawns?: number;
  readonly [key: string]: unknown;
}

type MatchmakeOutcomeLike =
  | { readonly ok: true; readonly launch: LaunchPlanLike }
  | { readonly ok: false; readonly error: string };

interface MatchmakerLike {
  enqueue(input: unknown): MatchmakeOutcomeLike;
}

interface ModLogger {
  info(message: string): void;
  warn(message: string): void;
}

interface ModContext {
  readonly logger: ModLogger;
  readonly hooks: {
    onCataloguesReady(handler: (catalogues: { readonly battleMatchmaker: unknown }) => void): void;
  };
}

/** 把核战冲突的出战计划改成高出生次数；其余计划原样返回。导出给 tools/test.ts 测试。 */
export function raiseBotSpawns(outcome: MatchmakeOutcomeLike, logger?: ModLogger): MatchmakeOutcomeLike {
  if (!outcome.ok) return outcome;
  const plan = outcome.launch;
  if (plan.modeTag === undefined || !TARGET_MODE_TAGS.has(plan.modeTag)) return outcome;
  const before = plan.airBotRespawns;
  if (typeof before !== 'number' || before >= BOT_SPAWNS_PER_BOT) return outcome;
  logger?.info(`${plan.missionName ?? '?'}：机器人出生次数上限 ${before} → ${BOT_SPAWNS_PER_BOT}`);
  return { ok: true, launch: { ...plan, airBotRespawns: BOT_SPAWNS_PER_BOT } };
}

export default {
  setup(ctx: ModContext): void {
    ctx.hooks.onCataloguesReady((catalogues) => {
      const matchmaker = catalogues.battleMatchmaker as MatchmakerLike | undefined;
      if (!matchmaker || typeof matchmaker.enqueue !== 'function') {
        ctx.logger.warn('没找到 battleMatchmaker.enqueue，启动器版本可能变了，本模组未生效');
        return;
      }
      const original = matchmaker.enqueue.bind(matchmaker);
      matchmaker.enqueue = (input: unknown) => raiseBotSpawns(original(input), ctx.logger);
      ctx.logger.info(`已接管匹配：核战冲突机器人出生次数上限 = ${BOT_SPAWNS_PER_BOT}`);
    });
  },
};
