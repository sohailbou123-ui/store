import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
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

const renderer = new THREE.WebGLRenderer({ canvas, antialias: light, powerPreference: "high-performance" });
let ratio = Math.min(Math.max(devicePixelRatio, light ? 1 : 1.5), light ? 1.5 : 2);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = page === "pc";
renderer.shadowMap.autoUpdate = false;             // تنحسب الظلال فقط لما تتحرك القطع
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
  textureWidth: light ? 512 : 2048, textureHeight: light ? 512 : 2048, color: 0x9a9a9a, multisample: light ? 0 : 4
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
// أرقام المجسم مضغوطة كأعداد صحيحة؛ نرجعها عشرية قبل ما نحرك الشبكة ونظل محتفظين بالفهرس (أخف على الكرت)
function unpack(src) {
  const g = new THREE.BufferGeometry(), n = src.attributes.position.count;
  for (const [k, size] of [["position", 3], ["normal", 3], ["uv", 2]]) {
    const a = src.attributes[k], out = new Float32Array(n * size);
    if (a) for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) out[i * size + c] = a.getComponent(i, c);
    g.setAttribute(k, new THREE.BufferAttribute(out, size));
  }
  g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i));
  return g;
}
// يدمج الشبكات حسب القطعة والخامة: مئات أوامر الرسم تصير عشرات
function split(root, partOf) {
  root.updateMatrixWorld(true);
  const buckets = new Map(), parts = {}, whole = new THREE.Group();
  root.traverse(o => {
    if (!o.isMesh) return;
    const g = unpack(o.geometry).applyMatrix4(o.matrixWorld);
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
const poster = document.getElementById("poster");
let intro = poster ? 1 : 0, ready = false, parts = {}, unit = 1, chip;
const centers = {};
const FILE = page === "phones" ? "models/phone-lite.bin" : "models/pc-lite.bin";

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

// المجسم مضغوط gzip (shrink_models.mjs يولّده) ونفكه هنا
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
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glb, "");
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
      // الشفافية الحقيقية (transmission) تعيد رسم المشهد كامل مرتين كل إطار، فنستبدلها بشفافية عادية
      if (m.name === "Camera_Lens") Object.assign(m, { transmission: 0, transparent: true, opacity: 0.35, depthWrite: false });
      if (m.name === "Tinted_glass") m.transmission = 0;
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

let W = 1, H = 1, fresh = true;
// الكمبيوتر: توهج وتنعيم كامل. الجوال: رسم مباشر، أخف بكثير
const composer = light ? null : new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
if (composer) {
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.6, 0.95));
  composer.addPass(new OutputPass());
}
function resize() {
  W = stage.clientWidth;
  H = stage.clientHeight;
  renderer.setSize(W, H, false);
  composer?.setPixelRatio(renderer.getPixelRatio());
  composer?.setSize(W, H);
  fresh = true;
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
const DIVE = Number(hero.dataset.dive), LAST = SHOTS.length - 1, BILL = texts.findIndex(el => el.dataset.shot === "pcEnd");

/* ---------- الدخول في الشاشة ----------
   d يحسب من نهاية آخر لقطة، بعدد الشاشات. أول شاشتين الكاميرا تطير وتعبر الشاشة،
   بعدها كل صفحة لها قصتها (searchStory للكمبيوتر، socialStory للهاتف)، وعند OPEN المتجر ينفتح */
const PC = page === "pc", OPEN = DIVE - 1.47;
const RING = PC ? new THREE.Vector3(-3, 3.2, -1.373) : new THREE.Vector3(-0.9, FLOOR + 2.27, 9.1);
const FACE = PC ? new THREE.Vector3(0, 0.069, 0.998) : new THREE.Vector3(0, 0, 1);
const portal = document.getElementById("portal"), found = {};
const $ = q => found[q] ??= portal.querySelector(q);
const step = (d, a, b) => smoothstep(d, a, b);
const tap = (d, at) => 1 - 0.28 * step(d, at - 0.05, at) * (1 - step(d, at + 0.02, at + 0.1));
// مكان عنصر داخل المشهد: [x, y]
function spotOf(el, fx = 0.5, fy = 0.5) {
  const b = el.getBoundingClientRect(), s = stage.getBoundingClientRect();
  return [b.left + b.width * fx - s.left, b.top + b.height * fy - s.top];
}
function movePointer(x, y, scale, opacity) {
  const el = $("#pointer");
  el.style.opacity = opacity;
  el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;
}

// متصفح يطلع من النفق، ينكتب فيه اسم المتجر، وينضغط على النتيجة
function searchStory(d) {
  const grow = step(d, 1.7, 2.3), win = $(".win"), typed = $("#typed"), hit = $("#hit");
  win.style.opacity = step(d, 1.7, 2.0);
  win.style.transform = `perspective(1200px) rotateX(${((1 - grow) * 24).toFixed(2)}deg) scale(${(0.08 ** (1 - grow)).toFixed(4)})`;
  const name = portal.dataset.name, letters = Math.round(clamp((d - 2.35) / 0.5, 0, 1) * name.length);
  if (typed.textContent.length !== letters) typed.textContent = name.slice(0, letters);
  $("#hint").hidden = letters > 0;
  $("#ideas").style.opacity = step(d, 2.45, 2.55) * (1 - step(d, 2.84, 2.9));
  $("#ideas").firstElementChild.classList.toggle("on", d > 2.76);
  const up = step(d, 2.88, 3.05);
  $(".find").style.setProperty("--up", up.toFixed(3));        // الشعار يصغر ويفسح للنتيجة
  hit.style.opacity = up;
  hit.style.transform = `translateY(${((1 - up) * 40).toFixed(1)}px)`;
  hit.classList.toggle("hover", d > 3.22);
  const [x, y] = spotOf(hit.firstElementChild, 0.45, 0.6), go = step(d, 2.98, 3.26);
  movePointer(lerp(W * 0.2, x, go), lerp(H * 0.95, y, go), tap(d, 3.32), step(d, 2.95, 3.05) * (1 - step(d, 3.5, 3.6)));
  return [x, y];
}

// الشاشة الرئيسية، تطبيق الصور، بوست ولايك، ثم حساب المتجر
function socialStory(d) {
  const grow = step(d, 1.6, 2.15), device = $(".device"), feed = $(".feed"), profile = $(".profile");
  device.style.opacity = step(d, 1.6, 1.9);
  device.style.transform = `perspective(1400px) rotateY(${((1 - grow) * -28).toFixed(2)}deg) scale(${lerp(0.35, 1, grow).toFixed(4)})`;
  $(".home").style.setProperty("--in", step(d, 1.85, 2.3).toFixed(3));   // التطبيقات تنزل مكانها مثل فتح القفل
  const icon = $("#launch").firstElementChild, launch = step(d, 2.55, 2.85);
  const box = device.getBoundingClientRect(), ib = icon.getBoundingClientRect(), k = device.offsetWidth / box.width;
  const ix = (ib.left + ib.width / 2 - box.left) * k, iy = (ib.top + ib.height / 2 - box.top) * k;
  icon.style.transform = `scale(${tap(d, 2.52)})`;
  feed.style.visibility = launch > 0 ? "visible" : "hidden";
  feed.style.clipPath = launch < 1 ? `circle(${(launch * Math.hypot(device.offsetWidth, device.offsetHeight)).toFixed(1)}px at ${ix.toFixed(1)}px ${iy.toFixed(1)}px)` : "none";

  const like = step(d, 3.0, 3.12), heart = $(".shot svg");     // ضغطتين على الصورة: قلب كبير
  heart.style.opacity = like * (1 - step(d, 3.24, 3.36));
  heart.style.transform = `scale(${(like * (1.25 - 0.25 * step(d, 3.12, 3.2))).toFixed(3)}) rotate(${((1 - like) * -18).toFixed(1)}deg)`;
  $(".acts svg").classList.toggle("liked", d > 3.08);

  const slide = step(d, 3.62, 3.86);
  profile.style.visibility = slide > 0 ? "visible" : "hidden";
  profile.style.transform = `translateX(${((slide - 1) * 100).toFixed(2)}%)`;
  feed.style.transform = `translateX(${(slide * 25).toFixed(2)}%)`;
  $("#visit").style.transform = `scale(${tap(d, OPEN - 0.02)})`;

  // الإصبع ينتقل بين نقاط الضغط
  const at = [spotOf(icon), spotOf($(".shot")), spotOf($("#handle")), spotOf($("#visit"))];
  const legs = [step(d, 2.88, 2.98), step(d, 3.38, 3.54), step(d, 3.88, OPEN - 0.08)];
  let [x, y] = [lerp(at[0][0] + 60, at[0][0], step(d, 2.2, 2.46)), lerp(at[0][1] + 220, at[0][1], step(d, 2.2, 2.46))];
  legs.forEach((t, i) => { x = lerp(x, at[i + 1][0], t); y = lerp(y, at[i + 1][1], t); });
  movePointer(x, y, tap(d, 2.52) * tap(d, 3.0) * tap(d, 3.12) * tap(d, 3.6) * tap(d, OPEN - 0.02), step(d, 2.2, 2.3) * (1 - step(d, OPEN + 0.1, OPEN + 0.2)));
  return at[3];
}

let inside = null;
function drawPortal(d, raw) {
  portal.style.visibility = d > 1.55 ? "visible" : "hidden";
  const arrived = d >= OPEN + 0.27;
  document.body.classList.toggle("dive", d > 0.5 && !arrived);
  if (inside !== arrived) {
    inside = arrived;
    document.body.classList.toggle("inside", inside);
    window.paintHeader();
  }
  if (d <= 1.55) return;
  const [x, y] = PC ? searchStory(d) : socialStory(d);
  const open = step(d, OPEN, OPEN + 0.45), arrive = $("#arrive");   // المتجر ينفتح من مكان الضغطة
  arrive.style.visibility = open > 0 ? "visible" : "hidden";
  arrive.style.clipPath = open < 1 ? `circle(${(open * Math.hypot(Math.max(x, W - x), Math.max(y, H - y))).toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)` : "none";
  // المحتوى يطلع لفوق مع التمرير الفعلي حتى يبان هو والمنتجات صفحة وحدة
  $("#arrive > div").style.transform = `translateY(${(-Math.max(raw - (DIVE - 1), 0) * H).toFixed(1)}px) scale(${lerp(0.86, 1, step(d, OPEN + 0.07, OPEN + 0.47)).toFixed(4)})`;
}

/* ---------- التمرير ----------
   كل لقطة لها مسافة، والدخول أقصر على الجوال (PACE). آخر شاشة دايم 1:1 حتى تلتصق بالمنتجات */
const PACE = Number(hero.dataset.pace), FLIGHT = Math.max(DIVE - 1, 0) * PACE, TAIL = DIVE ? 1 : 0;
const tourOf = () => hero.offsetHeight - H * (1 + FLIGHT + TAIL);
function progress(y) {
  const tour = tourOf(), v = (y - tour) / H;
  return y < tour ? y / tour * LAST : LAST + (v < FLIGHT ? v / PACE : DIVE - 1 + v - FLIGHT);
}
function scrollFor(v) {
  const d = v - LAST;
  return d <= 0 ? tourOf() * v / LAST : tourOf() + H * (d < DIVE - 1 ? d * PACE : FLIGHT + d - (DIVE - 1));
}

/* زر الإرشاد: يقول للزبون ينزل، وإذا ضغطه يمشي العرض لوحده */
const guide = document.getElementById("guide"), guideText = guide.querySelector("span");
let ride = 0, goal = 0, moved = 0;
function travel(to, ms) {
  const a = progress(scrollY - hero.offsetTop), t0 = performance.now(), id = ++ride;
  const soft = to <= LAST;
  requestAnimationFrame(function go(now) {
    if (id !== ride) return;
    const k = clamp((now - t0) / ms, 0, 1);
    scrollTo({ top: hero.offsetTop + scrollFor(lerp(a, to, soft ? smoothstep(k, 0, 1) : k)), behavior: "instant" });
    if (k < 1) requestAnimationFrame(go);
  });
}
for (const e of ["wheel", "touchstart", "keydown"]) addEventListener(e, () => ride++, { passive: true }); // الزبون مسك التمرير: نوقف
guide.addEventListener("click", () => {
  const next = Math.floor(goal + 0.4) + 1;
  if (next <= LAST) travel(next, 1300);
  else if (DIVE) travel(LAST + DIVE - 0.45, Math.max(LAST + DIVE - 0.45 - goal, 0.5) * 1700);
  else document.getElementById("shop").scrollIntoView();
});
function drawGuide(now, d) {
  if (Math.abs(goal - drawGuide.at) > 0.004) moved = now;
  drawGuide.at = goal;
  const idle = now - moved > 1600;
  // أثناء الجولة ظاهر دايم، وداخل الشاشة يظهر فقط إذا الزبون وقف
  guide.classList.toggle("on", (d < 0.12 ? true : idle && d < OPEN));
  guide.classList.toggle("big", u < 0.5 || d > 0.12);
  guide.classList.toggle("lit", idle || u > LAST - 0.5);
  const text = u < 0.5 ? guide.dataset.start : u > LAST - 0.5 && d < 0.12 ? guide.dataset.enter : guide.dataset.next;
  if (guideText.textContent !== text) guideText.textContent = text;
}

let u = null, last = 0, shown = 0, slow = 0, drawn = 0, posed = -1;
renderer.setAnimationLoop(now => {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const rect = hero.getBoundingClientRect();
  if (rect.bottom < 0) return;                       // المشهد خارج الشاشة: لا نستهلك المعالج
  goal = progress(clamp(-rect.top, 0, rect.height - H));
  u = u === null || calm ? goal : lerp(u, goal, 1 - Math.exp(-dt * (light ? 6.5 : 3.4)));
  const p = Math.min(u, LAST), d = Math.max(u - LAST, 0);

  texts.forEach((el, i) => {
    const d = u - i, o = clamp(1.5 - Math.abs(d) * 3.9, 0, 1);
    el.style.opacity = o;
    el.style.visibility = o > 0.01 ? "visible" : "hidden";
    el.style.transform = calm ? "" : `translateY(${(-d * 60).toFixed(1)}px)`;
  });
  const near = Math.round(p);
  if (hud) {
    const due = costs.slice(0, near + 1).reduce((a, b) => a + b, 0);
    shown = calm || Math.abs(due - shown) < 1 ? due : lerp(shown, due, 1 - Math.exp(-dt * 5));
    sum.textContent = window.money(Math.round(shown));
    hud.classList.toggle("on", due > 0 && near < BILL);
  }
  skip.hidden = near === (BILL < 0 ? LAST : BILL) || d > 0.3;
  if (portal) drawPortal(d, goal - LAST);
  drawGuide(now, d);
  const covered = portal && d > (!PC && W <= 560 ? 2.2 : DIVE - 1);  // المتجر، أو شاشة الهاتف على الجوال، مغطية المشهد
  if (!ready || covered) return;

  // إذا الجهاز ضعيف ننزل الدقة تدريجياً بدل ما تتقطع الحركة
  // (dt = 0.1 يعني التبويب كان بالخلفية، مو ضعف في الجهاز)
  if (dt < 0.1) slow = dt > 0.03 ? slow + 1 : Math.max(slow - 0.5, 0);
  if (slow > (light ? 20 : 45) && ratio > (light ? 0.75 : 1)) {
    slow = 0;
    ratio = Math.max(ratio - 0.25, light ? 0.75 : 1);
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

  const align = step(d, 0, 1.25), fly = clamp(d / 2.1, 0, 1) ** 1.5;
  if (d > 0) {
    target.lerp(RING, align);
    from.lerp(FACE, align).normalize();
  }
  const ease = 1 - Math.exp(-dt * 3);
  mouse.sx = lerp(mouse.sx, calm ? 0 : mouse.x, ease);
  mouse.sy = lerp(mouse.sy, calm ? 0 : mouse.y, ease);
  from.x += mouse.sx * 0.14 * (1 - align);
  from.y = Math.max(from.y - mouse.sy * 0.05 * (1 - align), 0.02);
  camera.position.copy(target).addScaledVector(from.normalize(), dist * (0.42 / dist) ** fly);
  camera.position.y = Math.max(camera.position.y, FLOOR + 0.4);
  camera.lookAt(target);
  if (d > 0) camera.rotateZ(Math.sin(Math.PI * clamp(d / 2.1, 0, 1)) * -0.13);   // ميلان خفيف وقت الطيران
  const sa = tall ? A.tall : A.wide, sb = tall ? B.tall : B.wide;
  camera.aspect = aspect;
  camera.setViewOffset(W, H, lerp(sa[0], sb[0], t) * (1 - align) * W, lerp(sa[1], sb[1], t) * (1 - align) * H, W, H);

  if (portal) {
    screenMat.uniforms.warp.value = step(d, 1.25, 1.75);
    screenMat.uniforms.run.value = d * 1.5 + now / 2600;
    screenMat.uniforms.power.value = 1 - 0.55 * step(d, 2.1, 2.5);  // النفق يهدى خلف المتصفح
  }
  if (page === "phones") {
    const open = mix("open");
    model.rotation.y = lerp(mix("yaw") + (calm ? 0 : Math.sin(now / 1600) * 0.06), Math.PI * 3, align);  // عند الدخول يلف ويواجهنا بشاشته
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

  // الظلال: نحدثها وقت حركة القطع فقط
  const pose = Math.floor(p) + t;
  if (Math.abs(pose - posed) > 0.002) {
    posed = pose;
    renderer.shadowMap.needsUpdate = true;
  }
  mirror.visible = lacquer.visible = d < 1.4;          // داخل الشاشة ما تبان الأرضية
  // الجوال: 60 إطار كحد أقصى، و30 إذا المشهد واقف، حتى لا يسخن الجهاز
  if (light && !fresh && now - drawn < (intro === 1 && Math.abs(goal - u) < 0.003 ? 30 : 14)) return;
  drawn = now;
  fresh = false;
  if (composer) composer.render(dt);
  else renderer.render(scene, camera);
});
