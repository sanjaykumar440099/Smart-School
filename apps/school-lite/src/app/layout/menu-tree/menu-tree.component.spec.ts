import { it, expect } from "vitest";
import { reflectComponentType } from "@angular/core";
import { MenuTreeComponent } from "./menu-tree.component";
it("exposes the menu-tree accessibility host", () =>
  expect(reflectComponentType(MenuTreeComponent)?.selector).toBe(
    "nav[schoolTree]",
  ));

import {searchTree} from './menu-tree.component';
import type {NavNode} from '../../core/navigation/models';

it('finds Hindi children and English parents without orphaned headings', () => {
  const link: NavNode = {key:'example',type:'ROUTE',label:'Books',hindi:'पुस्तकें',route:'library',children:[],icon:'book',expanded:false,badge:'',color:'blue'};
  const group = {...link,key:'collection',type:'GROUP',label:'Library',hindi:'पुस्तकालय',route:'',children:[link]};
  const heading = {...link,type:'SECTION_HEADER',route:'',key:'operations'};
  expect(searchTree([heading,group],'पुस्तकें')).toEqual([heading,group]);
  expect(searchTree([group],'library')).toEqual([group]);
  expect(searchTree([heading,group],'missing')).toEqual([]);
});
