import {createContext,useContext} from 'react';
export type AndroidPushState={
 available:boolean;enabled:boolean;busy:boolean;error:string;
 setEnabled:(enabled:boolean)=>Promise<void>;
};
export const AndroidPushContext=createContext<AndroidPushState>({available:false,enabled:false,busy:false,error:'',setEnabled:async()=>{}});
export function useAndroidPush(){return useContext(AndroidPushContext);}
