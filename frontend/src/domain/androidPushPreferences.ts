import AsyncStorage from '@react-native-async-storage/async-storage';

// Local preference only: the API owns device registration and all business records.
const key=(profileId:string)=>'jenlow.network.android-push.v1.'+profileId;
export const readPushConsent=(profileId:string)=>AsyncStorage.getItem(key(profileId));
export const savePushConsent=(profileId:string,token:string)=>AsyncStorage.setItem(key(profileId),token);
export const removePushConsent=(profileId:string)=>AsyncStorage.removeItem(key(profileId));
