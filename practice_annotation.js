// Draft 2 AnnotationLayout.swift: synthetic-board callouts only.
const annotationRect=r=>r&&[r.x,r.y,r.width,r.height].every(Number.isFinite)&&r.width>0&&r.height>0
function annotationOverlap(a,b){
 return Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y))
}
function annotationCallout(board,size,anchor=null,obstacles=[]){
 if(!annotationRect(board)||!size||![size.width,size.height].every(v=>Number.isFinite(v)&&v>0)||anchor&&!annotationRect(anchor))return null
 const compact=board.height<210,inset=Math.min(compact?5:12,board.width/4,board.height/4),gap=compact?10:18
 const ax=board.x+inset,ay=board.y+inset,aw=board.width-2*inset,ah=board.height-2*inset
 const width=Math.min(size.width,aw),height=Math.min(size.height,ah)
 const o=anchor||{x:ax+aw/2,y:ay+ah/2,width:0,height:0},x=o.x+(o.width-width)/2,y=o.y+(o.height-height)/2
 const blocks=obstacles.filter(annotationRect);let best=null,cost=Infinity
 function consider(cx,cy){
  const frame={x:Math.min(ax+aw-width,Math.max(ax,cx)),y:Math.min(ay+ah-height,Math.max(ay,cy)),width,height}
  const padded={x:frame.x-3,y:frame.y-3,width:width+6,height:height+6}
  let score=anchor&&annotationOverlap(anchor,padded)?aw*ah:0
  for(const block of blocks)score+=annotationOverlap(padded,block)
  if(score<cost){best=frame;cost=score}
 }
 for(const d of [0,1,-1,2,-2,3,-3,4,-4]){
  const row=y+d*(height+8),col=x+d*(width+8)
  if(!anchor)consider(x,row)
  consider(o.x+o.width+gap,row);consider(o.x-gap-width,row)
  consider(col,o.y+o.height+gap);consider(col,o.y-gap-height)
  if(cost===0)break
 }
 return {...best,clear:cost===0}
}
// Draft 2 edge(of:toward:) connects rectangle boundaries, not label centers.
function annotationConnector(source,target){
 if(!annotationRect(source)||!annotationRect(target)||annotationOverlap(source,target)>0)return null
 const center=r=>[r.x+r.width/2,r.y+r.height/2]
 const from=center(source),to=center(target)
 function edge(rect,[x,y],[otherX,otherY]){
  const dx=otherX-x,dy=otherY-y
  const factor=Math.max(Math.abs(dx)/(rect.width/2),Math.abs(dy)/(rect.height/2),1)
  return [x+dx/factor,y+dy/factor]
 }
 const start=edge(source,from,to),end=edge(target,to,from)
 if(Math.hypot(end[0]-start[0],end[1]-start[1])<1e-6)return null
 return [...start,...end]
}
if(typeof module!=='undefined')module.exports={annotationCallout,annotationOverlap,annotationConnector}
