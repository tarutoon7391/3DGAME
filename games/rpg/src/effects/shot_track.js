// 飛んでいるプレイヤーの弾の記録：撃った瞬間を見つける・前のフレームの同じ弾と結ぶ・当たった弾を探す
//   弾には名前が無いので「生まれた時刻」＝ ゲームの時計 − 飛んでいる秒数（age）で同じ弾を見分ける。
//   ゲームの時計は game.state.progress.stats.time（step の最初に dt を足す）。弾の age も同じ dt の和なので、
//   生まれた時刻は弾が消えるまで変わらない。撃ったフレームの age はそのフレームの dt と同じ
//   → 「age ≦ このフレームの dt」が撃った瞬間（fps に関係なく1回だけ）。ヒットストップ中は step ごと止まるので数えない
//   ゲームの時計が読めないとき（ほかの画面で使うなど）は performance.now() の間隔で代わりに測る
export const shotCtx = {
  game: null, // skill_hit.js（skillFx を作るとき）が入れる
  player: null, // プレイヤーの弾の記録（当たった弾を探すのに使う）
};

/** 記録の小数の欄（1つの弾につき NF 個） */
export const S = {
  X: 0, Y: 1, Z: 2, VX: 3, VY: 4, VZ: 5, SX: 6, SY: 7, SZ: 8, AX: 9, AY: 10, AZ: 11,
  DIST: 12, A0: 13, A1: 14, A2: 15, LX: 16, LY: 17, LZ: 18, SEED: 19, SIZE: 20, YAW: 21, AGE: 22, SPEED: 23,
  PX: 24, PY: 25, PZ: 26,
};
const NF = 27;
/** 記録の印：HIT 当たりの演出を出した／OWN_FPS 一人称の自分の弾／MUZZLE 銃口が分かっている／NEW 撃ったフレーム／INIT 始めの値を入れた */
export const FL = { HIT: 1, OWN_FPS: 2, MUZZLE: 4, NEW: 8, INIT: 16 };

function buffer(max) {
  return {
    n: 0,
    lid: new Int32Array(max),
    col: new Uint32Array(max),
    birth: new Float64Array(max),
    f: new Float32Array(max * NF),
    flags: new Uint8Array(max),
    used: new Uint8Array(max),
    prof: new Array(max).fill(null), // shotProfile の結果
    owner: new Array(max).fill(null), // 撃った人（見つかれば）
  };
}

/** 時計：ゲームの時計（秒）。読めなければ null */
export function gameClock() {
  const t = shotCtx.game?.state?.progress?.stats?.time;
  return typeof t === 'number' && Number.isFinite(t) ? t : null;
}

export function createShotTracker(max) {
  let cur = buffer(max);
  let prev = buffer(max);
  let last = null; // 前のフレームのゲームの時計
  let lastPerf = -1;
  const st = { now: 0, dt: 0, clock: false };

  /** フレームの最初。st.dt＝このフレームの経過（ゲームの時間。projectiles.clear から呼ばれたときは 0） */
  function begin() {
    const t = gameClock();
    const pn = performance.now();
    if (t !== null && last !== null && t >= last && t - last < 0.5) {
      st.dt = t - last;
      st.clock = true;
    } else {
      // 時計が無い・戻った（新しいゲーム）・大きく飛んだ：実時間で代わりに測る
      st.dt = lastPerf < 0 ? 0 : Math.min(0.05, Math.max(0, (pn - lastPerf) / 1000));
      st.clock = false;
    }
    st.now = t ?? pn / 1000;
    last = t;
    lastPerf = pn;
    const sw = prev;
    prev = cur;
    cur = sw;
    cur.n = 0;
    prev.used.fill(0, 0, prev.n);
    return st;
  }

  /**
   * 弾1つ。戻り値：cur の番号（記録しきれないときは -1）。cur.flags に NEW（撃った瞬間）が立つ。
   * 前のフレームの同じ弾が見つかれば、その記録（撃った人・発射点・ためた値など）を引き継ぐ
   */
  function add(lid, color, size, x, y, z, yaw, age) {
    if (cur.n >= max) return -1;
    const i = cur.n++;
    const birth = st.now - age;
    const isNew = st.clock ? age <= st.dt * 1.001 + 1e-7 : age <= st.dt * 1.5 + 1e-4;
    let j = -1;
    if (!isNew) {
      // 同じ形・同じ色・同じ生まれた時刻のうち、いちばん近いもの（同じフレームに何発も撃つ技があるので位置でも選ぶ）
      let bd = 1e9;
      const tol = st.clock ? 1e-4 : st.dt * 0.6 + 1e-4;
      for (let k = 0; k < prev.n; k++) {
        if (prev.used[k] || prev.lid[k] !== lid || prev.col[k] !== color) continue;
        if (Math.abs(prev.birth[k] - birth) > tol) continue;
        const o = k * NF;
        const d = (prev.f[o + S.X] - x) ** 2 + (prev.f[o + S.Z] - z) ** 2;
        if (d < bd) {
          bd = d;
          j = k;
        }
      }
    }
    const o = i * NF;
    cur.lid[i] = lid;
    cur.col[i] = color;
    cur.birth[i] = birth;
    if (j >= 0) {
      prev.used[j] = 1;
      const po = j * NF;
      for (let k = 0; k < NF; k++) cur.f[o + k] = prev.f[po + k];
      cur.f[o + S.PX] = prev.f[po + S.X]; // さっきの位置
      cur.f[o + S.PY] = prev.f[po + S.Y];
      cur.f[o + S.PZ] = prev.f[po + S.Z];
      cur.flags[i] = prev.flags[j] & ~FL.NEW;
      cur.prof[i] = prev.prof[j];
      cur.owner[i] = prev.owner[j];
      // 速さ：前の位置から（dt が 0 のときは前の値のまま）
      if (st.dt > 1e-5) {
        const vx = (x - prev.f[po + S.X]) / st.dt;
        const vy = (y - prev.f[po + S.Y]) / st.dt;
        const vz = (z - prev.f[po + S.Z]) / st.dt;
        const sp = Math.hypot(vx, vz);
        if (sp < 200) {
          cur.f[o + S.VX] = vx;
          cur.f[o + S.VY] = vy;
          cur.f[o + S.VZ] = vz;
          cur.f[o + S.SPEED] = sp;
        }
      }
    } else {
      for (let k = 0; k < NF; k++) cur.f[o + k] = 0;
      cur.flags[i] = isNew ? FL.NEW : 0;
      cur.prof[i] = null;
      cur.owner[i] = null;
      cur.f[o + S.SEED] = Math.random();
      // 速さはまだ分からない：飛んだ距離 ÷ age（発射点が分かってから shot_fx が入れ直す）
      cur.f[o + S.VX] = Math.sin(yaw) * 25;
      cur.f[o + S.VZ] = Math.cos(yaw) * 25;
      cur.f[o + S.SPEED] = 25;
      cur.f[o + S.PX] = x;
      cur.f[o + S.PY] = y;
      cur.f[o + S.PZ] = z;
    }
    cur.f[o + S.X] = x;
    cur.f[o + S.Y] = y;
    cur.f[o + S.Z] = z;
    cur.f[o + S.SIZE] = size;
    cur.f[o + S.YAW] = yaw;
    cur.f[o + S.AGE] = age;
    return i;
  }

  /** このフレームに消えた弾（前のフレームにあって今は無い）ごとに fn(prev, j) */
  function forDead(fn) {
    for (let k = 0; k < prev.n; k++) if (!prev.used[k]) fn(prev, k);
  }

  /**
   * (x,z) の近く（r 以内）の、色が color の弾を探す（当たった弾。前のフレームの位置で探す）。
   * 見つかれば out.buf・out.i に入れて true（out は使い回しのオブジェクト）
   */
  function findNear(x, z, r, color, out) {
    out.i = -1;
    out.d = 1e9;
    scan(prev, x, z, r, color, out);
    scan(cur, x, z, r, color, out);
    return out.i >= 0;
  }
  function scan(b, x, z, r, color, out) {
    for (let k = 0; k < b.n; k++) {
      if (b.col[k] !== color) continue;
      const o = k * NF;
      const reach = r + b.f[o + S.SIZE] + b.f[o + S.SPEED] * Math.max(st.dt, 1 / 60) + 0.4;
      const d = Math.hypot(b.f[o + S.X] - x, b.f[o + S.Z] - z);
      if (d < reach && d < out.d) {
        out.d = d;
        out.i = k;
        out.buf = b;
      }
    }
  }

  return {
    begin,
    add,
    forDead,
    findNear,
    get cur() {
      return cur;
    },
    get prev() {
      return prev;
    },
    st,
    /** 全部忘れる（エリアの切り替え） */
    clear() {
      cur.n = 0;
      prev.n = 0;
    },
  };
}

export { NF };
