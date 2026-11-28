// 質感の土台（W2 材質担当）：SurfaceMaterial（surface.js）が MeshStandardMaterial のシェーダに差し込む GLSL の断片
// surface.js が onBeforeCompile で使う。uniform の名前・意味は surface.js の setSurface を見る
// （surface.js が長くなったので分けた。中身を変えるときは surface.js の BASE・setSurface と合わせること）
// 追加の指定（どれも使わない材質は前と同じ絵になる）：
//   SURF_VN（vnormal）… 投影の面・上向きの判定に、面の法線ではなくなめらかな頂点の法線を使う（三角形ごとの継ぎ目が出ない）
//   SURF_TRI（tri）   … 画質 high は3方向から読んで向きで混ぜる（斜めの面で模様が伸びない）。low は1方向
//   SURF_SPHERE（sphere）… インスタンスの丸い塊（茂み）を、中心から外へ向く法線でなめらかに陰をつける
//   SURF_COVER（cover）… 決めた高さの上向きの面だけを別の質感で覆う（高台の上の草・雪）

export const PARS = /* glsl */ `
#ifdef SURF
varying vec3 vSurfPos;
#ifdef SURF_SPHERE
varying vec3 vSurfSN;
#endif
#endif
`;
export const FRAG_PARS = /* glsl */ `
#ifdef SURF
varying vec3 vSurfPos;
#ifdef SURF_SPHERE
varying vec3 vSurfSN;
#endif
uniform sampler2D uSurfA;
uniform sampler2D uSurfN;
uniform sampler2D uSurfM;
uniform float uSurfMacroScale;
uniform float uSurfMacroTint;
uniform vec2 uSurfMaskMetal;
uniform float uSurfEmisMacro;
uniform float uSurfQ;
uniform float uSurfTime;
uniform float uSurfScale;
uniform float uSurfLum;
uniform vec3 uSurfTint;
uniform float uSurfTintAmt;
uniform float uSurfRough;
uniform float uSurfCav;
uniform float uSurfNormal;
uniform float uSurfMacro;
uniform float uSurfEmisFloor;
uniform vec2 uSurfFlow;
uniform vec2 uSurfBaseAO;
uniform vec4 uSurfTop;
uniform float uSurfCells;
uniform vec4 uSurfFoot;
uniform vec2 uSurfFootH;
uniform vec4 uSurfEmisShape;
#ifdef SURF_COVER
uniform sampler2D uSurfCA;
uniform vec4 uSurfCover;
uniform vec3 uSurfCoverP;
#endif
#ifndef SURF_WORLD
uniform mat3 normalMatrix;
#endif
#endif
`;
export const VERT_POS = /* glsl */ `
#ifdef SURF
  #ifdef SURF_WORLD
    vec4 sWP = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      sWP = instanceMatrix * sWP;
    #endif
    vSurfPos = ( modelMatrix * sWP ).xyz;
  #else
    vSurfPos = transformed;
  #endif
  #ifdef SURF_SPHERE
    // 丸い塊（インスタンス）の「球の法線」：形の中心から外へ。インスタンスでない物は使わない（0 のまま）
    #ifdef USE_INSTANCING
      vSurfSN = mat3( modelMatrix ) * ( mat3( instanceMatrix ) * transformed );
    #else
      vSurfSN = vec3( 0.0 );
    #endif
  #endif
#endif
`;
// 色：面の向きで投影する平面を選び、A を読んで色むら・2つ目の色・くぼみを掛ける
export const FRAG_COLOR = /* glsl */ `
#ifdef SURF
  vec3 sFN = normalize( cross( dFdx( vSurfPos ), dFdy( vSurfPos ) ) );
  // 向き（投影の面・上向きの判定）に使う法線。ふつうは面の法線
  vec3 sPN = sFN;
  #if defined( SURF_VN ) && ! defined( FLAT_SHADED )
    #ifdef SURF_WORLD
      sPN = normalize( ( vec4( vNormal, 0.0 ) * viewMatrix ).xyz );
    #else
      sPN = normalize( transpose( normalMatrix ) * vNormal );
    #endif
    sPN *= gl_FrontFacing ? 1.0 : - 1.0;
  #endif
  #if defined( SURF_SPHERE ) && defined( SURF_INST )
    sPN = normalize( vSurfSN );
  #endif
  vec3 sAN = abs( sPN );
  vec2 sUV;
  vec3 sT;
  vec3 sB;
  if ( sAN.y > sAN.x && sAN.y > sAN.z ) { sUV = vSurfPos.xz; sT = vec3( 1.0, 0.0, 0.0 ); sB = vec3( 0.0, 0.0, 1.0 ); }
  else if ( sAN.x > sAN.z ) { sUV = vSurfPos.zy; sT = vec3( 0.0, 0.0, 1.0 ); sB = vec3( 0.0, 1.0, 0.0 ); }
  else { sUV = vSurfPos.xy; sT = vec3( 1.0, 0.0, 0.0 ); sB = vec3( 0.0, 1.0, 0.0 ); }
  sUV *= uSurfScale;
  vec2 sUV0 = sUV; // 流す前の座標（大きなむら・2枚目の流れに使う）
  #ifdef SURF_TRI
    // 3方向の投影（x 面＝zy、y 面＝xz、z 面＝xy）と、向きによる混ぜる割合（4乗で境目を狭く）
    vec3 sW = sAN * sAN;
    sW *= sW;
    sW /= ( sW.x + sW.y + sW.z );
    vec2 sUVx = vSurfPos.zy * uSurfScale;
    vec2 sUVy = vSurfPos.xz * uSurfScale;
    vec2 sUVz = vSurfPos.xy * uSurfScale;
  #endif
  #ifdef SURF_FLOW
    sUV += uSurfFlow * uSurfTime;
  #endif
  #ifdef SURF_CELL
    // セル（床石など）：テクスチャは uSurfCells×uSurfCells の別々の絵の図鑑。ワールドをセルに分け、
    // セルごとに絵を1つ選び、向き（入れ替え・左右・上下の8通り）も変えて、同じ並びが繰り返さないようにする
    vec2 sCP = sUV * uSurfCells;
    vec2 sCId = floor( sCP );
    vec2 sCL = sCP - sCId;
    uvec2 sCQ = uvec2( ivec2( sCId ) + ivec2( 32768 ) );
    uint sCH = sCQ.x * 1597334677u ^ sCQ.y * 3812015801u;
    sCH = ( sCH ^ ( sCH >> 15 ) ) * 2246822519u;
    sCH = ( sCH ^ ( sCH >> 13 ) ) * 3266489917u;
    sCH ^= sCH >> 16;
    uint sCN = uint( uSurfCells );
    vec2 sCV = vec2( float( sCH % sCN ), float( ( sCH >> 8 ) % sCN ) );
    uint sCO = ( sCH >> 20 ) & 7u;
    vec2 sCDx = dFdx( sCP );
    vec2 sCDy = dFdy( sCP );
    if ( ( sCO & 1u ) != 0u ) { sCL = sCL.yx; sCDx = sCDx.yx; sCDy = sCDy.yx; }
    if ( ( sCO & 2u ) != 0u ) { sCL.x = 1.0 - sCL.x; sCDx.x = - sCDx.x; sCDy.x = - sCDy.x; }
    if ( ( sCO & 4u ) != 0u ) { sCL.y = 1.0 - sCL.y; sCDx.y = - sCDx.y; sCDy.y = - sCDy.y; }
    vec2 sCUV = ( sCV + sCL ) / uSurfCells;
    sCDx /= uSurfCells;
    sCDy /= uSurfCells;
    vec4 sA = textureGrad( uSurfA, sCUV, sCDx, sCDy );
  #elif defined( SURF_TRI )
    vec4 sA = uSurfQ > 0.5
      ? texture2D( uSurfA, sUVx ) * sW.x + texture2D( uSurfA, sUVy ) * sW.y + texture2D( uSurfA, sUVz ) * sW.z
      : texture2D( uSurfA, sUV );
  #else
    vec4 sA = texture2D( uSurfA, sUV );
  #endif
  #ifdef SURF_FLOW
    // 画質 high：大きさと速さの違う2枚目を重ねて、溶岩などが流れながら形を変えるようにする
    if ( uSurfQ > 0.5 ) {
      vec4 sA2 = texture2D( uSurfA, sUV0 * 0.71 + vec2( 0.37, 0.11 ) + uSurfFlow * uSurfTime * 0.6 );
      sA.r = mix( sA.r, sA2.r, 0.45 );
      sA.g = max( sA.g, sA2.g * 0.8 );
      sA.a = min( sA.a, mix( 1.0, sA2.a, 0.5 ) );
    }
  #endif
  float sLum = sA.r * 2.0;
  // 大きなむら（画質 high だけ）：専用のなめらかなノイズ（R＝明るさ、G＝2つ目の色を広く混ぜる斑）
  vec4 sMac = vec4( 0.5, 0.0, 0.5, 1.0 );
  if ( uSurfQ > 0.5 && ( uSurfMacro > 0.0 || uSurfEmisMacro > 0.0 || uSurfMacroTint > 0.0 ) ) {
    sMac = texture2D( uSurfM, sUV0 * uSurfMacroScale + vec2( 0.31, 0.57 ) );
    sLum *= mix( 1.0, 0.5 + sMac.r, uSurfMacro );
  }
  float sCav = mix( 1.0, sA.a, uSurfCav );
  #ifdef SURF_WORLD
    if ( uSurfBaseAO.y > 0.0 ) sCav *= mix( uSurfBaseAO.x, 1.0, smoothstep( 0.0, uSurfBaseAO.y, vSurfPos.y ) );
  #endif
  #ifndef SURF_EMIS
    diffuseColor.rgb = mix( diffuseColor.rgb, uSurfTint, clamp( sA.g * uSurfTintAmt + sMac.g * uSurfMacroTint, 0.0, 1.0 ) );
  #endif
  // 根元の色（生け垣の根元の暗い青緑・壁の根元の土）：高さ uSurfFootH.x m までに混ぜる
  #ifdef SURF_WORLD
    if ( uSurfFoot.a > 0.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, uSurfFoot.rgb, uSurfFoot.a * ( 1.0 - smoothstep( 0.0, uSurfFootH.x, vSurfPos.y ) ) );
  #endif
  // 上を向いた面だけ別の色を混ぜる（壁や岩の上の雪・苔・砂ぼこり）。くぼみ（A の a）ほど多くたまる。
  // 積もった所は下の模様（ひび・目地）が埋まって見えにくくなる
  float sTopK = 0.0;
  if ( uSurfTop.a > 0.0 ) {
    sTopK = uSurfTop.a * smoothstep( 0.55, 0.85, sPN.y ) * ( 0.75 + 0.25 * ( 1.0 - sA.a ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, uSurfTop.rgb, sTopK );
  }
  diffuseColor.rgb *= mix( 1.0, mix( 1.0, sLum, uSurfLum ) * mix( 1.0, sCav, 0.55 ), 1.0 - 0.85 * sTopK );
  // 向きの陰（茂みの塊の下側・横を暗く）：上を向くほど明るい
  if ( uSurfFootH.y > 0.0 ) diffuseColor.rgb *= mix( 1.0 - uSurfFootH.y, 1.0, smoothstep( -0.5, 0.85, sPN.y ) );
  #ifdef SURF_COVER
    // 覆う物（高台の上の草・雪）：決めた高さ（uSurfCoverP.y）の上向きの面だけ、別の質感で塗る。下の模様は消える。
    // 画質 low は覆う物の模様を読まない（色だけ。読む回数を増やさない）
    vec4 sCA = vec4( 0.5, 0.0, 0.5, 1.0 );
    if ( uSurfQ > 0.5 ) sCA = texture2D( uSurfCA, vSurfPos.xz * uSurfCoverP.x );
    float sCovH = uSurfCoverP.z > 0.0 ? 1.0 - smoothstep( uSurfCoverP.z * 0.5, uSurfCoverP.z, abs( vSurfPos.y - uSurfCoverP.y ) ) : 1.0;
    float sCovK = uSurfCover.a * smoothstep( 0.6, 0.92, sPN.y ) * sCovH;
    diffuseColor.rgb = mix( diffuseColor.rgb, uSurfCover.rgb * ( sCA.r * 2.0 ) * mix( 1.0, sCA.a, 0.55 ), sCovK );
    sTopK = max( sTopK, sCovK );
  #endif
#endif
`;
export const FRAG_ROUGH = /* glsl */ `
#ifdef SURF
  roughnessFactor = clamp( roughnessFactor * mix( 1.0, sA.b * 2.0, uSurfRough ), 0.04, 1.0 );
#endif
`;
// マスク（G）の所だけ金属感を変える（扉の鉄の帯・機械の鋲など）。uSurfMaskMetal.x＝効かせる量（0 で無し）、.y＝その所の metalness
export const FRAG_METAL = /* glsl */ `
#ifdef SURF
  metalnessFactor = mix( metalnessFactor, uSurfMaskMetal.y, sA.g * uSurfMaskMetal.x );
#endif
`;
// 丸い塊の陰：normal_fragment_begin の後で、なめらかな「球の法線」に差し替える（インスタンスの物だけ）
export const FRAG_NBEGIN = /* glsl */ `
#if defined( SURF_SPHERE ) && defined( SURF_INST )
  normal = normalize( ( viewMatrix * vec4( sPN, 0.0 ) ).xyz );
  nonPerturbedNormal = normal;
#endif
`;
// 凹凸（画質 high だけ）：N の傾きを投影面の2軸に沿って足す。元の法線（なめらか・平ら）を基準にする
export const FRAG_NORMAL = /* glsl */ `
#ifdef SURF
  if ( uSurfQ > 0.5 && uSurfNormal > 0.0 ) {
    #ifdef SURF_WORLD
      vec3 sBase = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
    #else
      vec3 sBase = normalize( transpose( normalMatrix ) * normal );
    #endif
    #ifdef SURF_TRI
      // 3方向の傾きをワールドの向きのまま足し合わせる（投影ごとの2軸：x 面＝(z, y)、y 面＝(x, z)、z 面＝(x, y)）
      vec2 sGx = texture2D( uSurfN, sUVx ).rg * 2.0 - 1.0;
      vec2 sGy = texture2D( uSurfN, sUVy ).rg * 2.0 - 1.0;
      vec2 sGz = texture2D( uSurfN, sUVz ).rg * 2.0 - 1.0;
      vec3 sD = ( vec3( 0.0, sGx.y, sGx.x ) * sW.x + vec3( sGy.x, 0.0, sGy.y ) * sW.y + vec3( sGz.x, sGz.y, 0.0 ) * sW.z ) * uSurfNormal * ( 1.0 - 0.75 * sTopK );
      vec3 sNp = normalize( sBase + sD - sBase * dot( sD, sBase ) );
    #else
      #ifdef SURF_CELL
        // セルの向きを変えた分、傾きの向きも元へ戻す（上下・左右の裏返し → 入れ替え の順）
        vec2 sG = ( textureGrad( uSurfN, sCUV, sCDx, sCDy ).rg * 2.0 - 1.0 ) * uSurfNormal;
        if ( ( sCO & 2u ) != 0u ) sG.x = - sG.x;
        if ( ( sCO & 4u ) != 0u ) sG.y = - sG.y;
        if ( ( sCO & 1u ) != 0u ) sG = sG.yx;
      #else
        vec2 sG = ( texture2D( uSurfN, sUV ).rg * 2.0 - 1.0 ) * uSurfNormal * ( 1.0 - 0.75 * sTopK ); // 積もった所は凹凸も埋まる
      #endif
      vec3 sTT = normalize( sT - sBase * dot( sT, sBase ) );
      vec3 sBB = normalize( sB - sBase * dot( sB, sBase ) );
      vec3 sNp = normalize( sBase + sG.x * sTT + sG.y * sBB );
    #endif
    #ifdef SURF_WORLD
      normal = normalize( ( viewMatrix * vec4( sNp, 0.0 ) ).xyz );
    #else
      normal = normalize( normalMatrix * sNp );
    #endif
  }
#endif
`;
// 発光：マスク（G）の所だけ光らせる。画質 high は大きなむらで光る所と光らない所を分けて、繰り返しを目立たなくする。
// uSurfEmisShape：x＝上を向いた面の発光の倍率（見下ろしたときに模様で埋まらないように）、y＝高い所の発光の倍率、z〜w＝その高さ（m）
export const FRAG_EMIS = /* glsl */ `
#ifdef SURF_EMIS
  totalEmissiveRadiance *= mix( uSurfEmisFloor, 1.0, sA.g ) * ( 0.55 + 0.45 * sLum );
  if ( uSurfQ > 0.5 && uSurfEmisMacro > 0.0 ) totalEmissiveRadiance *= mix( 1.0, smoothstep( 0.44, 0.64, sMac.r ) * 2.2, uSurfEmisMacro );
  totalEmissiveRadiance *= mix( 1.0, uSurfEmisShape.x, smoothstep( 0.45, 0.85, sPN.y ) );
  #ifdef SURF_WORLD
    if ( uSurfEmisShape.w > 0.0 ) totalEmissiveRadiance *= mix( 1.0, uSurfEmisShape.y, smoothstep( uSurfEmisShape.z, uSurfEmisShape.w, vSurfPos.y ) );
  #endif
#endif
`;
export const FRAG_AO = /* glsl */ `
#ifdef SURF
  reflectedLight.indirectDiffuse *= sCav;
  reflectedLight.indirectSpecular *= mix( 1.0, sCav, 0.7 );
#endif
`;
