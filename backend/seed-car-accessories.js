// One-off seed: Add "اكسسوارات السيارات" category + products from Excel.
// Safe to re-run — skips products whose SKU already exists.
const { pool } = require("./db");
const { v4: uuidv4 } = require("uuid");

const CATEGORY_NAME = "اكسسوارات السيارات";
const CATEGORY_NAME_EN = "car accessories";

const PRODUCTS = [
  { sku: "ACC-001", name: "غطاء مقعد سيارة أمامي - 50 حبة", nameEn: "Front Car Seat Cover - 50pcs", stock: 2, cost: 17.58, price: 50 },
  { sku: "ACC-002", name: "غطاء مقعد سيارة أمامي - 100 حبة", nameEn: "Front Car Seat Cover - 100pcs", stock: 1, cost: 22.80, price: 70 },
  { sku: "ACC-003", name: "غطاء ستيرينغ - 250 حبة",         nameEn: "Steering Wheel Cover - 250pcs", stock: 1, cost: 33.80, price: 100 },
  { sku: "ACC-004", name: "غطاء مقبض الجير - 50 حبة",        nameEn: "Gear Knob Cover - 50pcs",       stock: 2, cost: 8.61,  price: 25 },
  { sku: "ACC-005", name: "حامل بونية",                       nameEn: "Phone/Cup Holder",              stock: 1, cost: 7.65,  price: 20 },
  { sku: "ACC-006", name: "ضوء رأس",                           nameEn: "Headlamp",                      stock: 2, cost: 8.55,  price: 40 },
  { sku: "ACC-007", name: "ضوء يد",                            nameEn: "Flashlight",                    stock: 2, cost: 14.50, price: 50 },
];

async function run() {
  const { rows: existing } = await pool.query("SELECT id, data FROM categories");
  let category = existing.find(r => r.data.name === CATEGORY_NAME);

  if (!category) {
    const id = uuidv4();
    const cat = { id, name: CATEGORY_NAME, nameEn: CATEGORY_NAME_EN, image: "" };
    await pool.query("INSERT INTO categories (id, data) VALUES ($1, $2)", [id, cat]);
    category = { id, data: cat };
    console.log("Created category:", CATEGORY_NAME);
  } else {
    console.log("Category exists:", CATEGORY_NAME);
  }

  const { rows: existingProducts } = await pool.query("SELECT data FROM products");
  const existingSkus = new Set(existingProducts.map(r => r.data.sku).filter(Boolean));

  let inserted = 0, skipped = 0;
  for (const p of PRODUCTS) {
    if (existingSkus.has(p.sku)) { skipped++; continue; }
    const id = Date.now() + Math.floor(Math.random() * 10000);
    const product = {
      id,
      sku: p.sku,
      name: p.name,
      nameEn: p.nameEn,
      price: p.price,
      costPrice: p.cost,
      stock: p.stock,
      category: CATEGORY_NAME,
      currency: "AED",
      featured: true,
      returns: "Returnable",
      badges: [],
      images: [],
      image: "",
    };
    await pool.query("INSERT INTO products (id, data) VALUES ($1, $2)", [String(id), product]);
    inserted++;
    console.log(`  + ${p.sku} - ${p.name}`);
    await new Promise(r => setTimeout(r, 1));
  }

  console.log(`Done: ${inserted} inserted, ${skipped} skipped`);
  process.exit(0);
}

run().catch(e => { console.error(e); process.exit(1); });
