import { useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { api } from '../../services/api';
import { BusinessFlowScreen, f, failureText } from './BusinessFlowPrimitives';
import { SettingsButton as Button } from './SettingsPrimitives';
export function ModerationAppealScreen({ model, reportId, onClose }: { model: string; reportId: string; onClose: () => void }) {
  const [statement,setStatement]=useState(''),[busy,setBusy]=useState(false),[sent,setSent]=useState(false),[error,setError]=useState('');const lock=useRef(false);
  const valid=['MessageReport','PublicationReport'].includes(model) && Boolean(reportId);
  const send=async()=>{if(lock.current||!valid||statement.trim().length<10)return;lock.current=true;setBusy(true);setError('');try{await api.submitModerationAppeal(model,reportId,statement.trim());setSent(true);}catch(failure){setError(failureText(failure));}finally{lock.current=false;setBusy(false);}};
  return <BusinessFlowScreen title="Appeal a decision" onClose={onClose} busy={busy}>{sent ? <View style={f.card}><Text style={f.heading}>Appeal submitted</Text><Text style={f.muted}>Our team will review your appeal. You will receive an update in your notifications.</Text><Button title="Done" onPress={onClose} /></View> : !valid ? <Text accessibilityRole="alert" style={f.error}>This appeal link is invalid.</Text> : <View style={f.card}><Text style={f.heading}>Request another review</Text><Text style={f.muted}>Explain why you believe the moderation decision should be reconsidered. You can submit one appeal for this case.</Text><Text style={f.label}>Your statement</Text><TextInput accessibilityLabel="Appeal statement" editable={!busy} multiline maxLength={3000} value={statement} onChangeText={setStatement} style={[f.input,{minHeight:180,textAlignVertical:'top'}]} /><Text style={f.muted}>{statement.length}/3000</Text><Button title={busy?'Submitting…':'Submit appeal'} primary disabled={busy||statement.trim().length<10} onPress={()=>void send()} />{error?<Text accessibilityRole="alert" style={f.error}>{error}</Text>:null}</View>}</BusinessFlowScreen>;
}
