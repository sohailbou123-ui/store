const S = window.STORE;
document.title = S.name;
document.documentElement.style.setProperty("--glow-a", S.glowA);
document.documentElement.style.setProperty("--glow-b", S.glowB);
document.querySelectorAll("[data-store]").forEach(el => el.textContent = S[el.dataset.store]);

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

const page = document.body.dataset.page;
const money = n => `\u2066${S.currency}${n.toLocaleString("en-US")}\u2069`; // عزل اتجاه السعر داخل النص العربي
const order = text => `https://wa.me/${S.whatsapp}?text=${encodeURIComponent(text)}`;

window.money = money;

/* ---------- فصول العرض ---------- */
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const DIVE = calm ? 0 : page === "pc" ? 4.8 : 5.6; // طول الدخول في الشاشة، بعدد الشاشات
const stage = document.getElementById("stage"), dotEl = document.getElementById("dot");
const orderBtn = (text, msg) => make("a", { className: "btn", textContent: text, href: order(msg), target: "_blank", rel: "noopener" });
const div = (className, ...children) => make("div", { className }, ...children);
const pics = n => window.PRODUCTS.filter(p => p.section === page).slice(0, n).map(p => {
  const img = make("img", { alt: "" });
  img.dataset.src = p.image;             // تنتظر حتى يجهز المجسم، حتى لا تزاحمه على النت
  return img;
});
const fill = () => document.querySelectorAll("img[data-src]").forEach(i => { i.src = i.dataset.src; i.removeAttribute("data-src"); });
new MutationObserver((_, o) => { if (document.body.classList.contains("ready")) { o.disconnect(); fill(); } }).observe(document.body, { attributeFilter: ["class"] });
addEventListener("load", () => setTimeout(fill, 12000));
// آخر لقطة في الدخول: صفحة الترحيب اللي تكمل تحتها المنتجات
const arrival = ({ welcome, text }) => [make("i", { id: "pointer" }),
  make("div", { id: "arrive" }, make("div", {}, make("h2", { textContent: welcome }), make("p", { textContent: text }), div("pics", ...pics(5))))];
function chapter(shot, price, ...children) {
  const el = make("div", { className: "chapter" }, ...children);
  el.dataset.shot = shot;
  if (price) el.dataset.price = price;
  stage.insertBefore(el, dotEl);
  return el;
}
if (page === "pc") {
  const { name, note, parts } = S.build;
  const total = parts.reduce((a, x) => a + x.price, 0);
  for (const x of parts) chapter(x.shot, x.price, make("h2", { textContent: x.name }), make("p", { textContent: x.text }), make("strong", { className: "cost", textContent: money(x.price) }));
  chapter("pcEnd", 0,
    make("h2", { textContent: name }),
    make("ul", { className: "receipt" },
      ...parts.map(x => make("li", {}, make("span", { textContent: x.name }), make("span", { textContent: money(x.price) }))),
      make("li", { className: "total" }, make("span", { textContent: "المجموع" }), make("span", { textContent: money(total) }))),
    make("p", { className: "small", textContent: note }),
    orderBtn("اطلب التجميعة", `أريد طلب: ${name} بسعر ${S.currency}${total}`));

  // آخر لقطة: الشاشة، وبعدها الكاميرا تدخل فيها (الحركة في scene.js)
  const { screen, portal } = S.build;
  const cheapest = Math.min(...window.PRODUCTS.filter(p => p.kind === screen.kind).map(p => p.price));
  chapter("monitor", 0, make("h2", { textContent: screen.name }), make("p", { textContent: screen.text }),
    make("strong", { className: "cost from" }, make("small", { textContent: "تبدأ من" }), money(cheapest)),
    make("a", { className: "btn", href: "#shop", textContent: "شوف الشاشات", onclick: () => { search.value = screen.kind; limit = FIRST; show(); } }));
  if (!calm) {
    const box = make("div", { id: "portal", ariaHidden: "true" },
      make("div", { className: "win" },
        make("div", { className: "bar" }, make("i"), make("i"), make("i"), make("span", { textContent: portal.engine })),
        make("div", { className: "find" },
          make("div", { className: "engine" }, make("i"), make("strong", { textContent: portal.engine })),
          make("div", { className: "field" },
            make("div", { className: "text" }, make("span", { id: "typed", dir: "ltr" }), make("i", { className: "caret" }), make("span", { id: "hint", textContent: portal.hint })),
            make("i", { className: "lens" }),
            make("ul", { id: "ideas" }, ...portal.ideas.map(t => make("li", { textContent: t, dir: "ltr" })))),
          make("div", { id: "hit" }, make("b", { textContent: S.name, dir: "ltr" }), make("small", { textContent: "الموقع الرسمي · كمبيوترات وهواتف" }), make("p", { textContent: S.pcIntro }), make("div", { className: "pics" }, ...pics(4))))),
      ...arrival(portal));
    stage.append(box);
    box.dataset.name = portal.type;
  }
} else {
  const { name, features, colors, storage } = S.phone;
  for (const x of features) chapter(x.shot, 0, make("h2", { textContent: x.name }), make("p", { textContent: x.text }));
  const pick = { color: colors[0], size: storage[0] };
  const cost = make("strong", { className: "cost" }), buy = orderBtn("اطلبه الآن", "");
  const label = make("span", { className: "picked" });
  const options = (cls, list, key, build) => {
    const box = make("div", { className: cls, role: "group", ariaLabel: key === "color" ? "اللون" : "سعة التخزين" });
    list.forEach(v => box.append(build(v, make("button", { type: "button", onclick: () => { pick[key] = v; update(); } }))));
    return box;
  };
  const swatches = options("swatches", colors, "color", (c, b) => { b.style.background = c.hex; b.ariaLabel = b.title = c.name; return b; });
  const sizes = options("sizes", storage, "size", (v, b) => { b.textContent = v[0]; return b; });
  function update() {
    [...swatches.children].forEach((b, i) => b.ariaPressed = String(colors[i] === pick.color));
    [...sizes.children].forEach((b, i) => b.ariaPressed = String(storage[i] === pick.size));
    label.textContent = pick.color.name;
    cost.textContent = money(pick.size[1]);
    buy.href = order(`أريد طلب: ${name}، ${pick.size[0]}، لون ${pick.color.name}`);
    dispatchEvent(new CustomEvent("phonecolor", { detail: pick.color.hex }));
  }
  chapter("phoneEnd", 0, make("h2", { textContent: name }), make("div", { className: "row" }, swatches, label), sizes, cost, buy);
  if (!calm) {
    const { app, handle, post, bio, visit } = S.phone.social;
    const list = window.PRODUCTS.filter(p => p.section === page), brands = [...new Set(list.map(p => p.kind))];
    const icon = d => { const t = make("template", { innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>` }); return t.content.firstChild; };
    const HEART = "M12 20S3.5 15 3.5 8.8A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 8.5 2.4C20.5 15 12 20 12 20Z";
    const draw = inner => make("template", { innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>` }).content.firstChild;
    const now = new Date(), clock = now.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" });
    const date = o => now.toLocaleDateString("ar-u-nu-latn-ca-gregory", o);
    const around = (n, f) => Array.from({ length: n }, (_, i) => f(i * 360 / n, i)).join("");
    const hand = (deg, len, w, c) => `<path d="M12 12V${12 - len}" transform="rotate(${deg} 12 12)" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
    // الأيقونات: الاسم، الخلفية، الرسمة
    const APPS = [
      ["الصور", "#fff", `<g style="mix-blend-mode:multiply">${around(8, (d, i) => `<rect x="9.4" y="2.2" width="5.2" height="9" rx="2.6" transform="rotate(${d} 12 12)" fill="${["#ff9f2e", "#ffd23a", "#a8d84a", "#43c58a", "#46b4e8", "#6a7cf0", "#b56be0", "#f2607c"][i]}" opacity=".88"/>`)}</g>`],
      ["الكاميرا", "linear-gradient(#e9e9ee,#b9bac4)", `<path fill="#26262c" d="M8.300 5.500 9.600 3.800h4.800l1.300 1.700H19a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7.500a2 2 0 0 1 2-2Z"/><circle cx="12" cy="12" r="4.600" fill="#cfd0d8"/><circle cx="12" cy="12" r="3.700" fill="#15151b"/><circle cx="12" cy="12" r="2.100" fill="#2d4a8a"/><circle cx="10.900" cy="10.900" r=".8" fill="#dfe8ff"/><circle cx="18.300" cy="8" r=".8" fill="#ffc83a"/>`],
      ["الخرائط", "#dff0d2", `<path fill="#8fd18a" d="M-4-4h13l-5 14-8 4Z"/><path fill="#8cc9f5" d="M14 28c0-7 4-11 14-12v12Z"/><path d="M-4 17 28 5" stroke="#fff" stroke-width="4"/><path d="M8-4l5 32" stroke="#ffd35c" stroke-width="3.200"/><path fill="#f0413a" d="M15.500 17s-5-5-5-8.800a5 5 0 0 1 10 0C20.500 12 15.500 17 15.500 17Z"/><circle cx="15.500" cy="8.200" r="1.900" fill="#fff"/>`],
      ["الطقس", "linear-gradient(#2f7fe6,#7cc4f8)", `<circle cx="9" cy="9" r="4.600" fill="#ffd43a"/><path fill="#fff" d="M8.500 19.500a4 4 0 0 1-.3-8 5.400 5.400 0 0 1 10.200 1.300 3.400 3.400 0 0 1-.4 6.700Z"/>`],
      [app, "", `<rect x="3.500" y="3.500" width="17" height="17" rx="5.500" fill="none" stroke="#fff" stroke-width="1.800"/><path d="M12 17s-5-2.900-5-6.400A2.700 2.700 0 0 1 12 9.200a2.700 2.700 0 0 1 5 1.400C17 14.100 12 17 12 17Z"/>`],
      ["الساعة", "#17171c", `<circle cx="12" cy="12" r="10" fill="#fff"/>${around(12, d => `<path d="M12 3.200v1.300" transform="rotate(${d} 12 12)" stroke="#17171c" stroke-width=".8"/>`)}${hand(now.getHours() * 30 + now.getMinutes() / 2, 4.6, 1.2, "#17171c")}${hand(now.getMinutes() * 6, 7, 1, "#17171c")}${hand(200, 7.5, 0.45, "#ff7a1a")}<circle cx="12" cy="12" r=".9" fill="#ff7a1a"/>`],
      ["ملاحظات", "linear-gradient(#ffd02e 0 27%,#fffdf6 27%)", `<path d="M1 10.500h22M1 14.500h22M1 18.500h22" stroke="#d9d4c4" stroke-width=".7"/><path d="M1 6.500h22" stroke="#c9a53a" stroke-width=".8" stroke-dasharray=".8 1.200"/>`],
      ["الإعدادات", "linear-gradient(#a9abb5,#5d5f69)", `<circle cx="12" cy="12" r="8.300" fill="none" stroke="#e9eaf0" stroke-width="3" stroke-dasharray="2.170 2.170"/><circle cx="12" cy="12" r="6.600" fill="none" stroke="#e9eaf0" stroke-width="2"/><circle cx="12" cy="12" r="1.900" fill="#e9eaf0"/>${around(3, d => `<path d="M12 12V6" transform="rotate(${d} 12 12)" stroke="#e9eaf0" stroke-width="1.500"/>`)}`]];
    const DOCK = [
      ["اتصال", "linear-gradient(#6fe27a,#1fb53f)", `<path d="M6.600 10.800c1.400 2.800 3.800 5.100 6.600 6.600l2.200-2.200c.3-.3.7-.4 1-.2 1.100.4 2.300.6 3.600.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.600 21 3 13.400 3 4c0-.6.4-1 1-1h3.500c.6 0 1 .4 1 1 0 1.300.2 2.500.6 3.600.1.3 0 .7-.2 1Z"/>`],
      ["المتصفح", "linear-gradient(#f7f8fb,#d9dde6)", `<circle cx="12" cy="12" r="10" fill="#2b8df0"/>${around(24, d => `<path d="M12 2.800v1.400" transform="rotate(${d} 12 12)" stroke="#fff" stroke-width=".5"/>`)}<path fill="#f4443c" d="m18 6-4.700 7.300-2.600-2.600Z"/><path d="m6 18 4.700-7.300 2.600 2.600Z"/>`],
      ["رسائل", "linear-gradient(#5cb2ff,#1c62f2)", `<path d="M12 4c5 0 9 3.200 9 7.200s-4 7.200-9 7.200c-.9 0-1.800-.1-2.600-.3L5.500 20l.7-3.200C4.200 15.500 3 13.500 3 11.200 3 7.200 7 4 12 4Z"/>`],
      ["موسيقى", "linear-gradient(#ff6b81,#ef2347)", `<path d="M9 5.800v10.100a3 2.600 0 1 0 1.800 2.400V9.300l7.200-1.500v6a3 2.600 0 1 0 1.800 2.400V3.500Z"/>`]];
    const tile = ([name, color, art]) => { const el = div("app", make("b", {}, draw(art)), make("span", { textContent: name })); if (color) el.firstChild.style.background = color; else { el.id = "launch"; el.firstChild.append(make("em", { textContent: "1" })); } return el; };
    // خلفية الهاتف: طيات حرير بنفس روح شاشة المجسم
    const fold = (y, c1, c2, i) => `<linearGradient id="silk${i}" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset=".5" stop-color="${c2}"/><stop offset="1" stop-color="#14040f"/></linearGradient>${Array.from({ length: 14 }, (_, k) => 66 - k * 4.5).map(w => `<path d="M-20 ${y - 6}C70 ${y - 136} 130 ${y - 66} 190 ${y + 14}S330 ${y + 104} 420 ${y - 56}" fill="none" stroke="#12030d" stroke-opacity=".055" stroke-width="${w}"/>`).join("")}<path d="M-20 ${y}C70 ${y - 130} 130 ${y - 60} 190 ${y + 20}S330 ${y + 110} 420 ${y - 50}V900H-20Z" fill="url(#silk${i})"/><path d="M-20 ${y}C70 ${y - 130} 130 ${y - 60} 190 ${y + 20}S330 ${y + 110} 420 ${y - 50}" fill="none" stroke="#ffd9e6" stroke-opacity=".5" stroke-width="1.500"/>`;
    const wallpaper = make("template", { innerHTML: `<svg class="paper" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="800" fill="#2a0a1e"/>${[[165, "#f0a0b4", "#8a2f52"], [300, "#d9688c", "#6b1d45"], [440, "#ee9ab6", "#7d2a5c"], [585, "#b45a9c", "#4c1a50"], [720, "#8f63c4", "#2b1450"]].map((f, i) => fold(...f, i)).join("")}</svg>` }).content.firstChild;
    const tabs = () => div("tabs", ...["M4 11 12 4l8 7v9h-5v-6H9v6H4Z", "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4.500 4.500", "M5 4h14v16H5ZM12 8.500v7M8.500 12h7", "M4 6h16v12H4Zm6 3 5 3-5 3Z"].map(icon), make("i", { className: "me", textContent: S.name[0] }));
    const avatar = () => make("i", { className: "avatar", textContent: S.name[0] });
    const stat = (n, t) => div("stat", make("b", { textContent: n }), make("span", { textContent: t }));
    stage.append(make("div", { id: "portal", ariaHidden: "true" },
      div("device",
        div("status", make("span", { textContent: clock }), make("template", { innerHTML: `<svg viewBox="0 0 70 14"><path d="M0 9h3v4H0ZM5 6.500h3V13H5ZM10 4h3v9h-3ZM15 1h3v12h-3Z"/><path d="M32 13l-2.600-3a4 4 0 0 1 5.200 0ZM27.600 8a6.800 6.800 0 0 1 8.800 0l1.500-1.800a9.200 9.200 0 0 0-11.800 0ZM24.800 4.600a11.200 11.200 0 0 1 14.400 0L40.700 2.900a13.500 13.500 0 0 0-17.400 0Z"/><rect x="45.600" y="1.600" width="20.800" height="10.800" rx="3.400" fill="none" stroke="#fff" stroke-opacity=".5"/><rect x="47.300" y="3.300" width="15" height="7.400" rx="2"/><path d="M68 5v4c1.300-.4 1.300-3.600 0-4Z"/></svg>` }).content.firstChild),
        make("i", { className: "island" }),
        div("home", wallpaper,
          div("widgets",
            div("widget day", make("small", { textContent: date({ weekday: "long" }) }), make("b", { textContent: now.getDate() }), make("span", { textContent: date({ month: "long" }) })),
            div("widget photo", pics(1)[0], make("span", { textContent: S.phone.name }))),
          div("apps", ...APPS.map(tile)),
          div("dots", make("i"), make("i"), make("i")),
          div("dock", ...DOCK.map(tile))),
        div("feed",
          div("top", make("strong", { textContent: app }), icon(HEART)),
          div("stories", avatar(), ...pics(4).map(img => make("i", {}, img))),
          div("who", avatar(), make("b", { id: "handle", textContent: handle, dir: "ltr" })),
          div("shot", pics(1)[0], icon(HEART)),
          div("acts", icon(HEART), icon("M4 5h16v11H11l-5 4v-4H4Z"), icon("M21 3 3 10l7 3 3 7Z")),
          make("p", {}, make("b", { textContent: handle, dir: "ltr" }), " " + post), tabs()),
        div("profile",
          div("top", make("strong", { textContent: handle, dir: "ltr" })),
          div("card-top", avatar(), stat(list.length, "هاتف"), stat(brands.length, "ماركة")),
          make("b", { textContent: S.name }), make("p", { textContent: bio }),
          make("span", { id: "visit", textContent: visit }),
          div("wall", ...pics(12)), tabs())),
      ...arrival(S.phone.social)));
  }
  update();
}
document.getElementById("hero").dataset.dive = DIVE;
// طول التمرير: على الجوال أقصر بكثير لأن السحب بالإصبع يقطع مسافة أقل
const touch = matchMedia("(pointer: coarse), (max-width: 700px)").matches;
const PACE = touch ? 0.55 : 1, STRIDE = touch ? 62 : 120;
document.getElementById("hero").dataset.pace = PACE;
document.getElementById("hero").style.height = `calc(${document.querySelectorAll(".chapter").length * STRIDE}vh + ${DIVE ? ((DIVE - 1) * PACE + 1) * 100 : 0}svh)`;
const hints = S.guide[page];
const guide = make("button", { id: "guide", type: "button" }, make("span", { textContent: hints.start }), make("i"));
Object.assign(guide.dataset, { start: hints.start, next: S.guide.next, enter: hints.enter });
stage.append(guide);
if (DIVE) document.getElementById("shop").style.marginTop = "-100svh"; // المنتجات تطلع فوق آخر لقطة كأنها نفس الصفحة

/* ---------- المنتجات ---------- */
const items = window.PRODUCTS.filter(p => p.section === page);
const grid = document.querySelector(".grid");
const search = document.getElementById("search"), more = document.getElementById("more"), empty = document.getElementById("empty");
const FIRST = page === "pc" ? 26 : 30, STEP = 24;
let limit = FIRST;

const note = p => p.note.split(" · ").flatMap((t, j) => [j ? " · " : "", make("bdi", { textContent: t })]);
function card(p, big) {
  const price = make("span", { className: "price", dir: "ltr", textContent: money(p.price) });
  const buy = make("a", { className: "btn", textContent: "اطلب", target: "_blank", rel: "noopener", ariaLabel: `اطلب ${p.name} عبر واتساب`, href: order("أريد طلب: " + p.name) });
  const extra = [];
  if (p.options) extra.push(make("select", {
    ariaLabel: `سعة ${p.name}`,
    onchange: e => {
      const [size, cost] = p.options[e.target.selectedIndex];
      price.textContent = money(cost);
      buy.href = order(`أريد طلب: ${p.name}، ${size}`);
    }
  }, ...p.options.map(([size]) => make("option", { textContent: size }))));
  return make("article", { className: "card" + (big ? " big" : "") },
    make("figure", {}, make("img", { src: p.image, alt: p.name, loading: "lazy" })),
    make("div", { className: "info" },
      make("h3", { dir: "auto", title: p.name }, make("a", { href: `#${p.id}`, textContent: p.name })),
      make("p", {}, ...note(p)),
      ...extra,
      make("div", { className: "buy" }, price, buy)));
}
function show() {
  const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = items.filter(p => words.every(w => `${p.name} ${p.kind} ${p.note}`.toLowerCase().includes(w)));
  const plain = !words.length;
  grid.replaceChildren(...list.slice(0, limit).map((p, i) => card(p, plain && (i === 0 || i === (page === "pc" ? 12 : 18)))));
  more.hidden = list.length <= limit;
  more.textContent = `اعرض المزيد (${list.length - limit})`;
  empty.hidden = list.length > 0;
}
/* ---------- صفحة المنتج: تفتح من الرابط #pc-01 فيشتغل معها زر الرجوع والمشاركة ---------- */
const view = make("dialog", { id: "product", ariaLabel: "تفاصيل المنتج" });
document.body.append(view);
let inside = false; // فتحها الزبون من داخل الصفحة
const closeProduct = () => inside ? history.back() : (history.replaceState(null, "", "#shop"), route());

function openProduct(p) {
  const main = make("img", { src: p.image, alt: p.name });
  const thumbs = make("div", { className: "thumbs" }, ...p.gallery.map((src, i) => make("button", {
    type: "button", ariaLabel: `صورة ${i + 1}`, ariaPressed: String(!i),
    onclick: e => {
      main.src = src;
      for (const b of thumbs.children) b.ariaPressed = String(b === e.currentTarget);
    }
  }, make("img", { src, alt: "" }))));
  thumbs.hidden = p.gallery.length < 2;
  const price = make("strong", { className: "cost", dir: "ltr", textContent: money(p.price) });
  const buy = orderBtn("اطلب عبر واتساب", `أريد طلب: ${p.name}`);
  const sizes = make("div", { className: "sizes", role: "group", ariaLabel: "السعة" }, ...(p.options || []).map(([size, cost], i) => make("button", {
    type: "button", dir: "ltr", textContent: size, ariaPressed: String(!i),
    onclick: e => {
      price.textContent = money(cost);
      buy.href = order(`أريد طلب: ${p.name}، ${size}`);
      for (const b of sizes.children) b.ariaPressed = String(b === e.currentTarget);
    }
  })));
  sizes.hidden = !p.options;
  view.replaceChildren(
    make("button", { type: "button", className: "close", ariaLabel: "إغلاق", textContent: "✕", onclick: closeProduct }),
    make("div", { className: "photos" }, make("figure", {}, main), thumbs),
    make("div", { className: "details" },
      make("h2", { textContent: p.name, dir: "auto" }), price, sizes, buy,
      make("p", {}, ...note(p)),
      make("h3", { textContent: "المواصفات" }),
      make("dl", {}, ...p.specs.map(([k, v]) => make("div", {}, make("dt", { textContent: k }), make("dd", {}, make("bdi", { textContent: v })))))));
  if (!view.open) view.showModal();
  view.scrollTop = 0;
  document.documentElement.classList.add("locked");
}
function route() {
  const p = items.find(x => `#${x.id}` === location.hash);
  if (p) return openProduct(p);
  inside = false;
  view.close();
  document.documentElement.classList.remove("locked");
}
grid.addEventListener("click", e => { if (e.target.closest("h3 a")) inside = true; });
view.addEventListener("cancel", e => { e.preventDefault(); closeProduct(); });
view.addEventListener("click", e => { if (e.target === view) closeProduct(); });
addEventListener("hashchange", route);
route();

search.addEventListener("input", () => { limit = FIRST; show(); });
more.addEventListener("click", () => { limit += STEP; show(); });
show();

const credits = document.getElementById("credits");
credits.append("مجسمات 3D برخصة CC BY 4.0 (معدّلة): ");
S.credits.forEach((c, i) => credits.append(i ? "، " : "", make("a", { href: c.url, textContent: `${c.title} — ${c.author}`, target: "_blank", rel: "noopener" })));

const header = document.querySelector("header"), shop = document.getElementById("shop");
const paint = () => header.classList.toggle("solid", shop.getBoundingClientRect().top < 40 || document.body.classList.contains("inside"));
window.paintHeader = paint;
addEventListener("scroll", paint, { passive: true });
paint();
