const fs = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
  const source = fs.readFileSync('dist/frontend.js', 'utf8');
  const backend = fs.readFileSync('dist/backend.js', 'utf8');
  // The host scanner examines the shipped JS, not merely the TypeScript source.
  assert(!/crypto\s*\.\s*randomUUID/.test(source), 'Blocked UUID API found in frontend bundle');
  assert(!/crypto\s*\.\s*randomUUID/.test(backend), 'Blocked UUID API found in backend bundle');

  // Expose the request helper for this test without changing the shipped bundle.
  const testingModule = source.replace(
    'return __require("src/frontend.ts");',
    'return {...__require("src/frontend.ts"), __testToBackendPromise: __require("src/frontend/handoffs.ts").toBackendPromise};'
  ) + '\nexport const __testToBackendPromise = __entry.__testToBackendPromise;\n';
  assert.notEqual(testingModule, source, 'Failed to expose test helper');
  const frontend = await import('data:text/javascript;base64,' + Buffer.from(testingModule).toString('base64'));
  const expectedId = '12345678-1234-4234-8234-123456789abc';
  let uuidCalls = 0;
  let outbound;
  const ctx = {
    uuid: {v4() {uuidCalls++; return expectedId;}},
    sendToBackend(payload) { outbound = payload; },
  };
  const payload = {op:'tracker_preview', args: {chat_id:'active'}};
  const request = frontend.__testToBackendPromise(ctx, payload);
  assert.equal(uuidCalls, 1, 'Lumiverse UUID helper called once');
  assert.equal(outbound.request_id, expectedId, 'Outgoing request uses Lumiverse UUID');
  assert.equal(frontend.pendingRequests[expectedId] !== undefined, true, 'Request registered');
  frontend.pendingRequests[expectedId].resolve({success:true});
  assert.deepEqual(await request, {success:true});
  assert.equal(frontend.pendingRequests[expectedId], undefined, 'Request removed after response');
  console.log('PASS frontend UUID: ctx.uuid.v4 used; request/response lifecycle intact; no blocked UUID APIs in dist.');
})().catch(err => { console.error(err); process.exitCode = 1; });
