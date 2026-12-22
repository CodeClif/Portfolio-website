// Mono 16 kHz, 20 ms frames. Send only while the user has the microphone enabled.
class VoiceInput extends AudioWorkletProcessor{
 constructor(){super();this.samples=new Uint8Array(321);this.offset=1;this.phase=0;this.sum=0;this.n=0}
 process(inputs){
  let data=inputs[0]?.[0]
  if(!data)return true
  for(let v of data){
   this.sum+=v;this.n++;this.phase+=16000
   if(this.phase>=sampleRate){
    let x=Math.max(-1,Math.min(1,this.sum/this.n))
    this.samples[this.offset++]=Math.round(128+Math.sign(x)*127*Math.log1p(Math.abs(x)*255)/Math.log(256))
    this.sum=0;this.n=0;this.phase-=sampleRate
    if(this.offset===321){this.port.postMessage(this.samples);this.offset=1}
   }
  }
  return true
 }
}
registerProcessor('voice-input',VoiceInput)
