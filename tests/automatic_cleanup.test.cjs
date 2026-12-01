const fs = require('node:fs');
const assert = require('node:assert/strict');
const listeners = new Map();
const toasts = [];
const errors = [];
const outbound = [];
const writes = [];
let frontendHandler;
let permission = true;
let activeChat = {id:'chat1', metadata:{}};
let metadataWrites = 0;
let messageReads = 0;
let failRead = false;
let blockRead;
const userId = 'user1';
const config = {enable_autoScrub:true, autoscrub_delay:100, tracker_cleanup_enabled:true,
    tracker_cleanup_auto:true, tracker_cleanup_retain:5, debug_mode:false};
function message(i) {
    const content = `Story ${i}<tracker type="sim">{"n":${i}}</tracker>`;
    return {id:'a'+i, role:'assistant', index_in_chat:i, swipe_id:0, content, swipes:[content], swipe_dates:[123]};
}
const messages = Array.from({length:24}, (_,i)=>message(i));
const assertUser = uid=>assert.equal(uid,userId,'operator-scoped API must receive the event user');
globalThis.spindle = {
    onFrontendMessage(cb){frontendHandler=cb;},
    on(event,cb){const list=listeners.get(event)||[];list.push(cb);listeners.set(event,list);return ()=>{};},
    sendToFrontend(payload,uid){assertUser(uid);outbound.push(payload);},
    permissions:{has(p){return p!=='generation'||permission;},onDenied(){},onChanged(){}},
    userStorage:{read:async(_name,uid)=>{assertUser(uid);return JSON.stringify(config);}},
    chats:{getActive:async uid=>{assertUser(uid);return activeChat;},
        get:async(id,uid)=>{assertUser(uid);assert.equal(id,activeChat.id);return structuredClone(activeChat);},
        update:async(id,patch,uid)=>{assertUser(uid);assert.equal(id,activeChat.id);metadataWrites++;Object.assign(activeChat,patch);return structuredClone(activeChat);}},
    chat:{getMessages:async id=>{assert.equal(id,activeChat.id);messageReads++;
        if(failRead)throw Error('synthetic chat read failure');
        if(blockRead)await blockRead;
        return structuredClone(messages);},
        updateMessage:async(id,msg,patch)=>{assert.equal(id,activeChat.id);writes.push({msg,patch});Object.assign(messages.find(m=>m.id===msg),patch);}},
    toast:{error:msg=>toasts.push(msg),info(){},warning(){}},
};
const tick = ()=>new Promise(resolve=>setImmediate(resolve));
const normal = {chatId:'chat1',generationType:'normal',error:null};
const emit = (payload=normal, uid=userId)=>Promise.all((listeners.get('GENERATION_ENDED')||[]).map(fn=>fn(payload,uid)));
(async()=>{
    const code=fs.readFileSync('dist/backend.js','utf8');
    const api=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
    const originalError = console.error;
    console.error = (...args)=>errors.push(args);
    try {
        permission=false;
        await api.checkAndCatchGenEvents(userId);
        assert.equal(listeners.get('GENERATION_ENDED')?.length||0,0);
        permission=true;
        await Promise.all(Array.from({length:20},()=>frontendHandler({op:'client_startup'},userId)));
        await tick();
        assert.equal(listeners.get('GENERATION_ENDED').length,1,'frontend startups must not accumulate listeners');
        assert.equal(api.userSettingsBE.tracker_cleanup_auto,true);
        assert.equal(api.userSettingsBE.debug_mode,false);
        // A single generation, with duplicate/reentrant deliveries while its work is pending.
        let release;
        blockRead=new Promise(resolve=>{release=resolve;});
        const first=emit();
        await tick();
        assert.equal(messageReads,1);
        await Promise.all(Array.from({length:19},()=>emit()));
        assert.equal(messageReads,1);
        assert.equal(metadataWrites,1,'swipe interval incremented once');
        release();blockRead=undefined;
        await first;
        assert.equal(writes.length,20,'19 tracker updates plus one rebuild');
        assert.equal(toasts.length,0,'no redundant error notifications');
        assert.equal(messages.filter(m=>m.content.includes('<tracker')).length,5);
        console.log('PASS repeated startup (20) and overlapping events (20): one listener, one cleanup, one interval increment, zero error toasts.');
        // Manual preview is already running; automatic cleanup must skip its lock without an error.
        blockRead=new Promise(resolve=>{release=resolve;});
        const manual=frontendHandler({op:'tracker_preview',request_id:'manual',args:{chat_id:'chat1'}},userId);
        await tick();
        await emit();
        assert.equal(toasts.length,0,'manual overlap is not an automatic failure');
        release();blockRead=undefined;
        await manual;
        assert.equal(outbound.find(x=>x.request_id==='manual').data.success,true);
        // Ignore non-normal/failed events and revoked generation permission.
        const before=messageReads;
        await emit({...normal,generationType:'impersonate'});
        await emit({...normal,error:'failed'});
        await emit(normal,'');
        permission=false;await emit();permission=true;
        assert.equal(messageReads,before);
        // Actual error: one toast and the stack are available with debugging off.
        failRead=true;
        await emit();
        assert.equal(toasts.length,1);
        assert.match(toasts[0],/Automatic cleanup failed/);
        assert.equal(errors.length,1);
        assert.match(JSON.stringify(errors[0]),/synthetic chat read failure/);
        assert.match(JSON.stringify(errors[0]),/stack/);
        failRead=false;
        messages.push(message(24));
        const writesBefore=writes.length;
        await emit();
        assert.equal(writes.length,writesBefore+2,'next generation works after exception');
        assert.equal(messages.filter(m=>m.content.includes('<tracker')).length,5);
        assert.equal(toasts.length,1,'no extra errors after recovery');
        console.log('PASS manual overlap, invalid event filtering, real exception logging with debug off, and successful recovery.');
    } finally {console.error=originalError;}
})().catch(e=>{console.error(e);process.exitCode=1;});
