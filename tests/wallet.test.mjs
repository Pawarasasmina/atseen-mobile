import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const load = async path => { const source = await readFile(new URL(path, import.meta.url), 'utf8'); const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText; return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`); };
const { api, setAccessTokenProvider } = await load('../src/services/api.ts');
const { walletRate, walletEntryUsd, validWalletPacks, creatorWalletEvents, walletReferralSummary } = await load('../src/utils/walletPresentation.ts');
test('wallet uses authenticated shared endpoints and financial command keys', async () => {
  const previous = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'owner');
  globalThis.fetch = async (url, options) => { calls.push({ path: new URL(url).pathname + new URL(url).search, options, body: options.body ? JSON.parse(options.body) : null }); return Response.json({ data: { wallet: { balance: 42 }, items: [] } }); };
  try {
    await api.getWallet(); await api.getWalletLedger(); await api.updateWalletLimit(50);
    await api.topUpWallet(10, 'retry-key'); await api.topUpWallet(10, 'retry-key'); await api.convertWalletIncome(50, 'convert-key');
    assert.deepEqual(calls.map(item => item.path), ['/api/wallet', '/api/wallet/ledger?page=1&limit=100', '/api/wallet/spending-limit', '/api/wallet/top-up', '/api/wallet/top-up', '/api/wallet/convert-income']);
    assert.deepEqual(calls[2].body, { monthlySpendingLimitUsd:50 });
    assert.deepEqual(calls[3].body, { packUsd:10, idempotencyKey:'retry-key' });
    assert.deepEqual(calls[3].body, calls[4].body);
    assert.deepEqual(calls[5].body, { starsAmount:50, idempotencyKey:'convert-key' });
    assert.ok(calls.every(item => item.options.headers.Authorization === 'Bearer owner'));
    globalThis.fetch = async () => Response.json({ message:'Creator earnings are withdrawal-only', code:'INCOME_CONVERSION_DISABLED' }, { status:410 });
    await assert.rejects(api.convertWalletIncome(50, 'convert-key'), error => error.code === 'INCOME_CONVERSION_DISABLED');
  } finally { globalThis.fetch = previous; setAccessTokenProvider(null); }
});
test('wallet amounts use configured rates and stored ledger dollars', () => {
  assert.equal(walletRate(0), null); assert.equal(walletRate(12), 12);
  assert.equal(walletEntryUsd({ starsChange:100, usdAmount:3.25 }, 10), 3.25);
  assert.equal(walletEntryUsd({ starsChange:-100, metadata:{usdAmount:4.5} }, 10), 4.5);
  assert.equal(walletEntryUsd({ starsChange:-100 }, 10), 10);
  assert.equal(walletEntryUsd({ starsChange:100 }, null), null);
  assert.equal(validWalletPacks([{usd:5, stars:50}, {usd:0,stars:10}, {usd:5,stars:1.5}]).length, 1);
  assert.ok(creatorWalletEvents.has('CHAT_GIFT_EARNING'));
  assert.ok(!creatorWalletEvents.has('WALLET_TOPUP_CREDIT'));
});

test('top-up catalogue preserves server totals, tax, bonuses and badges', () => {
  const valid = { usd: 50, stars: 500, bonusStars: 25, totalUsd: 52.5, taxUsd: 2.5, badge: 'popular' };
  const packs = validWalletPacks([valid, { ...valid, totalUsd:NaN }, { ...valid, taxUsd:-1 }, { ...valid, bonusStars:1.5 }]);
  assert.deepEqual(packs, [valid]);
  assert.equal(packs[0].stars + packs[0].bonusStars, 525);
  assert.equal(packs[0].totalUsd, 52.5);
});

test('monthly limit saves Off as zero and surfaces rejected changes', async () => {
  const previous = globalThis.fetch;
  setAccessTokenProvider(() => 'owner');
  let payload;
  globalThis.fetch = async (_url, options) => { payload = JSON.parse(options.body); return Response.json({ data: { monthlySpendingLimitUsd: 0 } }); };
  try {
    assert.deepEqual(await api.updateWalletLimit(0), { monthlySpendingLimitUsd: 0 });
    assert.deepEqual(payload, { monthlySpendingLimitUsd: 0 });
    globalThis.fetch = async () => Response.json({ message:'Choose a monthly limit between $0 and $1,000', code:'INVALID_SPENDING_LIMIT' }, { status:400 });
    await assert.rejects(api.updateWalletLimit(1001), error => error.code === 'INVALID_SPENDING_LIMIT');
  } finally { globalThis.fetch = previous; setAccessTokenProvider(null); }
});

test('referral card remains useful for zero earnings and unavailable summaries', () => {
  assert.deepEqual(walletReferralSummary({ creators: 2, thisMonthUsd: 86 }), { detail:'2 creators \u00b7 this month', amount:'+$86.00' });
  assert.equal(walletReferralSummary({ creators: 1, thisMonthUsd: 5 }).detail, '1 creator \u00b7 this month');
  assert.deepEqual(walletReferralSummary({ creators: 0, thisMonthUsd: 0 }), { detail:'No settled creator referrals this month', amount:'+$0.00' });
  assert.equal(walletReferralSummary().amount, '\u2014');
  assert.equal(walletReferralSummary({ creators: 2, thisMonthUsd: NaN }).amount, '\u2014');
});
