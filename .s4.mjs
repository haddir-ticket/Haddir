import { chromium } from 'playwright-core';
const BASE='http://127.0.0.1:3111', OUT='/downloads/nav-shots';
const bookings=[
 {id:'B-1042',ticket:'T-99831',email:'mona@example.com',name:'منى عثمان',event:'حسين الصادق',category:'ذهبية',count:2,amount:90000,status:'pending',receiptTime:'اليوم ١١:٢٠',bookedAt:'اليوم ١١:٢٠',sortAt:'2026-12-11T11:20:00',initials:'مع',late:false,mine:false},
 {id:'B-1041',ticket:'T-99830',email:'yaser@example.com',name:'ياسر بابكر',event:'طه سليمان',category:'عادية',count:1,amount:25000,status:'pending',receiptTime:'اليوم ١٠:٤٥',bookedAt:'اليوم ١٠:٤٥',sortAt:'2026-12-11T10:45:00',initials:'يب',late:false,mine:false},
 {id:'B-1039',ticket:'T-99822',email:'sara@example.com',name:'سارة الفكي',event:'فيلم الدفن الأخير',category:'عادية',count:3,amount:60000,status:'confirmed',receiptTime:'أمس ٩:١٠',bookedAt:'أمس ٩:١٠',sortAt:'2026-12-10T21:10:00',initials:'سف',late:false,mine:false}];
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const page=await (await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar'})).newPage();
await page.route('**/api/**',async r=>{
 const p=new URL(r.request().url()).pathname;
 const j=b=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(b)});
 if(p==='/api/auth/session')return j({user:{name:'أحمد الطيب',email:'a@b.c'},expires:'2099-01-01T00:00:00.000Z'});
 if(p==='/api/admin/authorization')return j({allowed:true,role:'owner'});
 if(p==='/api/admin/bookings')return j(bookings);
 return j([]);
});
await page.goto(BASE+'/admin/bookings',{waitUntil:'networkidle'});
await page.waitForTimeout(1300);
const text=await page.textContent('main');
console.log('scanner text on bookings =',(text||'').includes('مسح التذاكر'));
await page.screenshot({path:`${OUT}/1-bookings.png`});
await browser.close();
