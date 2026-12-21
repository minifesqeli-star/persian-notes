import { z } from "zod";
import {
  coverage,
  genesis,
  valid,
  move,
  quoteRelease,
  quoteRedemption,
  valuation,
} from "../../economy/coin";
import { split, micro, supply, bps, sum, max } from "../../economy/math";
import { check, natural, basis, positive } from "./store";
import { wire } from "./ledger";
const scenario = z
  .object({
    name: z.enum(["conservative", "balanced", "growth"]),
    advisors: positive,
    students: positive,
    mix: z.tuple([basis, basis, basis]),
    prices: z.tuple([natural, natural, natural]),
    fixed: natural,
    variable: natural,
    claims: natural,
    obligations: natural,
    operating: natural,
    reserveRate: basis,
    technical: natural,
    content: natural,
    consulting: natural,
    acquisition: natural,
    active: natural,
    frozen: natural,
    cash: natural,
    initial: natural,
    conversion: basis,
    redemption: basis,
    growth: z.string().regex(/^-?\d{1,5}$/),
    months: z.number().int().min(1).max(120),
  })
  .strict();
// Pure projections. Each modeled subscription delivers 30 service days in its month.
export function simulate(body: unknown) {
  const scenarios = z.array(scenario).length(3).parse(body);
  check(new Set(scenarios.map((s) => s.name)).size === 3);
  return wire({
    simulation: true,
    scenarios: scenarios.map((x) => {
      const active = BigInt(x.active),
        cash = BigInt(x.cash);
      let vault = {
        ...genesis(),
        active,
        frozen: BigInt(x.frozen),
        cash: active ? cash : 0n,
        unallocated: active ? 0n : cash,
      };
      check(
        valid(vault) &&
          sum(x.mix.map((v) => BigInt(v))) === bps &&
          BigInt(x.reserveRate) <= 3000n &&
          BigInt(x.growth) >= -bps &&
          BigInt(x.growth) <= bps,
        "جمع عرضه، ترکیب طرح‌ها یا درصدها را بررسی کنید.",
      );
      const weights = {
        consulting: BigInt(x.consulting) * micro,
        technical: BigInt(x.technical) * micro,
        content: BigInt(x.content) * micro,
        acquisition: BigInt(x.acquisition) * micro,
      };
      const students = BigInt(x.advisors) * BigInt(x.students);
      let revenue =
        (students * sum(x.prices.map((v, i) => BigInt(v) * BigInt(x.mix[i])))) /
        bps;
      const months = [];
      let wallet = active,
        operating = 0n;
      for (let month = 1; month <= x.months; month++) {
        const expenses = BigInt(x.fixed) + students * BigInt(x.variable),
          obligations = BigInt(x.obligations),
          claims = BigInt(x.claims);
        const s = split(
          {
            recognized: revenue,
            expenses,
            obligations,
            reimbursements: claims,
            operatingReserve: BigInt(x.operating),
            reserveBps: BigInt(x.reserveRate),
          },
          weights,
        );
        const compensation = s.payroll - s.unallocated;
        vault = move(vault, "inject", 0n, s.reserve);
        const release = quoteRelease(
          vault,
          (compensation * BigInt(x.conversion)) / bps,
          BigInt(x.initial),
        );
        if (release.tokens)
          vault = move(
            move(vault, "reserve", release.tokens),
            "release",
            release.tokens,
            release.amount,
          );
        wallet += release.tokens;
        const requested = (wallet * BigInt(x.redemption)) / bps;
        const redemption = quoteRedemption(vault, requested);
        if (redemption) {
          vault = move(
            move(vault, "lock", requested),
            "recycle",
            requested,
            redemption,
          );
          wallet -= requested;
        }
        const liquidity =
          expenses +
          obligations +
          claims +
          BigInt(x.operating) +
          compensation +
          s.manager +
          s.reserve;
        operating += revenue - liquidity;
        months.push({
          month,
          gross: revenue,
          recognized: revenue,
          ...s,
          compensation,
          memberCash: compensation - release.amount,
          release,
          redemption,
          liquidity,
          cashDeficit: max(0n, -operating),
          coverage: coverage(
            vault.cash,
            quoteRedemption(vault, vault.active + vault.locked),
          ),
          wallet,
          price: valuation(vault),
          ...vault,
          exhausted: vault.frozen === 0n,
          total: supply,
        });
        revenue = (revenue * (bps + BigInt(x.growth))) / bps;
      }
      return { name: x.name, months };
    }),
  });
}
