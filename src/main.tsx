import {useEffect,useId,useState,type FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {TEMPLATES,type Doc,type SpaceKind} from './shared';
import './style.css';
import {ConfirmMoment,CopyMoment,Mark,MotionTabs,Plus,ThemeControl} from './ui/Moments';
import {Table,TableBody,TableCaption,TableCell,TableHead,TableHeader,TableRow} from './ui/Table';
type TabKey='data'|'history'|'agents'|'members';
type Space={id:string;title:string;kind:SpaceKind;role:'owner'|'member'};
type Page={space:Space;rev:number;data:Doc;publication:{rev:number,published:string}|null};
type History={rev:number,actor:string,action:string,created:string};
type Token={id:string,label:string,permission:string,expires:number,revoked:number};
type Person={email:string};
const url=(id:string,suffix='')=>'/api/spaces/'+id+suffix;
const format=(s:string|number)=>new Intl.DateTimeFormat('ja-JP',{dateStyle:'medium',timeStyle:'short'}).format(new Date(s));
const action=(s:string)=>({create:'スペースを作成',add:'項目を追加',update:'項目を編集',post:'伝言を投稿',view:'表示を変更',add_block:'部品を追加',replace_block:'部品を編集',remove_block:'部品を削除',order_blocks:'部品を並べ替え',add_block_record:'部品に項目を追加'}[s]||s.replace('restore ','復元：版 '));
async function request<T>(path:string,data?:unknown):Promise<T>{
  const r=await fetch(path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const v=await r.json() as T & {error?:string};if(!r.ok)throw new Error(v.error||'読み込みに失敗しました');return v;
}
function Source({href}:{href:string}){return href?<a href={href} target="_blank" rel="noopener noreferrer">出典を開く ↗</a>:null}
function Blocks({doc,empty='まだ項目はありません。'}:{doc:Doc,empty?:string}){
  const [query,setQuery]=useState('');
  const id=useId(), normal=(v:string)=>v.normalize('NFKC').toLocaleLowerCase('ja');
  const term=doc.entries.length>1?normal(query.trim()):'';
  const visible=term?doc.entries.filter(e=>normal(e.title+' '+e.body).includes(term)):doc.entries;
  const hasSources=doc.entries.some(e=>Boolean(e.source));
  if(!doc.entries.length)return <p className="empty">{empty}</p>;
  return <>
    {doc.entries.length>1&&<div className="block-tools"><label htmlFor={id} className="sr-only">この一覧を絞り込む</label><input id={id} type="search" value={query} placeholder="この一覧を絞り込む" onChange={e=>setQuery(e.currentTarget.value)}/><span aria-live="polite" className="hint">{visible.length}件</span></div>}
    {!visible.length?<p className="empty" role="status">一致する項目はありません。</p>:
    doc.view==='table'?<Table><TableCaption>登録項目</TableCaption><TableHeader><TableRow><TableHead scope="col">タイトル</TableHead><TableHead scope="col">本文</TableHead>{hasSources&&<TableHead scope="col">出典</TableHead>}</TableRow></TableHeader><TableBody>{visible.map(e=><TableRow key={e.id}><TableHead scope="row">{e.title}</TableHead><TableCell>{e.body}</TableCell>{hasSources&&<TableCell><Source href={e.source}/></TableCell>}</TableRow>)}</TableBody></Table>:
    <div className="entries">{visible.map(e=><details key={e.id} open={visible.length===1}><summary>{e.title}</summary><p>{e.body}</p><Source href={e.source}/></details>)}</div>}
  </>;
}
/** Same capability and reading surfaces whether a page is a draft, revision or published. */
function PageContent({doc,empty}:{doc:Doc;empty?:string}){
  if(doc.blocks===undefined)return <Blocks doc={doc} empty={empty}/>;
  if(!doc.blocks.length)return <p className="empty">{empty||'このページは空です。'}</p>;
  return <div className="page-blocks">{doc.blocks.map(block=>{
    if(block.type==='heading')return <h3 className="page-block-heading" key={block.id}>{block.text}</h3>;
    if(block.type==='text')return <p className="page-block-text" key={block.id}>{block.text}</p>;
    return <section className="page-block-records" key={block.id}><h3>{block.title}</h3><Blocks doc={{view:block.view,entries:block.entries}}/></section>;
  })}</div>;
}
function Public({id}:{id:string}){
  const [page,setPage]=useState<{title:string;rev:number;data:Doc;published:string}>();
  const [error,setError]=useState('');
  useEffect(()=>{request<typeof page>('/api/public/'+id).then(setPage).catch(()=>setError('このページは公開されていません。'));},[id]);
  return <main className="public"><div className="public-top"><div className="sub">公開ページ</div><ThemeControl/></div>{error?<p role="alert">{error}</p>:page?<><h1>{page.title}</h1><p className="hint">公開版 {page.rev} · {format(page.published)}</p><PageContent doc={page.data}/></>:<p>読み込み中…</p>}</main>;
}
function Auth({demo}:{demo:boolean}){
  return <main className="sign"><div className="brand"><Mark/>AI Space</div><h1>誰に頼んでも、<br/>同じ道具が育つ。</h1><p className="hint">AIが編集し、人は内容を見て、選んで、戻せる。<br/>家族の伝言板も個人ニュースも、同じ部品から。</p>{demo?<><form action="/auth/demo" method="post"><button className="primary" type="submit">ローカルデモに入る</button></form><p className="sub">このログインはローカルの確認専用です。</p></>:<a className="button primary" href="/auth/google">Googleでログイン</a>}</main>;
}
function App(){
  const [sess,setSess]=useState<{user:Person|null;demo:boolean}|undefined>();
  const [list,setList]=useState<Space[]>([]),[page,setPage]=useState<Page>();
  const [current,setCurrent]=useState(''),[tab,setTab]=useState<TabKey>('data');
  const [history,setHistory]=useState<History[]>([]),[tokens,setTokens]=useState<Token[]>([]);
  const [members,setMembers]=useState<{email:string,added:string}[]>([]);
  const [peek,setPeek]=useState<{rev:number;data:Doc}|null>(null),[secret,setSecret]=useState('');
  const [newSpace,setNewSpace]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{request<typeof sess>('/api/session').then(setSess).catch(e=>setError(e.message));},[]);
  useEffect(()=>{if(sess?.user)request<{spaces:Space[]}>('/api/spaces').then(v=>{setList(v.spaces);setCurrent(v.spaces[0]?.id||'');if(!v.spaces.length)setNewSpace(true)}).catch(e=>setError(e.message));},[sess]);
  async function load(id:string){const p=await request<Page>(url(id));setPage(prev=>prev&&prev.space.id!==id?prev:p)}
  useEffect(()=>{let active=true;setPage(undefined);setPeek(null);setSecret('');setError('');if(current)request<Page>(url(current)).then(p=>{if(active)setPage(p)}).catch(e=>{if(active)setError(e.message)});return ()=>{active=false}},[current]);
  useEffect(()=>{let active=true;if(!current)return; if(tab==='history')request<{revisions:History[]}>(url(current,'/history')).then(v=>{if(active)setHistory(v.revisions)}).catch(e=>{if(active)setError(e.message)}); if(tab==='agents')request<{tokens:Token[]}>(url(current,'/tokens')).then(v=>{if(active)setTokens(v.tokens)}).catch(e=>{if(active)setError(e.message)});if(tab==='members') request<{members:{email:string,added:string}[]}>(url(current,'/members')).then(v=>{if(active)setMembers(v.members)}).catch(e=>{if(active)setError(e.message)}); return ()=>{active=false}},[tab,current]);
  async function perform(fn:()=>Promise<void>){
    if(busy)return;setBusy(true);setError('');setStatus('');
    try{await fn()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  async function create(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const f=new FormData(e.currentTarget);
    const sample=f.get('kind');
    await perform(async()=>{const v=await request<{space:Space}>('/api/spaces',{...(sample==='family'||sample==='news'?{kind:sample}:{}),title:f.get('title')});setList(x=>[v.space,...x]);setCurrent(v.space.id);setNewSpace(false);setTab('data');setStatus('スペースを作成しました。')});
  }
  async function issue(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const f=new FormData(e.currentTarget);
    await perform(async()=>{const v=await request<{token:string}>(url(current,'/tokens'),{label:f.get('label'),permission:f.get('permission'),days:Number(f.get('days'))});setSecret(v.token);setTokens((await request<{tokens:Token[]}>(url(current,'/tokens'))).tokens)});
  }
  async function addMember(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const form=e.currentTarget;const f=new FormData(form);
    await perform(async()=>{await request(url(current,'/members'),{email:f.get('email')});setMembers((await request<{members:{email:string,added:string}[]}>(url(current,'/members'))).members);form.reset();setStatus('閲覧と投稿を許可しました。メール送信は行っていません。')});
  }
  async function post(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const form=e.currentTarget;const f=new FormData(form);
    if(!page)return;
    await perform(async()=>{await request(url(current,'/post'),{spaceId:current,expectedRev:page.rev,change:{op:'add',entry:{title:f.get('title'),body:f.get('body')}}});form.reset();await load(current);setStatus('伝言を投稿しました。')});
  }
  if(!sess)return <main className="sign"><p role={error?'alert':'status'}>{error||'読み込み中…'}</p></main>;
  if(!sess.user)return <Auth demo={sess.demo}/>;
  const diff=peek&&page?peek.data.entries.filter(x=>JSON.stringify(x)!==JSON.stringify(page.data.entries.find(y=>y.id===x.id))).length+page.data.entries.filter(x=>!peek.data.entries.some(y=>x.id===y.id)).length:0;
  const blockDiff=peek&&page ? (
    (peek.data.blocks??[]).filter(x=>JSON.stringify(x)!==JSON.stringify(page.data.blocks?.find(y=>y.id===x.id))).length+
    (page.data.blocks??[]).filter(x=>!peek.data.blocks?.some(y=>x.id===y.id)).length
  ):0;
  const orderDiff=peek&&page&&JSON.stringify(peek.data.blocks?.map(x=>x.id))!==JSON.stringify(page.data.blocks?.map(x=>x.id));
  return <div className="shell">
    <header className="top glass"><div className="brand"><Mark/>AI Space</div><div className="account"><ThemeControl/>{sess.demo&&<span className="pill">LOCAL DEMO</span>}<span>{sess.user.email}</span><form action="/auth/logout" method="post"><button>ログアウト</button></form></div></header>
    <aside className="side glass" aria-label="スペース"><div className="sub">あなたのスペース</div><ul>{list.map(x=><li key={x.id}><button aria-current={x.id===current?'page':undefined} disabled={busy} onClick={()=>{setCurrent(x.id);setNewSpace(false);setTab('data')}}>{x.title}</button></li>)}</ul><button className="new-space" onClick={()=>setNewSpace(!newSpace)}><Plus/>新しいスペース</button></aside>
    <main className="workspace">
    {error&&<div className="notice error" role="alert">{error}</div>}{status&&<div className="notice" role="status">{status}</div>}
    {newSpace&&<section className="section"><div className="sub">新規作成</div><h2>スペースを作る</h2><form className="form" onSubmit={create}><label>名前<input required maxLength={100} name="title" placeholder="例：家族の伝言板"/></label><button className="primary" disabled={busy}>作成する</button><p className="form-note hint">何も置いていない非公開ページを作ります。</p><details className="sample-options"><summary>以前のサンプルから始める</summary><label>サンプル<select name="kind"><option value="blank">空のページ（標準）</option><option value="family">家族の伝言板（非公開）</option><option value="news">個人ニュース（公開承認式）</option></select></label></details></form></section>}
    {page&&<><div className="page-head"><div className="sub">{TEMPLATES[page.space.kind].name} <span className="pill">版 {page.rev}</span></div><h1>{page.space.title}</h1><p className="hint">{TEMPLATES[page.space.kind].detail}</p></div>
    <MotionTabs<TabKey> label="スペース内" active={tab} onSelect={value=>{setTab(value);if(value!=='agents')setSecret('')}} items={page.space.role==='owner'?(page.space.kind==='family'?[{key:'data',label:'内容'},{key:'history',label:'変更履歴'},{key:'agents',label:'AI接続'},{key:'members',label:'家族'}]:[{key:'data',label:'内容'},{key:'history',label:'変更履歴'},{key:'agents',label:'AI接続'}]):[{key:'data',label:'内容'}]}/>
    {tab==='data'&&<section className="section">
      <div className="section-head"><h2>{TEMPLATES[page.space.kind].field}</h2><button disabled={busy} onClick={()=>perform(()=>load(current))}>更新を読み込む</button></div>
      <PageContent key={page.space.id} doc={page.data} empty={page.space.kind==='blank'?'このページは空です。「AI接続」から、見出しや表を置くよう頼んでみてください。':page.space.kind==='news'?'下書きがありません。「AI接続」から記事の作成を頼めます。':'まだ伝言はありません。'}/>
      {page.space.kind==='family'?<details className="posting"><summary>伝言を投稿</summary><form className="form" onSubmit={post}><label>タイトル<input name="title" required maxLength={100}/></label><label>本文<textarea name="body" required maxLength={4000}/></label><button className="primary" disabled={busy}>投稿する</button></form></details>:<div className="publishing"><div><strong>{page.publication?'公開版 '+page.publication.rev:'未公開'}</strong> <span className="hint">{page.publication&&page.publication.rev!==page.rev?'現在の下書きには未公開の変更があります。':''}</span></div><div className="row">
       <ConfirmMoment primary disabled={busy||page.publication?.rev===page.rev||page.data.blocks?.length===0} title={'版 '+page.rev+' を公開？'} description="この時点の内容を、リンクを知っている誰でも読めるようにします。下書きの次の変更は反映されません。" confirmLabel="公開する" onConfirm={()=>perform(async()=>{await request(url(current,'/publish'),{expectedRev:page.rev});await load(current);setStatus('版 '+page.rev+' を公開しました。')})}>この版を公開</ConfirmMoment>
       {page.publication&&<><a className="button" href={'/p/'+current}>公開ページを開く ↗</a><ConfirmMoment disabled={busy} title="公開を取り下げる？" description="公開リンクから読めなくなります。下書きと変更履歴は残ります。" confirmLabel="取り下げる" onConfirm={()=>perform(async()=>{await request(url(current,'/unpublish'),{});await load(current);setStatus('公開を取り下げました。')})}>公開を取り下げ</ConfirmMoment></>}
      </div></div>}
    </section>}
    {tab==='history'&&<section className="section"><h2>変更履歴</h2><ol className="log">{history.map(h=><li key={h.rev}><div><strong>版 {h.rev} · {action(h.action)}</strong><p className="hint">{h.actor} · {format(h.created)}</p></div><button disabled={busy} onClick={()=>perform(async()=>setPeek(await request<{rev:number,data:Doc}>(url(current,'/history/'+h.rev))))}>内容を見る</button></li>)}</ol>
      {peek&&<div className="preview"><h3>版 {peek.rev} の内容</h3><p className="hint">{page.data.blocks?<>現在の版と異なる部品：{blockDiff} 件{orderDiff?'・配置も変更されます':''}</>:<>現在の版と異なる項目：{diff} 件{peek.data.view!==page.data.view?'・表示形式も変更されます':''}</>}</p><PageContent doc={peek.data}/><ConfirmMoment disabled={busy||peek.rev===page.rev} title="この内容に戻す？" description="選択した内容を新しい版として保存します。公開版は変わりません。" confirmLabel="復元する" onConfirm={()=>perform(async()=>{await request(url(current,'/restore'),{target:peek.rev,expectedRev:page.rev});await load(current);setHistory((await request<{revisions:History[]}>(url(current,'/history'))).revisions);setPeek(null);setStatus('復元しました。公開版は変更していません。')})}>この内容に戻す</ConfirmMoment></div>}
    </section>}
    {tab==='members'&&page.space.role==='owner'&&<section className="section"><h2>家族のアクセス</h2><p className="hint">指定したアドレスでログインした人に、この伝言板の閲覧と投稿を許可します。招待メールは送信されません。</p><form className="form" onSubmit={addMember}><label>ログイン用メールアドレス<input name="email" type="email" required placeholder="family@example.com"/></label><button className="primary" disabled={busy}>閲覧・投稿を許可</button></form><ul className="log">{members.map(m=><li key={m.email}><span>{m.email}</span><button disabled={busy} onClick={()=>perform(async()=>{await request(url(current,'/remove-member'),{email:m.email});setMembers((await request<{members:{email:string,added:string}[]}>(url(current,'/members'))).members);setStatus('閲覧と投稿の許可を解除しました。')})}>許可を解除</button></li>)}</ul></section>}
    {tab==='agents'&&page.space.role==='owner'&&<section className="section"><h2>AI接続</h2><p className="hint">このスペースだけのトークン。AIは公開や接続の設定を変更できません。</p>{page.space.kind==='blank'&&<p className="composition-hint">例：「このページに『週末の予定』という見出しを置いて、その下に予定の表を追加して」</p>}
    <form className="form" onSubmit={issue}><label>接続名<input name="label" required maxLength={100} placeholder="例：Codex"/></label><label>権限<select name="permission"><option value="read">読み取りのみ</option><option value="edit">読み取りと編集</option></select></label><label>期限<select name="days"><option>1</option><option>7</option><option>30</option></select> 日</label><button className="primary" disabled={busy}>発行する</button></form>
    {secret&&<div className="notice"><strong>この表示は一度きりです</strong><p>トークンを秘密設定に入れてください。チャットやGitには貼らないでください。</p><code className="token">{secret}</code><div className="row"><CopyMoment key={secret} label="トークンをコピー" value={secret}/><button onClick={()=>setSecret('')}>表示を閉じる</button></div></div>}
    <p className="sub">スペースID</p><div className="row space-id"><code>{current}</code><CopyMoment key={current} label="IDをコピー" value={current}/></div><ul className="log">{tokens.map(t=><li key={t.id}><div><strong>{t.label}</strong><p className="hint">{t.permission==='edit'?'編集可':'読み取りのみ'} · {t.revoked?'解除済み':t.expires*1000<Date.now()?'期限切れ':format(t.expires*1000)}</p></div>{!t.revoked&&<button disabled={busy} onClick={()=>perform(async()=>{await request(url(current,'/revoke/'+t.id),{});setTokens((await request<{tokens:Token[]}>(url(current,'/tokens'))).tokens);setSecret('');setStatus('接続を解除しました。')})}>接続を解除</button>}</li>)}</ul></section>}
    </>}
    </main>
  </div>;
}
const match=window.location.pathname.match(/^\/p\/([0-9a-f-]+)$/);
createRoot(document.getElementById('root')!).render(match?<Public id={match[1]}/>:<App/>);
