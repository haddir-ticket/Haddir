import { chromium } from 'playwright-core';
const BASE='http://127.0.0.1:3111', OUT='/downloads/nav-shots';
const bookings=[
 {id:'B-1042',ticket:'T-99831',email:'mona@example.com',name:'منى عثمان',event:'حسين الصادق',category:'ذهبية',count:2,amount:90000,status:'pending',receiptTime:'اليوم ١١:٢٠',bookedAt:'اليوم ١١:٢٠',sortAt:'2026-12-11T11:20:00',initials:'مع',late:false,mine:false},
 {id:'B-1041',ticket:'T-99830',email:'yaser@example.com',name:'ياسر بابكر',event:'طه سليمان',category:'عادية',count:1,amount:25000,status:'pending',receiptTime:'اليوم ١٠:٤٥',bookedAt:'اليوم ١٠:٤٥',sortAt:'2026-12-11T10:45:00',initials:'يب',late:false,mine:false},
 {id:'B-1039',ticket:'T-99822',email:'sara@example.com',name:'سارة الفكي',event:'فيلم الدفن الأخير',category:'عادية',count:3,amount:60000,status:'confirmed',receiptTime:'أمس ٩:١٠',bookedAt:'أمس ٩:١٠',sortAt:'2026-12-10T21:10:00',initials:'سف',late:false,mine:false}];
const events=[
 {id:'d0cee2f9-9437-4bf8-a026-ffac8bb82946',title:'حسين الصادق',date:'١٥ ديسمبر ٢٠٢٦',place:'الخرطوم بحري',startDate:'2026-12-15T19:00:00',city:'الخرطوم بحري',venue:'قاعة الصداقة'},
 {id:'11111111-2222-3333-4444-555555555555',title:'طه سليمان',date:'٢٠ ديسمبر ٢٠٢٦',place:'الخرطوم',startDate:'2026-12-20T20:00:00',city:'الخرطوم',venue:'مسرح البلدية'}];
const assignments={events:events.map(e=>({id:e.id,title:e.title,date:e.date,place:e.place})),members:[{email:'alshazlyaljaili@gmail.com',name:'أحمد الطيب',role:'owner'}],assignments:[{id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',eventId:events[0].id,eventTitle:'حسين الصادق',eventDate:'١٥ ديسمبر ٢٠٢٦',organizerEmail:'alshazlyaljaili@gmail.com',organizerName:'أحمد الطيب',memberRole:'owner',assignedAt:'2026-12-10T12:00:00Z'}],assignableRoles:['organizer','event_supervisor','admin_supervisor','advertiser']};
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar'});
const page=await ctx.newPage();
await page.route('**/api/**',async route=>{
  const p=new URL(route.request().url()).pathname;
  const json=b=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(b)});
  if(p==='/api/auth/session')return json({user:{name:'أحمد الطيب',email:'alshazlyaljaili@gmail.com'},expires:'2099-01-01T00:00:00.000Z'});
  if(p==='/api/admin/authorization')return json({allowed:true,role:'owner'});
  if(p==='/api/admin/bookings')return json(bookings);
  if(p==='/api/admin/events')return json(events);
  if(p==='/api/admin/assignments')return json(assignments);
  if(p==='/api/admin/users')return json({users:[{email:'alshazlyaljaili@gmail.com',name:'أحمد الطيب',role:'owner',phone:'249912345678',assignedCount:2,assignedEvents:['حسين الصادق','طه سليمان']}],total:1,page:1,perPage:25,pages:1,actorRole:'owner'});
  return json([]);
});
const settle=()=>page.waitForTimeout(1200);
for(const [route,name] of [['/admin/bookings','1-bookings'],['/admin/assignment','3-assignment'],['/admin/events','10-events']]){
  await page.goto(BASE+route,{waitUntil:'networkidle'}); await settle();
  await page.screenshot({path:`${OUT}/${name}.png`}); console.log(name,'ok');
}
await page.goto(BASE+'/admin/bookings',{waitUntil:'networkidle'}); await settle();
const homeHref=await page.getAttribute('header a[aria-label="الموقع الرئيسي"]','href');
await page.click('button[aria-label="فتح القائمة"]'); await page.waitForTimeout(700);
await page.screenshot({path:`${OUT}/4-drawer.png`});
const navText=(await page.textContent('aside nav'))||'';
console.log('menu items =',['الرئيسية','الفعاليات','الحجوزات','المالية','المستخدمون والأدوار','الإسناد','الإشعارات','الإعدادات','السجل','الحماية'].filter(t=>navText.includes(t)).length);
await page.click('nav a:has-text("المالية")'); await page.waitForTimeout(1500);
console.log('drawer nav ->',page.url());
await page.click('button[aria-label="فتح القائمة"]'); await page.waitForTimeout(600);
await page.click('nav a:has-text("الإعدادات")'); await page.waitForTimeout(1500);
console.log('settings ->',page.url());
const body=await page.textContent('main');
console.log('placeholder shown =',(body||'').includes('قيد التجهيز'));
await page.screenshot({path:`${OUT}/9-settings-placeholder.png`});
console.log('house href =',homeHref);
await browser.close();
