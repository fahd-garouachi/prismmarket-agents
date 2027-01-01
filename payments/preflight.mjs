#!/usr/bin/env node
// Node 22+. Public metadata only. No account, payment, credential or Actor API calls beyond GET metadata.
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const ACTORS = {
  dealtruth: '97gZCZsoJIXy7FtlU',
  pricewatch: 'b5nCEp5DCnoPqKvNi',
  productmatch: 'BVcO2xsKJZJfeyqZd',
};
const PROTOCOLS = ['x402', 'mpp', 'skyfire'];
const AGI = 'https://agi.apify.com';
const metadataUrl = tool => 'https://api.apify.com/v2/actors/cozy_upgrade~prismmarket-' + tool;
const usd = cents => (cents / 100).toFixed(2);
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };

function cents(input) {
  requireThat(typeof input === 'string' && /^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/.test(input),
    'Use a nonnegative USD amount with at most two decimals, e.g. 0.50.');
  const [whole, fraction = ''] = input.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

function parse(argv) {
  const options = Object.fromEntries(['tool', 'rows', 'budget-usd', 'prepaid-usd', 'protocol']
    .map(name => [name, { type: 'string' }]));
  let parsed;
  try { parsed = parseArgs({ args: argv, options, tokens: true }); }
  catch { throw new Error('Invalid arguments. See AGENTS.md for the supported options.'); }
  const { values, tokens } = parsed;
  requireThat(tokens.length === Object.keys(values).length, 'Supply each option only once.');
  const tool = values.tool ?? 'all';
  requireThat(tool === 'all' || Object.hasOwn(ACTORS, tool), 'Choose all, dealtruth, pricewatch or productmatch.');
  const rows = values.rows ?? '1';
  requireThat(/^(?:[1-9]|[1-4]\d|50)$/.test(rows), 'Choose 1 to 50 rows per Actor.');
  const budget = values['budget-usd'] === undefined ? null : cents(values['budget-usd']);
  const prepaid = values['prepaid-usd'] === undefined ? null : cents(values['prepaid-usd']);
  const protocol = values.protocol;
  if (prepaid !== null || protocol !== undefined) {
    requireThat(budget !== null && prepaid !== null && PROTOCOLS.includes(protocol),
      'To preview funding, set --budget-usd, --prepaid-usd and --protocol x402, mpp or skyfire.');
    requireThat(prepaid >= 100, 'Apify AGI requires at least USD 1.00 of prepaid credit.');
  }
  return { tools: tool === 'all' ? Object.keys(ACTORS) : [tool], rows: Number(rows), budget, prepaid, protocol };
}

async function publicJson(url, request) {
  const response = await request(url, {
    method: 'GET', redirect: 'error', credentials: 'omit',
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000),
  });
  requireThat(response.ok, 'Public metadata unavailable at ' + url + ' (HTTP ' + response.status + ').');
  return response.json();
}

function verifyActor(tool, data, now, rows) {
  const slug = 'cozy_upgrade/prismmarket-' + tool;
  const check = (ok, problem) => requireThat(ok, slug + ' — ' + problem);
  check(data?.id === ACTORS[tool] && data.username + '/' + data.name === slug, 'Actor identity changed.');
  check(data.isPublic === true && data.isDeprecated === false, 'Actor must be public and active.');
  check(data.actorPermissionLevel === 'LIMITED_PERMISSIONS', 'Limited permissions required.');
  // Fail closed on new schedules, tiered prices, platform surcharges or extra events.
  check(Array.isArray(data.pricingInfos) && data.pricingInfos.length === 1,
    'Unexpected pricing history or pending change. Review the current price.');
  const p = data.pricingInfos[0];
  check(p?.pricingModel === 'PAY_PER_EVENT' && Date.parse(p.startedAt) <= now && p.endedAt == null,
    'Expected a current pay-per-event tariff.');
  check((p.isPPEPlatformUsagePaidByUser ?? false) === false && p.minimalMaxTotalChargeUsd === 0.01,
    'Platform usage terms or the minimum run limit changed.');
  const events = p.pricingPerEvent?.actorChargeEvents;
  const event = events?.['valid-result'];
  check(event?.eventPriceUsd === 0.01 && event.eventTieredPricingUsd == null &&
    event.isOneTimeEvent === false && event.isPrimaryEvent === true && Object.keys(events).length === 1,
    'Expected only valid-result at USD 0.01 per successful row.');
  return {
    tool, slug, actorId: ACTORS[tool], metadataUrl: metadataUrl(tool), isPublic: true,
    isListed: typeof data.isListed === 'boolean' ? data.isListed : null,
    permissions: data.actorPermissionLevel, event: 'valid-result', eventPriceUsd: '0.01',
    rows, maxTotalChargeUsd: usd(rows),
  };
}

export async function preflight(argv = [], request = globalThis.fetch) {
  const { tools, rows, budget, prepaid, protocol } = parse(argv);
  const [directory, ...actors] = await Promise.all([AGI + '/protocols', ...tools.map(metadataUrl)]
    .map(url => publicJson(url, request)));
  const now = Date.now();
  const runs = actors.map((response, i) => verifyActor(tools[i], response?.data, now, rows));
  const protocols = PROTOCOLS.filter(name => Array.isArray(directory?.protocols) &&
    directory.protocols.some(p => p?.name === name));
  requireThat(protocols.length > 0, 'No supported prepaid protocol reported by Apify AGI.');
  const total = rows * tools.length; // Exactly one US cent per validated event.
  requireThat(budget == null || budget >= total, 'Run estimate exceeds --budget-usd. Required USD ' + usd(total) + '.');
  const output = {
    ok: true, mode: 'metadata-only', authorizedToSpend: false, checkedAt: new Date(now).toISOString(),
    currency: 'USD', runs, estimatedMaxRunChargesUsd: usd(total), budgetUsd: budget === null ? null : usd(budget),
    prepaid: {
      protocols, directory: AGI + '/protocols', instructions: AGI + '/AGENTS.md',
      minimumUsd: '1.00', expiresAfterDays: 14, unusedCreditRefundable: false,
      minimumForPlannedRunsUsd: usd(Math.max(100, total)),
    },
  };
  if (protocol !== undefined) {
    requireThat(protocols.includes(protocol), 'Selected protocol is unavailable on Apify AGI.');
    requireThat(prepaid >= total, 'Prepaid credit would not cover all planned rows.');
    output.fundingPreview = {
      protocol, approval: 'buyer-preauthorized-wallet-only', amountUsd: usd(prepaid),
      feesAndTaxesIncluded: false, creditAfterMaxChargesUsd: usd(prepaid - total),
      challengeTemplate: {
        method: 'GET', origin: AGI, path: '/protocols/' + protocol + '/prepaid-tokens',
        query: { amount: usd(prepaid), currency: 'usd' }, expectedStatusWithoutPayment: 402,
      },
    };
  }
  return output;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(await preflight(process.argv.slice(2)), null, 2));
  } catch (error) {
    console.log(JSON.stringify({ ok: false, mode: 'metadata-only', authorizedToSpend: false, error: error.message }));
    process.exitCode = 1;
  }
}
