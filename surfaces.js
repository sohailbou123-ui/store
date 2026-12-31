// أسطح مرسومة بالكود: تبقى حادة من أي مسافة، بدل صور المجسم الصغيرة
import * as THREE from "three";

const VERT = `varying vec2 vUv; varying vec3 vPos;
void main(){ vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const NOISE = `float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`;
const OUT = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";
const shader = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, ...extra });
const glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

/* الجدار الخلفي: ضوء يطلع من خط الأفق ويتلاشى لفوق */
export function wall(a, b, floor, night) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(220, 70), shader({ a: { value: a }, b: { value: b }, night: { value: night } }, `
    varying vec3 vPos; uniform vec3 a; uniform vec3 b; uniform vec3 night; ${NOISE}
    void main(){
      float y = vPos.y + 35.0, x = vPos.x;
      float l = exp(-pow((x + 13.0) / 10.5, 2.0)), r = exp(-pow((x - 13.0) / 10.5, 2.0));
      float rise = 0.70 * exp(-y * 0.24) + 0.09 * exp(-y * 0.09);
      float line = 1.5 * exp(-y * 7.0);
      vec3 c = a * l * (rise + line) + b * r * (rise + line);
      c += (a + b) * 0.10 * exp(-pow(x / 16.0, 2.0)) * line;
      c += (hash(gl_FragCoord.xy) - 0.5) * 0.004;            // يمنع خطوط التدرج في الألوان الغامقة
      gl_FragColor = vec4(night + max(c, 0.0), 1.0); ${OUT}
    }`));
  m.position.set(-0.9, floor + 35, -26);
  return m;
}

/* أنبوب نيون: قلب شبه أبيض وهالة ملونة حوله */
export function neon(a, b, R) {
  const g = new THREE.Group();
  const tube = new THREE.TorusGeometry(R, 0.065, 16, 220, Math.PI);
  const pos = tube.attributes.position, colors = [], c = new THREE.Color(), white = new THREE.Color(1, 1, 1);
  for (let i = 0; i < pos.count; i++) {
    c.lerpColors(a, b, THREE.MathUtils.clamp(pos.getX(i) / (2 * R) + 0.5, 0, 1)).lerp(white, 0.42).multiplyScalar(1.7);
    colors.push(c.r, c.g, c.b);
  }
  tube.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const S = R + 3.2, plane = new THREE.PlaneGeometry(S * 2, S);
  plane.translate(0, S / 2, 0);
  const halo = new THREE.Mesh(plane, shader({ a: { value: a }, b: { value: b }, R: { value: R } }, `
    varying vec3 vPos; uniform vec3 a; uniform vec3 b; uniform float R;
    void main(){
      float d = abs(length(vPos.xy) - R);
      float k = 0.85 * exp(-d * 7.0) + 0.16 * exp(-d * 1.7);
      k *= smoothstep(3.1, 1.6, d);
      gl_FragColor = vec4(mix(a, b, smoothstep(-R, R, vPos.x)) * k, 1.0); ${OUT}
    }`, { ...glowing, side: THREE.DoubleSide }));
  halo.position.z = -0.08;
  g.add(new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })), halo);
  return g;
}

/* ضوء الكيبورد على الطاولة */
export function underglow(w, d) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shader({}, `
    varying vec2 vUv;
    void main(){
      vec3 c = 0.5 + 0.5 * cos(6.2832 * (vUv.y * 0.85 + vec3(0.02, 0.36, 0.68)));
      vec2 e = smoothstep(vec2(0.0), vec2(0.34, 0.10), vUv) * smoothstep(vec2(0.0), vec2(0.34, 0.10), 1.0 - vUv);
      gl_FragColor = vec4(c * e.x * e.y * 0.2, 1.0); ${OUT}
    }`, glowing));
  m.rotation.x = -Math.PI / 2;
  return m;
}

/* مروحة RGB */
export function fanTexture(a, b) {
  const N = 1024, cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const g = cv.getContext("2d"), css = c => `#${c.getHexString()}`;
  g.fillStyle = "#050409";
  g.fillRect(0, 0, N, N);
  g.translate(N / 2, N / 2);
  const ring = g.createConicGradient(0, 0, 0);
  [[0, css(a)], [0.2, "#b45cff"], [0.45, css(b)], [0.62, "#5fe6ff"], [0.8, "#c9a2ff"], [1, css(a)]].forEach(([t, c]) => ring.addColorStop(t, c));
  g.fillStyle = ring;
  g.beginPath(); g.arc(0, 0, 470, 0, 7); g.fill();
  const soft = g.createRadialGradient(0, 0, 130, 0, 0, 470);
  soft.addColorStop(0, "rgba(255,255,255,.62)"); soft.addColorStop(0.55, "rgba(255,255,255,.08)"); soft.addColorStop(1, "rgba(0,0,0,.25)");
  g.fillStyle = soft;
  g.beginPath(); g.arc(0, 0, 470, 0, 7); g.fill();
  for (let i = 0; i < 9; i++) {                                 // الريش: ظل متدرج وحافة مضيئة
    g.save();
    g.rotate(i / 9 * Math.PI * 2);
    const blade = new Path2D("M118,-18 C210,-120 330,-150 452,-96 C440,-20 420,30 392,72 C320,10 220,0 122,30 Z");
    const s = g.createLinearGradient(300, -140, 300, 70);
    s.addColorStop(0, "rgba(10,4,24,.10)"); s.addColorStop(1, "rgba(10,4,24,.62)");
    g.fillStyle = s; g.fill(blade);
    g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 4;
    g.stroke(new Path2D("M118,-18 C210,-120 330,-150 452,-96"));
    g.restore();
  }
  g.lineWidth = 16; g.strokeStyle = "#0b0812"; g.beginPath(); g.arc(0, 0, 462, 0, 7); g.stroke();
  g.lineWidth = 7; g.strokeStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.arc(0, 0, 482, 0, 7); g.stroke();
  const hub = g.createRadialGradient(-30, -40, 10, 0, 0, 130);
  hub.addColorStop(0, "#4a4458"); hub.addColorStop(1, "#0e0b16");
  g.fillStyle = hub; g.beginPath(); g.arc(0, 0, 122, 0, 7); g.fill();
  g.lineWidth = 5; g.strokeStyle = "rgba(255,255,255,.7)"; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.center.set(0.5, 0.5);
  return t;
}

/* شاشة الكمبيوتر: مشهد متحرك (بوابة نيون بين كريستالات فوق ماء) */
export const monitorScreen = (a, b) => shader({ a: { value: a }, b: { value: b }, t: { value: 0 }, power: { value: 1 }, warp: { value: 0 }, run: { value: 0 } }, `
  varying vec2 vUv; uniform vec3 a; uniform vec3 b; uniform float t; uniform float power; uniform float warp; uniform float run; ${NOISE}
  const float H = -0.17;
  vec3 world(vec2 p){
    vec2 c = vec2(0.0, 0.055); float R = 0.285;
    vec2 q = p - c; float r = length(q);
    vec3 side = mix(a, b, smoothstep(-0.55, 0.55, p.x));
    vec3 col = mix(vec3(0.012, 0.004, 0.035), side * 0.20, exp(-abs(p.y - H) * 3.2));
    col += side * 0.22 * exp(-r * 3.0);
    vec2 cell = floor(p * 90.0); float s = hash(cell);
    vec2 o = fract(p * 90.0) - 0.5;
    col += step(0.982, s) * smoothstep(0.32, 0.0, length(o)) * (0.5 + 0.5 * sin(t * 1.3 + s * 900.0)) * 0.8;
    for (int i = 0; i < 16; i++) {
      float f = float(i), sg = mod(f, 2.0) * 2.0 - 1.0, k = floor(f / 2.0);
      float bx = sg * (0.98 - k * 0.078 + 0.03 * sin(f * 7.0));
      float an = sg * (0.10 + 0.42 * hash(vec2(f, 3.0)));
      float L = 0.72 - k * 0.075 + 0.16 * hash(vec2(f, 9.0));
      vec2 u = p - vec2(bx, H - 0.02);
      u = mat2(cos(an), sin(an), -sin(an), cos(an)) * u;
      float w = 0.062 * (1.0 - smoothstep(L * 0.72, L, u.y));
      float d = max(abs(u.x) - w, -u.y);
      float aa = fwidth(u.x) * 1.2;
      float near = exp(-r * 1.9);
      float facet = u.x * sg < 0.012 ? 1.0 : 0.22;
      vec3 face = side * (0.05 + 1.05 * near * facet) * (0.45 + 0.55 * hash(vec2(f, floor(u.y * 9.0))));
      face += side * smoothstep(0.004, 0.0, abs(abs(u.x) - w)) * near * 1.6;
      col = mix(col, face, 1.0 - smoothstep(-aa, aa, d));
    }
    float e = abs(r - R), ang = atan(q.y, q.x);
    vec3 rc = mix(a, b, smoothstep(-R, R, q.x));
    col += rc * (0.0075 / (e + 0.006)) * (0.85 + 0.3 * sin(ang * 2.0 - t * 0.9));
    col += mix(rc, vec3(1.0), 0.6) * smoothstep(0.0065, 0.002, e) * 1.6;
    return col;
  }
  void main(){
    vec2 p = (vUv - 0.5) * vec2(1.816, 1.0);
    vec3 col;
    if (p.y > H) col = world(p);
    else {
      float d = H - p.y;
      float wav = sin(d * 150.0 / (0.35 + d * 2.0) - t * 1.6) + 0.6 * sin(p.x * 34.0 + d * 70.0 + t);
      col = world(vec2(p.x + wav * 0.010 * (0.2 + d * 3.0), H + d * 0.92 + wav * 0.004)) * (0.72 - d * 0.9);
      col += mix(a, b, smoothstep(-0.55, 0.55, p.x)) * 0.05;
    }
    col += mix(a, b, smoothstep(-0.5, 0.5, p.x)) * 0.35 * exp(-abs(p.y - H) * 60.0);
    col *= smoothstep(0.0, 0.004, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
    if (warp > 0.0) {                                           // نفق الضوء بعد ما الكاميرا تعبر الحلقة
      vec2 q = p - vec2(0.0, 0.055); float r = length(q), an = atan(q.y, q.x) / 6.2832 + 0.5;
      vec3 tube = vec3(0.0);
      for (int i = 0; i < 3; i++) {
        float n = 70.0 + float(i) * 47.0, id = floor(an * n), rnd = hash(vec2(id, float(i) + 2.0));
        float across = 1.0 - abs(fract(an * n) - 0.5) * 2.0;
        float f = fract(log(r + 1e-5) * 0.55 - run * (0.7 + rnd * 0.6) + rnd * 7.0);
        float streak = smoothstep(0.55, 1.0, f) * smoothstep(1.0, 0.985, f) * smoothstep(0.35, 1.0, across) * step(0.45, rnd);
        tube += mix(mix(a, b, fract(rnd * 5.0)), vec3(1.0), 0.35 * f) * streak * 1.5;
      }
      float ring = fract(log(r + 1e-5) * 0.9 - run * 0.8);
      tube += mix(a, b, 0.5 + 0.5 * sin(an * 6.2832 + run)) * smoothstep(0.93, 1.0, ring) * 0.55;
      col = mix(col, tube, warp);
    }
    gl_FragColor = vec4(col * power, 1.0); ${OUT}
  }`);

/* شاشة الهاتف: طيات حريرية بلون الجهاز المختار */
export const phoneScreen = (min, size) => shader({ tint: { value: new THREE.Color() }, t: { value: 0 }, lo: { value: min }, size: { value: size }, warp: { value: 0 }, run: { value: 0 }, power: { value: 1 } }, `
  varying vec3 vPos; uniform vec3 tint; uniform float t; uniform vec2 lo; uniform vec2 size; uniform float warp; uniform float run; uniform float power; ${NOISE}
  void main(){
    vec2 p = (vPos.xy - lo) / size.x;
    float n = p.y * 1.75 + 0.42 * sin(p.x * 3.4 + 0.9 * sin(p.y * 2.1 + t * 0.35)) + 0.13 * sin(p.x * 7.0 - p.y * 3.0 + t * 0.5);
    float f = fract(n), w = fwidth(n);
    float fold = pow(f, 3.2) * smoothstep(1.0, 1.0 - w * 1.5, f);
    vec3 col = tint * (0.12 + 1.35 * fold) + tint * 0.12 * sin(n * 3.1416);
    col += mix(tint, vec3(1.0), 0.55) * smoothstep(0.94, 0.992, f) * smoothstep(1.0, 1.0 - w * 1.5, f) * 0.85;
    if (warp > 0.0) {                                           // الطيات تصير موجات حرير تندفع حول الكاميرا
      vec2 q = p - 0.5 * size / size.x; float r = length(q), an = atan(q.y, q.x);
      float m = log(r + 1e-5) * 1.15 - run + 0.22 * sin(an * 3.0 + run * 1.7) + 0.10 * sin(an * 5.0 - run * 2.3);
      float g = fract(m), e = fwidth(log(r + 1e-5)) * 1.6 + 0.004;
      vec3 hue = mix(tint, mix(vec3(1.0, 0.10, 0.45), vec3(0.16, 0.30, 1.0), 0.5 + 0.5 * sin(an + run * 0.8)), 0.6);
      vec3 silk = hue * (0.05 + 1.1 * pow(g, 2.6) * smoothstep(1.0, 1.0 - e, g)) + mix(hue, vec3(1.0), 0.6) * smoothstep(0.93, 0.99, g) * smoothstep(1.0, 1.0 - e, g) * 0.9;
      col = mix(col, silk, warp);
    }
    col *= power;
    col += (hash(gl_FragCoord.xy) - 0.5) * 0.004;
    gl_FragColor = vec4(max(col, 0.0), 1.0); ${OUT}
  }`, { side: THREE.DoubleSide });

/* انعكاسات الاستوديو: ألواح ضوء تعطي المعدن والزجاج حواف واضحة */
export function studio(renderer, a, b) {
  const s = new THREE.Scene();
  const panel = (color, k, w, h, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  const white = new THREE.Color(1, 1, 1);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: 0x0b0813, side: THREE.BackSide })));
  panel(a, 5, 3, 14, [-12, 2, 1]);
  panel(b, 9, 3, 14, [12, 2, 1]);
  panel(a, 4, 9, 5, [-9, 1, -10]);
  panel(b, 4, 9, 5, [9, 1, -10]);
  panel(white, 5, 11, 3, [0, 12, 4]);
  panel(white, 2.2, 1.2, 10, [-5, 4, 13]);
  panel(white, 1.4, 5, 5, [7, 6, 12]);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.015).texture;
  pm.dispose();
  return t;
}
