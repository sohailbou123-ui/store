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
const stage = document.getElementById("stage"), dotEl = document.getElementById("dot");
const orderBtn = (text, msg) => make("a", { className: "btn", textContent: text, href: order(msg), target: "_blank", rel: "noopener" });
function chapter(shot, price, ...children) {
  const el = make("div", { className: "chapter" }, ...children);
  el.dataset.shot = shot;
  if (price) el.dataset.price = price;
  stage.insertBefore(el, dotEl);
  return el;
}
if (page === "pc") {
  const { name, note, parts } = S.build;
  const { screen } = S.build;
  const cheapest = Math.min(...window.PRODUCTS.filter(p => p.kind === screen.kind).map(p => p.price));
  chapter("monitor", 0, make("h2", { textContent: screen.name }), make("p", { textContent: screen.text }),
    make("strong", { className: "cost from" }, make("small", { textContent: "تبدأ من" }), money(cheapest)),
    make("a", { className: "btn", href: "#shop", textContent: "شوف الشاشات", onclick: () => { search.value = screen.kind; limit = FIRST; show(); } }));
  const total = parts.reduce((a, x) => a + x.price, 0);
  for (const x of parts) chapter(x.shot, x.price, make("h2", { textContent: x.name }), make("p", { textContent: x.text }), make("strong", { className: "cost", textContent: money(x.price) }));
  chapter("pcEnd", 0,
    make("h2", { textContent: name }),
    make("ul", { className: "receipt" },
      ...parts.map(x => make("li", {}, make("span", { textContent: x.name }), make("span", { textContent: money(x.price) }))),
      make("li", { className: "total" }, make("span", { textContent: "المجموع" }), make("span", { textContent: money(total) }))),
    make("p", { className: "small", textContent: note }),
    orderBtn("اطلب التجميعة", `أريد طلب: ${name} بسعر ${S.currency}${total}`));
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
  update();
}
document.getElementById("hero").style.height = `${document.querySelectorAll(".chapter").length * 120}vh`;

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
const paint = () => header.classList.toggle("solid", shop.getBoundingClientRect().top < 40);
addEventListener("scroll", paint, { passive: true });
paint();
