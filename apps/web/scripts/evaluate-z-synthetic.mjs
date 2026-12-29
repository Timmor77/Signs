import { handJoints, motionPose, rotate } from "../src/hand/kinematics.js";
import { LETTER_POSES, MOTIONS, MOTION_DETAILS } from "../src/hand/poses.js";
import { MotionReader as Candidate } from "../src/recognition/motion.js";
import { encodeHandShape } from "../src/recognition/staticAlphabet.js";
import { loadClassifier } from "./node-classifier.mjs";
// Usage : node scripts/evaluate-z-synthetic.mjs [module-de-reference]
// Le module de reference (facultatif) doit resoudre ses imports locaux, par
// exemple une copie de motion.js dans src/recognition/ du meme projet.
const Baseline = process.argv[2]
  ? (await import(new URL(process.argv[2], import.meta.url))).MotionReader
  : null;
const classify = loadClassifier();
function film(pose, {left=false, shift=pose.shift, aspect=1, scale=1, jitter=0, seed=0}={}) {
  const side=left?1:-1;
  const joints=handJoints(pose).map(p=>rotate(pose.turn,p));
  const world=joints.map(([x,y,z])=>({x:side*x,y:-y,z:-z}));
  const landmarks=joints.map(([x,y,z],i)=>({x:0.5+scale*(side*x-shift[0])/(8*aspect)+jitter*Math.sin(seed*13.31+i*81.3)/aspect,y:0.6-scale*(y+shift[1])/8+jitter*Math.cos(seed*9.17+i*37.3), z:-z/8}));
  return {landmarks,world,aspect,probabilities:classify(encodeHandShape(landmarks,aspect))};
}
function sample({kind,interval=33,speed=1,left=false,hold=300,endHold=450,scale=1,aspect=1,jitter=0,missing=false, backwards=false, interrupt=0.25, where=1}) {
  const {arm,stroke}=MOTION_DETAILS.Z;
  const frames=[];
  const opts={left,scale,aspect,jitter};
  for(let now=0,i=0;now<=hold+3*stroke/speed+endHold;now+=interval,i++) {
    const at=Math.min(3,Math.max(0,(now-hold)*speed/stroke));
    if(missing && at>where && at<where+interrupt) continue;
    const pose=motionPose(LETTER_POSES.Z,MOTIONS.Z,arm,at);
    const shift=backwards?[-pose.shift[0],pose.shift[1],0]:pose.shift;
    const correct=film(pose,{...opts,shift,seed:i});
    const closed=kind.startsWith("closed") ? now>hold : kind==="interruption" ? at>where&&at<where+interrupt : kind==="bad-stroke" ? at>where&&at<where+1: false;
    let reading=correct;
    if(closed) {
      reading=film(LETTER_POSES.S,{...opts,shift,seed:i});
      if(kind==="closed-aligned" || kind==="interruption" || kind==="bad-stroke") {
        const dx=correct.landmarks[8].x-reading.landmarks[8].x,dy=correct.landmarks[8].y-reading.landmarks[8].y;
        reading.landmarks=reading.landmarks.map(p=>({...p,x:p.x+dx,y:p.y+dy}));
      }
    }
    frames.push({...reading,now});
  }
  return frames;
}
function outcome(Reader,frames) { const reader=new Reader("Z"); for(const frame of frames){const state=reader.push(frame); if(state.done)return frame.now;}return null; }
function run(title,optsList) {
  let n=0,base=0,cand=0,lost=0,gained=0, delays=[];
  const lostExamples=[];
  for(const opts of optsList) {let frames=sample(opts);const b=outcome(Candidate,frames),a=Baseline?outcome(Baseline,frames):b;n++;base+=a!==null;cand+=b!==null;if(a!==null&&b===null){lost++; if(lostExamples.length<5)lostExamples.push(opts);}if(a===null&&b!==null)gained++;if(a!==null&&b!==null)delays.push(b-a);}
  console.log(title, JSON.stringify(Baseline ? {n,base,cand,lost,gained,delayMax:Math.max(...delays,0),lostExamples} : {n, accepted:cand}));
}
const core=[];
for(const interval of [16,33,66,100])for(const speed of [0.6,1,1.6])for(const left of [false,true])core.push({interval,speed,left});
run("positive core",core.map(x=>({...x,kind:"positive"})));
run("closed shift",core.map(x=>({...x,kind:"closed-shift",hold:2300})));
run("closed aligned",core.map(x=>({...x,kind:"closed-aligned",hold:2300})));
run("brief interruption",core.map(x=>({...x,kind:"interruption",where:.9,interrupt:.25})));
run("backwards",core.map(x=>({...x,kind:"positive",backwards:true})));
const wide=[];
for(const x of core)for(const hold of [0,300,1200,2300])for(const scale of [.65,1,1.4])for(const aspect of [0.75,1,1.77])for(const jitter of [0,.0015])wide.push({...x,hold,scale,aspect,jitter});
run("positive wide",wide.map(x=>({...x,kind:"positive"})));
run("negative closed wide",wide.filter(x=>x.hold>=1200).map(x=>({...x,kind:"closed-aligned"})));
run("positive short interruptions", wide.filter(x=>x.hold===300&&x.scale===1).flatMap(x=>[.1,1.15,2.1].map(where=>({...x,kind:"interruption",where,interrupt:.25}))));
run("positive missing frames", wide.filter(x=>x.hold===300&&x.scale===1).flatMap(x=>[.1,1.15,2.1].map(where=>({...x,kind:"positive",where,interrupt:.25,missing:true}))));
run("negative whole stroke",wide.filter(x=>x.hold===1200&&x.scale===1).flatMap(x=>[0,1,2].map(where=>({...x,kind:"bad-stroke",where}))));
