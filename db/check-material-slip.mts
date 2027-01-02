// Self-check for lib/utils/materialSlip.ts. Run: node db/check-material-slip.mts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

const load = (path: string) => import("data:text/javascript," + encodeURIComponent(stripTypeScriptTypes(readFileSync(new URL(path, import.meta.url), "utf8"))));
const { materialSlip } = await load("../lib/utils/materialSlip.ts");
const { quoteDemand } = await load("../lib/utils/inventory.ts");

const item = (productId: number | null, name: string, qty: number) => ({ id: name + qty, productId, name, category: "", brand: "Unifi", description: "", qty, price: 1, discount: 0 });
const kit = (qty: number) => ({ ...item(null, "Door kit", qty), kitId: 1, kitSku: "K1", components: [{ productId: 2, name: "Hub", sku: "H", qty: 1 }, { productId: 3, name: "Reader", sku: "R", qty: 2 }] });
const products = new Map([[1, { name: "Camera", sku: "CAM", brand: "Unifi" }], [2, { name: "Hub", sku: "H", brand: "Unifi" }], [3, { name: "Reader", sku: "R", brand: "Access" }]]);
const stock = new Map([[1, { available: 4, incoming: 5 }], [2, { available: 9, incoming: 5 }], [3, { available: -2, incoming: 0 }]]);
const sections = [
  { id: "a", name: "Ground Floor", items: [item(1, "Camera", 5), kit(1), item(2, "Hub", 1)] },
  { id: "b", name: "First Floor", items: [item(1, "Camera", 2), kit(1)] },
  { id: "c", name: "Empty", items: [] },
];
const pick = (slip: { lines: { name: string; needed: number; stock: number; toOrder: number; incoming: number }[] }, name: string) => {
  const l = slip.lines.find((x) => x.name === name)!;
  return [l.needed, l.stock, l.toOrder, l.incoming];
};

// Not accepted: floors add up, kits open into their products, and the shelf's available units count
let slip = materialSlip(sections, products, stock, null);
assert.deepEqual(pick(slip, "Camera"), [7, 4, 3, 5]);
assert.deepEqual(pick(slip, "Hub"), [3, 9, 0, 0]);     // enough on the shelf: what is coming isn't mentioned
assert.deepEqual(pick(slip, "Reader"), [4, 0, 4, 0]);  // negative available counts as none, never as extra to order
assert.deepEqual(slip.totals, { needed: 14, toOrder: 7 });
assert.deepEqual(slip.lines.map((l: { name: string }) => l.name), ["Reader", "Camera", "Hub"]); // by brand, then name

// Sections keep their order, drop empty ones, and say which kit a product belongs to
assert.deepEqual(slip.sections.map((s: { name: string }) => s.name), ["Ground Floor", "First Floor"]);
assert.deepEqual(slip.sections[0].lines.map((l: { name: string; qty: number; kits: string[]; kitQty: number }) => [l.name, l.qty, l.kits, l.kitQty]), [["Camera", 5, [], 0], ["Hub", 2, ["Door kit"], 1], ["Reader", 2, ["Door kit"], 2]]);

// Needs the same units as the stock code takes on accepting
const demand = quoteDemand(sections);
for (const l of slip.lines) assert.equal(demand.get(Number(l.key)), l.needed);

// Accepted: only what was taken for this order counts, whatever is on the shelf now
slip = materialSlip(sections, products, stock, new Map([[1, 4], [2, 3]]));
assert.deepEqual(pick(slip, "Camera"), [7, 4, 3, 5]);
assert.deepEqual(pick(slip, "Hub"), [3, 3, 0, 0]);
assert.deepEqual(pick(slip, "Reader"), [4, 0, 4, 0]);

// A product deleted from the Master File still appears, by the quote's own name
slip = materialSlip([{ id: "a", name: "", items: [item(null, "Old switch", 2), item(null, "old switch ", 1)] }], products, stock, null);
assert.deepEqual(pick(slip, "Old switch"), [3, 0, 3, 0]);

console.log("material slip maths OK");
