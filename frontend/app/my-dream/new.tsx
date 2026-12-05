import { Text } from '@/i18n/LocalizedText';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useDreams } from '@/domain/dreamRepository';
import { useAuth } from '@/context/AuthProvider';
import { useApp } from '@/context/AppContext';
import { Nav } from '@/components/navigation/Nav';
import { PageHeader } from '@/components/navigation/PageHeader';
import { pickDreamImage } from '@/lib/pickDreamImage';
import {ApiRequestError} from '@/lib/api/client';
import { useAppTheme } from '@/theme/AppTheme';
import {workspaceCanvas,WORKSPACE_TITLE_GAP} from '@/theme/workspaceLayout';
import { DreamPhaseButton, DreamPhaseField, dreamPhaseFieldLabelTypography } from '@/components/dream/DreamPhaseLayout';

export default function NewDream() {
  const {width}=useWindowDimensions();
  const { inspiration } = useLocalSearchParams<{ inspiration?: string }>();
  const { createPersisted, ready, storageError } = useDreams();
  const { user, initialized } = useAuth();
  const { email } = useApp();
  // Avoid storing a signed-in user's new Dream under the temporary guest key.
  const accountReady = initialized && (!user ||
    (typeof user.email === 'string' && user.email.toLowerCase() === email.toLowerCase()));
  const canSave = ready && accountReady && !storageError;
  const theme = useAppTheme();
  const [title, setTitle] = useState(inspiration ? 'Autour de ' + inspiration : '');
  const [summary, setSummary] = useState(inspiration ? 'Cette inspiration me donne envie de créer quelque chose de nouveau.' : '');
  const [image, setImage] = useState('');
  const [saving,setSaving] = useState(false);
  const [preparing,setPreparing]=useState(false);
  const submitting=useRef(false);
  const [saveError,setSaveError] = useState('');
  const valid = title.trim().length > 2;

  const save = async () => {
    if (!valid || !canSave || saving || preparing || submitting.current) return;
    submitting.current=true;
    setSaving(true);
    setSaveError('');
    try {
      const id = await createPersisted({
        title: title.trim(),
        summary: summary.trim(),
        image: image.trim(),
        needs: [],
      });
      router.replace({ pathname: '/my-dream/[id]', params: { id, compose: '1' } });
    } catch (error) {
      if(error instanceof ApiRequestError){
        const code=error.code;
        const reason=code==='invalid_publication'?'Vérifie le nom, le but ou l’image de couverture.':code==='aspiration_limit'?'La limite de 100 aspirations est atteinte.':error.status===413?'L’image ou le contenu est trop volumineux.':error.status===401?'Reconnecte-toi pour enregistrer cette aspiration.':'L’aspiration n’a pas pu être enregistrée. Réessaie.';
        setSaveError(reason+' ('+code+(error.requestId?' · '+error.requestId:'')+')');
      }else setSaveError('Enregistrement non confirmé. Réessaie.');
    } finally {
      submitting.current=false;
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ ...workspaceCanvas(width),paddingTop:12,paddingBottom:70 }}>
        <PageHeader title="Nouvelle aspiration" />
        <View style={{width:'100%',maxWidth:660,alignSelf:'flex-start',
          marginTop:WORKSPACE_TITLE_GAP}}>
          <Text style={{ color: theme.muted, fontSize: 14, lineHeight: 23, marginBottom: 33 }}>
            Une idée suffit pour commencer. Tu pourras ensuite rassembler tes inspirations et faire grandir cette aspiration.
          </Text>

          <DreamPhaseField label="Nom de mon aspiration *" value={title} onChange={setTitle}
            labelNotice="Le nom sera conservé lors des étapes suivantes." />
          <DreamPhaseField label="Mon but" value={summary} onChange={setSummary} multiline />

          <View style={{ marginTop: 19, paddingTop: 25 }}>
            <Text style={{ color: theme.foreground, ...dreamPhaseFieldLabelTypography, marginBottom: 7 }}>Image de couverture</Text>
            <Pressable
              onPress={() => pickDreamImage(uri=>{setImage(uri);setSaveError('');},
                setSaveError,setPreparing)}
              disabled={preparing||saving}
              accessibilityRole="button"
              accessibilityState={{disabled:preparing||saving}}
              accessibilityLabel={image?"Changer l'image":"Choisir une image"}
              style={{
                borderWidth: 1, borderStyle: 'dashed', borderColor: theme.border,
                backgroundColor: theme.surface, borderRadius: 13,
                minHeight: image ? 188 : 110, overflow: 'hidden',
                alignItems: 'center', justifyContent: 'center',
              }}
            >
              {preparing?<ActivityIndicator color={theme.accent}/>:image ? (
                <>
                  <Image source={{ uri: image }} resizeMode="cover" style={{ width: '100%', height: 188 }}/>
                  <View style={{ backgroundColor: theme.surface, padding: 11, width: '100%', alignItems: 'center' }}>
                    <Text style={{ color: theme.foreground, fontWeight: '600', fontSize: 12 }}>Changer l'image</Text>
                  </View>
                </>
              ) : (
                <Ionicons name="add" size={32} color={theme.foreground}/>
              )}
            </Pressable>
          </View>
          <View style={{ marginTop: 28 }}>
            <DreamPhaseButton label={saving?'Enregistrement…':'Planter cette semence'}
              onPress={()=>{void save();}} disabled={!valid||!canSave||saving||preparing}/>
            {!canSave&&!storageError?<Text style={{color:theme.muted,fontSize:12,marginTop:10}}>
              Chargement de tes aspirations…
            </Text>:null}
            {(saveError||storageError)?<Text accessibilityRole="alert"
              style={{fontSize:12,lineHeight:19,marginTop:10,color:'#B24753'}}>
              {saveError||storageError}
            </Text>:null}
          </View>
        </View>
      </ScrollView>
      <Nav />
    </SafeAreaView>
  );
}
