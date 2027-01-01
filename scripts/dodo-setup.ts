/** Creates the four plans and the two add-ons in Dodo Payments, with fixed rupee prices for India. Run once per mode. */
import { dodo } from "../src/lib/billing/dodo";
import { EXTRA_NUMBER_USD, PLANS, YEAR_MONTHS } from "../src/lib/plans";

const mode = process.env.DODO_MODE === "live" ? "live" : "test";
const out: Record<string, string> = {};
async function main() {
  for (const [period, months, interval] of [["month", 1, "Month"], ["year", YEAR_MONTHS, "Year"]] as const)
    out[`extra_${period}`] = (await dodo("POST", "/addons", { name: `Extra number (${period}ly)`, description: "Watches one more WhatsApp number.", price: EXTRA_NUMBER_USD * months * 100, currency: "USD", tax_category: "saas" })).id;
  for (const plan of [PLANS.solo, PLANS.agency])
    for (const [period, months, interval] of [["month", 1, "Month"], ["year", YEAR_MONTHS, "Year"]] as const) {
      const p = await dodo("POST", "/products", {
        name: `WABA Watch ${plan.name} (${period}ly)`, description: `Watches up to ${plan.numbers} WhatsApp numbers.`, tax_category: "saas", addons: [out[`extra_${period}`]], pricing_mode: "by_country",
        price: { type: "recurring_price", currency: "USD", price: plan.usd * months * 100, payment_frequency_count: 1, payment_frequency_interval: interval, subscription_period_count: 20, subscription_period_interval: "Year" },
      });
      await dodo("POST", `/products/${p.product_id}/localized-prices`, { currency: "INR", country_code: "IN", amount: plan.inr * months * 100 });
      out[`${plan.id}_${period}`] = p.product_id;
    }
  console.log(`Created in ${mode} mode. Save this as the DODO_PRODUCTS setting:\n\n${JSON.stringify(out)}`);
}
main().catch((e) => { console.error(e.message, "\nCreated so far:", JSON.stringify(out)); process.exit(1); });
