const fs=require('node:fs');
const path=require('node:path');

// Firebase is configured by the build environment, not by a fabricated project.
module.exports=({config})=>{
 const local=path.join(__dirname,'google-services.json');
 const googleServicesFile=process.env.GOOGLE_SERVICES_JSON||(fs.existsSync(local)?local:undefined);
 return {
  ...config,
  android:{...config.android,...(googleServicesFile?{googleServicesFile}:{})},
  extra:{...config.extra,androidPushEnabled:!!googleServicesFile},
  plugins:[...(config.plugins||[]),['expo-notifications',{defaultChannel:'network-activity',color:'#CB245C'}]],
 };
};
