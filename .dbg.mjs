import { chromium } from 'playwright-core';
const BASE='http://127.0.0.1:3111';
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const page=await (await browser.newContext({viewport:{width:390,height:844},locale:'ar'})).newPage();
await page.route('**/api/**',async r=>{
 const p=new URL(r.request().url()).pathname;
 const j=b=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(b)});
 if(p==='/api/auth/session')return j({user:{name:'أحمد الطيب',email:'a@b.c'},expires:'2099-01-01T00:00:00.000Z'});
 if(p==='/api/admin/authorization')return j({allowed:true,role:'owner'});
 if(p==='/api/admin/bookings')return j([{id:'B-1',ticket:'T-1',email:'x@y.z',name:'ن',event:'ف',category:'عادية',count:1,amount:1000,status:'pending',receiptTime:'',bookedAt:'',sortAt:'2026-12-11T00:00:00',initials:'ن',late:false,mine:false}]);
 if(p==='/api/admin/assignments')return j({events:[],members:[],assignments:[],assignableRoles:[]});
 return j([]);
});
for (const route of ['/admin/assignment','/admin/bookings']) {
  await page.goto(BASE+route,{waitUntil:'networkidle'}); await page.waitForTimeout(1000);
  const html = await page.locator('nav[aria-label="تنقل لوحة التحكم"]').innerHTML();
  console.log('---',route);
  console.log(html.replace(/<svg[\s\S]*?<\/svg>/g,'<svg/>').replace(/></g,'>\n<').split('\n').filter(l=>l.includes('class=')||l.includes('<span')).join(' | ').slice(0,900));
}
await browser.close();
