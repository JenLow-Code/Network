import {router} from 'expo-router';
import type {ShortcutId} from '@/domain/personalShortcuts';
export function openPersonalFeature(id:ShortcutId){
 switch(id){
  case 'fire':router.push('/fire');break;
  case 'messages':router.push('/space');break;
  case 'notifications':router.push('/notifications');break;
  default:router.push({pathname:'/profile',params:{section:id}});break;
 }
}
