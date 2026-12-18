import {useEffect,useId,useRef,useState,type KeyboardEvent,type ReactNode} from 'react';
import './moments.css';

export type MomentItem<K extends string>={key:K;label:string};

function Symbol({kind}:{kind:'copy'|'check'|'spark'|'plus'|'theme'}){
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    {kind==='copy'?<><rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 6V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h1"/></>:kind==='check'?<path d="m5 12 4 4 10-10"/>:kind==='plus'?<path d="M12 5v14M5 12h14"/>:kind==='theme'?<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>:<><path d="M12 2c0 5.5 4.5 10 10 10-5.5 0-10 4.5-10 10 0-5.5-4.5-10-10-10 5.5 0 10-4.5 10-10Z"/><path d="M19 3v4m-2-2h4"/></>}
  </svg>;
}
export function Mark(){return <span className="space-mark"><Symbol kind="spark"/></span>}
export function Plus(){return <Symbol kind="plus"/>}

/** Adapted from the original UI Moments Leaf Tabs indicator. Keep normal button navigation,
 * keyboard controls and strict CSP: no inline CSS variables or animation scripts are needed. */
export function MotionTabs<K extends string>(
  {items,active,onSelect,label}:{items:readonly MomentItem<K>[];active:K;onSelect:(x:K)=>void;label:string}
){
  const refs=useRef<(HTMLButtonElement|null)[]>([]);
  const index=Math.max(0,items.findIndex(x=>x.key===active));
  function move(e:KeyboardEvent<HTMLButtonElement>,i:number){
    const count=items.length;
    const next=e.key==='ArrowRight'?(i+1)%count:e.key==='ArrowLeft'?(i+count-1)%count:e.key==='Home'?0:e.key==='End'?count-1:undefined;
    if(next===undefined)return;
    e.preventDefault();refs.current[next]?.focus();onSelect(items[next].key);
  }
  return <nav className="moment-tabs glass" aria-label={label} data-count={items.length} data-index={index}>
    <span aria-hidden="true" className="moment-indicator"/>
    {items.map((x,i)=><button type="button" ref={e=>{refs.current[i]=e}} key={x.key}
      aria-current={x.key===active?'page':undefined} tabIndex={i===index?0:-1}
      onKeyDown={e=>move(e,i)} onClick={()=>onSelect(x.key)}>{x.label}</button>)}
  </nav>;
}

/** Adapted from the original UI Moments copy/check reveal, but checks real clipboard success. */
export function CopyMoment({value,label}:{value:string;label:string}){
  const [done,setDone]=useState<'idle'|'done'|'failed'>('idle');
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  async function copy(){
    clearTimeout(timer.current);
    try{
      if(!navigator.clipboard)throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(value);
      setDone('done');timer.current=setTimeout(()=>setDone('idle'),1700);
    }catch{setDone('failed')}
  }
  return <span className="copy-wrap">
    <button type="button" className="moment-copy" data-copy-state={done} onClick={()=>void copy()}>
      <span aria-hidden="true" className="moment-copy-icon"><span><Symbol kind="copy"/></span><span><Symbol kind="check"/></span></span>
      {done==='done'?'コピー済み':label}
    </button>
    <span className={done==='failed'?'copy-feedback':'sr-only'} role="status">{done==='done'?'コピーしました。':done==='failed'?'自動コピーできません。表示された文字を選んでコピーしてください。':''}</span>
  </span>;
}

export function ConfirmMoment({children,title,description,confirmLabel,onConfirm,primary=false,disabled=false}:{
  children:ReactNode;title:string;description:string;confirmLabel:string;
  onConfirm:()=>void|Promise<void>;primary?:boolean;disabled?:boolean;
}){
  const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
  const titleId=useId(),descriptionId=useId();
  return <>
    <button type="button" className={primary?'primary':undefined} disabled={disabled} ref={trigger} onClick={()=>dialog.current?.showModal()}>{children}</button>
    <dialog className="moment-dialog glass" aria-labelledby={titleId} aria-describedby={descriptionId} ref={dialog}
      onClose={()=>trigger.current?.focus({preventScroll:true})}>
      <h2 id={titleId}>{title}</h2><p className="hint" id={descriptionId}>{description}</p>
      <div className="moment-dialog-actions">
        <button type="button" autoFocus onClick={()=>dialog.current?.close()}>キャンセル</button>
        <button type="button" className="primary" disabled={disabled} onClick={()=>{dialog.current?.close();void onConfirm()}}>{confirmLabel}</button>
      </div>
    </dialog>
  </>;
}

type Theme='auto'|'light'|'dark';
function readTheme():Theme{
  try{const m=localStorage.getItem('ai-space-theme');return m==='dark'||m==='light'?m:'auto'}catch{return 'auto'}
}
export function ThemeControl(){
  const [theme,setTheme]=useState(readTheme);
  useEffect(()=>{
    document.documentElement.dataset.theme=theme;
    try{localStorage.setItem('ai-space-theme',theme)}catch{}
  },[theme]);
  return <label className="theme-control">
    <span className="sr-only">外観</span><Symbol kind="theme"/>
    <select value={theme} onChange={e=>setTheme(e.currentTarget.value as Theme)}>
      <option value="auto">自動</option><option value="light">ライト</option><option value="dark">ダーク</option>
    </select>
  </label>;
}
