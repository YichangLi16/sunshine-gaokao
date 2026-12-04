// Time-based damping keeps pointer motion consistent at different refresh rates.
export function damp(current,target,delta=16.67,smoothing=.12){
 const t=1-Math.pow(1-smoothing,Math.min(Math.max(delta,0),64)/16.67);
 return current+(target-current)*t;
}
export function normalizedPoint(x,y,rect){return {x:Math.min(1,Math.max(0,(x-rect.left)/Math.max(rect.width,1))),y:Math.min(1,Math.max(0,(y-rect.top)/Math.max(rect.height,1)))};}
