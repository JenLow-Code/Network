/** Shared synth presets for live keyboard and offline notation rendering. */
export function musicVoice(tone:string,drum=false):{wave:OscillatorType;attack:number;release:number}{
 if(drum)return {wave:'sine',attack:.004,release:.05};
 switch(tone){
  case 'Orgue':return {wave:'sine',attack:.006,release:.06};
  case 'Synthé':return {wave:'square',attack:.008,release:.07};
  case 'Cordes':return {wave:'sawtooth',attack:.065,release:.16};
  default:return {wave:'triangle',attack:.008,release:.085};
 }
}
