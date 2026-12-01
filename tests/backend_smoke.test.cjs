const fs = require('node:fs');
const assert = require('node:assert/strict');
const sim = n => `<tracker type="sim">{${n}}</tracker>`;
const messages = Array.from({length:24},(_,i)=>({
  id:'a'+i,role:'assistant',index_in_chat:i,swipe_id:0,
  content:`hello ${i}\n${sim(i)}\nbye ${i}`,swipes:[`hello ${i}\n${sim(i)}\nbye ${i}`],swipe_dates:[123]
}));
messages.splice(2,0,{id:'user',role:'user',index_in_chat:2,swipe_id:0,content:`USER ${sim('U')}`,swipes:[],swipe_dates:[]});
let frontendHandler;
const outbound=[];
const writes=[];
globalThis.spindle={
  onFrontendMessage(cb){frontendHandler=cb;},
  on(){return ()=>{};},
  sendToFrontend(response){outbound.push(response);},
  permissions:{has(){return true;},onDenied(){},onChanged(){}},
  chats:{getActive:async()=>({id:'active'}),get:async()=>({id:'active',metadata:{}})},
  chat:{getMessages:async()=>structuredClone(messages),updateMessage:async(_chat,id,patch)=>{
    writes.push({id,patch});
    const m=messages.find(x=>x.id===id);
    if (!m) throw Error('Bad message');
    Object.assign(m,patch);
  }}
};
(async()=>{
 const code=fs.readFileSync('dist/backend.js','utf8');
 const api=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 api.userSettingsBE.tracker_cleanup_enabled=true;
 api.userSettingsBE.tracker_cleanup_retain=5;
 await frontendHandler({op:'tracker_preview',request_id:'preview',args:{chat_id:'active'}},'user1');
 const preview=outbound.find(r=>r.request_id==='preview');
 assert(preview, 'Preview returned response');
 assert.equal(preview.data.success,true);
 assert.equal(preview.data.blocks,19);
 assert.equal(preview.data.messages,19);
 assert.equal(writes.length,0, 'Preview made no changes');
 await frontendHandler({op:'tracker_clean',request_id:'clean',args:{chat_id:'active'}},'user1');
 const result=outbound.find(r=>r.request_id==='clean');
 assert.equal(result.data.success,true);
 assert.equal(result.data.blocks,19);
 assert.equal(writes.length,20, '19 updates + 1 final rebuild');
 assert(messages.slice(0,-5).filter(m=>m.role==='assistant').every(m=>!m.content.includes('<tracker')));
 assert(messages.filter(m=>m.role==='assistant').slice(-5).every(m=>m.content.includes('<tracker')));
 assert(messages.find(m=>m.id==='user').content.includes('<tracker'));
 assert(messages.every(m=>m.role!=='assistant'||m.content.includes('hello ')));
 await frontendHandler({op:'tracker_preview',request_id:'preview2',args:{chat_id:'active'}},'user1');
 assert.equal(outbound.find(r=>r.request_id==='preview2').data.messages,0);
 console.log('PASS backend integration: 0 preview writes, 19 historical updates, five retained, user untouched, idempotence.');
})().catch(e=>{console.error(e);process.exitCode=1});
