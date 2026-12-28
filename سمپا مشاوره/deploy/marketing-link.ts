import { campaignLink } from "../marketingCampaign";
const [source,campaign,destination]=process.argv.slice(2);
if (!source || !campaign || !destination) {
  console.error("Usage: npm run marketing:link -- <source> <campaign> <public-path>");
  process.exitCode=2;
} else {
  try { console.log(campaignLink(source,campaign,destination)); }
  catch(e) { console.error((e as Error).message); process.exitCode=1; }
}
