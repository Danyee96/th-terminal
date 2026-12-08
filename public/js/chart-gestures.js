// Trackpad pinch arrives as Ctrl+wheel; ordinary wheel gestures never zoom.
export function bindChartGestures(canvas,{zoom,pan,cancelDrag=()=>{}}){
 const pixels=(value,mode)=>value*(mode===1?16:mode===2?canvas.clientWidth:1);
 canvas.addEventListener('wheel',event=>{
  if(event.ctrlKey){event.preventDefault();cancelDrag();zoom(Math.exp(Math.max(-1,Math.min(1,pixels(event.deltaY,event.deltaMode)*.01))),event.clientX);}
  else if(Math.abs(event.deltaX)>Math.abs(event.deltaY)||event.shiftKey){const dx=pixels(event.deltaX||event.deltaY,event.deltaMode);if(dx){event.preventDefault();pan(dx);}}
 },{passive:false});
 let pinch=null;
 const measure=touches=>({distance:Math.hypot(touches[1].clientX-touches[0].clientX,touches[1].clientY-touches[0].clientY),x:(touches[0].clientX+touches[1].clientX)/2});
 canvas.addEventListener('touchstart',event=>{if(event.touches.length===2){event.preventDefault();cancelDrag();pinch=measure(event.touches);}},{passive:false});
 canvas.addEventListener('touchmove',event=>{if(event.touches.length!==2)return;event.preventDefault();cancelDrag();const next=measure(event.touches);if(pinch&&next.distance>0)zoom(pinch.distance/next.distance,next.x);pinch=next;},{passive:false});
 const end=()=>{pinch=null;};canvas.addEventListener('touchend',end);canvas.addEventListener('touchcancel',end);
 // Safari reports trackpad pinch through gesture events.
 let scale=1;canvas.addEventListener('gesturestart',event=>{event.preventDefault();cancelDrag();scale=event.scale||1;},{passive:false});
 canvas.addEventListener('gesturechange',event=>{event.preventDefault();const next=event.scale||1;zoom(scale/next,event.clientX);scale=next;},{passive:false});
}
