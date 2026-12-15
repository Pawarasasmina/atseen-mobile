const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ts = require('typescript'), React = require('react'), { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
const content = node => node.children.map(child => typeof child === 'string' ? child : content(child)).join('');
const native = { Platform:{OS:'android'}, StyleSheet:{create:value=>value}, AppState:{addEventListener:()=>({remove(){}})}, Alert:{alert:(_title,_body,buttons)=>buttons?.at(-1)?.onPress?.()} };
for(const name of ['View','Text','TextInput','Pressable','Modal','ScrollView','KeyboardAvoidingView','RefreshControl','ActivityIndicator']) native[name]=name;
function load(file, api, extras = {}) {
  const cache = {};
  function compile(target) {
    if(cache[target]) return cache[target];
    const module = {exports:{}}; cache[target]=module.exports;
    const code=ts.transpileModule(fs.readFileSync(target,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    const mock = id => {
      if(id === 'react' || id === 'react/jsx-runtime') return require(id);
      if(id === 'react-native') return native;
      if(id === 'react-native-safe-area-context') return {SafeAreaProvider:'SafeAreaProvider',SafeAreaView:'SafeAreaView'};
      if(id === '@expo/vector-icons') return {Feather:'Feather'};
      if(id === '@react-native-community/datetimepicker') return {__esModule:true,default:'DateTimePicker'};
      if(id === 'expo-document-picker') return extras.picker || {getDocumentAsync:async()=>({canceled:true})};
      if(id.endsWith('/api')) return {api};
      if(id.startsWith('.')) { const base=path.resolve(path.dirname(target),id); return compile(fs.existsSync(base+'.tsx')?base+'.tsx':base+'.ts'); }
      throw new Error(id);
    };
    new Function('require','module','exports',code)(mock,module,module.exports);cache[target]=module.exports;return module.exports;
  }
  return compile(path.resolve(__dirname,'../src/components/settings',file+'.tsx'));
}
const flush = async () => act(async()=>{await new Promise(resolve=>setImmediate(resolve));});
const button = (tree,label) => tree.root.findAllByType('Pressable').find(node=>content(node)===label || node.props.accessibilityLabel===label);
async function press(tree,label) { const node=button(tree,label);assert.ok(node,`Button ${label}`);assert.ok(!node.props.disabled,`${label} enabled`);await act(async()=>node.props.onPress());await flush(); }
async function input(tree,label,value) { await act(async()=>tree.root.findByProps({accessibilityLabel:label}).props.onChangeText(value)); }
const booking = { _id:'booking', service:'Consultation',business:{_id:'business',username:'shop'},customer:{_id:'customer',username:'maya'},status:'REQUESTED',scheduledAt:'2026-01-01T12:00:00Z',price:150,currency:'LKR' };

test('business and support modal owns its safe area and avoids duplicate automatic scroll insets',async()=>{
 const {BusinessFlowScreen}=load('BusinessFlowPrimitives',{});let tree;
 await act(async()=>{tree=create(React.createElement(BusinessFlowScreen,{title:'Bookings',onClose(){}},React.createElement('Text',{},'Content')));});
 const modal=tree.root.findByType('Modal');assert.equal(modal.props.presentationStyle,'fullScreen');
 const provider=modal.findByType('SafeAreaProvider');assert.ok(provider.findByType('SafeAreaView'));
 const scroll=provider.findByType('ScrollView');assert.equal(scroll.props.contentInsetAdjustmentBehavior,'never');assert.equal(scroll.props.automaticallyAdjustKeyboardInsets,false);
 await act(async()=>tree.unmount());
});

test('support requests send to admin API, preserve failed drafts, show replies and reopen solved tickets', async()=>{
  const calls=[];let fail=true;
  const solved={id:'ticket',category:'PROBLEM',status:'SOLVED',createdAt:'2026-12-15',messages:[{id:'admin',from:'ADMIN',text:'We fixed this for you',createdAt:'2026-12-15'}]};
  const api={getSupportTickets:async()=>({tickets:[solved]}),createSupportTicket:async(category,text)=>{calls.push([category,text]);if(fail)throw Error('Service unavailable');return {ticket:{...solved,status:'NEW'}};},replySupportTicket:async(id,text)=>{calls.push([id,text]);return {ticket:{...solved,status:'NEW',messages:[...solved.messages,{id:'reply',from:'USER',text,createdAt:'2026-12-15'}]}};}};
  const {ReportProblemScreen}=load('ReportProblemScreen',api);let tree;
  await act(async()=>{tree=create(React.createElement(ReportProblemScreen,{onClose(){}}));});await flush();
  await input(tree,'What happened?','My booking is missing');await press(tree,'Send request');
  assert.equal(tree.root.findByProps({accessibilityLabel:'What happened?'}).props.value,'My booking is missing');assert.match(content(tree.root),/Service unavailable/);
  fail=false;await press(tree,'Send request');assert.match(content(tree.root),/We fixed this for you/);assert.match(content(tree.root),/Your request/);
  await input(tree,'Reply to support','I still need help');await press(tree,'Send reply');assert.deepEqual(calls.at(-1),['ticket','I still need help']);
  await act(async()=>tree.unmount());
  await act(async()=>{tree=create(React.createElement(ReportProblemScreen,{onClose(){},initialTicketId:'ticket'}));});await flush();
  await input(tree,'Reply to support','Please reopen');await press(tree,'Reopen and send');assert.deepEqual(calls.at(-1),['ticket','Please reopen']);await act(async()=>tree.unmount());
});

test('customer booking actions cancel and dispute, without business licence controls',async()=>{
  let current={...booking};const calls=[];
  const api={getBusinessBookings:async()=>({items:[current]}),updateBusinessBooking:async(id,status)=>{calls.push([id,status]);current={...current,status};return {item:current};},disputeBusinessBooking:async(id,reason)=>{calls.push([id,reason]);current={...current,status:'DISPUTED',dispute:{openedAt:'2026-12-15'}};return {item:current};}};
  const {BusinessBookingsScreen}=load('BusinessBookingsScreen',api);let tree;
  await act(async()=>{tree=create(React.createElement(BusinessBookingsScreen,{profile:{id:'customer',profileAccountType:'creator'},onClose(){}}));});await flush();
  assert.doesNotMatch(content(tree.root),/Business verification|Confirm booking/);
  await press(tree,'Cancel booking');assert.deepEqual(calls[0],['booking','CANCELLED']);await press(tree,'Report booking dispute');await input(tree,'Booking dispute reason','The business did not attend');await press(tree,'Send to support');assert.match(content(tree.root),/Dispute under review/);await act(async()=>tree.unmount());
});

test('business owner confirms and completes booking and sees support resolution',async()=>{
  let current={...booking};const calls=[];
  const api={getBusinessBookings:async()=>({items:[current]}),getBusinessVerification:async()=>({verification:{status:'APPROVED',eligible:true,expiresAt:'2030-12-31'}}),updateBusinessBooking:async(id,status)=>{calls.push([id,status]);current={...current,status};return {item:current};}};
  const {BusinessBookingsScreen}=load('BusinessBookingsScreen',api);let tree;
  await act(async()=>{tree=create(React.createElement(BusinessBookingsScreen,{profile:{id:'business',profileAccountType:'business'},onClose(){}}));});await flush();assert.match(content(tree.root),/Business verification/);
  await press(tree,'Confirm booking');await press(tree,'Mark completed');assert.deepEqual(calls,[['booking','CONFIRMED'],['booking','COMPLETED']]);await act(async()=>tree.unmount());
});

test('offer requests use chosen future date and return to booking history',async()=>{
  const calls=[];const api={getBusinessBookings:async()=>({items:[]}),getFeedPost:async()=>({post:{id:'offer',text:'A service',price:150,currency:'LKR',businessOffer:true}}),requestBusinessBooking:async(...args)=>{calls.push(args);return {item:booking};}};
  const {BusinessBookingsScreen}=load('BusinessBookingsScreen',api);let tree;
  await act(async()=>{tree=create(React.createElement(BusinessBookingsScreen,{profile:{id:'customer',profileAccountType:'creator'},offerId:'offer',onClose(){}}));});await flush();
  assert.equal(button(tree,'Request booking').props.disabled,true);await press(tree,'Requested date and time');const future=new Date(Date.now()+86400000*3);
  await act(async()=>tree.root.findByType('DateTimePicker').props.onChange({type:'set'},future));await press(tree,'Request booking');assert.equal(calls[0][0],'offer');assert.ok(new Date(calls[0][1])>new Date());assert.doesNotMatch(content(tree.root),/Choose time/);await act(async()=>tree.unmount());
});

test('licence picker uploads selected private document and all form details',async()=>{
  const calls=[];const api={submitBusinessLicence:async(details,file)=>{calls.push([details,file]);return {verification:{status:'PENDING'}};}};
  const {BusinessLicencePanel}=load('BusinessLicencePanel',api,{picker:{getDocumentAsync:async()=>({canceled:false,assets:[{uri:'file:///licence.pdf',name:'licence.pdf',mimeType:'application/pdf'}]})}});let tree, saved;
  await act(async()=>{tree=create(React.createElement(BusinessLicencePanel,{verification:null,onSaved:value=>{saved=value;},onBusyChange(){}}));});
  for(const label of ['Legal business name','Country','Licence / registration number','Issuing authority']) await input(tree,label,label==='Country'?'UAE':'Sample business');
  await press(tree,'Licence expiry date');await act(async()=>tree.root.findByType('DateTimePicker').props.onChange({type:'set'},new Date('2030-12-31T12:00:00')));await press(tree,'Choose licence document');await press(tree,'Submit for review');
  assert.equal(calls[0][0].expiresAt,'2030-12-31');assert.equal(calls[0][1].type,'application/pdf');assert.equal(saved.status,'PENDING');await act(async()=>tree.unmount());
});
test('moderation appeals validate statements, preserve rejected drafts and submit once',async()=>{
 let attempts=0;const calls=[];const api={submitModerationAppeal:async(...args)=>{attempts++;calls.push(args);if(attempts===1)throw Error('Try again later');}};
 const {ModerationAppealScreen}=load('ModerationAppealScreen',api);let tree;
 await act(async()=>{tree=create(React.createElement(ModerationAppealScreen,{model:'MessageReport',reportId:'case-1',onClose(){}}));});
 assert.equal(button(tree,'Submit appeal').props.disabled,true);await input(tree,'Appeal statement','Please review the missing context');await press(tree,'Submit appeal');assert.match(content(tree.root),/Try again later/);assert.equal(tree.root.findByProps({accessibilityLabel:'Appeal statement'}).props.value,'Please review the missing context');await press(tree,'Submit appeal');assert.match(content(tree.root),/Appeal submitted/);assert.deepEqual(calls[1],['MessageReport','case-1','Please review the missing context']);await act(async()=>tree.unmount());
});
test('voice translation uses server language choices and returns translated draft metadata',async()=>{
 const calls=[];const api={getVoiceTranslationLanguages:async()=>({languages:[{code:'es',name:'Spanish'}]}),transcribeVoiceNote:async()=>({transcript:'A local service',language:'en'}),translateVoiceTranscript:async(...args)=>{calls.push(args);return {translatedText:'Un servicio local'};}};
 const {VoiceTranslationPanel}=load('../VoiceTranslationPanel',api);let tree,copy;
 await act(async()=>{tree=create(React.createElement(VoiceTranslationPanel,{audioUri:'file:///voice.m4a',onChange:value=>{copy=value;}}));});await press(tree,'Transcript & translation');await press(tree,'Transcribe recording');await press(tree,'Translate transcript');assert.deepEqual(calls,[['A local service','es','en']]);assert.equal(copy.translations[0].text,'Un servicio local');assert.match(content(tree.root),/Un servicio local/);await act(async()=>tree.unmount());
});
