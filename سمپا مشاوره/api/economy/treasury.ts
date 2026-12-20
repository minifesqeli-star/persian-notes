import { z } from "zod";
import { Tx, Row, flags, check, permit, positive, proof, hash } from "./store";
import { post, wire } from "./ledger";
import { genesis, valid, valuation, Vault } from "../../economy/coin";
import { supply } from "../../economy/math";
import { target } from "./setup";

const approval = z
  .object({
    legal: proof,
    accounting: proof,
    ownerApproval: proof,
    genesisAuthorization: proof,
    reserveOwnership: proof,
    redemptionTerms: proof,
    unallocated: z.literal("segregated"),
    valuation: z.literal("onProcessing"),
    initialToman: positive,
    environment: z.enum(["production", "test", "staging"]),
  })
  .strict();
export function consent() {
  const result = approval.safeParse(
    JSON.parse(process.env.SCM_AUTHORIZATION || "null"),
  );
  if (!result.success) return null;
  const mode =
    process.env.NODE_ENV === "production"
      ? "production"
      : process.env.NODE_ENV === "test"
        ? "test"
        : "staging";
  return result.data.environment === mode ? result.data : null;
}
export function encode(v: Vault) {
  check(valid(v), "مغایرت در ماندهٔ خزانه.");
  return { ...v, cash: String(v.cash), unallocated: String(v.unallocated) };
}
export function decode(r: Row): Vault {
  const v = {
    frozen: BigInt(r.frozen),
    reserved: BigInt(r.reserved),
    active: BigInt(r.active),
    locked: BigInt(r.locked),
    cash: BigInt(r.cash),
    unallocated: BigInt(r.unallocated),
  };
  check(valid(v), "مغایرت در ماندهٔ خزانه.", 423);
  return v;
}
export async function treasury(t: Tx) {
  const config = consent();
  check(flags().scm && config, "مصوبهٔ خزانه تکمیل نشده است.", 403);
  const r = await t.need("treasury", "SCM");
  check(
    r.policyHash === hash(config),
    "مصوبه با سیاست فعال خزانه تطابق ندارد.",
  );
  return { r, v: decode(r), config };
}
export async function initialize(t: Tx, body: unknown) {
  permit(t.uid, "policy");
  const config = consent();
  check(flags().scm && config, "مجوز راه‌اندازی واقعی وجود ندارد.", 403);
  check(
    flags().scm && config && !(await t.get("treasury", "SCM")),
    "راه‌اندازی مجاز نیست یا قبلاً انجام شده.",
  );
  if (t.op === "scm.genesisPropose") {
    z.object({}).strict().parse(body);
    return {
      id: await t.add("requests", t.tx, {
        kind: "genesis",
        status: "proposed",
        policy: config,
      }),
    };
  }
  const req = await t.need("requests", target.parse(body).id);
  check(
    req.kind === "genesis" &&
      req.status === "proposed" &&
      hash(req.policy) === hash(config),
  );
  t.independent(req.by);
  await t.add("treasury", "SCM", {
    ...encode(genesis()),
    policyHash: hash(config),
    processing: null,
  });
  await post(
    t,
    "",
    req._id,
    "frozen",
    "fixedSupply",
    supply,
    "",
    "MICRO_SCM",
    req._id,
  );
  await t.edit("requests", req._id, { status: "completed", approval: t.tx });
}
export async function snapshot(
  t: Tx,
  before: Vault,
  after: Vault,
  request: Row,
  reference: string,
) {
  const price = valuation(after);
  await t.add(
    "prices",
    t.tx,
    wire({
      previous: valuation(before),
      price,
      ...after,
      request: request._id,
      reference,
      reason: t.reason,
      kind: request.kind,
      contribution: request.kind === "reserve" ? request.amount : "0",
      released: request.kind === "conversion" ? request.tokens : "0",
      redeemed: request.kind === "redemption" ? request.tokens : "0",
    }),
  );
}
export const walletDefaults = {
  active: "0",
  locked: "0",
  received: "0",
  redeemed: "0",
  cost: "0",
  realized: "0",
};
export async function wallet(t: Tx, member: string) {
  const r = await t.get("wallets", member);
  return { ...walletDefaults, ...r };
}
