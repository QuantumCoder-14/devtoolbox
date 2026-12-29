// Run: node tests/test.js
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/\/\/ <<CORE([\s\S]*?)\/\/ CORE>>/);
if (!m) { console.error('CORE block not found'); process.exit(1); }
const api = new Function(m[1] + '; return {parseJson,formatJson,minifyJson,jsonStats,encodeBase64,decodeBase64,isProbablyBase64,encodeUrlComponent,decodeUrlComponent,encodeUri,decodeJwt,parseTime,relativeTime};')();
let fails = 0;
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fails++; console.log(`FAIL ${n}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); } };

// JSON
eq('valid json', api.parseJson('{"a":1}').ok, true);
const bad = api.parseJson('{"a":1,}');
eq('invalid json flagged', bad.ok, false);
eq('error has a position', typeof bad.error, 'string');
eq('format 2 spaces', api.formatJson('{"a":1}', '2').value, '{\n  "a": 1\n}');
eq('format tab', api.formatJson('{"a":1}', 'tab').value, '{\n\t"a": 1\n}');
eq('minify', api.minifyJson('{ "a" : 1 }').value, '{"a":1}');
eq('minify invalid', api.minifyJson('nope').ok, false);
eq('stats keys', api.jsonStats({a:1,b:{c:2}}).keys, 3);
eq('stats depth', api.jsonStats({a:{b:{c:1}}}).depth, 4);

// Base64
eq('b64 round trip', api.decodeBase64(api.encodeBase64('hello world')), 'hello world');
eq('b64 unicode', api.decodeBase64(api.encodeBase64('नमस्ते 🎉')), 'नमस्ते 🎉');
eq('b64 known value', api.encodeBase64('Man'), 'TWFu');
eq('b64 detector yes', api.isProbablyBase64('TWFu'), true);
eq('b64 detector no', api.isProbablyBase64('not base64!'), false);
eq('b64 empty', api.encodeBase64(''), '');

// URL
eq('encode component', api.encodeUrlComponent('a b&c'), 'a%20b%26c');
eq('decode component', api.decodeUrlComponent('a%20b%26c'), 'a b&c');
eq('decode plus as space', api.decodeUrlComponent('a+b'), 'a b');
eq('encodeUri keeps slashes', api.encodeUri('https://a.com/p q'), 'https://a.com/p%20q');


// ---------- JWT ----------
const b64u = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const NOW = 1700000000;
const liveToken = b64u({alg:'HS256',typ:'JWT'}) + '.' + b64u({sub:'1234', name:'Sid', exp: NOW + 3600, iat: NOW}) + '.sig';
const deadToken = b64u({alg:'HS256',typ:'JWT'}) + '.' + b64u({sub:'1234', exp: NOW - 10}) + '.sig';
const noSig = b64u({alg:'none',typ:'JWT'}) + '.' + b64u({sub:'1'}) + '.';

const j1 = api.decodeJwt(liveToken, NOW);
eq('jwt: decodes header', j1.header.alg, 'HS256');
eq('jwt: decodes payload', j1.payload.sub, '1234');
eq('jwt: algorithm reported', j1.algorithm, 'HS256');
eq('jwt: not expired', j1.expired, false);
eq('jwt: expiry counted down', j1.expiresInSeconds, 3600);
eq('jwt: signature present', j1.hasSignature, true);

const j2 = api.decodeJwt(deadToken, NOW);
eq('jwt: expired detected', j2.expired, true);
const j3 = api.decodeJwt(noSig, NOW);
eq('jwt: unsigned flagged', j3.hasSignature, false);
eq('jwt: alg none reported', j3.algorithm, 'none');
eq('jwt: two parts rejected', api.decodeJwt('aaa.bbb').ok, false);
eq('jwt: garbage rejected', api.decodeJwt('not-a-jwt').ok, false);
eq('jwt: bad base64 json rejected', api.decodeJwt('aaaa.bbbb.cccc').ok, false);

// ---------- time ----------
const t1 = api.parseTime('1700000000');
eq('time: seconds', t1.unixSeconds, 1700000000);
eq('time: kind seconds', t1.kind, 'seconds');
const t2 = api.parseTime('1700000000000');
eq('time: milliseconds', t2.unixSeconds, 1700000000);
eq('time: kind milliseconds', t2.kind, 'milliseconds');
const t3 = api.parseTime('2023-11-14T22:13:20Z');
eq('time: iso string', t3.unixSeconds, 1700000000);
eq('time: garbage rejected', api.parseTime('hello world').ok, false);
eq('time: empty rejected', api.parseTime('').ok, false);
eq('time: relative past', api.relativeTime(new Date(1700000000000), 1700000000000 + 86400000), '1 day ago');
eq('time: relative future', api.relativeTime(new Date(1700000000000 + 3600000), 1700000000000), 'in 1 hour');
eq('time: relative now', api.relativeTime(new Date(1700000000000), 1700000000000), 'now');

console.log(fails ? `\n${fails} FAILURE(S)` : 'ALL DEVTOOLBOX TESTS PASSED');
process.exit(fails ? 1 : 0);
