import React from 'react';
import {useLocalSearchParams} from 'expo-router';
import {PublicMemberProfileScreen} from '@/components/profile/PublicMemberProfileScreen';

export default function PublicMemberProfile(){
  const {name,notification}=useLocalSearchParams<{name:string;notification?:string}>();
  return <PublicMemberProfileScreen key={(name||'')+':'+(notification||'')} handle={name||''} notificationId={notification}/>;
}
