import {z} from 'zod';
export const id=z.uuid();
export const kind=z.enum(['blank','family','news']);
export const view=z.enum(['list','table']);
export const title=z.string().trim().min(1).max(100);
export const body=z.string().trim().min(1).max(4000);
const link=z.string().trim().max(300).refine(s=>s===''||/^https?:\/\//i.test(s),'Use an HTTP(S) link');
export const entryFields=z.object({title,body,source:link.default('')}).strict();
export const entry=entryFields.extend({id});
export const MAX_BLOCKS=10;
const headingInput=z.object({type:z.literal('heading'),text:title}).strict();
const noteInput=z.object({type:z.literal('text'),text:body}).strict();
const recordsInput=z.object({type:z.literal('records'),title,view,entries:z.array(entryFields).max(12).default([])}).strict();
export const blockInput=z.discriminatedUnion('type',[headingInput,noteInput,recordsInput]);
export const block=z.discriminatedUnion('type',[
  headingInput.extend({id}),
  noteInput.extend({id}),
  recordsInput.extend({id,entries:z.array(entry).max(12)})
]);
const distinct=(a:string[])=>new Set(a).size===a.length;
const blockList=z.array(block).max(MAX_BLOCKS).refine(b=>distinct(b.map(x=>x.id))&&b.every(x=>x.type!=='records'||distinct(x.entries.map(e=>e.id))),'Duplicate component or row ID');
export const document=z.object({view,entries:z.array(entry).max(50),blocks:blockList.optional()}).strict();
export const revision=z.number().int().positive().max(2147483646);
export const operation=z.discriminatedUnion('op',[
  z.object({op:z.literal('add'),entry:entryFields}).strict(),
  z.object({op:z.literal('update'),id,entry:entryFields.partial()}).strict(),
  z.object({op:z.literal('view'),view}).strict(),
  z.object({op:z.literal('add_block'),block:blockInput}).strict(),
  z.object({op:z.literal('replace_block'),id,block:blockInput}).strict(),
  z.object({op:z.literal('remove_block'),id}).strict(),
  z.object({op:z.literal('order_blocks'),ids:z.array(id).max(MAX_BLOCKS).refine(distinct,'Duplicate component ID')}).strict(),
  z.object({op:z.literal('add_block_record'),id,entry:entryFields}).strict()
]);
export const change=z.object({spaceId:id,expectedRev:revision,change:operation}).strict();
export type Doc=z.infer<typeof document>;
export type Entry=z.infer<typeof entry>;
export type Block=z.infer<typeof block>;
export type BlockInput=z.infer<typeof blockInput>;
export type SpaceKind=z.infer<typeof kind>;
export type Change=z.infer<typeof change>;
export const TEMPLATES={
  blank:{name:'ページ',field:'コンポーネント',detail:'空のページに見出し・テキスト・一覧・表を追加できます。公開するまでは非公開です。'},
  family:{name:'家族の伝言板',field:'伝言',detail:'所有者・許可した家族・接続したAIだけ。外部から閲覧できません。'},
  news:{name:'個人ニュース',field:'記事',detail:'下書きは非公開。公開を押した版だけ読者に見えます。'}
} as const;
