// Webcam head-look: on-device only. No frames saved, uploaded, or sent to server.
// Tuned 1 Jan 2027 after real play: faster, smaller head movement, adjustable.
// Default sensitivity 1.6, slider 0.5-3.0. Phone look pauses while head on (toggle).
(function(){"use strict";
var sens=1.6,pausePhone=true;
try{var sv=parseFloat(localStorage.getItem("bw-head-sens"));if(sv>=0.5&&sv<=3)sens=sv;
 pausePhone=localStorage.getItem("bw-head-pause-phone")!=="0";}catch(e){}
function publish(yaw,pitch,active){window.__blockWorldHeadLook={yaw:yaw||0,pitch:pitch||0,active:!!active,sensitivity:sens,pausePhoneLook:pausePhone};}
publish(0,0,false);
var btn=document.createElement("button");btn.textContent="📷 Enable head-look";
btn.style.cssText="position:fixed;right:10px;bottom:54px;z-index:100000;padding:10px 14px;border:0;border-radius:12px;background:#ffcf3f;font:700 14px system-ui;cursor:pointer";
var ind=document.createElement("div");ind.textContent="";ind.style.cssText="position:fixed;right:10px;bottom:10px;z-index:100000;background:rgba(0,0,0,.7);color:#fff;padding:8px 12px;border-radius:10px;font:600 13px system-ui;display:none";
var video=document.createElement("video");video.muted=true;video.playsInline=true;
video.style.cssText="position:fixed;right:10px;top:10px;width:160px;border-radius:12px;z-index:100000;transform:scaleX(-1);display:none;border:3px solid #e33";
document.body.append(btn,ind,video);
var stream=null,running=false,centre=null,smooth={x:0,y:0},lastFace=0,detector=null,mp=null;
function say(t){ind.style.display="block";ind.textContent=t;}
function stop(msg){running=false;var sens=1.6,pausePhone=true;
try{var sv=parseFloat(localStorage.getItem("bw-head-sens"));if(sv>=0.5&&sv<=3)sens=sv;
 pausePhone=localStorage.getItem("bw-head-pause-phone")!=="0";}catch(e){}
function publish(yaw,pitch,active){window.__blockWorldHeadLook={yaw:yaw||0,pitch:pitch||0,active:!!active,sensitivity:sens,pausePhoneLook:pausePhone};}
publish(0,0,false);
 if(stream)stream.getTracks().forEach(function(t){t.stop()});stream=null;video.style.display="none";
 btn.textContent="📷 Enable head-look";say(msg||"📷 Head-look OFF");}
function rate(d,dead,full){var a=Math.abs(d);return a<dead?0:Math.sign(d)*Math.min(1,(a-dead)/(full-dead));}
function apply(cx,cy){ // cx,cy face centre 0..1
 if(!centre){centre={x:cx,y:cy};say("🔴 Camera ON · calibrated · sensitivity "+sens.toFixed(1)+"x · phone look "+(pausePhone?"paused":"on")+" · no recording");}
 if(smooth.x===0.5&&smooth.y===0.5){smooth.x=cx;smooth.y=cy;} smooth.x+=(cx-smooth.x)*0.32; smooth.y+=(cy-smooth.y)*0.32;
 // mirrored preview: face moving right in room = cx decreases in raw frame
 var yaw=Math.max(-1,Math.min(1,rate(centre.x-smooth.x,0.018,0.085)*sens));
 var pitch=Math.max(-1,Math.min(1,rate(smooth.y-centre.y,0.015,0.075)*sens));
 publish(yaw,pitch,true);
 lastFace=Date.now();}
async function loop(){
 if(!running)return;
 try{
  var faces=[];
  if(detector){faces=await detector.detect(video);}
  else if(mp){var r=mp.detectForVideo(video,performance.now());
    faces=(r.faceLandmarks||[]).map(function(lm){var xs=lm.map(function(p){return p.x}),ys=lm.map(function(p){return p.y});
      return {boundingBox:{x:Math.min.apply(0,xs)*video.videoWidth,y:Math.min.apply(0,ys)*video.videoHeight,
        width:(Math.max.apply(0,xs)-Math.min.apply(0,xs))*video.videoWidth,height:(Math.max.apply(0,ys)-Math.min.apply(0,ys))*video.videoHeight}};});}
  if(faces&&faces.length&&video.videoWidth){
    // largest face = closest player; sibling walk-by smaller faces ignored
    faces.sort(function(a,b){return b.boundingBox.width*b.boundingBox.height-a.boundingBox.width*a.boundingBox.height});
    var b=faces[0].boundingBox;
    apply((b.x+b.width/2)/video.videoWidth,(b.y+b.height/2)/video.videoHeight);
  }else if(Date.now()-lastFace>700){var sens=1.6,pausePhone=true;
try{var sv=parseFloat(localStorage.getItem("bw-head-sens"));if(sv>=0.5&&sv<=3)sens=sv;
 pausePhone=localStorage.getItem("bw-head-pause-phone")!=="0";}catch(e){}
function publish(yaw,pitch,active){window.__blockWorldHeadLook={yaw:yaw||0,pitch:pitch||0,active:!!active,sensitivity:sens,pausePhoneLook:pausePhone};}
publish(0,0,false);
    if(centre)say("🔴 Camera ON · face not seen — look paused (lighting/distance?)");}
 }catch(e){/* transient detection errors: pause look, keep trying */}
 if(running)requestAnimationFrame(loop);
}
btn.onclick=async function(){
 if(running){stop();return;}
 if(!window.isSecureContext){say("📷 Head-look needs HTTPS/localhost. Use start.command HTTPS link.");return;}
 try{
  stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},facingMode:"user"},audio:false});
 }catch(e){say("📷 Camera permission denied/unavailable — keyboard + phone still work.");return;}
 video.srcObject=stream;await video.play();video.style.display="block";
 centre=null;smooth={x:.5,y:.5};running=true;btn.textContent="⏹ Stop head-look";
 say("🔴 Camera ON · sit comfortably, look at TV centre — calibrating… no recording");
 try{
  if("FaceDetector" in window){detector=new FaceDetector({fastMode:true,maxDetectedFaces:3});}
  else{
   say("🔴 Camera ON · loading on-device face model (internet once)…");
   var vision=await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs");
   var files=await vision.FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
   mp=await vision.FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"},runningMode:"VIDEO",numFaces:3});
  }
 }catch(e){stop("📷 Face model could not load (internet?) — keyboard + phone still work.");return;}
 loop();
};
var cal=document.createElement("button");cal.textContent="◎ Recalibrate head";
cal.style.cssText="position:fixed;right:10px;bottom:98px;z-index:100000;padding:8px 12px;border:0;border-radius:12px;background:#ddd;font:700 13px system-ui;cursor:pointer";
cal.onclick=function(){centre=null;say("◎ Recalibrating — look at TV centre…");};
document.body.appendChild(cal);
window.addEventListener("beforeunload",function(){if(stream)stream.getTracks().forEach(function(t){t.stop()})});
document.addEventListener("visibilitychange",function(){if(document.hidden)var sens=1.6,pausePhone=true;
try{var sv=parseFloat(localStorage.getItem("bw-head-sens"));if(sv>=0.5&&sv<=3)sens=sv;
 pausePhone=localStorage.getItem("bw-head-pause-phone")!=="0";}catch(e){}
function publish(yaw,pitch,active){window.__blockWorldHeadLook={yaw:yaw||0,pitch:pitch||0,active:!!active,sensitivity:sens,pausePhoneLook:pausePhone};}
publish(0,0,false);});

// Sensitivity panel: slider + -/+ buttons + phone-look pause toggle (persisted)
var panel=document.createElement("div");
panel.style.cssText="position:fixed;right:10px;bottom:142px;z-index:100000;background:rgba(0,0,0,.72);color:#fff;padding:10px 12px;border-radius:12px;font:600 13px system-ui;width:210px";
panel.innerHTML='<div>Head sensitivity <b id="bwSensVal"></b></div>'+
 '<div style="display:flex;gap:6px;align-items:center;margin:6px 0"><button id="bwSensMinus" style="flex:0 0 34px;padding:6px;border:0;border-radius:8px;font-weight:800">−</button>'+
 '<input id="bwSens" type="range" min="0.5" max="3" step="0.1" style="flex:1">'+
 '<button id="bwSensPlus" style="flex:0 0 34px;padding:6px;border:0;border-radius:8px;font-weight:800">+</button></div>'+
 '<label style="display:flex;gap:7px;align-items:center;cursor:pointer"><input id="bwPausePhone" type="checkbox"> Pause phone tilt/drag look while head on (joystick/buttons still work)</label>';
document.body.appendChild(panel);
var slider=panel.querySelector("#bwSens"),sval=panel.querySelector("#bwSensVal"),pauseBox=panel.querySelector("#bwPausePhone");
function syncUI(){slider.value=sens;sval.textContent=sens.toFixed(1)+"x";pauseBox.checked=pausePhone;}
function setSens(v){sens=Math.max(0.5,Math.min(3,Math.round(v*10)/10));syncUI();
 try{localStorage.setItem("bw-head-sens",String(sens));}catch(e){}
 var h=window.__blockWorldHeadLook||{};publish(h.yaw,h.pitch,running);
 if(running)say("🔴 Camera ON · sensitivity "+sens.toFixed(1)+"x · smaller head turn = faster look");}
slider.oninput=function(){setSens(parseFloat(slider.value));};
panel.querySelector("#bwSensMinus").onclick=function(){setSens(sens-0.2);};
panel.querySelector("#bwSensPlus").onclick=function(){setSens(sens+0.2);};
pauseBox.onchange=function(){pausePhone=pauseBox.checked;syncUI();
 try{localStorage.setItem("bw-head-pause-phone",pausePhone?"1":"0");}catch(e){}
 var h=window.__blockWorldHeadLook||{};publish(h.yaw,h.pitch,running);
 say(pausePhone?"📱 Phone tilt/drag look PAUSED while head on — joystick/buttons still work":"📱 Phone tilt/drag look ON together with head");};
syncUI();
})();
