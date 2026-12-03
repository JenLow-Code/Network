import React, { useEffect, useState } from 'react';
import { Modal, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { Publication } from '@/domain/publication';
import { useAppTheme } from '@/theme/AppTheme';
import { useDreams } from '@/domain/dreamRepository';
import { api } from '@/lib/api/client';
import { TalentActions } from '@/components/talent/TalentActions';

type Need = { id:string; title: string; description?: string; category?:string };
type Candidate={id:string;handle:string;displayName:string};

/** One purposeful action per publication, separate from Fire / Prayer / Share. */
export function PublicationPrimaryAction({ item }: { item: Publication }) {
  const theme = useAppTheme();
  const [choosingNeed, setChoosingNeed] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [selectedNeed,setSelectedNeed]=useState<Need|null>(null);
  const [mode,setMode]=useState<'help'|'recommend'>('help');
  const [candidates,setCandidates]=useState<Candidate[]>([]);
  const [candidate,setCandidate]=useState<Candidate|null>(null);
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [encouraged,setEncouraged]=useState(false);
  const needs:Need[]=item.type==='dream'?(item.resources||[]).flatMap(r=>
    !r.confirmed&&r.category!=='financial'&&r.id?[{id:r.id,title:r.title,description:r.description,category:r.category}]:[]):[];
  useEffect(()=>{
    let live=true;setNotice('');setEncouraged(false);
    if(item.type==='dream'&&item.phase==='Croissance'&&!item.isOwner)
      void api<{encouraged:boolean}>('/api/publications/'+encodeURIComponent(item.id)+'/encouragement',{auth:'required'})
        .then(r=>{if(live)setEncouraged(r.encouraged);}).catch(()=>{});
    return()=>{live=false;};
  },[item.id,item.type,item.type==='dream'?item.phase:null]);
  const openContribution=async(next:'help'|'recommend')=>{
    setMode(next);setSelectedNeed(null);setCandidate(null);setCandidates([]);setMessage('');setNotice('');setChoosingNeed(true);
    if(next==='recommend'){
      setBusy(true);
      try{const r=await api<{items:Candidate[]}>('/api/publications/'+encodeURIComponent(item.id)+'/recommendation-candidates',{auth:'required'});setCandidates(r.items);}
      catch{setNotice('Impossible de charger les contacts disponibles.');}
      finally{setBusy(false);}
    }
  };
  const sendHelp=async()=>{
    if(!selectedNeed||busy||(mode==='recommend'&&!candidate))return;setBusy(true);setNotice('');
    try{
      await api('/api/publications/'+encodeURIComponent(item.id)+(mode==='recommend'?'/recommendation':'/help'),{auth:'required',method:'POST',body:{needId:selectedNeed.id,message:message.trim(),...(mode==='recommend'?{handle:candidate!.handle}:{})}});
      setChoosingNeed(false);setSelectedNeed(null);setCandidate(null);setMessage('');setNotice(mode==='recommend'?'Recommandation envoyée.':'Proposition envoyée.');
    }catch{setNotice('La proposition n’a pas été confirmée. Réessaie.');}
    finally{setBusy(false);}
  };
  const encourage=async()=>{
    if(busy||encouraged)return;setBusy(true);setNotice('');
    try{const r=await api<{encouraged:boolean}>('/api/publications/'+encodeURIComponent(item.id)+'/encouragement',{auth:'required',method:'POST'});if(!r.encouraged)throw Error();setEncouraged(true);}
    catch{setNotice('L’encouragement n’a pas été confirmé. Réessaie.');}
    finally{setBusy(false);}
  };
  // Semence's intentional-link interaction is integrated into its cover.
  if (item.type === 'dream' && item.phase === 'Rêve') return null;

  const contact = (topic?: string, introduction = false, customDraft?: string) => {
    setChoosingNeed(false);
    const draft = customDraft || (introduction
      ? 'Bonjour ' + item.author + ', je connais peut-être quelqu’un qui pourrait contribuer à votre aspiration « ' + item.title + ' ». Est-ce que nous pourrions en discuter avant toute mise en relation ?'
      : item.type === 'talent'
      ? 'Bonjour ' + item.author + ', j’aimerais collaborer avec vous autour de votre talent : ' + item.skill + '.'
      : topic
        ? 'Bonjour ' + item.author + ', je peux peut-être aider pour « ' + topic + ' » dans votre aspiration « ' + item.title + ' ». Pouvons-nous en parler ?'
        : 'Bonjour ' + item.author + ', j’aimerais échanger à propos de « ' + item.title + ' ».');
    router.push({
      pathname: '/chat/[id]',
      params: { id: 'member', recipient: item.author, draft },
    });
  };

  const needDialog = (
      <Modal transparent animationType="fade" visible={choosingNeed} onRequestClose={() => setChoosingNeed(false)}>
        <View style={styles.overlay}>
          <View style={[styles.dialog, { backgroundColor: theme.surface }]}>
            <View style={styles.dialogHeader}>
              <Text style={[styles.heading, { color: theme.foreground }]}>{mode==='recommend'?'Recommander un talent':'Comment peux-tu contribuer ?'}</Text>
              <Pressable onPress={() => setChoosingNeed(false)} accessibilityLabel="Fermer">
                <Ionicons name="close" size={22} color={theme.foreground} />
              </Pressable>
            </View>
            <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 20 }}>
              {mode==='recommend'?'Choisis un besoin et une personne de ton cercle.':'Choisis un besoin pour proposer ton aide.'}
            </Text>
            {needs.filter(need=>mode==='help'||need.category==='person').map((need, index) => (
              <Pressable
                key={need.title + '-' + index}
                accessibilityRole="button"
                disabled={busy} onPress={() => {setSelectedNeed(need);setCandidate(null);setNotice('');}}
                style={[styles.need, { borderColor: theme.border }]}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: theme.foreground, fontSize: 14, fontWeight: '600' }}>{need.title}</Text>
                  {!!need.description && <Text numberOfLines={3} style={{ color: theme.muted, fontSize: 12 }}>{need.description}</Text>}
                </View>
                <Ionicons name="arrow-forward" size={18} color={theme.foreground} />
              </Pressable>
            ))}
            {selectedNeed?<View style={{gap:10}}>
              <Text style={{color:theme.foreground,fontWeight:'600'}}>{selectedNeed.title}</Text>
              {mode==='recommend'?<View style={{gap:6}}>
                {candidates.map(person=><Pressable key={person.id} disabled={busy} accessibilityRole="button" accessibilityState={{selected:candidate?.id===person.id}} onPress={()=>setCandidate(person)} style={{padding:11,borderWidth:1,borderRadius:8,borderColor:candidate?.id===person.id?'#CB245C':theme.border}}>
                  <Text style={{color:theme.foreground,fontWeight:'600'}}>{person.displayName}</Text>
                </Pressable>)}
                {!busy&&!candidates.length?<Text style={{color:theme.muted,fontSize:12}}>Aucun contact visible à recommander.</Text>:null}
              </View>:null}
              <TextInput value={message} onChangeText={setMessage} maxLength={500} multiline editable={!busy} placeholder="Message facultatif" placeholderTextColor={theme.muted} style={{color:theme.foreground,minHeight:65,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:10}}/>
              <Pressable disabled={busy||(mode==='recommend'&&!candidate)} accessibilityRole="button" onPress={()=>void sendHelp()} style={{backgroundColor:'#CB245C',borderRadius:9,padding:13,alignItems:'center'}}>
                <Text style={{color:'#FFFFFF',fontWeight:'700'}}>{mode==='recommend'?'Envoyer la recommandation':'Envoyer la proposition'}</Text>
              </Pressable>
            </View>:null}
            {!!notice?<Text accessibilityRole="alert" style={{color:theme.accent,fontSize:12}}>{notice}</Text>:null}
          </View>
        </View>
      </Modal>
  );

  const unavailablePopup = (
    <Modal transparent animationType="fade" visible={unavailable} onRequestClose={() => setUnavailable(false)}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Fermer" onPress={() => setUnavailable(false)} />
        <View style={[styles.dialog, { backgroundColor: theme.surface, alignItems: 'center' }]}>
          <Ionicons name="construct-outline" size={26} color="#CB245C" />
          <Text style={[styles.heading, { color: theme.foreground, textAlign: 'center' }]}>Not ready yet :)</Text>
          <Text style={{ color: theme.muted, fontSize: 13, textAlign: 'center', lineHeight: 20 }}>
            Cette fonctionnalité arrive bientôt sur JenLow Network.
          </Text>
          <Pressable accessibilityRole="button" onPress={() => setUnavailable(false)} style={{ paddingVertical: 11, paddingHorizontal: 28 }}>
            <Text style={{ color: '#CB245C', fontWeight: '600' }}>Compris</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
  const button = (label: string, onPress: () => void, secondary = false, glyph?: keyof typeof Ionicons.glyphMap, disabled=false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={['Ajouter à mon aspiration','Partager ce verset','Créer une aspiration inspirée','Collaborer sur ce morceau','Je peux aider','Je connais quelqu’un qui pourrait aider','Encourager cette aspiration'].includes(label) ? onPress : () => setUnavailable(true)}
      style={[
        styles.action,
        styles.fullAction,
        secondary && styles.secondaryAction,
        { backgroundColor: secondary ? 'transparent' : '#CB245C', borderColor: theme.dark ? '#CB245C' : '#B84A7A' },
      ]}
    >
      {glyph && <Ionicons name={glyph} size={16} color={secondary ? (theme.dark ? '#E7B9CD' : '#963E67') : '#FFFFFF'} />}
      <Text style={[styles.actionLabel, { color: secondary ? (theme.dark ? '#E7B9CD' : '#963E67') : '#FFFFFF', flexShrink: 1, textAlign: 'center' }]}>{label}</Text>
      {!secondary && <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />}
    </Pressable>
  );
  const controls = (...buttons: React.ReactNode[]) => (
    <View style={{ paddingTop: 7, gap: 8 }}>
      {buttons}
      {!choosingNeed&&!!notice?<Text accessibilityRole="alert" style={{color:theme.accent,fontSize:12}}>{notice}</Text>:null}
      {needDialog}
      {unavailablePopup}
    </View>
  );

  if (item.type === 'dream') {
    if (item.phase === 'Initiation') return controls(
      button('Je peux aider', () => void openContribution('help'),false,undefined,busy||!needs.length||item.isOwner===true),
      button('Je connais quelqu’un qui pourrait aider', () => void openContribution('recommend'), true, 'people-outline',busy||!needs.some(n=>n.category==='person')||item.isOwner===true),
    );

    if (item.phase === 'Croissance') return controls(
      button(encouraged?'Encouragement envoyé':'Encourager cette aspiration', () => void encourage(),false,undefined,busy||encouraged||item.isOwner===true),
    );

    if (item.phase === 'Témoignage') return controls(
      button('Créer une aspiration inspirée', () => router.push({ pathname: '/my-dream/new', params: { inspiration: item.title, from: item.id } })),
      button('Partager l’impact de cette aspiration', () => contact(undefined, false,
        'Bonjour ' + item.author + ', votre aspiration « ' + item.title + ' » a eu un impact sur moi et j’aimerais vous raconter comment.'), true),
    );
    return null;
  }

  if (item.type === 'music') return controls(
    button('Collaborer sur ce morceau', () => router.push({ pathname: '/music-proposal/[id]', params: { id: item.id } })),
    button('Encourager l’artiste', () => contact(undefined, false,
      'Bonjour ' + item.author + ', je voulais vous encourager pour votre morceau « ' + item.title + ' » !'), true),
  );

  if (item.type === 'talent') return <TalentActions key={item.id} item={item} />;

  return <><BibleDreamPicker item={item} button={button} />{unavailablePopup}</>;
}

function BibleDreamPicker({
  item,
  button,
}: {
  item: Extract<Publication, { type: 'bible' }>;
  button: (label: string, onPress: () => void, secondary?: boolean, glyph?: keyof typeof Ionicons.glyphMap) => React.ReactNode;
}) {
  const theme = useAppTheme();
  const { items: dreams,appendBlock,flush } = useDreams();
  const [saving,setSaving]=useState(false),[error,setError]=useState('');
  const [open, setOpen] = useState(false);
  const share = () => {
    const url = 'https://network.jenlow.net/bible/publication?id=' + encodeURIComponent(item.id);
    void Share.share({ message: item.reference + ' — JenLow Network\n' + url });
  };
  return (
    <View style={{ gap: 8, paddingTop: 7 }}>
      {button('Ajouter à mon aspiration', () => setOpen(true))}
      {button('Partager ce verset', share, true, 'share-outline')}
      <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Annuler" onPress={() => setOpen(false)} />
          <View style={[styles.dialog, { backgroundColor: theme.surface }]}>
            <Text style={[styles.heading, { color: theme.foreground }]}>Ajouter ce verset à une aspiration</Text>
            {dreams.some(d=>d.phase!=='Témoignage') ? dreams.filter(d=>d.phase!=='Témoignage').map(dream => (
              <Pressable
                key={dream.id}
                accessibilityRole="button"
                disabled={saving} onPress={async()=>{setSaving(true);setError('');try{if(!(dream.blocks||[]).some(b=>b.kind==='publication-ref'&&b.content===item.id))appendBlock(dream.id,{id:'pub-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),kind:'publication-ref',content:item.id,title:item.reference,size:'wide',tone:'neutral',icon:'publication-bible'});if(!await flush())throw Error();setOpen(false);}catch{setError('Enregistrement non confirmé.');}finally{setSaving(false);}}}
                style={[styles.need, { borderColor: theme.border }]}
              >
                <Text style={{ color: theme.foreground, fontSize: 14 }}>{dream.title}</Text>
              </Pressable>
            )) : <Text style={{ color: theme.muted, fontSize: 13 }}>Crée d’abord une aspiration pour y ajouter ce verset.</Text>}
            {!!error?<Text accessibilityRole="alert" style={{color:theme.accent}}>{error}</Text>:null}
            <Pressable disabled={saving} onPress={() => setOpen(false)} style={{ paddingVertical: 10 }} accessibilityRole="button">
              <Text style={{ color: theme.muted, fontSize: 13 }}>Fermer</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  action: {
    minHeight: 52, paddingHorizontal: 17, paddingVertical: 14,
    borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 14,
  },
  actionLabel: { fontSize: 14, fontWeight: '700', letterSpacing: 0.1 },
  fullAction: { alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: 14 },
  compactAction: { minWidth: 0, minHeight: 42, justifyContent: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 10 },
  secondaryAction: { backgroundColor: 'transparent', borderWidth: 1, gap: 9 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 22 },
  dialog: { width: '100%', maxWidth: 460, alignSelf: 'center', padding: 22, gap: 14, borderRadius: 13 },
  dialogHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  heading: { fontFamily: 'serif', fontSize: 22, flex: 1 },
  need: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, paddingVertical: 12 },
});
