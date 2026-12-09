export type Bounds={left:number;right:number;top:number;bottom:number};
export function overlapsPanel(label:Bounds,panel:Bounds,gap=12){
  return label.left<panel.right+gap&&label.right>panel.left-gap
    &&label.top<panel.bottom+gap&&label.bottom>panel.top-gap;
}

// Move a priority callout to the nearest available screen space without
// changing the canvas/container dimensions or covering operational controls.
export function placeLabel(label:Bounds,surface:Bounds,obstacles:Bounds[],gap=12){
  const fits=(box:Bounds)=>box.left>=surface.left+8&&box.right<=surface.right-8
    &&box.top>=surface.top+8&&box.bottom<=surface.bottom-8
    &&!obstacles.some(panel=>overlapsPanel(box,panel,gap));
  if(fits(label))return {x:0,y:0};
  const xs=new Set([0,surface.left+8-label.left,surface.right-8-label.right]);
  const ys=new Set([0,surface.top+8-label.top,surface.bottom-8-label.bottom]);
  for(const panel of obstacles){
    xs.add(panel.right+gap-label.left);xs.add(panel.left-gap-label.right);
    ys.add(panel.bottom+gap-label.top);ys.add(panel.top-gap-label.bottom);
  }
  const candidates=[...xs].flatMap(x=>[...ys].map(y=>({x,y})));
  candidates.sort((a,b)=>a.x*a.x+a.y*a.y-b.x*b.x-b.y*b.y);
  return candidates.find(({x,y})=>fits({left:label.left+x,right:label.right+x,top:label.top+y,bottom:label.bottom+y}));
}
