import {router} from 'expo-router';
import type {ShortcutId} from '@/domain/personalShortcuts';
export function openPersonalFeature(id:ShortcutId){
 switch(id){
  case 'bible':router.push('/bible-library');break;
  case 'fire':router.push('/fire');break;
  case 'messages':router.navigate('/space');break;
  case 'notifications':router.push('/notifications');break;
  default:router.push({pathname:'/profile',params:{section:id}});break;
 }
}
