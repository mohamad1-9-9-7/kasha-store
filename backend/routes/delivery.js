const router = require("express").Router();
const { pool } = require("../db");

// ── Delivery slot availability ──────────────────────────────────────────────
// Returns the list of upcoming delivery dates + slots, each annotated with
// remaining capacity. The frontend uses this to render the checkout picker.
//
// Timezone note: slots are defined in Asia/Dubai local hours. "Today" is the
// date in Dubai, regardless of the server's own clock.

const DUBAI_TZ_OFFSET_HOURS = 4; // Asia/Dubai is UTC+4 year-round (no DST).

function dubaiNow() {
  const utc = Date.now();
  return new Date(utc + DUBAI_TZ_OFFSET_HOURS * 3600_000);
}

function dateKey(d) {
  // YYYY-MM-DD in Dubai time — stable across devices
  return d.toISOString().slice(0, 10);
}

function parseSlots(raw) {
  if (!raw) return [];
  try {
    const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!Array.isArray(arr)) return [];
    return arr.filter(s =>
      s && typeof s.label === "string" &&
      Number.isFinite(s.startHour) && Number.isFinite(s.endHour)
    );
  } catch { return []; }
}

// Fallback defaults if the admin never configured slots yet.
const FALLBACK_SLOTS = [
  { label: "10 ص - 12 م", startHour: 10, endHour: 12, maxOrdersPerDay: 30 },
  { label: "12 م - 2 م",  startHour: 12, endHour: 14, maxOrdersPerDay: 30 },
  { label: "2 م - 4 م",   startHour: 14, endHour: 16, maxOrdersPerDay: 30 },
  { label: "4 م - 6 م",   startHour: 16, endHour: 18, maxOrdersPerDay: 30 },
  { label: "6 م - 8 م",   startHour: 18, endHour: 20, maxOrdersPerDay: 30 },
  { label: "8 م - 10 م",  startHour: 20, endHour: 22, maxOrdersPerDay: 20 },
];

router.get("/slots", async (req, res) => {
  try {
    const { rows: sRows } = await pool.query("SELECT data FROM settings WHERE id = 'main'");
    const settings = sRows[0]?.data || {};
    // Enabled unless admin explicitly disabled it. New installs get slots on.
    if (settings.deliverySlotsEnabled === false) {
      return res.json({ enabled: false, days: [] });
    }
    const configured = parseSlots(settings.deliverySlots);
    const slots = configured.length ? configured : FALLBACK_SLOTS;
    const cutoffHours = Number(settings.deliveryCutoffHours) || 2;
    const daysAhead = Math.max(1, Math.min(14, Number(settings.deliveryDaysAhead) || 7));

    const now = dubaiNow();
    const today = dateKey(now);
    const currentHour = now.getUTCHours() + now.getUTCMinutes() / 60;

    // Pull counts for all upcoming dates in one query (cheap) and fan out.
    const horizon = new Date(now);
    horizon.setUTCDate(horizon.getUTCDate() + daysAhead);
    const { rows: countRows } = await pool.query(
      `SELECT data->>'deliveryDate' AS d, data->>'deliverySlot' AS s, COUNT(*)::int AS n
         FROM orders
        WHERE data->>'deliveryDate' >= $1
          AND data->>'deliveryDate' <= $2
          AND COALESCE(data->>'status', 'NEW') <> 'CANCELED'
        GROUP BY d, s`,
      [today, dateKey(horizon)]
    );
    const bookedMap = new Map();
    for (const r of countRows) bookedMap.set(`${r.d}|${r.s}`, r.n);

    const days = [];
    for (let i = 0; i < daysAhead; i++) {
      const d = new Date(now);
      d.setUTCDate(d.getUTCDate() + i);
      const key = dateKey(d);
      const isToday = i === 0;
      const daySlots = slots.map(s => {
        const booked = bookedMap.get(`${key}|${s.label}`) || 0;
        const max = Number(s.maxOrdersPerDay) || 999;
        const remaining = Math.max(0, max - booked);
        // Today only: hide slots whose start is within cutoffHours
        const tooLate = isToday && (currentHour + cutoffHours) >= s.startHour;
        return {
          label: s.label,
          startHour: s.startHour,
          endHour: s.endHour,
          remaining,
          available: remaining > 0 && !tooLate,
        };
      });
      days.push({ date: key, slots: daySlots });
    }

    res.json({ enabled: true, days, cutoffHours });
  } catch (e) {
    console.error("GET /delivery/slots:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

module.exports = router;
