import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../plugins/bistro-crew/scripts/check-copy.mjs', import.meta.url));
const FIXTURE = fileURLToPath(new URL('./fixtures/pocket-tab/marketing', import.meta.url));
const TEMPLATES = fileURLToPath(new URL('../plugins/bistro-crew/skills/init/templates', import.meta.url));
const VIETNAMESE = fileURLToPath(new URL('../plugins/bistro-crew/skills/init/banned-phrases/vietnamese.md', import.meta.url));
const CAMPAIGN = 'campaigns/2026-01-15-receipt-scan';
const FILES = {
  product: 'PRODUCT.md',
  icp: 'ICP.md',
  brand: 'BRAND.md',
  brief: `${CAMPAIGN}/brief.md`,
  landing: `${CAMPAIGN}/landing-page.md`,
  facebook: `${CAMPAIGN}/facebook-post.md`,
  claims: `${CAMPAIGN}/claims.md`,
};

const GROUP_POST = `# Bài đăng group

## Hook

Đi ăn chung mà chia đều thì người ăn salad trả tiền bò.

## Body

Mình làm Pocket Tab. Bạn quét hóa đơn rồi chọn món mình đã ăn.

## CTA

Mọi người dùng thử và góp ý giúp mình: https://pockettab.example
`;
const VIDEO = `# Video

## Hook

Bạn ăn salad mà phải trả tiền bò?

## Shot list

1. Hóa đơn trên bàn, 5 giây
2. Màn hình quét hóa đơn, 10 giây
3. Màn hình chọn món, 10 giây

## Voiceover

Quét hóa đơn, chọn món bạn đã ăn. Dùng thử ở link bên dưới.

## On-screen text

1. Chia đều?
2. Quét hóa đơn
3. Chọn món của bạn

## Caption

Ai ăn gì trả nấy. Dùng thử: https://pockettab.example
`;

let root;
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'bistro crew ')); // the space in the path is deliberate
});
after(() => rm(root, { recursive: true, force: true }));

const run = (...args) =>
  new Promise((done) => {
    execFile(process.execPath, [SCRIPT, ...args], (error, stdout, stderr) =>
      done({ code: error ? error.code : 0, stdout, stderr }),
    );
  });

const copyFixture = async () => {
  const marketing = join(await mkdtemp(join(root, 'case ')), 'marketing');
  await cp(FIXTURE, marketing, { recursive: true });
  return marketing;
};

const edit = async (marketing, file, from, to) => {
  const path = join(marketing, FILES[file]);
  const text = (await readFile(path, 'utf8')).replaceAll('\r\n', '\n');
  assert.ok(text.includes(from), `fixture ${file} should contain "${from}"`);
  await writeFile(path, text.replace(from, () => to));
};

// A Vietnamese campaign that uses the two newer channels.
const vietnameseCampaign = async ({ group = GROUP_POST, video = VIDEO } = {}) => {
  const marketing = await copyFixture();
  const campaign = join(marketing, CAMPAIGN);
  await edit(marketing, 'brief', 'landing-page, facebook-post', 'facebook-group, short-video');
  await rm(join(marketing, FILES.landing));
  await rm(join(marketing, FILES.facebook));
  await writeFile(join(campaign, 'facebook-group.md'), group);
  await writeFile(join(campaign, 'short-video.md'), video);
  await writeFile(
    join(marketing, FILES.claims),
    `| Channel file | Exact text | ID |
| :--- | :--- | :--- |
| facebook-group.md | "Bạn quét hóa đơn rồi chọn món mình đã ăn." | F1 |
| short-video.md | "Quét hóa đơn, chọn món bạn đã ăn." | F1 |
`,
  );
  await writeFile(join(marketing, FILES.brand), `## Banned phrases\n\n${await readFile(VIETNAMESE, 'utf8')}`);
  return campaign;
};

// Each case is [name, edits as [file, from, to], exact expected output lines].
const failures = [
  ['headline over the limit', [['landing', "Stop paying for steak you didn't eat", 'a'.repeat(71)]],
    ['landing-page.md: section "Headline" has 71 characters, limit 70']],
  ['whole post over the limit', [['facebook', '## Body\n\n', `## Body\n\n${'a'.repeat(400)}\n\n`]],
    ['facebook-post.md: whole text has 573 characters, limit 500']],
  ['too few benefits', [['landing', '\n- **Start from', ' **Start from']],
    ['landing-page.md: section "Benefits" has 2 list items, expected 3 to 5']],
  ['banned phrase in another case', [['facebook', 'Why split', 'A Game-Changer. Why split']],
    ['facebook-post.md: banned phrase "game-changer"']],
  ['banned phrase across a line wrap, with a curly apostrophe',
    [['landing', 'You had the salad.', 'In today’s\nfast-paced world, you had the salad.']],
    ['landing-page.md: banned phrase "in today\'s fast-paced world"']],
  ['missing section', [['facebook', '## CTA\n\n', '']],
    ['facebook-post.md: section "CTA" is missing or empty']],
  ['empty section', [['landing', 'Join the beta: https://pockettab.example', '']],
    ['landing-page.md: section "CTA" is missing or empty']],
  ['unexpected section', [['facebook', '## CTA', '## Bonus\n\nMore.\n\n## CTA']],
    ['facebook-post.md: unexpected section "Bonus"']],
  ['repeated section', [['facebook', '## CTA', '## Hook\n\nAgain.\n\n## CTA']],
    ['facebook-post.md: section "Hook" appears 2 times']],
  ['text outside a section', [['facebook', '# Facebook post\n', '# Facebook post\n\nTrusted by banks.\n']],
    ['facebook-post.md: text outside a section: "Trusted by banks."']],
  ['placeholder in copy', [['landing', 'It is free during the beta.', 'It is free during the beta. [..]']],
    ['landing-page.md: placeholder left in "It is free during the beta. [..]"']],
  ['placeholder in the brief', [['brief', 'Get beta users', '[..]']],
    ['brief.md: placeholder left in "- **Goal:** [..]"']],
  ['claim text not in the copy', [['facebook', 'pay only for that', 'pay your part']],
    ['claims.md: text not found in facebook-post.md: "Scan the receipt, tap what you ate, and pay only for that."']],
  ['claim text only in a comment', [['landing', 'It is free during the beta.', 'Ask us. <!-- It is free during the beta. -->']],
    ['claims.md: text not found in landing-page.md: "It is free during the beta."']],
  ['claim for a file outside the campaign', [['claims', '`facebook-post.md`', '`tweet.md`']],
    ['claims.md: "tweet.md" is not a channel file in this campaign']],
  ['unknown ID', [['claims', '| X1 |', '| X9 |']],
    ['claims.md: unknown ID X9 for "It is free during the beta."']],
  ['missing ID', [['claims', '| X1 |', '| |']],
    ['claims.md: no ID for "It is free during the beta."']],
  ['unconfirmed feature', [['claims', '| X1 |', '| F4 |']],
    ['claims.md: F4 is not confirmed in PRODUCT.md, used for "It is free during the beta."']],
  ['unconfirmed fact', [['claims', '| X1 |', '| X2 |']],
    ['claims.md: X2 is not confirmed in PRODUCT.md, used for "It is free during the beta."']],
  ['planned feature', [['claims', '| X1 |', '| F3 |']],
    ['claims.md: F3 has status "planned", not live or beta, used for "It is free during the beta."']],
  ['one bad ID among several', [['claims', '| X1 |', '| X1, F3 |']],
    ['claims.md: F3 has status "planned", not live or beta, used for "It is free during the beta."']],
  ['unknown user phrase', [['claims', '| X1 |', '| Q2 |']],
    ['claims.md: unknown ID Q2 for "It is free during the beta."']],
  ['feature ID smuggled in through ICP.md', [['icp', '| Q1 |', '| F9 |'], ['claims', '| X1 |', '| F9 |']],
    ['ICP.md: phrase ID "F9" must look like Q1', 'claims.md: unknown ID F9 for "It is free during the beta."']],
  ['duplicate ID in PRODUCT.md', [['product', '| F4 |', '| F3 |']],
    ['PRODUCT.md: ID F3 is used more than once']],
  ['claims file without a usable table', [['claims', 'Exact text', 'Text']],
    ['claims.md: no table with the columns Channel file, Exact text, and ID']],
  ['no banned phrases section', [['brand', '## Banned phrases', '## Words']],
    ['BRAND.md: no "## Banned phrases" section']],
  ['unknown channel', [['brief', 'landing-page, facebook-post', 'landing-page, facebook-post, tiktok']],
    ['brief.md: unknown channel "tiktok" (known: landing-page, facebook-post, facebook-group, short-video)']],
];

describe('check-copy', { concurrency: 4 }, () => {
  test('passes the valid campaign', async () => {
    const result = await run(join(await copyFixture(), CAMPAIGN));
    assert.deepEqual(result, { code: 0, stdout: 'OK: landing-page, facebook-post\n', stderr: '' });
  });

  for (const eol of ['\r\n', '\n']) {
    test(`passes with ${JSON.stringify(eol)} line endings`, async () => {
      const marketing = await copyFixture();
      for (const file of Object.values(FILES)) {
        const path = join(marketing, file);
        await writeFile(path, (await readFile(path, 'utf8')).replace(/\r?\n/g, eol));
      }
      assert.equal((await run(join(marketing, CAMPAIGN))).stdout, 'OK: landing-page, facebook-post\n');
    });
  }

  test('allows a headline at the limit, counting an emoji as one character', async () => {
    const marketing = await copyFixture();
    await edit(marketing, 'landing', "Stop paying for steak you didn't eat", `${'a'.repeat(69)}👨‍👩‍👧`);
    assert.equal((await run(join(marketing, CAMPAIGN))).code, 0);
  });

  test('accepts a user phrase ID from ICP.md', async () => {
    const marketing = await copyFixture();
    await edit(marketing, 'claims', '| X1 |', '| X1, Q1 |');
    assert.equal((await run(join(marketing, CAMPAIGN))).code, 0);
  });

  test('does not match a banned phrase inside a longer word', async () => {
    const marketing = await copyFixture();
    await edit(marketing, 'landing', 'You had the salad.', 'You split it seamlessly. You had the salad.');
    assert.equal((await run(join(marketing, CAMPAIGN))).code, 0);
  });

  for (const [name, edits, expected] of failures) {
    test(`fails: ${name}`, async () => {
      const marketing = await copyFixture();
      for (const change of edits) await edit(marketing, ...change);
      const result = await run(join(marketing, CAMPAIGN));
      assert.deepEqual(result.stdout.trim().split('\n'), expected);
      assert.equal(result.code, 1);
    });
  }

  for (const file of Object.values(FILES)) {
    test(`fails: ${file} is missing`, async () => {
      const marketing = await copyFixture();
      await rm(join(marketing, file));
      const result = await run(join(marketing, CAMPAIGN));
      assert.equal(result.code, 1);
      assert.ok(result.stdout.includes(`${file.split('/').at(-1)}: file is missing`), result.stdout);
    });
  }

  test('fails: a channel file that the brief does not list', async () => {
    const marketing = await copyFixture();
    await edit(marketing, 'brief', 'landing-page, facebook-post', 'landing-page');
    const result = await run(join(marketing, CAMPAIGN));
    assert.equal(result.code, 1);
    assert.ok(result.stdout.includes('facebook-post.md: file exists but the channel is not in the brief'));
  });

  test('passes a Vietnamese group post and video script', async () => {
    const result = await run(await vietnameseCampaign());
    assert.deepEqual(result, { code: 0, stdout: 'OK: facebook-group, short-video\n', stderr: '' });
  });

  test('matches claims when accents are encoded differently', async () => {
    const campaign = await vietnameseCampaign({ group: GROUP_POST.normalize('NFD'), video: VIDEO.normalize('NFD') });
    assert.equal((await run(campaign)).stdout, 'OK: facebook-group, short-video\n');
  });

  for (const form of ['NFC', 'NFD']) {
    test(`fails: Vietnamese banned phrase in ${form}`, async () => {
      const group = GROUP_POST.replace('Mình làm', 'Giải pháp toàn diện. Mình làm').normalize(form);
      const result = await run(await vietnameseCampaign({ group }));
      assert.equal(result.stdout, 'facebook-group.md: banned phrase "giải pháp toàn diện"\n');
      assert.equal(result.code, 1);
    });
  }

  test('fails: group post and video script over their limits', async () => {
    const result = await run(
      await vietnameseCampaign({
        group: GROUP_POST.replace('Mình làm', `${'ă'.repeat(900)} Mình làm`),
        video: VIDEO.replace('3. Màn hình chọn món, 10 giây\n', '').replace('Dùng thử ở link', `${'ă'.repeat(450)} link`),
      }),
    );
    assert.equal(result.code, 1);
    assert.match(result.stdout, /facebook-group\.md: whole text has \d+ characters, limit 900/);
    assert.match(result.stdout, /short-video\.md: section "Shot list" has 2 list items, expected 3 to 6/);
    assert.match(result.stdout, /short-video\.md: section "Voiceover" has \d+ characters, limit 450/);
  });

  test('exits 2 without a valid folder', async () => {
    assert.equal((await run()).code, 2);
    assert.equal((await run(join(root, 'nope'))).code, 2);
  });

  test('reads the files that init creates', async () => {
    const marketing = await copyFixture();
    for (const file of await readdir(TEMPLATES)) await cp(join(TEMPLATES, file), join(marketing, file));
    await edit(marketing, 'facebook', 'Why split', 'Supercharge it. Why split');
    const { stdout } = await run(join(marketing, CAMPAIGN));
    assert.ok(stdout.includes('facebook-post.md: banned phrase "supercharge"'), stdout);
    assert.ok(stdout.includes('claims.md: F1 is not confirmed in PRODUCT.md'), stdout);
    assert.ok(stdout.includes('claims.md: X1 is not confirmed in PRODUCT.md'), stdout);
  });
});
