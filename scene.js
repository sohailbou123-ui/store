import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { wall, neon, underglow, fanTexture, monitorScreen, phoneScreen, studio } from "./surfaces.js";

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const page = document.body.dataset.page; // "pc" أو "phones"
const hero = document.getElementById("hero");
const stage = document.getElementById("stage");
const canvas = document.getElementById("scene");
const loading = document.getElementById("loading");
const texts = [...document.querySelectorAll(".chapter")];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const light = matchMedia("(pointer: coarse)").matches || innerWidth < 700; // أجهزة الجوال: جودة أخف
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const NIGHT = new THREE.Color(css("--night"));
const GLOW_A = new THREE.Color(css("--glow-a"));
const GLOW_B = new THREE.Color(css("--glow-b"));

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
let ratio = Math.min(Math.max(devicePixelRatio, light ? 1 : 1.5), light ? 1.75 : 2);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;   // يحافظ على تشبع ألوان النيون
renderer.toneMappingExposure = 0.95; // شدة الإضاءة العامة

const scene = new THREE.Scene();
scene.background = NIGHT;
scene.fog = new THREE.Fog(NIGHT, 30, 95);
scene.environment = studio(renderer, GLOW_A, GLOW_B);
scene.environmentIntensity = 0.6;
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

/* ---------- الأرضية العاكسة ---------- */
const FLOOR = 0.27;
const mirror = new Reflector(new THREE.PlaneGeometry(240, 240), {
  textureWidth: light ? 768 : 2048, textureHeight: light ? 768 : 2048, color: 0x9a9a9a, multisample: 4
});
mirror.rotation.x = -Math.PI / 2;
mirror.position.y = FLOOR;
const lacquer = new THREE.Mesh(
  new THREE.PlaneGeometry(240, 240),
  new THREE.MeshBasicMaterial({ color: NIGHT, transparent: true, opacity: 0.74 })
);
lacquer.rotation.x = -Math.PI / 2;
lacquer.position.y = FLOOR + 0.012;
scene.add(mirror, lacquer);

/* ---------- الجدار المضيء وقوس النيون ---------- */
const arch = neon(GLOW_A, GLOW_B, 5.5);
if (page === "phones") {
  arch.position.set(-0.9, FLOOR, 4.5);
  arch.scale.setScalar(0.72);
} else arch.position.set(-0.9, FLOOR, -6);
scene.add(wall(GLOW_A, GLOW_B, FLOOR, NIGHT), arch);

/* ---------- الإضاءة ---------- */
function spot(color, power, from, to, shadow) {
  const l = new THREE.SpotLight(color, power, 0, 0.7, 0.9, 1.4);
  l.position.set(...from);
  l.target.position.set(...to);
  if (shadow) {
    l.castShadow = true;
    l.shadow.mapSize.setScalar(light ? 1024 : 2048);
    l.shadow.camera.near = 3;
    l.shadow.camera.far = 40;
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.02;
    l.shadow.radius = 4;
  }
  scene.add(l, l.target);
}
if (page === "phones") {
  spot(0xffffff, 230, [5, 9, 20], [-0.9, 3, 9]);
  spot(GLOW_A, 170, [-9, 5, 6], [-0.9, 3, 9]);
  spot(GLOW_B, 300, [8, 5, 6], [-0.9, 3, 9]);
} else {
  spot(0xffffff, 230, [3, 12, 13], [0, 1, 0], true);
  spot(0xe8e4ff, 230, [-1, 5, 17], [3.4, 1.8, 0]);
  spot(GLOW_A, 120, [-13, 6, -3], [-1, 1, 0]);
  spot(GLOW_B, 340, [13, 6, -3], [2, 1, 0]);
}

/* ---------- تقسيم المجسم إلى قطع تتحرك لوحدها ---------- */
// صناديق القطع داخل مجسم الكمبيوتر بإحداثياته الأصلية: [من x,y,z , إلى x,y,z]
const PARTS = [
  ["cooler", -2.0, 2.2, -4.65, -1.22, 3.2, -3.2],
  ["ram", -1.21, 2.2, -4.45, -0.93, 3.2, -4.15],
  ["gpu", -2.87, 1.7, -4.4, 0.13, 2.17, -3.05],
  ["psu", -2.62, 0.44, -4.4, 0.7, 1.15, -2.85],
  ["fans", 0.66, 1.2, -4.17, 1.07, 3.48, -2.94]
];
const box = new THREE.Box3(), mid = new THREE.Vector3();
function pcPart(mesh) {
  box.setFromObject(mesh);
  if (box.getCenter(mid).z > -2.55) return "desk";                        // الشاشة والكيبورد والسماعات
  if (mesh.material.name === "Material.085") return "cable";
  const hit = PARTS.find(([, a, b, c, d, e, f]) => box.min.x >= a && box.min.y >= b && box.min.z >= c && box.max.x <= d && box.max.y <= e && box.max.z <= f);
  return hit ? hit[0] : "body";
}
function phonePart(mesh) {
  const n = mesh.material.name;
  if (/^(Glass|OLED|OLED_off|Display_Frame)$/.test(n)) return "screen";
  if (/^(Frosted_glass|Tinted_glass)$/.test(n)) return "back";
  return "body";
}
// يدمج الشبكات حسب القطعة والخامة: مئات أوامر الرسم تصير عشرات
function split(root, partOf) {
  root.updateMatrixWorld(true);
  const buckets = new Map(), parts = {}, whole = new THREE.Group();
  root.traverse(o => {
    if (!o.isMesh) return;
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.morphAttributes = {};
    const part = partOf(o), id = part + o.material.uuid;
    if (!buckets.has(id)) buckets.set(id, { part, mat: o.material, list: [] });
    buckets.get(id).list.push(g);
  });
  for (const { part, mat, list } of buckets.values()) {
    if (mat.emissiveIntensity > 1.4) mat.emissiveIntensity = 1.4;
    if (!parts[part]) whole.add(parts[part] = new THREE.Group());
    for (const k of ["map", "emissiveMap", "normalMap", "roughnessMap"]) if (mat[k]) mat[k].anisotropy = renderer.capabilities.getMaxAnisotropy();
    const mesh = new THREE.Mesh(mergeGeometries(list), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    parts[part].add(mesh);
  }
  return { whole, parts };
}

/* ---------- التحميل ---------- */
const model = new THREE.Group();
scene.add(model);
let intro = 0, ready = false, parts = {}, unit = 1, chip;
const centers = {};
const FILE = page === "phones" ? "models/phone.bin" : "models/pc.bin";

function makeChip() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 512;
  const g = cv.getContext("2d");
  g.fillStyle = "#15111d";
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = "#5d5470";
  g.lineWidth = 6;
  g.strokeRect(36, 36, 440, 440);
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.font = "700 104px Alexandria, sans-serif";
  g.fillText("A20", 256, 262);
  g.font = "500 60px Alexandria, sans-serif";
  g.fillText("Pro", 256, 344);
  const face = new THREE.CanvasTexture(cv);
  face.colorSpace = THREE.SRGBColorSpace;
  face.anisotropy = 8;
  const m = new THREE.Group();
  m.add(new THREE.Mesh(new RoundedBoxGeometry(1.15, 1.15, 0.09, 3, 0.03), new THREE.MeshStandardMaterial({ color: 0x2a2436, metalness: 0.8, roughness: 0.35 })));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), new THREE.MeshBasicMaterial({ map: face }));
  top.position.z = 0.047;
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), new THREE.MeshBasicMaterial({ color: GLOW_B, side: THREE.DoubleSide }));
  glow.position.z = -0.05;
  m.add(top, glow);
  return m;
}

// ألوان الهاتف: تلوين الخامات المعدنية والزجاجية بلون مختار من الصفحة
let tint = window.STORE.phone.colors[0].hex, screenMat, fanMap;
const TINTED = /^(Anodized_aluminum|Frosted_glass|Tinted_glass|Metal_tint|Metal_Screw|Plastic_antena)$/;
function paintPhone() {
  model.traverse(o => {
    if (o.isMesh && TINTED.test(o.material.name)) o.material.color.set(tint).multiplyScalar(({ Plastic_antena: 0.6, Frosted_glass: 0.38, Tinted_glass: 0.5 })[o.material.name] ?? 1);
  });
  if (!screenMat) return;
  const hsl = new THREE.Color(tint).getHSL({});
  screenMat.uniforms.tint.value.setHSL(hsl.h, Math.min(hsl.s + 0.15, 0.75), 0.52);
}
addEventListener("phonecolor", e => { tint = e.detail; paintPhone(); });

// المجسم مضغوط gzip (shrink_models.py يولّده) ونفكه هنا
async function loadModel(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const total = +res.headers.get("content-length") || 2.5e6;
  let got = 0;
  const count = new TransformStream({ transform(chunk, c) {
    got += chunk.length;
    loading.style.setProperty("--p", Math.min(got / total, 1));
    c.enqueue(chunk);
  } });
  const glb = await new Response(res.body.pipeThrough(count).pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  return new GLTFLoader().parseAsync(glb, "");
}
loadModel(FILE).then(({ scene: root }) => {
  if (page === "phones") {
    const r = split(root, phonePart), b = new THREE.Box3().setFromObject(r.whole);
    unit = 4.3 / (b.max.y - b.min.y);
    r.whole.scale.setScalar(unit);
    r.whole.position.copy(b.getCenter(new THREE.Vector3())).multiplyScalar(-unit);
    parts = r.parts;
    r.whole.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      if (m.normalMap) m.normalScale.multiplyScalar(0.3);      // حبيبات أنعم
      if (m.name === "Anodized_aluminum") m.roughness = 0.3;
      if (m.name === "Glass") Object.assign(m, { transmission: 0, transparent: true, opacity: 0.1, depthWrite: false });
      if (m.name === "Frosted_glass") m.roughness = 0.24;
      if (m.name === "OLED") {
        o.geometry.computeBoundingBox();
        const { min, max } = o.geometry.boundingBox;
        o.material = screenMat = phoneScreen(new THREE.Vector2(min.x, min.y), new THREE.Vector2(max.x - min.x, max.y - min.y));
      }
    });
    chip = makeChip();
    model.add(r.whole, chip);
    paintPhone();
    model.position.set(-0.9, FLOOR + 2.27, 9);
  } else {
    // الطاولة الأصلية تنحذف وتحل محلها الأرضية العاكسة
    const desk = [];
    root.traverse(o => { if (o.isMesh && o.material.name === "Material") desk.push(o); });
    desk.forEach(o => o.removeFromParent());
    const r = split(root, pcPart);
    parts = r.parts;
    fanMap = fanTexture(GLOW_A, GLOW_B);
    fanMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
    screenMat = monitorScreen(GLOW_A, GLOW_B);
    r.whole.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      if (m.name === "Material.074_0") {
        Object.assign(m, { map: null, emissiveMap: fanMap, emissiveIntensity: 1.05, roughness: 0.6 });
        m.color.set(0x000000);
        m.needsUpdate = true;
      }
      if (m.name === "Material.074_30") o.material = screenMat;
      if (m.name === "Material.025") { m.roughness = 0.38; m.color.set(0x08070c); }
    });
    const keys = underglow(2.0, 4.8);
    keys.position.set(1.6, FLOOR + 0.02, 4.03);
    parts.desk.add(keys);
    const inside = new THREE.PointLight(0xd9c8ff, 5, 4.5, 1.6);   // إضاءة داخل الكيس تبين القطع
    inside.position.set(-0.2, 2.75, -3.0);
    r.whole.add(inside);
    for (const n of Object.keys(PULL)) centers[n] = new THREE.Box3().setFromObject(parts[n]).getCenter(new THREE.Vector3());
    model.add(r.whole);
    model.rotation.y = -Math.PI / 2;
  }
  ready = true;
  document.body.classList.add("ready");
}).catch(err => {
  console.error(err);
  document.body.classList.add("ready", "no-3d");
});

/* ---------- اللقطات ----------
   target نقطة النظر، from اتجاه الكاميرا، w عرض المشهد (tallW للجوال)، wide/tall إزاحة المشهد عن النص
   out القطع المسحوبة، desk إبعاد الشاشة والملحقات، yaw دوران الهاتف، open تفكيك طبقاته، dot مكان النقطة المضيئة */
const SIDE = { wide: [0.2, 0], tall: [0, 0.2] };
const INSIDE = { ...SIDE, from: [-0.8, 0.16, 0.62], desk: 1 };
const LIBRARY = {
  pcHero: { target: [-0.9, 2.5, -1], from: [0, 0.09, 1], w: 17, wide: [0, -0.16], tall: [0, -0.1], tallW: 13 },
  monitor: { ...SIDE, target: [-3.0, 2.75, -1.2], from: [0.3, 0.05, 1], w: 12.5, tallW: 7.4 },
  fans: { ...SIDE, target: [3.4, 2.0, 0.2], from: [-0.75, 0.14, 0.75], w: 10, tallW: 6.2, desk: 1, out: { fans: 1 }, dot: "fans" },
  gpu: { ...INSIDE, target: [2.6, 2.0, -0.8], w: 8.6, tallW: 5.6, out: { gpu: 1 }, dot: "gpu" },
  cooler: { ...INSIDE, target: [2.9, 2.5, -1.2], w: 7.6, tallW: 4.8, out: { cooler: 1 }, dot: "cooler" },
  ram: { ...INSIDE, target: [3.1, 2.5, -1.0], w: 6.6, tallW: 4.4, out: { ram: 1 }, dot: "ram" },
  board: { ...INSIDE, target: [3.5, 2.2, -1.2], from: [-0.95, 0.12, 0.34], w: 6.2, tallW: 4.2, out: { gpu: 1.9, cooler: 1.9 }, fade: 1, dot: [4.15, 1.5, -1.15] },
  psu: { ...INSIDE, target: [2.7, 1.3, -0.8], w: 8.2, tallW: 5.4, out: { psu: 1 }, dot: "psu" },
  pcEnd: { target: [-0.9, 2.3, -1], from: [0.12, 0.1, 1], w: 23, wide: [0.17, 0], tall: [0, 0.27], tallW: 15.5 },

  phoneHero: { target: [-0.9, 2.5, 9], from: [0, 0.05, 1], w: 15.5, wide: [0, -0.17], tall: [0, -0.12], tallW: 5.6, yaw: -0.55 },
  camera: { ...SIDE, target: [-1.1, 3.75, 9], from: [-0.25, 0.1, 1], w: 6.4, tallW: 3.4, yaw: 0.22, dot: [-1.05, 3.95, 9.2] },
  display: { ...SIDE, target: [-0.9, 2.6, 9], from: [0, 0.03, 1], w: 11.5, tallW: 5.4, yaw: Math.PI + 0.38, dot: [-0.9, 2.6, 9.1] },
  chip: { ...SIDE, target: [-0.9, 2.5, 9], from: [0.1, 0.12, 1], w: 12, tallW: 6.2, yaw: Math.PI * 2 + 0.95, open: 1 },
  body: { ...SIDE, target: [-0.9, 2.5, 9], from: [0, 0.04, 1], w: 11, tallW: 5.4, yaw: Math.PI * 2 + Math.PI / 2 - 0.12, dot: [-0.9, 2.9, 9.2] },
  phoneEnd: { ...SIDE, target: [-0.9, 2.55, 9], from: [0, 0.04, 1], w: 11.5, tallW: 6.2, tall: [0, 0.24], yaw: Math.PI * 2 + 0.42 }
};
const SHOTS = texts.map(el => {
  const s = LIBRARY[el.dataset.shot];
  return { out: {}, desk: 0, open: 0, yaw: 0, fade: 0, ...s, target: new THREE.Vector3(...s.target), from: new THREE.Vector3(...s.from).normalize(), dot: Array.isArray(s.dot) ? new THREE.Vector3(...s.dot) : s.dot };
});
// اتجاه ومسافة خروج كل قطعة (بإحداثيات المجسم)
const PULL = { gpu: [0, 0, 2.1], cooler: [0, 0, 1.9], ram: [0, 0, 1.55], psu: [0, 0, 2.0], fans: [1.35, 0, 0] };

let W = 1, H = 1;
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.6, 0.95));
composer.addPass(new OutputPass());
function resize() {
  W = stage.clientWidth;
  H = stage.clientHeight;
  renderer.setSize(W, H, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(W, H);
}
new ResizeObserver(resize).observe(stage);
resize();

const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse") return;
  mouse.x = e.clientX / innerWidth - 0.5;
  mouse.y = e.clientY / innerHeight - 0.5;
});

const dot = document.getElementById("dot"), hud = document.getElementById("hud"), sum = document.getElementById("sum"), skip = document.getElementById("skip");
const costs = texts.map(el => Number(el.dataset.price || 0));
const target = new THREE.Vector3(), from = new THREE.Vector3(), point = new THREE.Vector3();
let p = null, last = 0, shown = 0, slow = 0;
renderer.setAnimationLoop(now => {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const rect = hero.getBoundingClientRect();
  if (rect.bottom < 0) return;                       // المشهد خارج الشاشة: لا نستهلك المعالج
  const goal = clamp(-rect.top / (rect.height - H), 0, 1) * (SHOTS.length - 1);
  p = p === null || calm ? goal : lerp(p, goal, 1 - Math.exp(-dt * 3.4));

  texts.forEach((el, i) => {
    const d = p - i, o = clamp(1.5 - Math.abs(d) * 3.9, 0, 1);
    el.style.opacity = o;
    el.style.visibility = o > 0.01 ? "visible" : "hidden";
    el.style.transform = calm ? "" : `translateY(${(-d * 60).toFixed(1)}px)`;
  });
  const near = Math.round(p);
  if (hud) {
    const due = costs.slice(0, near + 1).reduce((a, b) => a + b, 0);
    shown = calm || Math.abs(due - shown) < 1 ? due : lerp(shown, due, 1 - Math.exp(-dt * 5));
    sum.textContent = window.money(Math.round(shown));
    hud.classList.toggle("on", due > 0 && near < SHOTS.length - 1);
  }
  skip.hidden = near === SHOTS.length - 1;
  if (!ready) return;

  // إذا الجهاز ضعيف ننزل الدقة تدريجياً بدل ما تتقطع الحركة
  // (dt = 0.1 يعني التبويب كان بالخلفية، مو ضعف في الجهاز)
  if (dt < 0.1) slow = dt > 0.03 ? slow + 1 : Math.max(slow - 0.5, 0);
  if (slow > 45 && ratio > 1) {
    slow = 0;
    ratio = Math.max(ratio - 0.25, 1);
    renderer.setPixelRatio(ratio);
    resize();
  }
  if (!calm) {
    screenMat.uniforms.t.value = now / 1000;
    if (fanMap) fanMap.rotation -= dt * 1.1;
  }

  intro = calm ? 1 : Math.min(intro + dt / 2.4, 1);
  const rise = 1 - (1 - intro) ** 4;
  const i = Math.min(Math.floor(p), SHOTS.length - 2);
  const t = smoothstep(p - i, 0.14, 0.86);
  const A = SHOTS[i], B = SHOTS[i + 1], mix = k => lerp(A[k], B[k], t);
  const aspect = W / H, tall = aspect < 1.15;

  target.lerpVectors(A.target, B.target, t);
  from.lerpVectors(A.from, B.from, t).normalize();
  const fit = tall ? aspect : Math.min(aspect, 1.85);
  const dist = mix(tall ? "tallW" : "w") / 2 / (Math.tan(THREE.MathUtils.degToRad(15)) * fit) * lerp(1.35, 1, rise);

  const ease = 1 - Math.exp(-dt * 3);
  mouse.sx = lerp(mouse.sx, calm ? 0 : mouse.x, ease);
  mouse.sy = lerp(mouse.sy, calm ? 0 : mouse.y, ease);
  from.x += mouse.sx * 0.14;
  from.y = Math.max(from.y - mouse.sy * 0.05, 0.02);
  camera.position.copy(target).addScaledVector(from.normalize(), dist);
  camera.position.y = Math.max(camera.position.y, FLOOR + 0.4);
  camera.lookAt(target);
  const sa = tall ? A.tall : A.wide, sb = tall ? B.tall : B.wide;
  camera.aspect = aspect;
  camera.setViewOffset(W, H, lerp(sa[0], sb[0], t) * W, lerp(sa[1], sb[1], t) * H, W, H);

  if (page === "phones") {
    const open = mix("open");
    model.rotation.y = mix("yaw") + (calm ? 0 : Math.sin(now / 1600) * 0.06);
    parts.screen.position.z = -open * 1.25 / unit;
    parts.back.position.z = open * 1.7 / unit;
    chip.visible = open > 0.02;
    chip.position.set(0, 0.35, open * 0.85);
    chip.scale.setScalar(Math.max(open, 0.001));
  } else {
    for (const [name, dir] of Object.entries(PULL)) {
      parts[name].position.fromArray(dir).multiplyScalar(lerp(A.out[name] || 0, B.out[name] || 0, t));
      // في لقطة اللوحة الأم نخفي القطع اللي قدامها بعد ما تبتعد
      parts[name].visible = parts[name].position.length() < 3.3;
    }
    parts.cable.visible = parts.gpu.position.z < 0.05;
    const away = mix("desk");
    parts.desk.position.z = away * 16;               // الشاشة والملحقات تنزلق بعيداً حتى يبقى التركيز على الكيس
    parts.desk.visible = away < 0.98;
  }

  const S = SHOTS[near], o = S.dot ? clamp(1.3 - Math.abs(p - near) * 5, 0, 1) : 0;
  dot.style.opacity = o;
  if (o > 0) {
    camera.updateMatrixWorld();
    if (typeof S.dot === "string") model.localToWorld(point.copy(centers[S.dot]).add(parts[S.dot].position));
    else point.copy(S.dot);
    point.project(camera);
    dot.style.transform = `translate(${((point.x + 1) / 2 * W).toFixed(1)}px,${((1 - point.y) / 2 * H).toFixed(1)}px)`;
  }
  composer.render(dt);
});
