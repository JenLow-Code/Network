import React, { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { NetworkLogo } from '@/components/brand/NetworkLogo';
import { GoogleMark } from '@/icons/GoogleMark';
import { useAuth } from '@/context/AuthProvider';
import { useAppTheme } from '@/theme/AppTheme';
import { PAGE_TITLE_FONT_SIZE, PAGE_TITLE_LINE_HEIGHT } from '@/theme/workspaceLayout';

export default function Login() {
  const theme=useAppTheme();
  const [register, setRegister] = useState(false),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [name, setName] = useState(''),
    [confirmation, setConfirmation] = useState(''),
    [remember, setRemember] = useState(true),
    [signupEmail, setSignupEmail] = useState<string|null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const submitting=useRef(false);
  const { signIn, signUp, signInWithSocial, resetPassword, configured,
    apiIssue,validationError,authFailure,revalidate,signOut } = useAuth();
  const submit = async () => {
    if (busy || submitting.current || !configured || !email.trim() || !password) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (register && !name.trim()) {
      setError('Veuillez renseigner votre nom.');
      return;
    }
    if (register && password.length < 12) {
      setError('Your password must contain at least 12 characters.');
      return;
    }
    if(register && password!==confirmation){
      setError('Les mots de passe ne correspondent pas.');
      return;
    }
    submitting.current=true;
    setError('');
    setBusy(true);
    try {
      if (register) {
        const result = await signUp(name, email, password);
        if (result === 'email_confirmation_required') {
          setSignupEmail(email.trim());
          setPassword('');setConfirmation('');
          return;
        }
      } else await signIn(email, password, remember);
      router.replace('/discover');
    } catch (e) {
      const key = e instanceof Error ? e.message : 'request_failed';
      const errors: Record<string, string> = {
        invalid_credentials: 'Wrong email or password.',
        rate_limited: 'Too many attempts. Please try again in 15 minutes.',
        email_unavailable: 'This email already has an account. Please sign in.',
        invalid_registration: 'Please enter your name, email and a stronger password.',
        registration_failed: 'Registration could not be completed.',
        server_not_configured: 'The authentication server is not configured yet.',
        password_auth_unavailable:
          'Email sign-in is temporarily unavailable. The server needs an authentication provider.',
        request_failed: 'Unable to reach the server. Check your internet connection.',
        jenlow_api_unavailable:
          'Votre compte a été reconnu par Supabase, mais pas encore par JenLow. Accès bloqué jusqu’à la vérification du serveur.',
      };
      setError(errors[key] || key);
    } finally {
      submitting.current=false;
      setBusy(false);
    }
  };
  if(signupEmail!==null)return (
    <SafeAreaView style={[s.safe,{backgroundColor:theme.background}]}>
      <ScrollView contentContainerStyle={[s.root,{width:'100%',maxWidth:480,alignSelf:'center',justifyContent:'center',gap:14}]}>
        <NetworkLogo/>
        <Ionicons name="mail-outline" size={48} color={theme.accent}/>
        <Text accessibilityRole="header" style={{fontSize:PAGE_TITLE_FONT_SIZE,lineHeight:PAGE_TITLE_LINE_HEIGHT,fontWeight:'700',color:theme.foreground,textAlign:'center'}}>Demande d'inscription réussie</Text>
        <Text style={{fontSize:15,lineHeight:23,color:theme.foreground,textAlign:'center'}}>Veuillez vérifier votre boîte mail et suivre le lien de confirmation pour finaliser votre inscription.</Text>
        <Text style={{fontSize:14,color:theme.muted,textAlign:'center'}}>{signupEmail}</Text>
        <Text style={{fontSize:12,color:theme.muted,textAlign:'center'}}>Si vous ne voyez pas le message, vérifiez vos courriers indésirables.</Text>
        <Pressable accessibilityRole="button" onPress={()=>{setSignupEmail(null);setRegister(false);setError('');}} style={[s.continue,{backgroundColor:theme.dark?'#F7F4ED':'#242322'}]}><Text style={[s.continueLabel,{color:theme.dark?'#242322':'#FFFFFF'}]}>Retour à la connexion</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
  return (
    <SafeAreaView style={[s.safe,{backgroundColor:theme.background}]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={[s.root,{width:'100%',maxWidth:480,alignSelf:'center'}]} keyboardShouldPersistTaps="handled">
          <View style={s.top}>
            <NetworkLogo />
          </View>
          <Text style={[s.heading,{fontSize:PAGE_TITLE_FONT_SIZE,lineHeight:PAGE_TITLE_LINE_HEIGHT,color:theme.foreground}]}>{register ? 'Bienvenue sur JenLow' : 'Bienvenue !'}</Text>
          <Text style={[s.subheading,{color:theme.muted}]}>
            {register ? 'Créer mon compte' : 'Se connecter à JenLow Network'}
          </Text>
          {validationError?<View style={{width:'100%',gap:10,
            borderWidth:1,borderRadius:12,borderColor:theme.border,
            backgroundColor:theme.surface,padding:14,marginBottom:16}}>
            <Text style={{fontWeight:'700',fontSize:13,color:theme.foreground}}>
              Accès à JenLow momentanément verrouillé
            </Text>
            <Text style={{color:theme.muted,fontSize:12,lineHeight:19}}>
              {apiIssue
                ?'Supabase reconnaît ce compte, mais JenLow ne peut pas encore vérifier son identité auprès du serveur. Aucune page privée, y compris Découvrir, n’est accessible.'
                :'La session n’a pas pu être vérifiée. Aucune page privée n’est accessible.'}
            </Text>
            {authFailure?<Text style={{color:theme.muted,fontSize:11}}>
              Diagnostic serveur : {authFailure}
            </Text>:null}
            <Pressable accessibilityRole="button"
              onPress={()=>{void revalidate();}}
              style={{minHeight:38,backgroundColor:'#CB245C',
                borderRadius:9,justifyContent:'center',alignItems:'center'}}>
              <Text style={{fontWeight:'700',fontSize:12,color:'#FFFFFF'}}>
                Réessayer la vérification
              </Text>
            </Pressable>
            <Pressable accessibilityRole="button"
              onPress={()=>{void signOut();}}
              style={{padding:7,alignItems:'center'}}>
              <Text style={{fontWeight:'600',fontSize:11,color:theme.muted}}>
                Changer de compte
              </Text>
            </Pressable>
          </View>:null}
          {register ? (
            <TextInput
              value={name}
              onChangeText={setName}
              autoComplete="name"
              placeholder="Nom affiché"
              placeholderTextColor={theme.muted}
              style={[s.input,{backgroundColor:theme.surface,borderColor:theme.border,color:theme.foreground}]}
            />
          ) : null}
          <TextInput
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete={register?'email':'username'}
            returnKeyType={register?'next':'go'}
            onSubmitEditing={()=>{if(!register&&email.trim()&&password)void submit();}}
            placeholder="email@domain.com"
            placeholderTextColor={theme.muted}
            style={[s.input,{backgroundColor:theme.surface,borderColor:theme.border,color:theme.foreground}]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete={register ? 'new-password' : 'current-password'}
            returnKeyType={register?'next':'go'}
            onSubmitEditing={()=>{if(!register&&email.trim()&&password)void submit();}}
            placeholder={register?'Mot de passe (12 caractères minimum)':'Mot de passe'}
            placeholderTextColor={theme.muted}
            style={[s.input,{backgroundColor:theme.surface,borderColor:theme.border,color:theme.foreground}]}
          />
          {register ? (
            <TextInput
              value={confirmation}
              onChangeText={setConfirmation}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              returnKeyType="go"
              onSubmitEditing={()=>{if(email.trim()&&password&&confirmation)void submit();}}
              placeholder="Confirmer le mot de passe"
              placeholderTextColor={theme.muted}
              style={[s.input,{backgroundColor:theme.surface,borderColor:theme.border,color:theme.foreground}]}
            />
          ) : (
            <Pressable accessibilityRole="checkbox" accessibilityLabel="Se souvenir de moi" accessibilityState={{checked:remember,disabled:busy}} disabled={busy} onPress={()=>setRemember(v=>!v)} style={{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:8,minHeight:44}}>
              <Ionicons name={remember?'checkbox-outline':'square-outline'} size={22} color={remember?theme.accent:theme.muted}/>
              <Text style={{fontSize:14,color:theme.foreground}}>Se souvenir de moi</Text>
            </Pressable>
          )}
          {error ? <Text style={[s.error,{color:theme.dark?'#FFB0C8':'#A91C58'}]}>{error}</Text> : null}
          {!configured ? (
            <Text style={s.error}>
              Authentication setup required. Connect your Supabase project first.
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={busy || !configured}
            onPress={() => {
              void submit();
            }}
            style={[s.continue,{backgroundColor:theme.dark?'#F7F4ED':'#242322'}, busy && { opacity: 0.5 }]}
          >
            <Text style={[s.continueLabel,{color:theme.dark?'#242322':'#FFFFFF'}]}>
              {busy ? 'Connexion…' : register ? 'Créer mon compte' : 'Se connecter'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setRegister(!register);
              setPassword('');setConfirmation('');
              setError('');
            }}
            style={{ paddingVertical: 17 }}
          >
            <Text style={{ fontSize: 12, color: theme.accent }}>
              {register ? 'Déjà un compte ? Se connecter' : 'Première fois ? Créer un compte'}
            </Text>
          </Pressable>
          <View style={s.separator}>
            <View style={[s.line,{backgroundColor:theme.border}]} />
            <Text style={[s.or,{color:theme.muted}]}>ou</Text>
            <View style={[s.line,{backgroundColor:theme.border}]} />
          </View>
          <Pressable
            disabled={!configured || busy}
            onPress={() => {
              setBusy(true);
              void signInWithSocial('google')
                .catch(e => setError(e.message || 'Google login failed'))
                .finally(() => setBusy(false));
            }}
            style={[s.oauth,{backgroundColor:theme.surface,borderColor:theme.border,borderWidth:1}, (!configured || busy) && { opacity: 0.55 }]}
          >
            <GoogleMark size={18} />
            <Text style={[s.oauthLabel,{color:theme.foreground}]}>Continuer avec Google</Text>
          </Pressable>
          <Pressable disabled style={[s.oauth,{backgroundColor:theme.surface,borderColor:theme.border,borderWidth:1}, { opacity: 0.55 }]}>
            <Ionicons name="logo-apple" size={19} color={theme.foreground} />
            <Text style={[s.oauthLabel,{color:theme.foreground}]}>Apple · configuration développeur requise</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              void resetPassword(email)
                .then(() => setError('Password recovery email requested.'))
                .catch(e => setError(e.message));
            }}
            disabled={!configured || !email}
          >
            <Text style={{ fontSize: 11, color: theme.muted }}>Mot de passe oublié ?</Text>
          </Pressable>
          <Text style={[s.terms,{color:theme.muted}]}>
            JenLow Network utilise une authentification sécurisée externe. Google et Apple
            nécessitent une configuration fournisseur.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  root: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingBottom:36 },
  top: { marginTop: 42, marginBottom: 34, alignItems: 'center' },
  heading: { fontSize: 14, fontWeight: '700', color: '#191919' },
  subheading: { fontSize: 12, marginTop: 4, marginBottom: 25, color: '#222' },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#e4e4e4',
    width: '100%',
    borderRadius: 7,
    paddingHorizontal: 12,
    // iOS Safari magnifies fields below 16 CSS px. Keep pinch zoom accessible.
    fontSize: 16,
    marginBottom: 10,
  },
  error: { color: '#D71D77', fontSize: 11, alignSelf: 'flex-start', marginTop: 5 },
  continue: {
    width: '100%',
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    marginTop: 12,
    backgroundColor: '#000',
  },
  continueLabel: { color: '#fff', fontSize: 12 },
  separator: {
    width: '100%',
    marginVertical: 19,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  line: { height: 1, backgroundColor: '#e5e5e5', flex: 1 },
  or: { color: '#aaa', fontSize: 12 },
  oauth: {
    minHeight: 46,
    backgroundColor: '#ededed',
    borderRadius: 6,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 9,
    marginBottom: 8,
  },
  oauthLabel: { fontSize: 12, color: '#222' },
  terms: { fontSize: 10, color: '#aaa', lineHeight: 15, marginTop: 18, textAlign: 'center' },
});
