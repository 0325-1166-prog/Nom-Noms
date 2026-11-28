/* ============================================================
   oop.js – Object-Oriented model layer for Nom-noms
   Scenario 4: Food Ordering Management System

   FOUR PILLARS (where to find them):
   1. ENCAPSULATION – private #fields + getters/methods that guard state
                      (FoodItem, OrderLine, BentoOrder, Customer, Payment,
                       PaymentLedger, Kitchen, Menu)
   2. INHERITANCE   – RiceDish/CrunchDish/GrillDish/GreenDish/PickleDish/
                      ExtraDish extend FoodItem;
                      CashPayment/GCashPayment/CardPayment extend Payment;
                      OrderError extends Error
   3. POLYMORPHISM  – overridden prepare(), category, method, feeRate and
                      process(); called through the parent type
   4. ABSTRACTION   – FoodItem and Payment are abstract (cannot be
                      instantiated); callers use simple methods such as
                      order.add(), order.pack(), kitchen.serveNext() and
                      never touch the LinkedList / Stack / Queue inside
   ============================================================ */

/* ---------- Custom error type (inheritance from Error) ---------- */
class OrderError extends Error {
  constructor(message) {
    super(message);
    this.name = "OrderError";
  }
}

/* ============================================================
   ABSTRACT CLASS: FoodItem
   ============================================================ */
class FoodItem {
  // ENCAPSULATION: private fields, only reachable through the getters below
  #name;
  #emoji;
  #price;
  #allergens;

  constructor(name, emoji, price, allergens = []) {
    // ABSTRACTION: the abstract class itself can never be created
    if (new.target === FoodItem) {
      throw new TypeError("FoodItem is abstract and cannot be instantiated directly.");
    }
    if (!name || typeof name !== "string") throw new TypeError("A dish needs a name.");
    if (typeof price !== "number" || price < 0) throw new RangeError("Price must be a non-negative number.");
    this.#name = name;
    this.#emoji = emoji;
    this.#price = price;
    this.#allergens = Object.freeze([...allergens]);
  }

  get name() { return this.#name; }
  get emoji() { return this.#emoji; }
  get basePrice() { return this.#price; }
  get allergens() { return [...this.#allergens]; }       // a copy, so callers can't mutate it
  get price() { return this.getPrice(); }                 // always goes through the (overridable) method

  getPrice() { return this.#price; }
  contains(allergen) { return this.#allergens.includes(allergen); }

  // ABSTRACT members: every subclass MUST override these
  get category() { throw new Error(`${this.constructor.name} must implement category`); }
  prepare() { throw new Error(`${this.constructor.name} must implement prepare()`); }

  // Template method: uses the abstract prepare(), so the output differs per subclass
  describe() {
    const warn = this.#allergens.length ? ` Contains: ${this.#allergens.join(", ")}.` : " Allergen-free.";
    return `${this.#name} (₱${this.price.toFixed(2)}) – ${this.prepare()}.${warn}`;
  }
}

/* ---------- INHERITANCE: concrete dishes ---------- */
class RiceDish extends FoodItem {
  get category() { return "rice"; }
  prepare() { return "Steamed and fluffed fresh"; }
}
class CrunchDish extends FoodItem {
  get category() { return "crunch"; }
  prepare() { return "Deep-fried until golden"; }
}
class GrillDish extends FoodItem {
  get category() { return "grill"; }
  prepare() { return "Char-grilled over high heat"; }
}
class GreenDish extends FoodItem {
  get category() { return "green"; }
  prepare() { return "Blanched or tossed fresh"; }
}
class PickleDish extends FoodItem {
  get category() { return "pickle"; }
  prepare() { return "Served chilled"; }
}
class ExtraDish extends FoodItem {
  get category() { return "extra"; }
  prepare() { return "Heated and plated last"; }
}

/* Factory: picks the right subclass from a category key */
class DishFactory {
  static #types = {
    rice: RiceDish, crunch: CrunchDish, grill: GrillDish,
    green: GreenDish, pickle: PickleDish, extra: ExtraDish,
  };
  static create(key, o) {
    const Type = DishFactory.#types[key];
    if (!Type) throw new OrderError(`Unknown category: ${key}`);
    return new Type(o.name, o.emoji, o.price, o.allergens);
  }
}

/* ============================================================
   OrderLine – one dish sitting in one tray compartment
   (composition: an OrderLine HAS-A FoodItem)
   ============================================================ */
class OrderLine {
  #dish;
  #slot;
  constructor(dish, slot) {
    if (!(dish instanceof FoodItem)) throw new TypeError("OrderLine needs a FoodItem.");
    this.#dish = dish;
    this.#slot = slot;
  }
  get dish() { return this.#dish; }
  get slot() { return this.#slot; }
  get name() { return this.#dish.name; }
  get emoji() { return this.#dish.emoji; }
  get price() { return this.#dish.price; }               // polymorphic call
  get allergens() { return this.#dish.allergens; }
  moveTo(slot) { this.#slot = slot; }
}

/* ============================================================
   Customer – owns the allergen filter (HashSet hidden inside)
   ============================================================ */
class Customer {
  #name;
  #avoided = new HashSet();
  constructor(name = "Guest") { this.#name = name; }
  get name() { return this.#name; }
  get avoidedList() { return this.#avoided.values(); }
  avoids(allergen) { return this.#avoided.has(allergen); }
  // returns true if the allergen is now being avoided
  toggleAllergen(allergen) {
    if (this.#avoided.has(allergen)) { this.#avoided.delete(allergen); return false; }
    this.#avoided.add(allergen);
    return true;
  }
  conflictsWith(dish) { return dish.allergens.filter((a) => this.#avoided.has(a)); }
}

/* ============================================================
   ABSTRACT CLASS: Payment  (+ 3 subclasses)
   ============================================================ */
class Payment {
  static #seq = 1;
  #id = null;
  #amount;
  #paidAt = null;

  constructor(amount) {
    if (new.target === Payment) throw new TypeError("Payment is abstract and cannot be instantiated directly.");
    if (typeof amount !== "number" || amount < 0) throw new RangeError("Invalid payment amount.");
    this.#amount = amount;
  }
  get id() { return this.#id; }
  get amount() { return this.#amount; }
  get paidAt() { return this.#paidAt; }
  get isPaid() { return this.#paidAt !== null; }
  get fee() { return Math.round(this.#amount * this.feeRate * 100) / 100; }
  get total() { return this.#amount + this.fee; }

  // ABSTRACT members
  get method() { throw new Error(`${this.constructor.name} must implement method`); }
  process() { throw new Error(`${this.constructor.name} must implement process()`); }

  // Overridable hook (default: no fee)
  get feeRate() { return 0; }

  // Template method: the common steps live here, the specific step is process()
  pay() {
    if (this.isPaid) throw new OrderError("This payment was already made.");
    this.#id = Payment.#seq++;
    this.#paidAt = new Date();
    return this.process();
  }
}

class CashPayment extends Payment {
  get method() { return "Cash"; }
  process() { return `Cash received: ₱${this.total.toFixed(2)}`; }
}
class GCashPayment extends Payment {
  get method() { return "GCash"; }
  process() { return `GCash ref GC-${String(this.id).padStart(4, "0")} confirmed: ₱${this.total.toFixed(2)}`; }
}
class CardPayment extends Payment {
  get method() { return "Card"; }
  get feeRate() { return 0.02; }                         // 2% card service fee
  process() { return `Card charged ₱${this.total.toFixed(2)} (incl. ₱${this.fee.toFixed(2)} fee)`; }
}

class PaymentFactory {
  static #types = { cash: CashPayment, gcash: GCashPayment, card: CardPayment };
  static create(kind, amount) {
    const Type = PaymentFactory.#types[kind];
    if (!Type) throw new OrderError(`Unknown payment method: ${kind}`);
    return new Type(amount);
  }
}

/* Payment records */
class PaymentLedger {
  #records = [];
  record(order) {
    const p = order.payment;
    if (!p || !p.isPaid) throw new OrderError("Only paid orders can be recorded.");
    this.#records.push(Object.freeze({ paymentId: p.id, orderId: order.id, method: p.method, total: p.total, at: p.paidAt }));
  }
  get records() { return [...this.#records]; }
  get count() { return this.#records.length; }
  get collected() { return this.#records.reduce((s, r) => s + r.total, 0); }
}

/* ============================================================
   BentoOrder – a customer order (ABSTRACTION over LinkedList + Stack)
   ============================================================ */
class BentoOrder {
  static SLOTS = Object.freeze(["rice", "crunch", "green", "grill", "pickle", "extra"]);
  static #counter = 1001;
  static slotIndex(key) { return BentoOrder.SLOTS.indexOf(key); }

  #id = BentoOrder.#counter++;
  #lines = new LinkedList();       // items kept in tray order
  #history = new Stack();          // undo history
  #status = "OPEN";
  #payment = null;

  get id() { return this.#id; }
  get status() { return this.#status; }
  get isPacked() { return this.#status === "PACKED"; }
  get size() { return this.#lines.size; }
  get isFull() { return this.size >= BentoOrder.SLOTS.length; }
  get items() { return this.#lines.toArray(); }
  get subtotal() { return this.items.reduce((s, l) => s + l.price, 0); }
  get payment() { return this.#payment; }
  get history() { return [...this.#history.items].reverse(); }   // top of stack first

  lineAt(slot) { return this.items.find((l) => l.slot === slot); }
  has(name) { return this.items.some((l) => l.name === name); }
  firstEmptySlot() { return BentoOrder.SLOTS.find((s) => !this.lineAt(s)); }

  #assertOpen() { if (this.isPacked) throw new OrderError("This order is already packed."); }
  #insert(line) {
    this.#lines.insertSorted(line, (a, b) => BentoOrder.slotIndex(a.slot) - BentoOrder.slotIndex(b.slot));
  }

  add(dish, slot, customer, record = true) {
    this.#assertOpen();
    slot = slot || this.firstEmptySlot();
    if (!slot) throw new OrderError("The tray is full. Remove something first.");
    if (this.lineAt(slot)) throw new OrderError("That compartment is already filled. Pick an empty one.");
    if (this.has(dish.name)) throw new OrderError(`${dish.name} is already in your tray.`);
    const bad = customer.conflictsWith(dish);
    if (bad.length) throw new OrderError(`Blocked: ${dish.name} contains ${bad.join(", ")}.`);
    const line = new OrderLine(dish, slot);
    this.#insert(line);
    if (record) this.#history.push({ type: "add", dish, slot });
    return line;
  }

  remove(slot, record = true) {
    this.#assertOpen();
    const removed = this.#lines.remove((l) => l.slot === slot);
    if (removed && record) this.#history.push({ type: "remove", dish: removed.dish, slot });
    return removed;
  }

  move(from, to, record = true) {
    this.#assertOpen();
    if (from === to || this.lineAt(to)) return false;
    const line = this.#lines.remove((l) => l.slot === from);
    if (!line) return false;
    line.moveTo(to);
    this.#insert(line);
    if (record) this.#history.push({ type: "move", from, to, dish: line.dish });
    return true;
  }

  // returns false when there is nothing to undo
  undo(customer) {
    this.#assertOpen();
    if (this.#history.isEmpty()) return false;
    const last = this.#history.pop();
    if (last.type === "add") this.remove(last.slot, false);
    else if (last.type === "move") this.move(last.to, last.from, false);
    else {
      try { this.add(last.dish, last.slot, customer, false); }
      catch (e) { this.#history.push(last); throw e; }   // keep it if it can't be restored
    }
    return true;
  }

  // Closes the order and takes the payment; returns the payment message
  pack(payment) {
    this.#assertOpen();
    if (!this.isFull) throw new OrderError("Fill every compartment before packing.");
    const message = payment.pay();
    this.#payment = payment;
    this.#status = "PACKED";
    return message;
  }
}

/* ============================================================
   Kitchen – order processing (ABSTRACTION over Queue)
   ============================================================ */
class Kitchen {
  #queue = new Queue();
  #served = [];
  receive(order) {
    if (!order.isPacked) throw new OrderError("Only packed orders can go to the kitchen.");
    this.#queue.enqueue(order);
  }
  serveNext() {                                  // FIFO
    const order = this.#queue.dequeue();
    if (order) this.#served.unshift(order);
    return order;
  }
  get isIdle() { return this.#queue.isEmpty(); }
  get waiting() { return this.#queue.toArray(); }
  get served() { return [...this.#served]; }
}

/* ============================================================
   Menu – food products (ABSTRACTION over Tree + Graph + merge sort)
   ============================================================ */
class Menu {
  #tree = new TreeNode("Menu");
  #byName = new Map();
  #graph = new Graph();
  #categoryCount = 0;

  constructor(categories, pairings) {
    categories.forEach((c) => {
      const cat = this.#tree.add(new TreeNode(c.question));
      this.#categoryCount++;
      c.options.forEach((o) => {
        const dish = DishFactory.create(c.key, o);   // polymorphic objects, one per subclass
        this.#byName.set(dish.name, dish);
        cat.add(new TreeNode(dish.name, dish));
      });
    });
    pairings.forEach(([a, b]) => this.#graph.addEdge(a, b));
  }

  get categoryCount() { return this.#categoryCount; }
  get itemCount() { return countLeaves(this.#tree); }
  get pairingNodes() { return this.#graph.nodeCount(); }
  get pairingEdges() { return this.#graph.edgeCount(); }

  dish(name) { return this.#byName.get(name); }
  search(q) { return dfsSearch(this.#tree, q.trim().toLowerCase()); }
  neighborsOf(name) { return this.#graph.neighbors(name); }
  pairedWith(names) { return this.#graph.bfs(names, 1); }

  sort(list, mode) {
    if (mode === "asc")  return mergeSort(list, (a, b) => a.price - b.price);
    if (mode === "desc") return mergeSort(list, (a, b) => b.price - a.price);
    if (mode === "name") return mergeSort(list, (a, b) => a.name.localeCompare(b.name));
    return list;
  }
}