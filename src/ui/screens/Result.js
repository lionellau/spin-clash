import { el, hexCss } from '../dom.js';
import { STAT_LABELS } from '../../sim/stats.js';
import { FACTION_VIS, factionForBuild } from '../../render/factions.js';

const WIN_LABEL = { spinout: '擊停 KO', ringout: '彈飛 KO', burst: '解體 KO', decision: '判定勝' };

export function mount(root, ctx) {
  const game = ctx.game;
  const r = game.result;
  const playerWon = r.winnerIdx === 0;
  const pColor = FACTION_VIS[factionForBuild(game.playerBuild)].bladeColor;
  const oColor = FACTION_VIS[factionForBuild(game.opponent.ids)].bladeColor;

  const statRow = (label, pv, ov) =>
    el('div', { class: 'res-stat-row' }, [
      el('span', { class: 'res-pv', text: pv }),
      el('span', { class: 'res-label', text: label }),
      el('span', { class: 'res-ov', text: ov }),
    ]);

  const p = r.tops[0];
  const o = r.tops[1];

  const panel = el('div', { class: 'screen result-screen' }, [
    el('div', { class: 'result-card panel' }, [
      el('div', {
        class: `result-banner ${playerWon ? 'res-win' : 'res-lose'}`,
        text: playerWon ? '勝 利' : '落 敗',
      }),
      el('div', { class: 'result-sub' }, [
        el('span', { class: 'result-winby', text: `${WIN_LABEL[r.winType]}　+${r.score} 分` }),
        el('span', { class: 'muted', text: `用時 ${r.duration.toFixed(1)}s` }),
      ]),

      el('div', { class: 'result-names' }, [
        el('span', { style: { color: hexCss(pColor) }, text: game.playerName }),
        el('span', { class: 'muted', text: 'VS' }),
        el('span', { style: { color: hexCss(oColor) }, text: game.opponent.name }),
      ]),

      el('div', { class: 'result-stats' }, [
        statRow('總傷害', p.dmgDealt, o.dmgDealt),
        statRow('最大單擊', p.maxHit, o.maxHit),
        statRow('爆擊次數', p.crits, o.crits),
        statRow('迴避次數', p.dodges, o.dodges),
        statRow('剩餘續航', `${Math.round(p.staminaPct * 100)}%`, `${Math.round(o.staminaPct * 100)}%`),
      ]),

      el('div', { class: 'result-mvp' }, [
        `勝方 MVP 屬性：`,
        el('b', { text: STAT_LABELS[r.mvpStat] }),
      ]),

      el('div', { class: 'result-score' }, [
        el('span', { text: '系列比分　' }),
        el('b', { style: { color: hexCss(pColor) }, text: game.score.player }),
        el('span', { text: ' : ' }),
        el('b', { style: { color: hexCss(oColor) }, text: game.score.ai }),
      ]),

      el('div', { class: 'result-actions' }, [
        el('button', { class: 'btn btn-ghost', text: '↻ 回組裝', on: { click: () => leave('garage') } }),
        el('button', { class: 'btn btn-primary btn-lg', text: '再戰（同對手）⚔', on: { click: () => leave('arena') } }),
      ]),
    ]),
  ]);
  root.appendChild(panel);

  function leave(dest) {
    if (ctx.battle) {
      ctx.battle.dispose();
      ctx.battle = null;
    }
    ctx.stage.setOnFrame(() => {});
    ctx.stage.clearContent();
    ctx.go(dest);
  }

  return {
    unmount() {},
  };
}
