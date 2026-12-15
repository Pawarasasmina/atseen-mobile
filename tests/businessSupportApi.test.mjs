import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const load = async path => import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(await readFile(new URL(path, import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText).toString('base64')}`);
const {api,setAccessTokenProvider}=await load('../src/services/api.ts');
const {nativeRouteFor}=await load('../src/utils/nativeRoutes.ts');
test('booking and support notification links retain destination identifiers',()=>{
 assert.equal(nativeRouteFor('/settings/business?offer=offer-1','https://example.test').type,'business-bookings');
 const ticket=nativeRouteFor('/settings/support/report?ticket=ticket-1','https://example.test');
 assert.equal(ticket.type,'support-tickets');assert.equal(new URLSearchParams(ticket.query).get('ticket'),'ticket-1');
 assert.equal(nativeRouteFor('https://elsewhere.test/settings/business','https://example.test'),null);
});
test('business and support API methods send authenticated exact payloads',async()=>{
 const original=globalThis.fetch,calls=[];setAccessTokenProvider(()=> 'mock-token');
 globalThis.fetch=async(url,options)=>{calls.push({path:new URL(url).pathname,method:options.method||'GET',body:options.body?JSON.parse(options.body):null,auth:options.headers.Authorization});return Response.json({data:{tickets:[],items:[]}});};
 try {
 await api.getSupportTickets();await api.createSupportTicket('Bug','Something broke');await api.replySupportTicket('ticket/id','Please reopen');await api.getBusinessVerification();await api.getBusinessBookings();await api.requestBusinessBooking('offer','2030-01-01T12:00:00Z');await api.updateBusinessBooking('booking/id','CONFIRMED');await api.disputeBusinessBooking('booking/id','Not provided');
 assert.deepEqual(calls.map(x=>[x.path,x.method]),[['/api/support/tickets','GET'],['/api/support/tickets','POST'],['/api/support/tickets/ticket%2Fid/messages','POST'],['/api/business/verification','GET'],['/api/business/bookings','GET'],['/api/business/bookings','POST'],['/api/business/bookings/booking%2Fid','PATCH'],['/api/business/bookings/booking%2Fid/dispute','POST']]);
 assert.deepEqual(calls[1].body,{category:'Bug',text:'Something broke'});assert.deepEqual(calls[5].body,{offerId:'offer',scheduledAt:'2030-01-01T12:00:00Z'});assert.ok(calls.every(x=>x.auth==='Bearer mock-token'));
 }finally{globalThis.fetch=original;setAccessTokenProvider(null);}
});
test('licence upload uses private multipart document field without JSON content type',async()=>{
 const originalFetch=globalThis.fetch,originalForm=globalThis.FormData;
 class NativeForm {values=[];append(...args){this.values.push(args);}}
 globalThis.FormData=NativeForm;setAccessTokenProvider(()=> 'upload-token');let call;
 globalThis.fetch=async(url,options)=>{call={url,options};return Response.json({data:{verification:{status:'PENDING'}}});};
 try{await api.submitBusinessLicence({legalName:'Sample',country:'UAE',licenceNumber:'123',issuingAuthority:'Authority',documentType:'TRADE_LICENCE',expiresAt:'2030-12-31'},{uri:'file:///licence.pdf',name:'licence.pdf',type:'application/pdf'});assert.equal(call.options.headers['Content-Type'],undefined);assert.deepEqual(call.options.body.values[0],['document',{uri:'file:///licence.pdf',name:'licence.pdf',type:'application/pdf'}]);assert.ok(call.options.body.values.some(([key,value])=>key==='expiresAt'&&value==='2030-12-31'));}finally{globalThis.fetch=originalFetch;globalThis.FormData=originalForm;setAccessTokenProvider(null);}
});
test('additional settings and appeal routes resolve to native screens',()=>{
 for(const path of ['/settings/profile','/settings/account','/settings/security','/settings/notifications','/settings/content','/settings/direct-access','/settings/privacy','/settings/support/about']) assert.notEqual(nativeRouteFor(path,'https://example.test').type,'unavailable',path);
 const route=nativeRouteFor('/appeals/MessageReport/report-1','https://example.test');assert.equal(route.type,'appeal');assert.equal(route.id,'report-1');assert.equal(new URLSearchParams(route.query).get('model'),'MessageReport');
});
test('appeal and voice translation API payloads match web contracts',async()=>{
 const original=globalThis.fetch,calls=[];setAccessTokenProvider(()=> 'mock-token');globalThis.fetch=async(url,options)=>{calls.push([new URL(url).pathname,options.body?JSON.parse(options.body):null]);return Response.json({data:{languages:[],translatedText:'Hola'}});};
 try{await api.submitModerationAppeal('MessageReport','case','Please review this');await api.getVoiceTranslationLanguages();await api.translateVoiceTranscript('Hello','es','en');assert.deepEqual(calls,[['/api/appeals',{reportModel:'MessageReport',reportId:'case',statement:'Please review this'}],['/api/voice/translation-languages',null],['/api/voice/translate',{text:'Hello',targetLanguage:'es',sourceLanguage:'en'}]]);}finally{globalThis.fetch=original;setAccessTokenProvider(null);}
});
