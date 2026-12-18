import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync, cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
assert(!args.length || (args.length === 2 && args[0] === '--out' && args[1]),
    'Usage: node scripts/receipts.mjs [--out NEW_DIRECTORY]');
const output = args.length ? resolve(args[1]) : null;
const rules = ['amount-roles', 'deducted-fee', 'separate-fee', 'estimate-certainty',
    'asset-units', 'decimal-place', 'evidence-gap'].map((slug, i) => ({
    slug, query: slug.replaceAll('-', ' '), source: 'skills/' + slug + '/SKILL.md', ruleId: 'R0' + (i + 1)
}));
const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const write = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const sha256 = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const work = mkdtempSync(join(tmpdir(), 'fee-lens-'));
const result = join(work, 'result');
const image = join(result, 'image');
const pack = join(image, 'skills.v5');
const proof = join(result, 'proof');
const config = join(work, 'mount.json');
const env = {HOME: work, USERPROFILE: work, GROK_HOME: join(work, 'empty'),
    TMPDIR: work, TMP: work, TEMP: work, TZ: 'UTC', LANG: 'C.UTF-8'};
if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;

const bin = (name, file) => join(root, 'node_modules', '@knolo', name, 'bin', file + '.mjs');
const cli = bin('cli', 'knolo');
const box = bin('box', 'knolo-box');
const mcp = bin('mcp', 'knolo-mcp');
const opts = {cwd: work, env, windowsHide: true};
const run = (...argv) => execFileSync(process.execPath, argv, {
    ...opts, timeout: 30000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']
});

function build() {
    // Stage exactly seven UTF-8 files. Box never needs the contributor's home.
    for (const {source, ruleId, slug} of rules) {
        const file = join(root, source);
        assert(lstatSync(file).isFile());
        assert(read(file).startsWith('# ' + ruleId + ' '), source);
        mkdirSync(join(work, 'skills', slug), {recursive: true});
        copyFileSync(file, join(work, source));
    }
    const boxPath = join(work, 'box');
    write(join(work, 'box.json'), {
        output: boxPath, grokHome: env.GROK_HOME, agents: ['publisher'], agentId: 'publisher',
        autoRebuild: false, scopes: {
            skills: {roots: [join(work, 'skills')]}, files: {roots: []},
            memory: {roots: []}, transcripts: {roots: []}
        }
    });
    run(box, 'build', '--config', 'box.json');
    const pins = json(join(boxPath, 'pins.json'));
    assert.deepEqual(Object.keys(pins.scopes), ['skills']);
    assert.deepEqual(pins.skipped, []);
    const {sha256: byteSha256, stateRoot} = pins.scopes.skills;
    run(box, 'export', '--config', 'box.json', '--out', 'export', '--license', 'Apache-2.0');
    const report = json(join(work, 'export', 'export-report.json'));
    assert(report.ok && !report.findings.length && !report.overrides.length);
    assert.equal(report.images[0].chunks, rules.length);
    mkdirSync(image, {recursive: true});
    mkdirSync(proof);
    copyFileSync(join(work, 'export', 'skills.v5'), pack);
    copyFileSync(join(boxPath, 'policy.json'), join(image, 'policy.json'));
    assert.equal(sha256(pack), byteSha256);
    const pin = {byteSha256, stateRoot};
    write(join(image, 'pin.json'), pin);
    run(cli, 'verify', pack);
    run(cli, 'mount', 'add', 'sha256:' + byteSha256, '--path', pack,
        '--policy', join(image, 'policy.json'), '--config', config,
        '--id', 'skills', '--agent', 'receiver', '--audit-dir', join(work, 'audit'));
    const [mount] = json(config).mounts;
    assert.equal(mount.principal, 'box:reader');
    assert.equal(mount.stateRoot, stateRoot);
    return pin;
}

async function queryRules(pin) {
    const server = spawn(process.execPath, [mcp, '--config', config], {
        ...opts, stdio: ['pipe', 'pipe', 'inherit'], timeout: 60000
    });
    const lines = createInterface({input: server.stdout})[Symbol.asyncIterator]();
    let id = 0;
    function send(message) {
        server.stdin.write(JSON.stringify({jsonrpc: '2.0', ...message}) + '\n');
    }
    async function request(method, params) {
        send({id: ++id, method, params});
        for (;;) {
            const {value, done} = await lines.next();
            assert(!done, 'Unexpected MCP shutdown');
            const response = JSON.parse(value);
            if (response.id !== id) continue;
            assert(!response.error && !response.result.isError, JSON.stringify(response));
            return response.result;
        }
    }
    const call = async (name, input) =>
        (await request('tools/call', {name, arguments: input})).structuredContent;
    const records = [];
    try {
        const protocolVersion = '2025-11-25';
        const init = await request('initialize', {protocolVersion, capabilities: {},
            clientInfo: {name: 'fee-lens', version: '1.0.0'}});
        assert.equal(init.protocolVersion, protocolVersion);
        send({method: 'notifications/initialized'});
        for (const rule of rules) {
            const search = await call('knolo_search', {query: rule.query, imageIds: ['skills']});
            const {imageId, objectId, stateRoot} = search.hits[0];
            assert.equal(imageId, 'skills');
            assert.equal(stateRoot, pin.stateRoot);
            const {content} = await call('knolo_get', {imageId, objectId, stateRoot});
            assert(content.startsWith('source: ' + rule.source + '\n'), rule.slug);
            assert(content.endsWith(read(join(work, rule.source)).replaceAll('\r\n', '\n').trim()), rule.slug);
            const {receiptId} = search.receipts[0];
            assert.match(receiptId, /^qr_[a-f0-9]{24}$/);
            records.push({...rule, objectId, stateRoot, receiptId});
        }
        return records;
    } finally {
        server.stdin.end();
        server.kill();
    }
}

function checkRuleMatch(receipt, record) {
    assert.deepEqual(
        {query: receipt.query, objectId: receipt.returned[0].objectId},
        {query: record.query, objectId: record.objectId}
    );
}

function checkReceipt(dir, record, pin, create) {
    const prefix = join(dir, record.slug);
    const bundle = prefix + '.receipt.json';
    const data = json(bundle);
    assert.deepEqual(data.pack, pin);
    assert.deepEqual(data.redacted, {caller: true});
    assert.equal(data.principal, 'box:reader');
    assert.equal(data.type, 'openclaw-knolo-query-v1');
    checkRuleMatch(data.receipt, record);
    assert.equal(data.receipt.match, 'all');
    assert.equal(data.receipt.authorization.allowedHits[0].objectId, record.objectId);
    assert.equal(data.receipt.queryResult.hits[0].objectId, record.objectId);
    assert.deepEqual(data.receipt.queryResult.plan.textQuery.terms.map(t => t.text), record.query.split(' '));
    const verify = run(cli, 'receipt', 'verify', bundle, '--pack', pack);
    const report = JSON.parse(verify);
    assert(report.ok && report.decision === 'allow' && report.redactedCaller);
    assert.equal(report.integrity, 'record-and-replay');
    const cite = run(cli, 'receipt', 'cite', bundle, '--pack', pack);
    const bundleSha256 = 'sha256-' + sha256(bundle);
    assert.deepEqual(JSON.parse(cite), {version: 'knolo-verified-answer-v1', bundleSha256, pack: pin});
    for (const [suffix, actual] of [['.verify.txt', verify], ['.cite.json', cite]]) {
        if (create) writeFileSync(prefix + suffix, actual);
        else assert.equal(read(prefix + suffix), actual);
    }
    return {...record, bundleSha256};
}

async function verify() {
    const pin = build();
    console.log('V5 image:', pin.byteSha256, pin.stateRoot);
    if (!output) {
        for (const file of ['skills.v5', 'policy.json', 'pin.json']) {
            assert.equal(sha256(join(root, 'image', file)), sha256(join(image, file)), file);
        }
    }
    const fresh = [], published = [];
    const records = await queryRules(pin);
    for (const {receiptId, ...record} of records) {
        const bundle = join(proof, record.slug + '.receipt.json');
        run(cli, 'receipt', 'export', receiptId, '--config', config, '--redact', '--out', bundle);
        fresh.push(checkReceipt(proof, record, pin, true));
        if (!output) published.push(checkReceipt(join(root, 'proof'), record, pin, false));
        console.log(record.ruleId, record.query, 'OK');
    }
    write(join(proof, 'index.json'), fresh);
    if (!output) {
        assert.deepEqual(json(join(root, 'proof', 'index.json')), published);
        // Both saved receipts passed CLI verification. Now try citing R02 for R03.
        const deducted = published.find(r => r.ruleId === 'R02');
        const separate = published.find(r => r.ruleId === 'R03');
        const {receipt} = json(join(root, 'proof', deducted.slug + '.receipt.json'));
        assert.throws(() => checkRuleMatch(receipt, separate), {
            code: 'ERR_ASSERTION',
            actual: {query: 'deducted fee', objectId: deducted.objectId},
            expected: {query: 'separate fee', objectId: separate.objectId}
        });
        console.log('Fee Lens rejected a valid R02 receipt for R03 (query and object ID mismatch).');
    }

    const damaged = readFileSync(pack);
    damaged[damaged.length - 1] ^= 1;
    writeFileSync(join(work, 'changed.v5'), damaged);
    const first = join(proof, rules[0].slug + '.receipt.json');
    assert.throws(() => run(cli, 'receipt', 'verify', first, '--pack', 'changed.v5'),
        e => e.status === 1 && /digest|hash|sha256|match|invalid/i.test(String(e.stderr)));
    console.log('Modified image rejected.');
    if (output) {
        mkdirSync(output);
        cpSync(result, output, {recursive: true, force: false, errorOnExist: true});
    }
}

try {
    await verify();
} finally {
    rmSync(work, {recursive: true, force: true});
}
