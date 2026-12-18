import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {mkdir} from 'node:fs/promises';
const base='http://127.0.0.1:8787';
const browser=await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}), args:['--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:1280,height:860},deviceScaleFactor:1});
const page=await context.newPage(), errors=[];
page.setDefaultTimeout(10000);
page.on('pageerror',x=>errors.push(x.message));
const click=(name)=>page.getByRole('button',{name,exact:true}).click();
const label=(name,value)=>page.getByLabel(name,{exact:true}).fill(value);
const snap=process.env.AI_SPACE_SNAPSHOTS;
await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:base});
if(snap)await mkdir(snap,{recursive:true});
async function create(kind,title){
  if(!(await page.getByRole('heading',{name:'スペースを作る'}).isVisible()))await click('新しいスペース');
  await label('名前',title);
  if(kind!=='blank'){
    await page.getByText('以前のサンプルから始める',{exact:true}).click();
    await page.getByLabel('サンプル').selectOption(kind);
  }
  await click('作成する');await page.getByRole('heading',{name:title,exact:true}).waitFor();
  const active=page.getByRole('button',{name:title,exact:true});
  assert.notEqual(await active.evaluate(x=>getComputedStyle(x).backgroundColor),'rgba(0, 0, 0, 0)');
}
try{
  await page.goto(base);
  await click('ローカルデモに入る');
  await page.getByRole('heading',{name:'スペースを作る',exact:true}).waitFor();
  const familyTitle='ましろ家の伝言板', newsTitle='週末の小さなニュース';
  await create('family',familyTitle);
  await page.getByText('伝言を投稿',{exact:true}).click();
  await label('タイトル','土曜 10時、駅で待ち合わせ');
  await label('本文','雨なら駅の改札前。着いたらここに一言お願いします。');
  await click('投稿する');
  await page.getByText('土曜 10時、駅で待ち合わせ',{exact:true}).waitFor();
  const bodyNotice=page.getByText('土曜 10時、駅で待ち合わせ',{exact:true});
  await label('タイトル','日曜の買い物');
  await label('本文','牛乳をお願い。');
  await click('投稿する');
  await page.getByRole('searchbox',{name:'この一覧を絞り込む'}).fill('買い物');
  assert.equal(await bodyNotice.count(),0);
  await page.getByText('日曜の買い物',{exact:true}).waitFor();
  await page.getByRole('searchbox',{name:'この一覧を絞り込む'}).fill('');
  await page.getByText('伝言を投稿',{exact:true}).click();
  const content=page.getByRole('button',{name:'内容',exact:true});
  await content.focus(); await page.keyboard.press('ArrowRight');
  assert.equal(await page.getByRole('button',{name:'変更履歴',exact:true}).getAttribute('aria-current'),'page');
  await page.keyboard.press('Home');
  assert.equal(await content.getAttribute('aria-current'),'page');
  if(snap)await page.screenshot({path:snap+'/ai-space-family.png',fullPage:true});

  await create('news',newsTitle);
  await click('AI接続');
  await label('接続名','ノート編集AI');
  await page.getByLabel('権限').selectOption('edit');
  await click('発行する');
  const secret=page.locator('code.token');await secret.waitFor();
  const token=await secret.textContent();assert.match(token,/^ais_/);
  await click('表示を閉じる');
  await click('IDをコピー');
  await page.getByText('コピーしました。',{exact:true}).waitFor({state:'attached'});
  const capturedID=await page.evaluate(()=>navigator.clipboard.readText());
  assert.match(capturedID,/^[0-9a-f-]{36}$/);
  const head=await fetch(base+'/api/agent/page',{headers:{Authorization:'Bearer '+token}});
  assert.equal(head.status,200);const {space,rev}=await head.json();
  const mutate=async (expectedRev,change)=>{
    const res=await fetch(base+'/api/agent/change',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({spaceId:space.id,expectedRev,change})});
    assert.equal(res.status,200);return res.json();
  };
  const {data}=await mutate(rev,{op:'add',entry:{title:'朝の商店街、小さな朝市を開催',body:'今週末は駅前通りで朝市。地元のお店のパンや焼き菓子が並びます。'}});
  await click('内容');
  await click('更新を読み込む');
  await page.getByText('朝の商店街、小さな朝市を開催',{exact:true}).waitFor();
  await page.getByText('未公開',{exact:true}).waitFor();
  await click('この版を公開');
  const modal=page.getByRole('dialog',{name:'版 2 を公開？'});
  await modal.waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await modal.isVisible(),false);
  await page.waitForFunction(()=>document.activeElement?.textContent==='この版を公開');
  await click('この版を公開');
  await modal.getByRole('button',{name:'公開する',exact:true}).click();
  await page.getByRole('link',{name:'公開ページを開く ↗'}).waitFor();
  await mutate(rev+1,{op:'update',id:data.entries[0].id,entry:{body:'次の下書きだけに見える文章です。'}});
  await click('更新を読み込む');await page.getByText('現在の下書きには未公開の変更があります。').waitFor();
  if(snap)await page.screenshot({path:snap+'/ai-space-news-editor.png',fullPage:true});
  await page.getByLabel('外観').selectOption('dark');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  if(snap)await page.screenshot({path:snap+'/ai-space-news-dark.png',fullPage:true});
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('.moment-indicator').evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.getByLabel('外観').selectOption('auto');
  const publicContext=await browser.newContext({viewport:{width:390,height:800},deviceScaleFactor:1});
  const publicPage=await publicContext.newPage();
  await publicPage.goto(base+'/p/'+space.id);
  await publicPage.getByRole('heading',{name:newsTitle,exact:true}).waitFor();
  await publicPage.getByText('今週末は駅前通りで朝市。地元のお店のパンや焼き菓子が並びます。').waitFor();
  assert.equal(await publicPage.getByText('次の下書きだけに見える文章です。').count(),0);
  assert.ok(await publicPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(snap)await publicPage.screenshot({path:snap+'/ai-space-news-public.png',fullPage:true});
  await publicContext.close();
  await click('変更履歴');
  await page.getByRole('button',{name:'内容を見る',exact:true}).nth(1).click();
  await page.getByRole('heading',{name:'版 2 の内容',exact:true}).waitFor();
  await click('この内容に戻す');await page.getByRole('dialog',{name:'この内容に戻す？'}).getByRole('button',{name:'復元する',exact:true}).click();
  await page.getByText('復元しました。公開版は変更していません。').waitFor();
  await click('AI接続');await click('接続を解除');
  await page.getByText('接続を解除しました。',{exact:true}).waitFor();
  const revoked=await fetch(base+'/api/agent/page',{headers:{Authorization:'Bearer '+token}});
  assert.equal(revoked.status,401);
  const blankTitle='週末の計画';
  await create('blank',blankTitle);
  await page.getByText('このページは空です。',{exact:false}).waitFor();
  assert.equal(await page.locator('.page-blocks').count(),0);
  if(snap)await page.screenshot({path:snap+'/ai-space-blank.png',fullPage:true});
  await click('AI接続');await label('接続名','ページ編集AI');
  await page.getByLabel('権限').selectOption('edit');
  await click('発行する');
  const blankSecret=page.locator('code.token');await blankSecret.waitFor();
  const blankToken=await blankSecret.textContent();
  await click('表示を閉じる');
  const blankPage=await (await fetch(base+'/api/agent/page',{headers:{Authorization:'Bearer '+blankToken}})).json();
  const bHeaders={Authorization:'Bearer '+blankToken,'Content-Type':'application/json'};
  assert.deepEqual(blankPage.data.blocks,[]);
  assert.equal((await fetch(base+'/api/public/'+blankPage.space.id)).status,404);
  for(const [i,block] of [
    {type:'heading',text:'土曜日の朝'},
    {type:'text',text:'晴れたら公園を散歩して、午後は朝市で買ったお菓子を食べよう。'},
    {type:'records',title:'予定表',view:'table',entries:[{title:'10:00 公園',body:'駅前で集合。'},{title:'14:00 おやつ',body:'飲み物を買う。'}]}
  ].entries()){
    const response=await fetch(base+'/api/agent/change',{method:'POST',headers:bHeaders,body:JSON.stringify({spaceId:blankPage.space.id,expectedRev:i+1,change:{op:'add_block',block}})});
    assert.equal(response.status,200);
  }
  await click('内容');
  await click('更新を読み込む');
  await page.getByRole('heading',{name:'土曜日の朝',exact:true}).waitFor();
  await page.getByRole('heading',{name:'予定表',exact:true}).waitFor();
  assert.equal(await page.getByRole('table').count(),1);
  assert.equal(await page.locator('[data-slot="table"]').count(),1);
  await page.setViewportSize({width:390,height:860});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(snap)await page.screenshot({path:snap+'/ai-space-components-mobile.png',fullPage:true});
  await page.setViewportSize({width:1280,height:860});
  if(snap)await page.screenshot({path:snap+'/ai-space-components.png',fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('Chromium pass: family form and filtering, keyboard tabs and Escape/focus return, real clipboard feedback, dark/reduced-motion, mobile published snapshot, restore/revoke, no browser errors.');
}finally{await browser.close()}
