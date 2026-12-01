const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const src = fs.readFileSync('src/backend/tracker_cleanup.ts','utf8');
const compiled = ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const exportsObject = {};
new Function('exports',compiled)(exportsObject);
const {planHistoricalTrackerCleanup} = exportsObject;

const sim = n => `\n<tracker data-tag='x' type="sim">{ "n": ${n} }</tracker>\n`;
const msg = (id, n, role='assistant') => ({id,role,index_in_chat:n,content:`Narration ${n} before.`+sim(n)+`After ${n}.<scenario>keep</scenario>`,swipes:[`Narration ${n} before.`+sim(n)+`After ${n}.<scenario>keep</scenario>`],swipe_id:0});
const messages = Array.from({length:24},(_,i)=>msg('a'+i,i));
messages.splice(3,0,msg('user',999,'user'));
messages[4].swipes.push('Another variant'+sim(404)+' <other>unchanged</other>');
let plan = planHistoricalTrackerCleanup(messages,5);
assert.equal(plan.containing,24);
assert.equal(plan.messages,19);
assert.equal(plan.retained,5);
assert.equal(plan.blocks,20); // 19 active blocks plus 1 inactive swipe
assert.ok(plan.updates.every(u=>u.content.includes('<scenario>keep</scenario>')));
assert.ok(plan.updates.every(u=>!u.content.includes('<tracker')));
assert.ok(plan.updates.find(u=>u.id==='a3').swipes[1].includes('<other>unchanged</other>'));
assert.equal(plan.updates.some(u=>u.id==='a23'),false);
assert.equal(plan.updates.some(u=>u.id==='user'),false);
assert.deepEqual(planHistoricalTrackerCleanup(messages,5),plan); // preview must be deterministic
assert.equal(planHistoricalTrackerCleanup(messages.slice(-5),5).blocks,0);
const unrelated = [{id:'x',role:'assistant',index_in_chat:1,content:'<tracker type="other">unrelated</tracker>',swipes:[],swipe_id:0}];
assert.equal(planHistoricalTrackerCleanup(unrelated,1).blocks,0);
assert.throws(()=>planHistoricalTrackerCleanup(messages,16),RangeError);
console.log('PASS tracker cleanup planner: retention, 24-message simulation, inactive swipes, non-SimTracker XML, user preservation, idempotent planning.');
