import React,{useEffect,useState} from 'react';
import {ScrollView} from 'react-native';
import {Pill} from '@/components/ui/Pill';
import {useLocale} from '@/i18n/locale';
import {useApp} from '@/context/AppContext';
import {api} from '@/lib/api/client';
import {matchesForMe,type SavedTalent} from '@/domain/personalDiscovery';
import type {Publication} from '@/domain/publication';

export const discoveryFilters=['Tout','Pour moi','Aspirations','Musique','Bible','Talents'] as const;
export type DiscoveryFilter=(typeof discoveryFilters)[number];

export function DiscoveryFilters({filter,onChange}:{filter:DiscoveryFilter;onChange:(filter:DiscoveryFilter)=>void}){
 const {tr}=useLocale();
 const title=(f:DiscoveryFilter)=>f==='Tout'?tr('all'):f==='Pour moi'?'Pour moi':
  f==='Aspirations'?tr('dreamsFilter'):f==='Musique'?tr('musicFilter'):f==='Bible'?tr('bibleFilter'):'Talents';
 return <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist"
  contentContainerStyle={{gap:7,paddingBottom:17,paddingRight:4}}>
  {discoveryFilters.map(f=><Pill key={f} text={title(f)} active={filter===f} onPress={()=>onChange(f)}/>)}
 </ScrollView>;
}

export function useDiscoveryTalents(){
 const {email}=useApp();
 const [savedTalents,setSavedTalents]=useState<SavedTalent[]>([]);
 const [talentsLoaded,setTalentsLoaded]=useState(false);
 useEffect(()=>{
  let alive=true;setTalentsLoaded(false);setSavedTalents([]);
  if(email)void api<{items:SavedTalent[]}>('/api/me/talents',{auth:'required'}).then(result=>{
   if(alive)setSavedTalents(result.items.filter(t=>typeof t.name==='string'&&t.name.trim().length>0));
  }).catch(()=>{if(alive)setSavedTalents([]);}).finally(()=>{if(alive)setTalentsLoaded(true);});
  return()=>{alive=false;};
 },[email]);
 return {savedTalents,talentsLoaded};
}

export function filterDiscoveryItems(items:Publication[],filter:DiscoveryFilter,talents:SavedTalent[],query=''){
 const search=query.trim().toLowerCase();
 return items.filter(p=>
  (filter==='Tout'||(filter==='Pour moi'&&matchesForMe(p,talents))||
   (filter==='Aspirations'&&p.type==='dream')||(filter==='Musique'&&p.type==='music')||
   (filter==='Bible'&&p.type==='bible')||(filter==='Talents'&&p.type==='talent'))&&
  (!search||[p.title,p.author,p.type,...(p.type==='talent'?[p.skill,p.level,...p.seeking]:[])].join(' ').toLowerCase().includes(search)));
}
