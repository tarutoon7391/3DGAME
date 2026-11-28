// 技の演出の部品（skillvis.js から使う）：光・まわりを回るマーク・画面に散るマーク・膜・網・投げる物・落ちてくる物
//   flash   … 粒でできた光（やわらかい光の玉・回る星・光の筋・輪・火花・属性の味付け。effects/kit_burst.js）
//   orbit   … まわりを回るマーク。光るマークは光の尾を引く（画質 high。時間あたりの数で粒を出す）
//   dome    … 膜：ふちが光る半球に六角の網目と走査線（effects/kit_shader.js の shellMat）。下から張られて、根元に光の輪
//   lob     … 放物線で飛ぶ物：光の尾を引き、着いた所で小さく光る
//   fallers … 落ちてくる物：光の筋の尾（先が細い帯2枚）と、着く場所の地面がだんだん明るくなる光、着いたら爆発と光の輪
import * as THREE from 'three';
import { isHigh } from './quality.js';
import { geo, glow, hotOf, ease, ringGeo, ribbonGeo, hemiGeo, flatGeo } from './fxkit.js';
import { starTexture, glyphTexture, smokeTexture, petalTexture } from './fxtex.js';
import { shellMat, ribbonMat } from './effects/kit_shader.js';
import { softDiscTexture } from './effects/kit_tex.js';
import { skillParticles, KIND, GLOW_TILE } from './effects/skill_particles.js';
import { fxStyle, scratchOpt } from './effects/skill_style.js';
import { dueCount } from './effects/kit_burst.js';

const sprite = (map, color, opacity = 1, additive = true) => new THREE.SpriteMaterial({
  map, color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
});
const o = scratchOpt();
const UP = new THREE.Vector3(0, 1, 0);
const XAXIS = new THREE.Vector3(1, 0, 0);

export function createVisKit({ game, add, mesh, where, nearestBoss, kit }) {
  const fx = () => game.skillFx;
  const P = () => skillParticles(game.scene);

  function flash(x, y, z, color, size, dur) {
    kit.flash(x, y, z, color, size, dur);
  }

  /** 光の尾の粒（orbit・lob）：小さなやわらかい光がその場に残って消える */
  function trailDot(x, y, z, pal, size, alpha, life = 0.35) {
    o.reset();
    o.tile = GLOW_TILE.soft;
    o.alpha = alpha;
    o.rot = 0;
    o.spin = 0;
    P().emit(KIND.GLOW, x, y, z, 0, 0, 0, life, size, size * 0.25, pal, o);
  }

  /** まわりを回るマーク・光（オーラ）。follow のまわりについていく */
  function orbit(follow, o2) {
    const n = o2.n ?? 8;
    const dur = o2.dur ?? 3;
    const tex = o2.glyph && !Array.isArray(o2.glyph) ? glyphTexture(o2.glyph) : o2.glyph ? null : o2.tex === 'smoke' ? smokeTexture() : o2.tex === 'petal' ? petalTexture() : starTexture();
    const g = new THREE.Group();
    const parts = [];
    const mats = [];
    for (let i = 0; i < n; i++) {
      const m = sprite(Array.isArray(o2.glyph) ? glyphTexture(o2.glyph[i % o2.glyph.length]) : tex, i % 3 ? o2.color : hotOf(o2.color, 0.35), 1, o2.normal ? false : true); // glyph が配列なら1つずつ違うマーク
      const sp = new THREE.Sprite(m);
      g.add(sp);
      mats.push(m);
      parts.push({ sp, m, a: (i / n) * Math.PI * 2, h: Math.random(), ph: Math.random() * 6, em: { acc: Math.random() } });
    }
    const r = o2.r ?? 1.2;
    const H = o2.h ?? 2.2;
    const spin = o2.spin ?? 1.5;
    // 光るマーク（煙以外・足し算）は光の尾を引く（high）。速く回るほど尾は多い
    const trail = isHigh() && !o2.normal && o2.tex !== 'smoke' && n <= 24;
    const pal = trail ? fxStyle(o2.color).pal : null;
    const rate = Math.min(26, 6 + Math.abs(spin) * r * 3);
    const tSize = (o2.size ?? 0.45) * 0.75;
    add(g, dur, (k, dt) => {
      const pos = follow.pos;
      g.position.set(pos.x, (follow.model?.root?.position.y || 0) + (o2.top ? (follow.hpY ?? 2.5) + 0.6 : 0), pos.z); // top：頭の上
      const fade = k < 0.08 ? k / 0.08 : k > 0.85 ? 1 - (k - 0.85) / 0.15 : 1;
      for (const q of parts) {
        q.a += dt * spin;
        if (o2.rise) q.h = (q.h + dt * o2.rise) % 1;
        q.sp.position.set(Math.sin(q.a) * r, 0.3 + q.h * H + Math.sin(k * 8 + q.ph) * 0.1, Math.cos(q.a) * r);
        q.sp.scale.setScalar((o2.size ?? 0.45) * (o2.rise ? Math.sin(q.h * Math.PI) + 0.3 : 1));
        const a = fade * (o2.rise ? Math.sin(q.h * Math.PI) : 0.6 + 0.4 * Math.sin(k * 10 + q.ph)) * (o2.opacity ?? 1);
        q.m.opacity = a;
        if (trail && a > 0.15) {
          const c = dueCount(q.em, rate, dt);
          for (let j = 0; j < c; j++) trailDot(g.position.x + q.sp.position.x, g.position.y + q.sp.position.y, g.position.z + q.sp.position.z, pal, tSize, 0.55 * a);
        }
      }
    }, mats);
  }

  /** 画面にマークを散らす（自分の画面だけ。r があれば、その範囲にいる人だけ） */
  function scatter(c, o2) {
    if (typeof document === 'undefined') return;
    const me = game.me?.();
    if (!me) return;
    if (o2.self && me !== c.p) return;
    if (me !== c.p && o2.r && Math.hypot(me.pos.x - c.p.pos.x, me.pos.z - c.p.pos.z) > o2.r) return;
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;overflow:hidden';
    const items = [];
    for (let i = 0; i < (o2.n ?? 14); i++) {
      const d = document.createElement('div');
      const s = 28 + Math.random() * 40;
      let x;
      let y;
      do {
        x = 4 + Math.random() * 88;
        y = 6 + Math.random() * 82;
      } while (Math.abs(x - 50) < 15 && Math.abs(y - 50) < 15);
      d.textContent = Array.isArray(o2.glyph) ? o2.glyph[i % o2.glyph.length] : o2.glyph;
      d.style.cssText = `position:absolute;left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;font:bold ${s.toFixed(0)}px "Segoe UI Symbol","Apple Symbols","Noto Sans Symbols2",sans-serif;color:${o2.css};text-shadow:0 0 10px ${o2.css},0 0 2px #fff;opacity:0`;
      box.appendChild(d);
      items.push({ d, delay: Math.random() * 0.35, rot: (Math.random() - 0.5) * 50 });
    }
    document.body.appendChild(box);
    add(new THREE.Group(), 1.6, (k) => {
      const t = k * 1.6;
      for (const q of items) {
        const u = Math.max(0, Math.min(1, (t - q.delay) / 1.15));
        q.d.style.opacity = (u <= 0 ? 0 : u < 0.15 ? u / 0.15 : u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1).toFixed(2);
        q.d.style.transform = `translateY(${(-u * 30).toFixed(0)}px) rotate(${(q.rot * u).toFixed(0)}deg) scale(${(u < 0.15 ? 0.4 + 4 * u : 1).toFixed(2)})`;
      }
      if (k >= 1) box.remove();
    }, [], () => box.remove());
  }

  /** 膜（守り・結界）：下から張られる光の半球 */
  function dome(follow, o2) {
    const g = new THREE.Group();
    const m = shellMat(o2.color, { gain: 1.15 });
    const sh = mesh(hemiGeo(), m);
    const m2 = glow(hotOf(o2.color, 0.3), 0.8);
    const rim = mesh(ringGeo(), m2);
    rim.position.y = 0.08;
    g.add(sh, rim);
    const dur = o2.dur ?? 1;
    const R = o2.r ?? 2;
    kit.groundRing(follow.pos.x, follow.pos.z, R * 1.08, o2.color, Math.min(0.6, dur * 0.6), 0.55);
    add(g, dur, (k, dt) => {
      g.position.set(follow.pos.x, 0, follow.pos.z);
      const t = k * dur;
      const s = R * (0.82 + 0.18 * ease(Math.min(1, t / 0.25)));
      sh.scale.set(s, s * 0.9, s);
      rim.scale.set(s, 1, s);
      const fade = k > 0.72 ? 1 - (k - 0.72) / 0.28 : 1;
      const u = m.uniforms;
      u.uTime.value += dt;
      u.uReveal.value = Math.min(1.1, (t / 0.24) * 1.1);
      u.uFade.value = fade * (0.9 + 0.1 * Math.sin(t * 12));
      m2.opacity = 0.8 * fade;
    }, [m, m2]);
  }

  /** 網（投げ網）：ボスの上からかぶさる格子 */
  function net(c, o2) {
    const b = c.target || nearestBoss(c.p);
    if (!b) return;
    const g = new THREE.Group();
    const m = new THREE.LineBasicMaterial({ color: o2.color ?? 0xbcaaa4, transparent: true });
    const pts = [];
    const N = 8;
    for (let i = 0; i <= N; i++) {
      const u = i / N - 0.5;
      pts.push(-0.5, 0, u, 0.5, 0, u, u, 0, -0.5, u, 0, 0.5);
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const lines = new THREE.LineSegments(gg, m);
    g.add(lines);
    const dur = o2.dur ?? 4;
    const fly = 0.3;
    const from = new THREE.Vector3(c.p.pos.x, 1.6, c.p.pos.z);
    const to = new THREE.Vector3();
    let landed = false;
    add(g, dur + fly, (k) => {
      const t = k * (dur + fly);
      const R = (b.radius ?? 1.2) * 2.4;
      const H = b.hpY ?? 2.5;
      if (t < fly) {
        const u = t / fly;
        to.set(b.pos.x, H + 1, b.pos.z);
        g.position.lerpVectors(from, to, u);
        g.position.y += Math.sin(u * Math.PI) * 2;
        lines.scale.set(R * (0.3 + 0.7 * u), 1, R * (0.3 + 0.7 * u));
        lines.rotation.y = u * 4;
      } else {
        if (!landed) {
          landed = true;
          kit.flash(b.pos.x, H * 0.9, b.pos.z, o2.color ?? 0xbcaaa4, 2.5, 0.25, { rays: 1, accent: 0 });
        }
        // かぶさって、ふちが垂れ下がる
        g.position.set(b.pos.x, H * 0.95, b.pos.z);
        lines.scale.set(R, 1, R);
        const sag = Math.min(1, (t - fly) / 0.2);
        const pos = gg.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pts[i * 3];
          const z = pts[i * 3 + 2];
          const e = Math.max(Math.abs(x), Math.abs(z)) * 2; // 0（まん中）〜1（ふち）
          pos.setY(i, -sag * e * e * H * 0.55);
        }
        pos.needsUpdate = true;
      }
      m.opacity = k > 0.92 ? 1 - (k - 0.92) / 0.08 : 1;
    }, [m, gg]);
  }

  /** 物を投げる（爆弾・瓶など）：手元から放物線で at へ。光の尾を引き、着いたら小さく光る（impact:false で光らない） */
  function lob(c, o2) {
    const to = where(c, o2.to ?? 'target');
    const m = sprite(o2.glyph ? glyphTexture(o2.glyph) : starTexture(), o2.color, 1, !o2.normal);
    const sp = new THREE.Sprite(m);
    const from = new THREE.Vector3(c.p.pos.x, 1.6, c.p.pos.z);
    const T = o2.time ?? 0.45;
    const tx = to.x;
    const ty = to.y;
    const tz = to.z;
    const pal = fxStyle(o2.color).pal;
    const em = { acc: 0 };
    const hi = isHigh();
    const size = o2.size ?? 0.8;
    add(sp, T, (k, dt) => {
      sp.position.set(from.x + (tx - from.x) * k, from.y + (ty - from.y) * k + Math.sin(k * Math.PI) * (o2.arc ?? 2.5), from.z + (tz - from.z) * k);
      sp.scale.setScalar(size);
      m.rotation = k * 8;
      if (hi && k < 1) {
        const n = dueCount(em, 40, dt);
        for (let j = 0; j < n; j++) trailDot(sp.position.x, sp.position.y, sp.position.z, pal, size * 0.55, o2.normal ? 0.35 : 0.5, 0.3);
      }
      if (k >= 1 && o2.impact !== false) kit.flash(tx, Math.max(0.4, ty * 0.6), tz, o2.color, 1.8, 0.25, { rays: 2, sparks: 0.6, accent: 0.6 });
    }, [m]);
  }

  /** 落ちてくる物（時間差の一撃）：rock 隕石 / bomb 爆弾 / spear 槍 / bird 鷹 / light 光 / shell 砲弾。land 秒後に着く */
  function fallers(z, o2) {
    const n = o2.n ?? 1;
    const total = Math.max(0.05, z.t) + 0.6;
    const fall = o2.fall ?? 0.5;
    const g = new THREE.Group();
    const mats = [];
    const list = [];
    const dir = new THREE.Vector3(o2.dx ?? 0.45, 1, o2.dz ?? 0.25).normalize();
    const qDir = new THREE.Quaternion().setFromUnitVectors(XAXIS, dir);
    const big = !!o2.big;
    const mTrail = ribbonMat(z.color, { gain: 1.5, flow: 4, len: 1 });
    mats.push(mTrail);
    for (let i = 0; i < n; i++) {
      const land = Math.max(0.05, z.t) - (n - 1 - i) * (o2.gap ?? 0.08);
      const a = Math.random() * Math.PI * 2;
      const rr = (n > 1 ? 0.45 : 0.1) * z.r * Math.sqrt(Math.random());
      const hit = new THREE.Vector3(z.x + Math.sin(a) * rr, 0.2, z.z + Math.cos(a) * rr);
      const grp = new THREE.Group();
      let body;
      if (o2.shape === 'spear') {
        const mS = new THREE.MeshLambertMaterial({ color: 0xd7ccc8, emissive: 0x3e2723, flatShading: true });
        body = new THREE.Group();
        const shaft = mesh(geo('svSpear', () => new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5)), mS);
        const tip = mesh(geo('svSpearTip', () => new THREE.ConeGeometry(0.14, 0.5, 4).rotateX(Math.PI).translate(0, -1.5, 0)), mS); // 穂先は下
        body.add(shaft, tip);
        body.quaternion.setFromUnitVectors(UP, dir);
        mats.push(mS);
      } else if (o2.shape === 'bomb' || o2.shape === 'shell') {
        const mB = new THREE.MeshLambertMaterial({ color: o2.shape === 'bomb' ? 0x263238 : 0x546e7a, emissive: 0x111111, flatShading: true });
        body = mesh(geo('svBomb', () => new THREE.SphereGeometry(0.4, 10, 8)), mB);
        mats.push(mB);
      } else if (o2.shape === 'bird') {
        const mBi = sprite(glyphTexture('➶'), o2.color ?? 0xbcaaa4, 1, false);
        body = new THREE.Sprite(mBi);
        body.scale.setScalar(1.6);
        mats.push(mBi);
      } else if (o2.shape !== 'light') {
        const mR = new THREE.MeshLambertMaterial({ color: 0x5d4f6a, emissive: hotOf(z.color, 0.2), flatShading: true });
        body = mesh(geo('meteorRock', () => new THREE.IcosahedronGeometry(1, 0)), mR);
        body.scale.setScalar(o2.size ?? 0.5);
        mats.push(mR);
      }
      if (body) grp.add(body);
      const mG = sprite(starTexture(), hotOf(z.color, 0.3));
      const halo = new THREE.Sprite(mG);
      halo.scale.setScalar(o2.shape === 'light' ? 3 : 1.8);
      grp.add(halo);
      // 尾：先が細い光の帯2枚（尾の先＝空の側が細く、物の側が太く明るい）
      const holder = new THREE.Group();
      holder.quaternion.copy(qDir);
      const flip = new THREE.Group();
      flip.rotation.y = Math.PI;
      const rA = mesh(ribbonGeo(), mTrail);
      const rB = mesh(ribbonGeo(), mTrail);
      rB.rotation.x = Math.PI / 2;
      flip.add(rA, rB);
      holder.add(flip);
      grp.add(holder);
      mats.push(mG);
      // 着く場所の地面の光（だんだん明るく）
      const mT = glow(z.color, 0, softDiscTexture());
      const target = mesh(flatGeo(), mT);
      target.position.set(hit.x, 0.06, hit.z);
      mats.push(mT);
      g.add(grp, target);
      list.push({ grp, body, flip, rA, rB, land, hit, target, mT, done: false });
    }
    const dist = o2.height ?? 20;
    const tw = o2.shape === 'light' ? 1.1 : 0.7;
    add(g, total, (k, dt) => {
      const t = k * total;
      mTrail.uniforms.uTime.value += dt;
      for (const q of list) {
        const u = (t - (q.land - fall)) / fall;
        // 地面の光：落ち始める少し前から明るくなり、着いたら消える
        const pre = (t - (q.land - fall - 0.35)) / (fall + 0.35);
        q.mT.opacity = q.done ? Math.max(0, q.mT.opacity - dt * 4) : pre > 0 ? Math.min(1, pre) * 0.6 : 0;
        const rs = Math.min(3, z.r * 0.55) * (0.6 + 0.4 * Math.max(0, Math.min(1, pre)));
        q.target.scale.set(rs, 1, rs);
        if (u < 0 || q.done) {
          q.grp.visible = false;
          continue;
        }
        if (u >= 1) {
          q.done = true;
          q.grp.visible = false;
          if (o2.boom !== false) fx().explosion?.(q.hit.x, q.hit.z, o2.boomR ?? Math.min(3, z.r * 0.7), z.color, big);
          flash(q.hit.x, 0.6, q.hit.z, 0xffffff, big ? 4 : 2.2, 0.25);
          kit.groundRing(q.hit.x, q.hit.z, (o2.boomR ?? Math.min(3, z.r * 0.7)) * 1.2, z.color, 0.45, 0.6);
          continue;
        }
        q.grp.visible = true;
        q.grp.position.copy(q.hit).addScaledVector(dir, dist * (1 - u * u));
        if (q.body?.isMesh) q.body.rotation.x += dt * 6;
        const len = (big ? 6 : 3.5) * (0.5 + u);
        q.flip.position.x = len;
        q.rA.scale.set(len, tw, 1);
        q.rB.scale.set(len, tw, 1);
      }
    }, mats);
  }

  return { flash, orbit, scatter, dome, net, lob, fallers };
}
