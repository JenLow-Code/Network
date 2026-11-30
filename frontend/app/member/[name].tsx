import React from 'react';
import {useLocalSearchParams} from 'expo-router';
import {PublicMemberProfileScreen} from '@/components/profile/PublicMemberProfileScreen';

export default function PublicMemberProfile(){
  const {name}=useLocalSearchParams<{name:string}>();
  return <PublicMemberProfileScreen key={name||''} handle={name||''}/>;
}
