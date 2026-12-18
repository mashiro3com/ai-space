import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const base=process.env.AI_SPACE_TEST_URL||'http://127.0.0.1:8787';
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/,'Tests use loopback only');
async function call(path,{data,cookie,token,origin=base,code=200}={}){
  const headers={};if(cookie)headers.Cookie=cookie;if(token)headers.Authorization='Bearer '+token;
  if(data!==undefined){headers['Content-Type']='application/json';headers.Origin=origin;}
  const r=await fetch(base+path,{headers,method:data===undefined?'GET':'POST',...(data===undefined?{}:{body:JSON.stringify(data)})});
  const json=await r.json();assert.equal(r.status,code,JSON.stringify(json));return json;
}
async function login(variant='owner'){
  const r=await fetch(base+'/auth/demo',{method:'POST',body:new URLSearchParams({variant}),headers:{Origin:base},redirect:'manual'});
  assert.equal(r.status,303);const line=r.headers.get('set-cookie');assert.match(line,/HttpOnly; SameSite=Lax/);return line.split(';')[0];
}
const op=(spaceId,expectedRev,change)=>({spaceId,expectedRev,change});
const ap='/api/agent/change';
const item=(t,b)=>({title:t,body:b});
test('Local Worker + D1: private isolation, agent/owner capabilities, publication and revision safety',async()=>{
  const owner=await login(), other=await login('other');
  assert.equal((await call('/api/session',{cookie:owner})).demo,true);
  assert.match((await call('/api/session',{cookie:other})).user.email,/other@/);
  const create=(kind,title)=>call('/api/spaces',{cookie:owner,data:{kind,title},code:201});
  await call('/api/spaces',{cookie:owner,data:{kind:'news',title:'invalid origin'},origin:'https://other.invalid',code:403});
  const family=await create('family','家族の伝言板'), news=await create('news','日々のニュース');
  const fi=family.space.id, ni=news.space.id, fp='/api/spaces/'+fi, np='/api/spaces/'+ni;
  await call(fp,{code:401});await call(fp,{cookie:other,code:404});
  await call('/api/public/'+fi,{code:404});await call('/api/public/'+ni,{code:404});
  await call(fp+'/publish',{cookie:owner,data:{expectedRev:1},code:403});
  await call(fp+'/post',{cookie:owner,data:op(fi,1,{op:'add',entry:item('買い物','牛乳を買う')} )});
  await call(fp+'/members',{cookie:owner,data:{email:'other@demo.invalid'}});
  assert.equal((await call(fp,{cookie:other})).space.role,'member');
  await call(fp+'/tokens',{cookie:other,code:403});
  await call(fp+'/members',{cookie:other,code:403});
  await call(fp+'/post',{cookie:other,data:op(fi,2,{op:'add',entry:item('木曜日','ゴミの日です')} )});
  assert.equal((await call(fp,{cookie:owner})).data.entries.length,2);
  await call(fp+'/remove-member',{cookie:owner,data:{email:'other@demo.invalid'}});
  await call(fp,{cookie:other,code:404});
  const tok=async(p,permission)=>await call(p+'/tokens',{cookie:owner,data:{label:'Codex',permission,days:1},code:201});
  const bad=await call('/api/agent/page',{token:'ais_'+('a'.repeat(43)),code:401});
  assert.match(bad.error,/invalid/);
  const read=await tok(fp,'read'), edit=await tok(np,'edit');
  await call(fp+'/tokens',{cookie:other,code:404});
  const visible=await call('/api/agent/page',{token:read.token});assert.equal(visible.data.entries[0].title,'買い物');
  await call('/api/agent/page?spaceId='+fi,{token:edit.token,code:403});
  await call(ap,{token:read.token,data:op(fi,3,{op:'view',view:'table'}),code:403});
  await call(ap,{token:edit.token,data:op(ni,1,{op:'view',view:'<script>'}),code:400});
  await call(ap,{token:edit.token,data:op(ni,1,{op:'add',entry:{...item('記事','本文'),source:'javascript:alert(1)'}}),code:400});
  const outcomes=await Promise.all([1,2].map(i=>fetch(base+ap,{method:'POST',headers:{Authorization:'Bearer '+edit.token,'Content-Type':'application/json'},body:JSON.stringify(op(ni,1,{op:'add',entry:item('記事 '+i,'最初の公開本文')}))})));
  assert.deepEqual(outcomes.map(r=>r.status).sort(),[200,409]);
  await call(np+'/publish',{token:edit.token,data:{expectedRev:2},code:401});
  await call(np+'/publish',{cookie:owner,data:{expectedRev:1},code:409});
  await call(np+'/publish',{cookie:owner,data:{expectedRev:2}});
  const pub=await call('/api/public/'+ni);
  const current=await call('/api/agent/page',{token:edit.token});
  await call(ap,{token:edit.token,data:op(ni,2,{op:'update',id:current.data.entries[0].id,entry:{body:'非公開の下書き'}})});
  assert.deepEqual(await call('/api/public/'+ni),pub,'publication is immutable until explicit publish');
  const meta=await call(np+'/tokens',{cookie:owner});assert.ok(meta.tokens.length);assert.ok(!JSON.stringify(meta).includes(edit.token));
  await call(np+'/restore',{cookie:owner,data:{expectedRev:3,target:2}});
  assert.equal((await call(np,{cookie:owner})).rev,4);
  assert.deepEqual(await call('/api/public/'+ni),pub,'restoring a draft does not publish');
  assert.equal((await call(np+'/history',{cookie:owner})).revisions[1].action,'update');
  await call(np+'/revoke/'+edit.id,{cookie:owner,data:{}});
  await call('/api/agent/page',{token:edit.token,code:401});
  await call(np+'/unpublish',{cookie:owner,data:{}});
  await call('/api/public/'+ni,{code:404});
});
test('Real MCP SDK client negotiates and calls the scoped tools',async()=>{
  const cookie=await login();
  const {space}=await call('/api/spaces',{cookie,data:{kind:'news',title:'MCP検証ニュース'},code:201});
  const p='/api/spaces/'+space.id;
  const {token}=await call(p+'/tokens',{cookie,data:{label:'Claude Code',permission:'edit',days:1},code:201});
  const transport=new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+token}}});
  const client=new Client({name:'ai-space-integration',version:'0.1.0'});
  await client.connect(transport);
  try{
    assert.deepEqual((await client.listTools()).tools.map(t=>t.name).sort(),['apply_change','get_page']);
    const page=await client.callTool({name:'get_page',arguments:{spaceId:space.id}});
    assert.equal(JSON.parse(page.content[0].text).rev,1);
    const changed=await client.callTool({name:'apply_change',arguments:op(space.id,1,{op:'add',entry:item('初回ニュース','MCPから下書きを追加しました。')})});
    assert.equal(JSON.parse(changed.content[0].text).rev,2);
    const foreign=await client.callTool({name:'get_page',arguments:{spaceId:crypto.randomUUID()}});
    assert.equal(foreign.isError,true);
  }finally{await client.close()}
});

test('Blank by default; typed MCP composition, order, permissions and publication are independent',async()=>{
  const owner=await login(), stranger=await login('other');
  const p=await call('/api/spaces',{cookie:owner,data:{title:'空のスペース'},code:201});
  const sid=p.space.id,url='/api/spaces/'+sid;
  assert.equal(p.space.kind,'blank');assert.deepEqual(p.data.blocks,[]);
  await call(url+'/publish',{cookie:owner,data:{expectedRev:1},code:422});
  await call(url,{cookie:stranger,code:404});await call('/api/public/'+sid,{code:404});
  const token=async(permission)=>call(url+'/tokens',{cookie:owner,data:{label:'Maker',permission,days:1},code:201});
  const ro=await token('read'), rw=await token('edit');
  await call(ap,{token:ro.token,data:op(sid,1,{op:'add_block',block:{type:'heading',text:'読取専用'}}),code:403});
  await call(ap,{token:rw.token,data:op(sid,1,{op:'add_block',block:{type:'html',html:'<b>no</b>'}}),code:400});
  await call(ap,{token:rw.token,data:op(sid,1,{op:'add_block',block:{type:'text',text:'text',style:'arbitrary'}}),code:400});
  await call(ap,{token:rw.token,data:op(sid,1,{op:'add',entry:item('従来の追加','非対応')}),code:422});
  const transport=new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+rw.token}}});
  const client=new Client({name:'ai-space-blank-test',version:'0.1.0'});await client.connect(transport);
  try{
    assert.deepEqual((await client.listTools()).tools.map(t=>t.name).sort(),['apply_change','get_page']);
    async function edit(rev,change){
      const result=await client.callTool({name:'apply_change',arguments:op(sid,rev,change)});
      assert.ok(!result.isError,JSON.stringify(result));
      return JSON.parse(result.content[0].text);
    }
    const one=await edit(1,{op:'add_block',block:{type:'heading',text:'予定'}});
    const first=one.data.blocks[0].id;
    const two=await edit(2,{op:'add_block',block:{type:'records',title:'やること',view:'table'}});
    const second=two.data.blocks[1].id;
    const three=await edit(3,{op:'add_block_record',id:second,entry:item('買い物','牛乳')});
    assert.equal(three.data.blocks[1].entries[0].title,'買い物');
    await call(ap,{token:rw.token,data:op(sid,4,{op:'order_blocks',ids:[first,first]}),code:400});
    await call(ap,{token:rw.token,data:op(sid,4,{op:'order_blocks',ids:[first]}),code:422});
    const four=await edit(4,{op:'order_blocks',ids:[second,first]});
    assert.deepEqual(four.data.blocks.map(x=>x.id),[second,first]);
    await call(url+'/publish',{cookie:owner,data:{expectedRev:5}});
    const snapshot=await call('/api/public/'+sid);
    const replaced=await edit(5,{op:'replace_block',id:first,block:{type:'text',text:'下書きで変更'}});
    assert.equal(replaced.data.blocks[1].id,first);
    await edit(6,{op:'remove_block',id:second});
    assert.deepEqual(await call('/api/public/'+sid),snapshot);
    assert.equal((await call(url+'/restore',{cookie:owner,data:{expectedRev:7,target:1}})).data.blocks.length,0);
    for(let rev=8;rev<18;rev++)await edit(rev,{op:'add_block',block:{type:'heading',text:'部品 '+rev}});
    await call(ap,{token:rw.token,data:op(sid,18,{op:'add_block',block:{type:'heading',text:'超過'}}),code:422});
    await call(url+'/revoke/'+rw.id,{cookie:owner,data:{}});
    await call('/api/agent/page',{token:rw.token,code:401});
  }finally{await client.close()}
});
