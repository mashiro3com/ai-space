import {z} from 'zod';
export const id=z.uuid();
export const kind=z.enum(['family','news']);
export const view=z.enum(['list','table']);
export const title=z.string().trim().min(1).max(100);
export const body=z.string().trim().min(1).max(4000);
const link=z.string().trim().max(300).refine(s=>s===''||/^https?:\/\//i.test(s),'Use an HTTP(S) link');
export const entryFields=z.object({title,body,source:link.default('')}).strict();
export const entry=entryFields.extend({id});
export const document=z.object({view,entries:z.array(entry).max(50)}).strict();
export const revision=z.number().int().positive().max(2147483646);
export const operation=z.discriminatedUnion('op',[
  z.object({op:z.literal('add'),entry:entryFields}).strict(),
  z.object({op:z.literal('update'),id,entry:entryFields.partial()}).strict(),
  z.object({op:z.literal('view'),view}).strict()
]);
export const change=z.object({spaceId:id,expectedRev:revision,change:operation}).strict();
export type Doc=z.infer<typeof document>;
export type Entry=z.infer<typeof entry>;
export type SpaceKind=z.infer<typeof kind>;
export type Change=z.infer<typeof change>;
export const TEMPLATES={
  family:{name:'家族の伝言板',field:'伝言',detail:'所有者・許可した家族・接続したAIだけ。外部から閲覧できません。'},
  news:{name:'個人ニュース',field:'記事',detail:'下書きは非公開。公開を押した版だけ読者に見えます。'}
} as const;
