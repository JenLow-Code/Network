import React,{createContext,useContext,useEffect,useRef,useState} from 'react';
import {Alert,Platform} from 'react-native';
import {useAuth} from './AuthProvider';
import {api,ApiRequestError} from '@/lib/api/client';
import {useCommunication} from '@/lib/api/useCommunication';
import {useContactInbox} from '@/lib/api/useContactInbox';
import {toPublications,type ApiFeedItem} from '@/lib/api/adapters';
import type {Publication} from '@/domain/publication';

type Message = { id: string; text: string; fromMe: boolean };
export type FireFolder = { id: string; name: string; publicationIds: string[]; verseIds?: string[] };
export type FireBibleVerse = {
  id: string; reference: string; edition: string; text: string; addedAt: string;
};
type ProfileChanges = { name: string; bio: string; city: string; church: string };
type AppState = {
  contactInbox:ReturnType<typeof useContactInbox>;
  communication:ReturnType<typeof useCommunication>;
  rejectedContacts: string[];
  rejectContact: (name: string) => void;
  signedIn: boolean;
  profileId: string | null;
  email: string;
  name: string;
  bio: string;
  city: string;
  church: string;
  login: (email: string, displayName?: string) => void;
  logout: () => void;
  edit: (patch: Partial<ProfileChanges>) => Promise<boolean>;
  profileError:string|null;
  avatarUrl:string|undefined;
  avatarError:string|null;
  saveAvatar:(image:string)=>Promise<boolean>;
  firePublications:Publication[];
  prayerPublications:Publication[];
  fireError:string|null;
  prayerError:string|null;
  messages: Message[];
  send: (text: string) => void;
  fireIds: string[];
  fireFolders: FireFolder[];
  fireBibleVerses: FireBibleVerse[];
  markedBibleVerses:FireBibleVerse[];
  saveBibleBookmark:(verse:FireBibleVerse)=>Promise<boolean>;
  prayerBibleVerses:FireBibleVerse[];
  prayerBibleError:string|null;
  saveBibleVerseToPrayer:(verse:FireBibleVerse)=>Promise<boolean>;
  removeBibleVerseFromPrayer:(id:string)=>Promise<boolean>;
  saveBibleVerseToFire: (verse: FireBibleVerse, folderId?: string) => Promise<boolean>;
  removeBibleVerseFromFire: (verseId: string) => void;
  toggleFireFolderVerse: (folderId: string, verseId: string) => void;
  createFireFolder: (name: string) => void;
  renameFireFolder: (folderId: string, name: string) => void;
  deleteFireFolder: (folderId: string) => void;
  toggleFireFolderItem: (folderId: string, publicationId: string) => void;
  isOnFire: (id: string) => boolean;
  toggleFire: (id: string) => void;
  dreamInspirations: Record<string, string[]>;
  encouragementIds: string[];
  encourage: (id: string) => void;
  musicProposalIds: string[];
  proposeMusic: (id: string) => void;
  myDreamIds: string[];
  joinDream: (id: string) => void;
  prayerIds: string[];
  prayerByDate: Record<string, string[]>;
  prayerRepetitions: Record<string, 'once' | 'daily' | 'weekly'>;
  setPrayerRepetition: (id: string, repeat: 'once' | 'daily' | 'weekly') => void;
  prayersForDate: (date: string) => string[];
  togglePrayer: (id: string) => void;
  isPraying: (id: string) => boolean;
  addToDream: (dreamId: string, publicationId: string) => void;
};
const Context = createContext<AppState | null>(null);

type Repeat='once'|'daily'|'weekly';
type ProfileResponse={user:{profileId?:string;email:string;displayName:string;bio?:string|null;city?:string|null;church?:string|null}};
type PrayerRecord={repeat:Repeat;startDate:string|null;item:ApiFeedItem};
const unavailable=()=>{
  const message='Cette action nécessite un service serveur qui n’est pas encore disponible.';
  if(Platform.OS==='web'&&typeof window!=='undefined')window.alert(message);
  else Alert.alert('Service indisponible',message);
};
const failure=(message:string)=>{
  if(Platform.OS==='web'&&typeof window!=='undefined')window.alert(message);
  else Alert.alert('Action non enregistrée',message);
};
const encode=encodeURIComponent;
export function Provider({children}:{children:React.ReactNode}){
  const {user}=useAuth();
  return <AccountProvider key={user?.id||'signed-out'}>{children}</AccountProvider>;
}
function AccountProvider({children}:{children:React.ReactNode}){
  const {user,signOut}=useAuth();
  const email=user?.email||'';
  const [profile,setProfile]=useState<ProfileResponse['user']|null>(null);
  const contactInbox=useContactInbox(profile?.profileId||null);
  const communication=useCommunication(email,!!profile);
  const profileWrites=useRef<Promise<unknown>>(Promise.resolve());
  const [networkAvatar,setNetworkAvatar]=useState<string|null>(null);
  const [avatarError,setAvatarError]=useState<string|null>(null);
  const avatarRevision=useRef(0);
  const avatarWriteLock=useRef(false);
  const profileAlive=useRef(true);
  useEffect(()=>{profileAlive.current=true;return()=>{profileAlive.current=false;};},[]);
  const [profileError,setProfileError]=useState<string|null>(null);
  const [prayerBibleVerses,setPrayerBibleVerses]=useState<FireBibleVerse[]>([]);
  const [prayerBibleError,setPrayerBibleError]=useState<string|null>(null);
  const [markedBibleVerses,setMarkedBibleVerses]=useState<FireBibleVerse[]>([]);
  const [fireBibleVerses,setFireBibleVerses]=useState<FireBibleVerse[]>([]);
  const [firePublications,setFirePublications]=useState<Publication[]>([]);
  const [fireFolders,setFireFolders]=useState<FireFolder[]>([]);
  const [fireError,setFireError]=useState<string|null>(null);
  const [prayers,setPrayers]=useState<PrayerRecord[]>([]);
  const [prayerError,setPrayerError]=useState<string|null>(null);
  const [fireReady,setFireReady]=useState(false);
  const [prayersReady,setPrayersReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const loadFire=async()=>{
    const items:ApiFeedItem[]=[];
    let cursor:string|null=null;
    do{
      const page:{items:ApiFeedItem[];nextCursor:string|null}=await api('/api/me/fire?limit=50'+(cursor?'&cursor='+encode(cursor):''),{auth:'required'});
      items.push(...page.items);cursor=page.nextCursor;
    }while(cursor);
    const folders=await api<{items:FireFolder[]}>('/api/me/fire/folders',{auth:'required'});
    setFirePublications(toPublications(items));setFireFolders(folders.items);setFireReady(true);setFireError(null);
  };
  const loadPrayers=async()=>{
    const response=await api<{items:PrayerRecord[]}>('/api/me/prayers',{auth:'required'});
    const visible=new Set(toPublications(response.items.map(p=>p.item)).map(p=>p.id));
    setPrayers(response.items.filter(p=>visible.has(p.item.id)));setPrayersReady(true);setPrayerError(null);
  };
  useEffect(()=>{
    if(!email)return;
    let active=true;
    const revision=++avatarRevision.current;
    void api<ProfileResponse>('/api/me',{auth:'required'}).then(result=>{
      if(!active)return;
      if(result.user.email.toLowerCase()!==email.toLowerCase())throw Error('identity_mismatch');
      setProfile(result.user);
      return api<{avatar:string|null}>('/api/me/avatar',{auth:'required'}).then(result=>{
        if(active&&avatarRevision.current===revision){setNetworkAvatar(result.avatar||null);setAvatarError(null);}
      }).catch(()=>{if(active&&avatarRevision.current===revision)setAvatarError('Photo du profil indisponible.');});
    }).catch(()=>{if(active)setProfileError('Profil serveur indisponible.');});
    void api<{items:FireBibleVerse[]}>('/api/me/bible-bookmarks',{auth:'required'}).then(r=>{if(active)setMarkedBibleVerses(r.items);}).catch(()=>{});
    void api<{items:FireBibleVerse[]}>('/api/me/bible-fire-verses',{auth:'required'}).then(r=>{if(active)setFireBibleVerses(r.items);}).catch(()=>{if(active)setFireError('Versets Fire indisponibles.');});
    void api<{items:FireBibleVerse[]}>('/api/me/bible-prayer-verses',{auth:'required'}).then(r=>{if(active){setPrayerBibleVerses(r.items);setPrayerBibleError(null);}}).catch(()=>{if(active)setPrayerBibleError('Versets de prière indisponibles.');});
    void loadFire().catch(()=>setFireError('Liste Fire indisponible.'));
    void loadPrayers().catch(()=>setPrayerError('Liste de prière indisponible.'));
    return()=>{active=false;};
  },[email]);
  const fireIds=firePublications.map(p=>p.id);
  const prayerPublications=toPublications(prayers.map(p=>p.item));
  const prayerIds=prayerPublications.map(p=>p.id);
  const prayerRepetitions=Object.fromEntries(prayers.map(p=>[p.item.id,p.repeat]));
  const prayerByDate:Record<string,string[]>={};
  for(const p of prayers){if(p.startDate)(prayerByDate[p.startDate]??=[]).push(p.item.id);}
  const mutate=async(domain:'fire'|'prayer',path:string,method:'POST'|'PATCH'|'DELETE',body?:object)=>{
    if(busy||!(domain==='fire'?fireReady:prayersReady)){unavailable();return;}
    setBusy(true);
    try{await api(path,{auth:'required',method,...(body?{body}:{})});await (domain==='fire'?loadFire():loadPrayers());}
    catch{if(domain==='fire'){setFireError('Synchronisation Fire indisponible.');setFireReady(false);}else{setPrayerError('Synchronisation des prières indisponible.');setPrayersReady(false);}failure('La confirmation du serveur n’a pas pu être obtenue.');}
    finally{setBusy(false);}
  };
  const versePath=(destination:'fire'|'prayer'|'bookmark')=>destination==='bookmark'?'/api/me/bible-bookmarks':destination==='fire'?'/api/me/bible-fire-verses':'/api/me/bible-prayer-verses';
  const updateVerses=(destination:'fire'|'prayer'|'bookmark',items:FireBibleVerse[])=>{if(destination==='bookmark')setMarkedBibleVerses(items);else if(destination==='fire')setFireBibleVerses(items);else{setPrayerBibleVerses(items);setPrayerBibleError(null);}};
  const saveVerse=async(destination:'fire'|'prayer'|'bookmark',verse:FireBibleVerse)=>{try{
    const [,edition,bookCode,chapter,number]=verse.id.split(':');if(edition!=='LSG1910')return false;
    const r=await api<{items:FireBibleVerse[]}>(versePath(destination),{auth:'required',method:'POST',body:{bookCode,chapter:Number(chapter),verse:Number(number)}});
    if(!profileAlive.current)return false;updateVerses(destination,r.items);return r.items.some(x=>x.id===verse.id);
  }catch{return false;}};
  const removeVerse=async(destination:'fire'|'prayer'|'bookmark',id:string)=>{try{
    const r=await api<{items:FireBibleVerse[]}>(versePath(destination),{auth:'required',method:'DELETE',body:{id}});
    if(!profileAlive.current)return false;updateVerses(destination,r.items);return true;
  }catch{failure('Le retrait du verset n’a pas été confirmé.');return false;}};
  const folderPath=(id:string)=>'/api/me/fire/folders/'+encode(id);
  const publicationPath=(id:string)=>'/api/publications/'+encode(id);
  const value:AppState={
    contactInbox,
    communication,
    signedIn:!!user,profileId:profile?.profileId||null,email,name:profile?.displayName||(typeof user?.user_metadata?.display_name==='string'?user.user_metadata.display_name:''),bio:profile?.bio||'',city:profile?.city||'',church:profile?.church||'',profileError,
    avatarUrl:networkAvatar||(typeof user?.user_metadata?.avatar_url==='string'&&user.user_metadata.avatar_url.trim()?user.user_metadata.avatar_url:undefined),
    avatarError,
    saveAvatar:async image=>{
      if(!profileAlive.current||!email||avatarWriteLock.current)return false;
      avatarWriteLock.current=true;
      setAvatarError(null);
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),20000);
      try{
        const result=await api<{avatar:string}>('/api/me/avatar',{method:'PATCH',auth:'required',body:image,signal:controller.signal});
        if(!profileAlive.current)return false;
        if(result?.avatar!==image)throw Error('avatar_not_confirmed');
        avatarRevision.current++;
        setNetworkAvatar(result.avatar);setAvatarError(null);return true;
      }catch(e){
        if(profileAlive.current){
          const message=e instanceof ApiRequestError&&e.status===413?'Photo trop volumineuse. Essaie une autre image.':e instanceof Error&&e.name==='AbortError'?'Enregistrement trop lent. Vérifie ta connexion puis réessaie.':e instanceof ApiRequestError&&e.status===403?'Enregistrement non autorisé. Reconnecte-toi puis réessaie.':'Photo non enregistrée. Réessaie.';
          setAvatarError(message);
        }
        return false;
      }
      finally{clearTimeout(timeout);avatarWriteLock.current=false;}
    },
    login:unavailable,logout:()=>{void signOut();},
    edit:patch=>{
      const save=async()=>{
        if(!profileAlive.current)return false;
        try{
          const {name,...fields}=patch;
          const response=await api<ProfileResponse>('/api/me',{auth:'required',method:'PATCH',body:{...fields,...(name!==undefined?{displayName:name}:{})}});
          if(!profileAlive.current||response.user.email.toLowerCase()!==email.toLowerCase())return false;
          setProfile(response.user);setProfileError(null);return true;
        }catch{if(profileAlive.current)setProfileError('Modification du profil non confirmée.');return false;}
      };
      const next=profileWrites.current.then(save,save);
      profileWrites.current=next;
      return next;
    },
    rejectedContacts:[],rejectContact:unavailable,messages:[],send:unavailable,
    fireIds,fireFolders,firePublications,fireError,fireBibleVerses,
    markedBibleVerses,saveBibleBookmark:verse=>saveVerse('bookmark',verse),
    saveBibleVerseToFire:verse=>saveVerse('fire',verse),
    removeBibleVerseFromFire:verseId=>{void removeVerse('fire',verseId);},
    prayerBibleVerses,prayerBibleError,
    saveBibleVerseToPrayer:verse=>saveVerse('prayer',verse),
    removeBibleVerseFromPrayer:id=>removeVerse('prayer',id),
    toggleFireFolderVerse:unavailable,
    createFireFolder:name=>{void mutate('fire','/api/me/fire/folders','POST',{name});},
    renameFireFolder:(id,name)=>{void mutate('fire',folderPath(id),'PATCH',{name});},
    deleteFireFolder:id=>{void mutate('fire',folderPath(id),'DELETE');},
    toggleFireFolderItem:(id,pubId)=>{void mutate('fire',folderPath(id)+'/items/'+encode(pubId),fireFolders.find(f=>f.id===id)?.publicationIds.includes(pubId)?'DELETE':'POST');},
    isOnFire:id=>fireIds.includes(id),
    toggleFire:id=>{void mutate('fire',publicationPath(id)+'/fire',fireIds.includes(id)?'DELETE':'POST');},
    dreamInspirations:{},addToDream:unavailable,encouragementIds:[],encourage:unavailable,musicProposalIds:[],proposeMusic:unavailable,myDreamIds:[],joinDream:unavailable,
    prayerIds,prayerByDate,prayerRepetitions,prayerPublications,prayerError,
    setPrayerRepetition:(id,repeat)=>{const startDate=prayers.find(p=>p.item.id===id)?.startDate;void mutate('prayer',publicationPath(id)+'/prayer','POST',{repeat,...(startDate?{startDate}:{})});},
    prayersForDate:date=>prayers.filter(p=>{
      if(!p.startDate)return false;
      const days=Math.round((Date.parse(date+'T12:00:00Z')-Date.parse(p.startDate+'T12:00:00Z'))/86400000);
      return days>=0&&(p.repeat==='daily'||p.repeat==='weekly'&&days%7===0||p.repeat==='once'&&days===0);
    }).map(p=>p.item.id),
    togglePrayer:id=>{void mutate('prayer',publicationPath(id)+'/prayer',prayerIds.includes(id)?'DELETE':'POST');},
    isPraying:id=>prayerIds.includes(id),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useApp() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('Provider required');
  return ctx;
}
