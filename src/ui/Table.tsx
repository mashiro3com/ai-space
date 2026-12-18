/* Based on shadcn/ui Table (MIT), b19754fa65a9b47d361d1c4c3d4167505fdaf41c.
 * Native tags and registry slots retained; app CSS tokens replace Tailwind.
 * See docs/licenses/SHADCN-MIT.md. */
import type {ComponentProps} from 'react';

export function Table({className, ...props}:ComponentProps<'table'>){
  return <div data-slot="table-container" className="scroll" tabIndex={0} aria-label="表をスクロール">
    <table data-slot="table" className={className} {...props}/>
  </div>;
}
export function TableHeader(props:ComponentProps<'thead'>){return <thead data-slot="table-header" {...props}/>}
export function TableBody(props:ComponentProps<'tbody'>){return <tbody data-slot="table-body" {...props}/>}
export function TableRow(props:ComponentProps<'tr'>){return <tr data-slot="table-row" {...props}/>}
export function TableHead(props:ComponentProps<'th'>){return <th data-slot="table-head" {...props}/>}
export function TableCell(props:ComponentProps<'td'>){return <td data-slot="table-cell" {...props}/>}
export function TableCaption(props:ComponentProps<'caption'>){return <caption data-slot="table-caption" {...props}/>}
