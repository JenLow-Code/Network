import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { PublicationTile } from '@/components/publication/PublicationGallery';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme/AppTheme';
import { useDiscovery } from '@/lib/api/hooks';
import type { Publication } from '@/domain/publication';

/** Discovery-like selection, mounted only when a publication is being added. */
export default function PublicationSearchPicker({selectedId,onSelect,onManual,onDone}:{
 selectedId:string;
 onSelect:(p:Publication)=>void;
 onManual:(id:string)=>void;
 onDone:()=>void;
}){
 const theme=useAppTheme();
 const [search,setSearch]=useState('');
 const [containerWidth,setContainerWidth]=useState(0);
 const columnWidth=Math.max(0,Math.floor((containerWidth-8)/2));
 const discovery=useDiscovery({q:search.trim(),includeMine:true});
 return <View style={{gap:11}}>
   <View style={{flexDirection:'row',alignItems:'center',gap:8,
     borderWidth:1,borderColor:theme.border,borderRadius:10,
     paddingHorizontal:11,backgroundColor:theme.background}}>
     <Ionicons name="search-outline" size={18} color={theme.muted}/>
     <TextInput value={search} onChangeText={setSearch}
       accessibilityLabel="Rechercher les publications JenLow"
       placeholder="Rechercher comme dans Découverte…"
       placeholderTextColor={theme.muted}
       style={{color:theme.foreground,flex:1,minHeight:46,
         paddingVertical:10,fontSize:13}}/>
   </View>
   <View onLayout={e=>setContainerWidth(Math.floor(e.nativeEvent.layout.width))}
     style={{width:'100%',flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'flex-start',gap:8}}>
     {columnWidth>0&&discovery.state==='ready'?discovery.items.map(item=>
       <View key={item.id} style={{width:columnWidth,borderRadius:11,overflow:'hidden'}}>
         <PublicationTile item={item} width={columnWidth} imageHeight={175} onOpen={()=>onSelect(item)}/>
       </View>):null}
   </View>
   {discovery.state==='loading'?<Text style={{fontSize:12,color:theme.muted}}>
     Recherche en cours…
   </Text>:null}
   {discovery.state==='error'?<Text style={{fontSize:12,color:theme.muted}}>
     Impossible de charger les publications. Réessaie lorsque le service sera disponible.
   </Text>:null}
   {!discovery.items.length&&discovery.state==='ready'?
     <Text style={{fontSize:12,color:theme.muted}}>Aucune publication trouvée.</Text>:null}
   {discovery.hasMore?<Pressable onPress={()=>void discovery.loadMore()}><Text style={{color:theme.foreground,padding:12}}>Voir plus de publications</Text></Pressable>:null}
   <TextInput value={selectedId} onChangeText={onManual}
     placeholder="Ou saisir l’ID exact de la publication"
     placeholderTextColor={theme.muted} accessibilityLabel="ID de publication"
     autoCapitalize="none"
     style={{color:theme.foreground,borderWidth:1,borderColor:theme.border,
       borderRadius:10,padding:12,fontSize:13}}/>
   <Pressable accessibilityRole="button"
     onPress={onDone}
     style={{backgroundColor:theme.foreground,borderRadius:10,padding:13,alignItems:'center'}}>
     <Text style={{color:theme.background,fontWeight:'700',fontSize:13}}>
       Continuer
     </Text>
   </Pressable>
 </View>;
}
