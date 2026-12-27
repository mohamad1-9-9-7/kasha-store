// "Invite a friend": each customer gets a code (link: /register?ref=CODE).
// When the invited friend's FIRST order is delivered, both get loyalty points.
// Rewarding on delivery (not on sign-up) stops fake-account farming.
const crypto = require("crypto");

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

function newCode() {
  const bytes = crypto.randomBytes(6);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

function settingsOf(settings = {}) {
  return {
    enabled: settings.referralEnabled !== false && settings.pointsEnabled !== false,
    points: Math.max(0, Number(settings.referralPoints ?? 200) || 0),
  };
}

/** Returns the user's code, creating and saving one the first time. */
async function ensureCode(db, userId) {
  const { rows } = await db.query("SELECT data FROM users WHERE id = $1", [userId]);
  if (!rows.length) return null;
  if (rows[0].data?.referralCode) return rows[0].data.referralCode;
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    const { rowCount } = await db.query(
      `UPDATE users SET data = jsonb_set(data, '{referralCode}', to_jsonb($1::text))
        WHERE id = $2 AND data->>'referralCode' IS NULL
          AND NOT EXISTS (SELECT 1 FROM users WHERE data->>'referralCode' = $1)`,
      [code, userId]
    );
    if (rowCount) return code;
    const again = await db.query("SELECT data->>'referralCode' AS c FROM users WHERE id = $1", [userId]);
    if (again.rows[0]?.c) return again.rows[0].c; // someone else set it meanwhile
  }
  throw new Error("could not allocate referral code");
}

/** Who owns this code (phone id), or null. */
async function findReferrer(db, code) {
  const c = String(code || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{4,12}$/.test(c)) return null;
  const { rows } = await db.query("SELECT id FROM users WHERE data->>'referralCode' = $1 LIMIT 1", [c]);
  return rows[0]?.id || null;
}

/**
 * Call inside the order-update transaction when an order becomes DELIVERED.
 * Pays the referral once: both accounts get `points`, the friend is marked.
 * Returns true when it paid.
 */
async function rewardOnDelivery(client, order, settings) {
  const { enabled, points } = settingsOf(settings);
  if (!enabled || points <= 0) return false;
  const phone = order?.customer?.phone;
  if (!phone) return false;

  const { rows } = await client.query("SELECT data FROM users WHERE id = $1 FOR UPDATE", [phone]);
  const friend = rows[0]?.data;
  if (!friend?.referredBy || friend.referralRewarded) return false;
  if (friend.referredBy === phone) return false;

  const { rows: refRows } = await client.query("SELECT data FROM users WHERE id = $1 FOR UPDATE", [friend.referredBy]);
  const referrer = refRows[0]?.data;
  const now = new Date().toISOString();

  await client.query("UPDATE users SET data = $1 WHERE id = $2", [
    { ...friend, points: (Number(friend.points) || 0) + points, referralRewarded: { at: now, points, orderId: order.id } },
    phone,
  ]);
  if (referrer) {
    await client.query("UPDATE users SET data = $1 WHERE id = $2", [
      {
        ...referrer,
        points: (Number(referrer.points) || 0) + points,
        referralCount: (Number(referrer.referralCount) || 0) + 1,
        referralPointsEarned: (Number(referrer.referralPointsEarned) || 0) + points,
      },
      friend.referredBy,
    ]);
  }
  return true;
}

module.exports = { ensureCode, findReferrer, rewardOnDelivery, settingsOf, newCode };
