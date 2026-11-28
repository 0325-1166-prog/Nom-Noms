/* ============================================================
   NOM-NOMS – bento ordering app (controller / UI layer)
   Model classes live in oop.js, data structures in ds.js.
   This file only talks to objects: Menu, Customer, BentoOrder,
   Payment (and subclasses), PaymentLedger and Kitchen.
   ============================================================ */

/* ---------- Raw menu data (array of categories, each with an array of items) ---------- */
const steps = [
  { key: "rice", question: "Rice or noodles?", options: [
    { name: "Steamed rice", emoji: "🍚", price: 20, allergens: [] },
    { name: "Yakisoba",     emoji: "🍜", price: 40, allergens: ["gluten", "soy"] },
    { name: "Onigiri",      emoji: "🍙", price: 35, allergens: ["fish"] },
  ]},
  { key: "crunch", question: "Pick your crunch", options: [
    { name: "Tempura shrimp", emoji: "🍤", price: 55, allergens: ["shellfish", "gluten", "egg"] },
    { name: "Karaage",        emoji: "🍗", price: 60, allergens: ["gluten", "soy"] },
    { name: "Croquette",      emoji: "🥔", price: 30, allergens: ["gluten", "egg"] },
  ]},
  { key: "grill", question: "From the grill", options: [
    { name: "Grilled beef",   emoji: "🥩", price: 100, allergens: ["soy"] },
    { name: "Grilled salmon", emoji: "🐟", price: 90, allergens: ["fish"] },
    { name: "Yakitori",       emoji: "🍢", price: 75, allergens: ["soy"] },
  ]},
  { key: "green", question: "Something green", options: [
    { name: "Edamame",  emoji: "🫛", price: 20, allergens: ["soy"] },
    { name: "Salad",    emoji: "🥗", price: 50, allergens: [] },
    { name: "Broccoli", emoji: "🥦", price: 20, allergens: [] },
  ]},
  { key: "pickle", question: "Pick your pickle", options: [
    { name: "Cucumber pickle", emoji: "🥒", price: 40, allergens: [] },
    { name: "Pickled radish",  emoji: "🌸", price: 30, allergens: [] },
    { name: "Kimchi",          emoji: "🌶️", price: 40, allergens: ["fish"] },
  ]},
  { key: "extra", question: "One last extra", options: [
    { name: "Tamago", emoji: "🍳", price: 78, allergens: ["egg"] },
    { name: "Gyoza",  emoji: "🥟", price: 80, allergens: ["gluten", "soy"] },
    { name: "Dango",  emoji: "🍡", price: 100, allergens: [] },
  ]},
];
const ALLERGENS = ["shellfish", "gluten", "egg", "fish", "soy"];

const PAIRINGS = [
  ["Steamed rice", "Karaage"], ["Steamed rice", "Grilled beef"], ["Steamed rice", "Grilled salmon"],
  ["Steamed rice", "Tamago"], ["Yakisoba", "Tempura shrimp"], ["Yakisoba", "Gyoza"],
  ["Yakisoba", "Yakitori"], ["Onigiri", "Croquette"], ["Onigiri", "Tamago"],
  ["Onigiri", "Yakitori"], ["Tempura shrimp", "Cucumber pickle"], ["Karaage", "Salad"],
  ["Karaage", "Kimchi"], ["Croquette", "Broccoli"], ["Grilled beef", "Kimchi"],
  ["Grilled beef", "Broccoli"], ["Grilled salmon", "Pickled radish"], ["Grilled salmon", "Edamame"],
  ["Yakitori", "Edamame"], ["Gyoza", "Kimchi"], ["Tamago", "Dango"], ["Salad", "Dango"],
];

const SLOTS = BentoOrder.SLOTS;

/* ---------- Application objects ---------- */
const menu     = new Menu(steps, PAIRINGS);   // Tree + Graph + merge sort inside
const customer = new Customer("Guest");       // HashSet (allergen filter) inside
const kitchen  = new Kitchen();               // Queue inside
const ledger   = new PaymentLedger();         // payment records
let order      = new BentoOrder();            // LinkedList + Stack inside
let sortMode = "menu", query = "", hintHidden = false;

/* ---------- DOM ---------- */
const $ = (id) => document.getElementById(id);
const wheel = $("wheel"), lid = $("lid"), note = $("note");
const receiptList = $("receipt-list"), totalEl = $("total"), thanksEl = $("thanks");
const restartBtn = $("restart");

/* ---------- Helpers ---------- */
const say = (msg) => { note.textContent = msg; };
const conflicts = (dish) => customer.conflictsWith(dish);
const slotKeyOf = (el) => el.id.replace("slot-", "");

// Runs an action on the model; OrderError messages are shown to the customer
function attempt(fn) {
  try { fn(); say(""); return true; }
  catch (e) {
    if (e instanceof OrderError) { say(e.message); return false; }
    throw e;
  }
}

// "Drag a food into the tray" sticker: shown until the first drag / add, then gone for good
function hideHint() {
  if (hintHidden) return;
  hintHidden = true;
  const s = $("sticker");
  s.classList.add("gone");
  setTimeout(() => { s.hidden = true; }, 380);
}

/* ---------- Actions ---------- */
// slot is optional: when omitted the dish goes to the first empty compartment
function addItem(dish, slot, record = true) {
  if (!attempt(() => order.add(dish, slot, customer, record))) return false;
  hideHint();
  render();
  return true;
}

function removeItem(slot) {
  if (attempt(() => order.remove(slot))) render();
}

// Move a dish already in the tray to another (empty) compartment
function moveItem(from, to) {
  if (attempt(() => order.move(from, to))) render();
}

function undo() {
  if (order.isPacked) return;
  let did = false;
  if (!attempt(() => { did = order.undo(customer); })) return;
  if (!did) return say("Nothing to undo.");
  render();
}

function packOrder() {
  const payment = PaymentFactory.create($("payment").value, order.subtotal);   // polymorphic Payment
  let message = "";
  if (!attempt(() => { message = order.pack(payment); })) return;              // payment.pay() runs inside
  ledger.record(order);
  kitchen.receive(order);
  lid.classList.add("closed");
  thanksEl.textContent = `Thank you! ${message}. Your lunch is on the conveyor belt.`;
  restartBtn.classList.remove("hidden");
  render();
}

function restart() {
  order = new BentoOrder();                  // a brand-new order object (allergen choices are kept)
  query = ""; $("search").value = "";
  thanksEl.textContent = "";
  restartBtn.classList.add("hidden");
  lid.classList.remove("closed");
  say("");
  render();
}

/* Kitchen: every 6 seconds the front order leaves the queue (FIFO) */
setInterval(() => {
  if (kitchen.serveNext()) { renderBelt(); renderInspector(); }
}, 6000);

/* ---------- Rendering ---------- */
function emptyMessage(text) {
  const p = document.createElement("p");
  p.className = "empty";
  p.textContent = text;
  wheel.appendChild(p);
}

function renderWheel() {
  wheel.innerHTML = "";
  if (order.isPacked) return emptyMessage("Order packed! Press “Order again” to start a new one.");
  if (order.isFull) return emptyMessage("Your tray is full! Press “Pack it!” or remove something.");

  const matches = menu.search(query);                      // TREE search ("" matches every dish)
  if (!matches.length) return emptyMessage(`No dishes match “${query.trim()}”.`);

  // Unavailable dishes (already in the tray, or containing a blocked allergen) are removed
  // from the list entirely. They come back automatically after an undo / remove / chip toggle.
  const opts = menu.sort(matches.filter((d) => !order.has(d.name) && !conflicts(d).length), sortMode);
  if (!opts.length) return emptyMessage("Everything left here is in your tray or blocked by your allergens.");

  const dist = menu.pairedWith(order.items.map((l) => l.name));   // GRAPH traversal

  opts.forEach((dish, i) => {
    const btn = document.createElement("button");
    btn.className = "choice";
    btn.title = dish.describe();                                  // polymorphic: differs per dish class
    btn.style.animationDelay = Math.min(i, 8) * 0.05 + "s";
    const star = dist[dish.name] === 1 ? `<span class="star">★ Pairs well with your order</span>` : "";
    btn.innerHTML = `
      <span class="plate">${dish.emoji}</span>
      <span><span class="tag">${dish.category}</span>${dish.name}<span class="price">₱${dish.price.toFixed(2)}</span>${star}</span>`;
    enableDrag(btn, dish);
    wheel.appendChild(btn);
  });
}

function renderTray() {
  const map = {};
  order.items.forEach((l) => (map[l.slot] = l));
  SLOTS.forEach((key) => {
    const slot = $("slot-" + key);
    const line = map[key];
    const current = slot.dataset.name || "";
    if ((line ? line.name : "") === current) return;       // only animate changes
    slot.dataset.name = line ? line.name : "";
    slot.innerHTML = line ? `<span class="food">${line.emoji}</span>` : "";
    slot.classList.toggle("filled", !!line);
  });
}

function renderReceipt() {
  receiptList.innerHTML = "";
  order.items.forEach((l) => {
    const li = document.createElement("li");
    const warn = conflicts(l.dish).length ? "⚠ " : "";
    li.innerHTML = `<span>${warn}${l.name}</span>
      <span>₱${l.price.toFixed(2)} ${order.isPacked ? "" : `<button class="x" data-slot="${l.slot}" aria-label="Remove ${l.name}">✕</button>`}</span>`;
    receiptList.appendChild(li);
  });
  totalEl.textContent = "₱" + order.subtotal.toFixed(2);

  // Payment preview (or the real payment once packed) – each subclass computes its own fee
  const p = order.payment || PaymentFactory.create($("payment").value, order.subtotal);
  $("payline").textContent = order.subtotal
    ? `${p.method}${p.fee ? ` (+₱${p.fee.toFixed(2)} fee)` : ""}: ₱${p.total.toFixed(2)}${p.isPaid ? " PAID ✔" : ""}`
    : "";
  $("payment").disabled = order.isPacked;
  $("pack").classList.toggle("hidden", order.isPacked || !order.isFull);
}

/* Meter under the tray: one dot per compartment */
function renderMeter() {
  $("meter").innerHTML =
    SLOTS.map((_, i) => `<span class="dot${i < order.size ? " on" : ""}"></span>`).join("") +
    `<span class="count">${order.size}/${SLOTS.length}</span>`;
}

/* Mascot tips; uses the pairing GRAPH to suggest a dish that goes with what is in the tray */
const MASCOT_LINES = [
  "Welcome! Put any food in any compartment you like.",
  "Great start! Five compartments to go.",
  "Looking tasty! Four more spots.",
  "Halfway there!",
  "Almost full. Two more spots!",
  "One last compartment to fill!",
  "Perfect bento! Press “Pack it!”",
];
function suggestion() {
  for (const line of order.items) {
    for (const n of menu.neighborsOf(line.name)) {
      const dish = menu.dish(n);
      if (dish && !order.has(n) && !conflicts(dish).length) return `${dish.name} goes well with ${line.name}.`;
    }
  }
  return "";
}
function renderMascot() {
  let msg;
  if (order.isPacked) msg = "Itadakimasu! Enjoy your lunch! 🙏";
  else {
    msg = MASCOT_LINES[order.size];
    const tip = !order.isFull ? suggestion() : "";
    if (tip) msg += " Tip: " + tip;
  }
  $("bubble").textContent = msg;
}

/* Conveyor belt: each box on the belt is one order in the kitchen QUEUE.
   Front of the queue = right end of the belt. New orders enter from the left. */
const BOX_W = 100;
const boxEls = {};                       // order id -> DOM element

function renderBelt() {
  const belt = $("belt");
  const waiting = kitchen.waiting;
  const served = kitchen.served;
  const width = belt.clientWidth || 600;

  // orders that left the queue ride off the right end, then disappear
  Object.keys(boxEls).forEach((id) => {
    if (!waiting.some((o) => o.id === +id)) {
      const el = boxEls[id];
      delete boxEls[id];
      el.style.left = width + BOX_W + "px";
      setTimeout(() => el.remove(), 1200);
    }
  });

  waiting.forEach((o, i) => {
    let el = boxEls[o.id];
    if (!el) {
      el = document.createElement("div");
      el.className = "belt-box";
      el.innerHTML = o.items.map((it) => `<span>${it.emoji}</span>`).join("") + `<small>#${o.id}</small>`;
      el.style.left = -BOX_W + "px";
      belt.appendChild(el);
      boxEls[o.id] = el;
      el.getBoundingClientRect();        // force reflow so the slide-in animates
    }
    el.style.left = width - (i + 1) * BOX_W + "px";
  });

  $("served").textContent =
    (waiting.length ? `On the belt: ${waiting.length} (next out: #${waiting[0].id})` : "Belt is empty") +
    (served.length ? ` · Served: ${served.map((o) => "#" + o.id).join(", ")}` : "");
}

function renderInspector() {
  const mark = { add: "+", remove: "−", move: "⇄" };
  const undoView = order.history.map((a) => mark[a.type] + a.dish.emoji).join(" ") || "empty";
  const classes = order.items.map((l) => l.dish.constructor.name).join(", ") || "no dishes yet";
  const payClass = order.payment ? order.payment.constructor.name : "not paid yet";
  $("inspector").innerHTML = `
    <p><b>Array</b> ${menu.categoryCount} categories, ${SLOTS.length} tray slots, sorted by ${sortMode} (merge sort)</p>
    <p><b>Linked List</b> ${order.items.map((l) => l.emoji).join(" → ") || "empty"} (size ${order.size}) – order #${order.id}, ${order.status}</p>
    <p><b>HashSet</b> avoiding {${customer.avoidedList.join(", ")}}</p>
    <p><b>Stack</b> undo, top first: ${undoView}</p>
    <p><b>Queue</b> kitchen, front → back: ${kitchen.waiting.map((o) => "#" + o.id).join(" → ") || "empty"}</p>
    <p><b>Tree</b> Menu → ${menu.categoryCount} categories → ${menu.itemCount} items (DFS search)</p>
    <p><b>Graph</b> ${menu.pairingNodes} dishes, ${menu.pairingEdges} pairings (BFS suggestions)</p>
    <p><b>Classes</b> tray objects: ${classes} (all extend FoodItem)</p>
    <p><b>Payment</b> ${payClass} (extends Payment) · Ledger: ${ledger.count} record(s), ₱${ledger.collected.toFixed(2)} collected</p>`;
}

function render() {
  renderWheel(); renderTray(); renderReceipt(); renderMeter(); renderMascot(); renderBelt(); renderInspector();
}

/* ---------- Drag & drop (tap also works) ---------- */
function startDrag(e, emoji, onDrop, srcEl) {
  e.preventDefault();
  const sx = e.clientX, sy = e.clientY;
  let moved = false;
  const ghost = document.createElement("div");
  ghost.className = "ghost";
  ghost.textContent = emoji;
  document.body.appendChild(ghost);
  srcEl.classList.add("picked");
  place(e);

  function place(ev) {
    ghost.style.left = ev.clientX + "px";
    ghost.style.top = ev.clientY + "px";
  }
  // light up the empty compartment (or the trash) under the pointer
  function highlight(ev) {
    document.querySelectorAll(".over").forEach((n) => n.classList.remove("over"));
    const under = document.elementFromPoint(ev.clientX, ev.clientY);
    const target = under && under.closest(".slot:not(.filled), .trash");
    if (target) target.classList.add("over");
  }
  function onMove(ev) {
    if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) { moved = true; hideHint(); }
    place(ev);
    if (moved) highlight(ev);
  }
  function onUp(ev) {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    ghost.remove();
    srcEl.classList.remove("picked");
    document.querySelectorAll(".over").forEach((n) => n.classList.remove("over"));
    onDrop(document.elementFromPoint(ev.clientX, ev.clientY), moved);
  }
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
}

// Menu dish -> drop on ANY compartment of the tray (tap = first empty compartment)
function enableDrag(btn, dish) {
  btn.addEventListener("pointerdown", (e) =>
    startDrag(e, dish.emoji, (el, moved) => {
      if (!moved) return addItem(dish);
      const slotEl = el && el.closest(".slot");
      if (slotEl) addItem(dish, slotKeyOf(slotEl));          // the compartment the customer chose
      else if (el && el.closest(".tray")) addItem(dish);     // dropped on the tray edge
      else say("Drop the food inside the tray.");
    }, btn));
}

// Food already in the tray -> drag to the trash to remove it, or to another empty compartment to move it
$("tray").addEventListener("pointerdown", (e) => {
  const slot = e.target.closest(".slot.filled");
  if (!slot || order.isPacked) return;
  const from = slotKeyOf(slot);
  const line = order.lineAt(from);
  if (!line) return;
  startDrag(e, line.emoji, (el) => {
    if (!el) return;
    if (el.closest("#trash")) return removeItem(from);
    const target = el.closest(".slot");
    if (!target || target === slot) return;
    if (order.lineAt(slotKeyOf(target))) return say("That compartment is already filled.");
    moveItem(from, slotKeyOf(target));
  }, slot);
});

/* ---------- Controls ---------- */
ALLERGENS.forEach((a) => {
  const chip = document.createElement("button");
  chip.className = "chip";
  chip.textContent = a;
  chip.setAttribute("aria-pressed", "false");
  chip.addEventListener("click", () => {
    const on = customer.toggleAllergen(a);                // HashSet add/delete inside Customer
    chip.setAttribute("aria-pressed", String(on));
    say("");
    render();
  });
  $("chips").appendChild(chip);
});

$("search").addEventListener("input", (e) => { query = e.target.value; say(""); renderWheel(); });
$("sort").addEventListener("change", (e) => { sortMode = e.target.value; render(); });
$("payment").addEventListener("change", () => { renderReceipt(); renderInspector(); });
$("pack").addEventListener("click", packOrder);
document.addEventListener("keydown", (e) => {      // Ctrl+Z still pops the STACK
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); }
});
window.addEventListener("resize", renderBelt);
restartBtn.addEventListener("click", restart);
receiptList.addEventListener("click", (e) => {
  const x = e.target.closest(".x");
  if (x) removeItem(x.dataset.slot);
});

/* ---------- Decoration: falling food & petals, rotating fun facts ---------- */
const DOODLES = ["🌸", "🍙", "🍣", "🥢", "🍤", "🍡", "🍵", "🎏"];
for (let i = 0; i < 16; i++) {
  const s = document.createElement("span");
  s.textContent = DOODLES[i % DOODLES.length];
  s.style.setProperty("--x", (i * 6.2 + Math.random() * 4) + "%");
  s.style.setProperty("--s", (1.4 + Math.random() * 1.6) + "rem");
  s.style.setProperty("--d", (14 + Math.random() * 14) + "s");
  s.style.setProperty("--delay", (-Math.random() * 20) + "s");
  $("doodles").appendChild(s);
}

const FACTS = [
  "Packed lunches in Japan go back to the Kamakura period (1185–1333).",
  "Pickles sit in a bento to keep the rice fresh for longer.",
  "A popular bento guideline is 4:3:2:1 for rice, main, sides and pickles.",
  "Dango are rice-flour dumplings, often eaten while admiring cherry blossoms.",
  "Edamame are simply young soybeans picked before they harden.",
];
let factI = 0;
$("fact-text").textContent = FACTS[0];
setInterval(() => { factI = (factI + 1) % FACTS.length; $("fact-text").textContent = FACTS[factI]; }, 9000);

render();