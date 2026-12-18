export type Row=Record<string,string>;
export interface Content{settings:Row;lists:Record<string,Row[]>}
export interface ContentSchema{sections:string[];options:Record<string,string[]>;colors:string[];required:Record<string,string[]>}
export interface Published{design?:Design;template:string;content:Content}
export function rich(value:string){
 const escaped=value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 return escaped.split('\n').map(line=>line.startsWith('## ')?'<h3>'+line.slice(3)+'</h3>':line.startsWith('- ')?'<ul><li>'+line.slice(2)+'</li></ul>':line.startsWith('|')?'<table><tbody><tr>'+line.split('|').slice(1).map(x=>'<td>'+x+'</td>').join('')+'</tr></tbody></table>':'<p>'+line+'</p>').join('').replaceAll('</ul><ul>','').replaceAll('</tbody></table><table><tbody>','').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>').replace(/\[([^\]]+)\]\((https?:\/\/[^\s()]+)\)/g,'<a rel="noopener noreferrer" href="$2">$1</a>');
}

export interface Block{id:string;key:string;version:number;style:Record<string,any>;hide:string[];locked:boolean;editable:string[];widths?:number[];columns?:Block[][]}
export interface Design{category?:'Premium';schemaVersion:1;pages:{slug:string;blocks:Block[]}[]}
export interface Spec{thumbnail?:string;defaultConfig?:Record<string,string>;key:string;name:string;hi:string;category:string;source:string;fields:string[];style:Record<string,number|string[]>;version:number}
