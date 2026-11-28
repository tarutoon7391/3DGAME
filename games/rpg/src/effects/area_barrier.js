// バリア（結界師の守りの結界・大結界、修理キット、血の盾、大掃除…の buffs.barrier）が残っている間、その人を包む光の膜
//   膜は光の盾のシェーダ（effects/area_shield.js：縁ほど明るい・六角の網）を縦長のドームにしたもの。ふだんは控えめで、
//   バリアが攻撃を受け止めたとき（buffs.barrier.hp が減った）は下から上へ波が走って明るく光り、火花が散る。
//   もうすぐ切れるときは点滅、時間切れはすっと消え、途中で消えた（割られた）ときは閃光と破片の火花
// 一人称の自分には出さない（画面の枠 skillfx_d.js があるので、視界をふさがない）。人数ぶんの描画（1人1回）
// 毎フレームの new をしない：Map と Set を使い回し、膜はバリアが張られたときだけ作る
import { energyDome, sparks, glowFlash } from './area_fx.js';

const ease = (k) => 1 - (1 - k) * (1 - k);
const COLOR = 0x80d8ff;
const BIG = 0x40a4ff;

/** core：{ game, root, add } */
export function createBarrierFx({ game, root, add }) {
  const bubbles = new Map(); // プレイヤー → 膜
  const seen = new Set();

  function make(big) {
    const color = big ? BIG : COLOR;
    const D = energyDome(color, big ? 1.4 : 1.2, { hot: 0xeaf8ff });
    D.mat.uniforms.uFres.value = 2.8;
    D.mat.uniforms.uLine.value = 0.1;
    D.mesh.renderOrder = 3;
    root.add(D.mesh);
    return { D, big, color, age: 0, hit: 9, hp: null, left: 0 };
  }
  /** 膜を外す。broke：途中で消えた（割られた）なら閃光と火花 */
  function drop(p, r, broke) {
    bubbles.delete(p);
    const m = r.D.mesh;
    const u = r.D.mat.uniforms;
    const a0 = u.uAlpha.value;
    if (broke) {
      const y = m.position.y + 1.1;
      glowFlash(game, m.position.x, y, m.position.z, r.color, 1.6, 0.25, { grow: 1.8 });
      sparks(game, m.position.x, y, m.position.z, r.color, 18, { speed: 7, up: 0.4, grav: 8, life: 0.4, size: 0.05, spread: 0.9 });
    }
    // 少しふくらみながら薄れて消える（skillfx.js の add が材質を捨てる）
    const s0 = m.scale.x;
    const sy = m.scale.y;
    add(m, broke ? 0.18 : 0.3, (k) => {
      const g = 1 + k * (broke ? 0.35 : 0.12);
      m.scale.set(s0 * g, sy * g, s0 * g);
      u.uAlpha.value = a0 * (1 - k) * (broke ? 1.5 : 1);
    }, [r.D.mat]);
  }

  function update(dt) {
    seen.clear();
    const me = game.me?.();
    for (const p of game.players || []) {
      const b = p.alive ? p.buffs?.barrier : null;
      if (!b || !(b.t > 0)) continue;
      if (p === me && p.hideBody) continue;
      seen.add(p);
      let r = bubbles.get(p);
      if (r && r.big !== !!b.big) {
        drop(p, r, false);
        r = null;
      }
      if (!r) {
        r = make(!!b.big);
        bubbles.set(p, r);
      }
      r.age += dt;
      r.hit += dt;
      // 受け止めた：hp が減った
      if (r.hp != null && b.hp != null && b.hp < r.hp - 1e-6) {
        r.hit = 0;
        sparks(game, p.pos.x, 1.2, p.pos.z, r.color, 8, { speed: 5, up: 0.5, grav: 6, life: 0.3, size: 0.045, spread: 0.8 });
      }
      r.hp = b.hp ?? null;
      r.left = b.t;
      const grow = ease(Math.min(1, r.age / 0.25));
      const hitK = Math.max(0, 1 - r.hit / 0.4);
      const blink = b.t < 1.5 ? (Math.sin(r.age * 18) > 0 ? 1 : 0.35) : 1;
      const s = (r.big ? 1.4 : 1.2) * (0.55 + 0.45 * grow) * (1 + hitK * 0.06);
      r.D.mesh.position.set(p.pos.x, p.model?.root?.position.y || 0, p.pos.z);
      // 張った瞬間と受け止めた瞬間は下から上へ波が走る
      const ripple = r.hit < 0.6 ? r.hit / 0.45 : r.age < 0.8 ? r.age / 0.6 : 2;
      r.D.set(s, (0.42 + 0.7 * hitK) * blink * grow, ripple, 1.7);
    }
    bubbles.forEach(sweep);
  }
  /** 見えなくなった人の膜を外す（毎フレーム関数を作らないよう、外に置く） */
  function sweep(r, p) {
    if (!seen.has(p)) drop(p, r, r.left > 0.2 && !(p.alive && p.buffs?.barrier)); // 割られた（時間が残っていたのに消えた）ときだけはじける
  }

  return { update };
}
