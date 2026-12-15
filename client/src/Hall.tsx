import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import {photoFor,photoPath} from './Review'
import franchises from '../../shared/data/teams.json'
import * as T from 'three'
import type { State } from '../../shared/protocol'
import type { Player, Team } from '../../shared/types'
import { money } from './format'

type Game = State['game']
type XYZ = [number,number,number]
const aqua='#52eaff', gold='#ffcb66', midnight='#0a1633'
function Box({at,size,color,lit=false}:{at:XYZ;size:XYZ;color:string;lit?:boolean}){
  return <mesh position={at}><boxGeometry args={size}/>
    {lit?<meshBasicMaterial color={color}/>:<meshStandardMaterial color={color} roughness={.46} metalness={.25}/>}</mesh>
}
function Disc({y,r,h,color,lit=false}:{y:number;r:number;h:number;color:string;lit?:boolean}){
  return <mesh position-y={y}><cylinderGeometry args={[r,r,h,48]}/>
    {lit?<meshBasicMaterial color={color}/>:<meshStandardMaterial color={color} roughness={.35} metalness={.3}/>}</mesh>
}
function surface(width:number,height:number,paint:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  paint(canvas.getContext('2d')!)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
function Sign({map,at,w,h}:{map:T.CanvasTexture;at:XYZ;w:number;h:number}){
  useEffect(()=>()=>map.dispose(),[map])
  return <mesh position={at}><planeGeometry args={[w,h]}/><meshBasicMaterial map={map} transparent toneMapped={false}/></mesh>
}
function Wall({p,headline}:{p:Player;headline:string}){
  const [portrait,setPortrait]=useState<HTMLImageElement>()
  const path=photoFor(p)?photoPath(p):''
  useEffect(()=>{
    if(!path)return
    const img=new Image()
    img.onload=()=>setPortrait(img)
    img.src=path
    return ()=>{img.onload=null}
  },[path])
  const map=useMemo(()=>surface(1800,720,c=>{
    const grad=c.createLinearGradient(0,0,1800,720)
    grad.addColorStop(0,'#214db3');grad.addColorStop(.53,'#0c2265');grad.addColorStop(1,'#482a8b')
    c.fillStyle=grad;c.fillRect(0,0,1800,720)
    for(let x=0;x<1800;x+=10)for(let y=0;y<720;y+=10){
      c.fillStyle='rgba(179,222,255,.18)';c.fillRect(x,y,3,3)
    }
    c.save();c.transform(1,0,-.38,1,0,0)
    for(let i=0;i<9;i++){
      c.fillStyle=i===4?gold:'#749cff38'
      c.fillRect(118+i*43,0,24,720);c.fillRect(1620+i*43,0,24,720)
    }
    c.restore()
    if(portrait&&portrait.getAttribute('src')===path){
      c.fillStyle=gold
      c.fillRect(100,122,340,425)
      const scale=Math.max(324/portrait.width,409/portrait.height)
      c.save()
      c.beginPath();c.rect(108,130,324,409);c.clip()
      c.drawImage(portrait,270-portrait.width*scale/2,130-(portrait.height*scale-409)*.2,portrait.width*scale,portrait.height*scale)
      c.restore()
      c.translate(405,0)
      c.scale(.75,1)
    }
    c.textAlign='center'
    c.fillStyle=gold;c.font='bold 44px Arial';c.fillText('IPL   /   AUCTION     •     2027',900,92)
    c.fillStyle='white';c.font='bold 76px Arial';c.fillText(p.firstName.toUpperCase(),900,202,1220)
    c.font='italic 1000 158px Arial';c.fillText(p.surname.toUpperCase(),900,354,1400)
    c.fillStyle='#acf5ff';c.font='bold 48px Arial'
    c.fillText(p.country.toUpperCase()+'   /   '+p.specialism,900,436,1290)
    c.fillStyle='#061847';c.fillRect(360,474,1080,111)
    c.fillStyle='#d3fc86';c.font='bold 68px Arial';c.fillText(headline,900,554,1030)
  }),[p,headline,portrait,path])
  return <Sign map={map} at={[0,4.85,-6.75]} w={13} h={5.2}/>
}
const Stage=memo(function Stage(){
  const branding=useMemo(()=>surface(1024,128,c=>{
    c.fillStyle='#0c2153';c.fillRect(0,0,1024,128)
    c.font='bold italic 76px Arial';c.fillStyle=gold;c.textAlign='center'
    c.fillText('2027   /   AUCTION',512,91)
  }),[])
  return <>
    <color attach="background" args={['#030922']}/>
    <fog attach="fog" args={['#080e28',22,46]}/>
    <hemisphereLight args={['#d4e6ff','#7381cc',1.65]}/>
    <directionalLight position={[4,10,6]} intensity={2.1}/>
    <pointLight position={[0,5,-3]} color="#9ddaff" intensity={55} distance={13}/>
    <Box at={[0,-.14,0]} size={[50,.25,50]} color="#111d39"/>
    <Box at={[0,5,-9]} size={[42,17,.5]} color="#070e2b"/>
    <group position={[0,0,2.6]} scale={[1,1,.72]}>
      <Disc y={0} r={10} h={.025} color="#162849"/>
      {[3.5,3.65,6.85,9.4,9.56].map((r,i)=><mesh key={r} rotation-x={-Math.PI/2} position-y={.02}>
        <ringGeometry args={[r,r+.047,100]}/><meshBasicMaterial color={i%2?gold:'#3285d2'}/></mesh>)}
    </group>
    <group position={[0,.04,2.7]} rotation-x={-Math.PI/2}><Sign map={branding} at={[0,0,0]} w={5.8} h={1.4}/></group>
    {[0,1,2].map(i=><group key={i} position={[0,.14+i*.27,-5.6]}>
      <Box at={[0,0,0]} size={[21-i*.6,.27,6-i*.66]} color="#172953"/>
      <Box at={[0,.11,3-i*.33]} size={[21-i*.6,.038,.04]} color={i===2?gold:aqua} lit/>
    </group>)}
    <Box at={[0,4.85,-7]} size={[13.6,5.8,.35]} color={midnight}/>
    {[-1,1].map(side=><group key={side}>
      <Box at={[0,4.85+side*2.68,-6.76]} size={[13.25,.064,.07]} color={gold} lit/>
      <Box at={[side*6.63,4.85,-6.76]} size={[.064,5.43,.07]} color={gold} lit/>
      {Array.from({length:13},(_,i)=><group key={i} position={[side*(7.15+i*.65),4.5,-6.8+i*.32]} rotation-z={-side*.115}>
        <Box at={[0,0,0]} size={[.56,10,.72]} color={i%2?'#344480':'#222b58'}/>
        <Box at={[0,0,.39]} size={[.055,9.5,.05]} color={i%4===2?gold:'#427fff'} lit/>
      </group>)}
      {Array.from({length:12},(_,i)=><group key={i} position={[side*13.8,4,-2+i*1.7]}>
        <Box at={[0,0,0]} size={[.7,10,1.65]} color="#151531"/>
        <Box at={[-side*.4,0,0]} size={[.08,9,.07]} color="#436bc9" lit/>
      </group>)}
      {[0,1,2,3].map(i=><group key={i} position={[side*(4+i*2),8.85,-4.5]} rotation-z={side*(.38-i*.22)}>
        <Disc y={0} r={.23} h={.4} color={midnight}/>
        <Disc y={-.21} r={.21} h={.05} color="#ffffff" lit/>
        <mesh position-y={-4.2}><coneGeometry args={[1.4,8.2,24,1,true]}/>
          <meshBasicMaterial color={i%2?'#779eff':'#86eaff'} transparent opacity={.085} depthWrite={false} blending={T.AdditiveBlending}/></mesh>
      </group>)}
    </group>)}
    {Array.from({length:31},(_,i)=><group key={i} position={[i*.73-10.95,8.14,-6.2]}>
      <Box at={[0,0,0]} size={[.32,.14,.2]} color={i%4? '#9adfff':gold} lit/>
      <Box at={[0,-7.17,2.1]} size={[.32,.09,.2]} color={i%4?'#6f8dff':gold} lit/>
    </group>)}
  </>
})

function Head({y}:{y:number}){
  return <group position-y={y}>
    <mesh scale={[.19,.246,.195]}><sphereGeometry args={[1,20,16]}/><meshStandardMaterial color="#b97952"/></mesh>
    <mesh position={[0,.095,-.028]} scale={[.211,.188,.21]}><sphereGeometry/><meshStandardMaterial color="#241922"/></mesh>
    {[-1,1].map(i=><Box key={i} at={[i*.077,0,.183]} size={[.047,.023,.02]} color="#181529"/>)}
  </group>
}
// A generic, unbranded jersey model enters from the stage wing.
function Arrival({paused}:{paused:boolean}){
  const body=useRef<T.Group>(null)
  const limbs=useRef<T.Group>(null)
  const t=useRef(0)
  useFrame((_,dt)=>{
    if(paused)return
    t.current=Math.min(3.5,t.current+dt)
    const stride=Math.sin(t.current*8)*Math.min(1,(3.5-t.current)*3)
    body.current!.position.set(-8.5+t.current*1.75,.81+.045*Math.abs(stride),-4.25)
    body.current!.rotation.y=1.54*Math.min(1,(3.5-t.current)*2)
    limbs.current!.children.forEach((m,i)=>m.rotation.x=(i===0||i===3?1:-1)*stride*.55)
  })
  return <group ref={body}>
    <Head y={1.76}/>
    <Box at={[0,1.22,0]} size={[.52,.7,.32]} color="#2863cb"/>
    <Box at={[0,1.4,.17]} size={[.5,.08,.02]} color={gold} lit/>
    <group ref={limbs}>
      {[-1,1].map(i=><group key={i} position={[i*.15,.88,0]}>
        <Box at={[0,-.39,0]} size={[.23,.78,.3]} color="#123979"/>
        <Box at={[0,-.79,.05]} size={[.24,.14,.38]} color="white"/>
      </group>)}
      {[-1,1].map(i=><group key={i} position={[i*.34,1.51,0]}>
        <Box at={[0,-.33,0]} size={[.14,.66,.2]} color="#2863cb"/>
        <Box at={[0,-.72,0]} size={[.13,.16,.16]} color="#c88b63"/>
      </group>)}
    </group>
  </group>
}
function Auctioneer({strike}:{strike:boolean}){
  const arm=useRef<T.Group>(null)
  const progress=useRef(0)
  useFrame((_,dt)=>{
    progress.current=strike?Math.min(1,progress.current+dt*2.2):0
    const t=progress.current
    arm.current!.rotation.z=strike ? (t<.55? .3+t*1.6:1.18-1.56*((t-.55)/.45)**2) : .3
  })
  return <group position={[0,.83,-3.75]} scale={1.18}>
    <Head y={1.82}/>
    <Box at={[0,1.28,0]} size={[.76,.69,.4]} color="#172447"/>
    <Box at={[0,1.43,.21]} size={[.23,.36,.02]} color="white"/>
    <Box at={[0,1.39,.23]} size={[.08,.33,.02]} color="#cc334c"/>
    <Box at={[-.4,1.29,.07]} size={[.17,.55,.24]} color={midnight}/>
    <group ref={arm} position={[.31,1.47,.17]}>
      <Box at={[.23,0,0]} size={[.5,.17,.21]} color={midnight}/>
      <Box at={[.51,0,0]} size={[.15,.15,.15]} color="#c88b63"/>
      <Box at={[.71,.02,0]} size={[.56,.055,.06]} color="#8e5333"/>
      <group position={[.97,0,0]}><Disc y={0} r={.118} h={.32} color="#64372a"/><Disc y={0} r={.12} h={.08} color={gold} lit/></group>
    </group>
    <Box at={[0,.57,.37]} size={[1.27,1.14,.61]} color="#102553"/>
    <Box at={[0,1.18,.36]} size={[1.52,.09,.78]} color={gold}/>
    <Box at={[0,.15,.68]} size={[1.27,.042,.03]} color={aqua} lit/>
    <Box at={[1.19,.46,.15]} size={[.46,.91,.5]} color="#213864"/>
    <Box at={[1.19,.94,.15]} size={[.53,.06,.53]} color={gold}/>
  </group>
}
function place(i:number):XYZ {
  const a=(i-4.5)*.53
  return [Math.sin(a)*7.6,0,2.35+Math.cos(a)*5.35]
}
function Table({t,index,leading}:{t:Team;index:number;leading:boolean}){
  const pos=place(index)
  const paddle=useRef<T.Group>(null)
  const badge=useMemo(()=>surface(512,192,c=>{
    c.fillStyle=t.primaryColor;c.fillRect(0,0,512,192)
    c.fillStyle=t.secondaryColor
    c.beginPath();c.moveTo(0,0);c.lineTo(110,0);c.lineTo(0,192);c.fill()
    c.fillRect(0,176,512,16)
    c.font='italic 900 124px Arial';c.textAlign='center';c.fillStyle='white'
    c.lineWidth=10;c.strokeStyle='#10172c';c.strokeText(t.code,273,137,375);c.fillText(t.code,273,137,375)
  }),[t.code,t.primaryColor,t.secondaryColor])
  useFrame((_,dt)=>{paddle.current!.position.y=T.MathUtils.damp(paddle.current!.position.y,leading?1.48:-1.35,13,dt)})
  return <group position={pos} rotation-y={-pos[0]*.052}>
    <Disc y={.06} h={.06} r={1.53} color={leading?gold:'#0c172c'} lit/>
    <Disc y={.53} h={.94} r={1.21} color={t.primaryColor}/>
    <Disc y={.17} h={.075} r={1.23} color={t.secondaryColor} lit/>
    <Disc y={1.01} h={.13} r={1.33} color={leading?'white':t.primaryColor} lit/>
    <Disc y={1.1} h={.08} r={1.33} color="#132340"/>
    <Sign map={badge} at={[0,.78,1.25]} w={2.02} h={.76}/>
    {[-1,1].map(i=><group key={i} position={[i*.7,0,-.83]}>
      <Box at={[0,.88,-.35]} size={[.7,1.42,.24]} color="#283453"/>
      <Box at={[0,1.31,0]} size={[.64,.57,.42]} color={t.primaryColor}/>
      <Head y={1.78}/>
      <Box at={[0,1.31,.69]} size={[.6,.37,.055]} color="#55647b"/>
    </group>)}
    <group ref={paddle} position-y={-1.35}>
      <Box at={[0,.85,0]} size={[.082,1.55,.085]} color={gold}/>
      <mesh position-y={1.6}><circleGeometry args={[.52,32]}/><meshBasicMaterial color={t.secondaryColor}/></mesh>
      <mesh position={[0,1.6,.02]}><circleGeometry args={[.46,32]}/><meshBasicMaterial color={t.primaryColor}/></mesh>
      <Box at={[0,1.6,.045]} size={[.48,.09,.02]} color="white" lit/>
      <Box at={[0,1.6,.045]} size={[.09,.48,.02]} color="white" lit/>
    </group>
    {leading&&<pointLight position={[0,2.6,.7]} color={t.secondaryColor} intensity={28} distance={5}/>}
  </group>
}

function Confetti(){
  const pieces=useRef<T.InstancedMesh>(null)
  const temp=useMemo(()=>new T.Object3D(),[])
  const age=useRef(0)
  useEffect(()=>{
    for(let i=0;i<220;i++) pieces.current!.setColorAt(i,new T.Color([gold,'#fb568b',aqua,'#baff61'][i%4]))
    pieces.current!.instanceColor!.needsUpdate=true
  },[])
  useFrame((_,dt)=>{
    age.current+=dt
    for(let i=0;i<220;i++){
      const t=age.current-i%12*.018
      const side=i%2?1:-1
      temp.position.set(side*(5-t*(2.3+3*Math.sin(i*7))),1.4+t*(7+i%8)-5.6*t*t,-3+t*(i%11)*.42)
      temp.rotation.set(t*i*.13,i+t*6,t*7)
      temp.updateMatrix()
      pieces.current!.setMatrixAt(i,temp.matrix)
    }
    pieces.current!.instanceMatrix.needsUpdate=true
  })
  return <instancedMesh ref={pieces} args={[undefined,undefined,220]} frustumCulled={false}>
    <planeGeometry args={[.085,.175]}/><meshBasicMaterial side={T.DoubleSide}/>
  </instancedMesh>
}

function Director({g,fallback}:{g:Game;fallback:()=>void}){
  const {gl}=useThree()
  useEffect(()=>{
    const canvas=gl.domElement
    canvas.addEventListener('webglcontextlost',fallback)
    return ()=>canvas.removeEventListener('webglcontextlost',fallback)
  },[gl,fallback])
  const age=useRef(0)
  const focus=useMemo(()=>new T.Vector3(0,1.75,0),[])
  const destination=useMemo(()=>new T.Vector3(),[])
  const target=useMemo(()=>new T.Vector3(),[])
  const index=g.teams.findIndex(t=>t.code===g.leader?.team)
  useEffect(()=>{age.current=0},[g.phase,g.player?.listNo,g.leader?.amountLakh])
  useFrame(({camera},delta)=>{
    const dt=Math.min(delta,.08)
    age.current+=dt
    const t=age.current
    let speed=2.8
    destination.set(0,9.6,21.4)
    target.set(0,1.75,0)
    if(g.phase==='SOLD'||g.phase==='UNSOLD'){
      if(t<.86){
        destination.set(1.3,3.6,4.2)
        target.set(.3,2.7,-3.7)
        speed=6
      }else speed=3.4
    }else if(g.phase==='PREVIEW'){
      destination.set(Math.sin(t*.38)*.38,5.2,9.5)
      target.set(0,4.45,-6)
      speed=1.8
    }else if(g.phase==='LOT_ACTIVE'){
      if(index>=0&&t<.78){
        const [x,,z]=place(index)
        destination.set(x*.56,4.2,z+6.3)
        target.set(x,1.58,z)
        speed=7.8
      }else{
        if(index<0)speed=10
        destination.x=Math.sin(t*.22)*1.15
        destination.z=20.2
      }
    }
    const amount=1-Math.exp(-speed*dt)
    camera.position.lerp(destination,amount)
    focus.lerp(target,amount)
    camera.lookAt(focus)
  })
  return null
}

// Batch the static architecture and furniture into one draw call on small devices.
function Compact({g}:{g:Game}){
  const room=useMemo(()=>{
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),160)
    const obj=new T.Object3D()
    let n=0
    function box(pos:XYZ,size:XYZ,color:string){
      obj.position.set(...pos)
      obj.scale.set(...size)
      obj.updateMatrix()
      mesh.setMatrixAt(n,obj.matrix)
      mesh.setColorAt(n++,new T.Color(color))
    }
    box([0,-.2,0],[40,.3,40],'#152847')
    box([0,4.85,-7],[13.3,5.5,.15],gold)
    box([0,.45,-5.6],[22,.8,5],'#284989')
    box([0,.78,-3.05],[22,.06,.1],aqua)
    for(let side=0;side<2;side++)for(let j=0;j<9;j++){
      box([(side?1:-1)*(7.3+j*.68),4,-6.5+j*.38],[.11,8.2,.1],j%3? '#325cb1':gold)
    }
    franchises.forEach((t,i)=>{
      const [x,,z]=place(i)
      box([x,.6,z],[2.15,1.2,1.8],t.primaryColor)
      box([x,1.22,z],[2.32,.08,1.98],t.secondaryColor)
      for(const dx of [-.54,.54]){
        box([x+dx,1.42,z-.6],[.5,.46,.4],t.primaryColor)
        box([x+dx,1.88,z-.6],[.34,.42,.34],'#b37b54')
      }
    })
    mesh.count=n
    return mesh
  },[])
  useEffect(()=>()=>{room.geometry.dispose();room.material.dispose();room.dispose()},[room])
  return <>
    <color attach="background" args={['#080f28']}/>
    <ambientLight intensity={2.6}/>
    <primitive object={room}/>
    {g.teams.map((team,i)=><CompactBadge key={team.code} team={team} index={i} leading={g.leader?.team===team.code}/>)}
  </>
}
function CompactBadge({team,index,leading}:{team:Team;index:number;leading:boolean}){
  const map=useMemo(()=>surface(192,64,c=>{
    c.fillStyle=team.primaryColor;c.fillRect(0,0,192,64)
    c.font='bold 46px Arial';c.textAlign='center';c.fillStyle='white';c.lineWidth=6
    c.strokeText(team.code,96,49);c.fillText(team.code,96,49)
  }),[team.primaryColor,team.code])
  return <group position={place(index)}>
    <Sign map={map} at={[0,.7,.94]} w={2.12} h={.77}/>
    {leading&&<><Box at={[0,1.9,0]} size={[.1,1.6,.1]} color={gold} lit/>
      <Box at={[0,2.8,0]} size={[.9,.9,.12]} color={team.secondaryColor} lit/></>}
  </group>
}
function FrameBudget({reduce}:{reduce:()=>void}){
  const sample=useRef({elapsed:0,frames:0,slow:0})
  useFrame((_,dt)=>{
    const q=sample.current
    if(document.hidden||dt>1){
      q.elapsed=q.frames=q.slow=0
      return
    }
    q.elapsed+=dt
    q.frames++
    if(q.elapsed<2)return
    q.slow=q.frames/q.elapsed<30?q.slow+1:0
    q.elapsed=q.frames=0
    if(q.slow>=2)reduce()
  })
  return null
}
export default function Hall({g,fallback,lite,reduce}:{g:Game;fallback:()=>void;lite:boolean;reduce:()=>void}){
  const p=g.player!
  return <Canvas dpr={lite?.8:[1,1.45]} camera={{position:[0,9.6,21.4],fov:43,near:.15,far:70}}
    gl={{antialias:!lite,alpha:false,powerPreference:'high-performance'}}>
    <Director g={g} fallback={fallback}/>
    <FrameBudget reduce={reduce}/>
    {lite?<Compact g={g}/>:<Stage/>}
    <Wall p={p} headline={g.leader?g.leader.team+'    '+money(g.leader.amountLakh):'BASE    '+money(p.reservePriceLakh)}/>
    <Auctioneer strike={g.phase==='SOLD'||g.phase==='UNSOLD'}/>
    {g.phase!=='BREAK'&&<Arrival key={p.listNo+g.round} paused={g.paused}/>}
    {!lite&&g.teams.map((t,index)=><Table key={t.code} t={t} index={index} leading={g.leader?.team===t.code}/>)}
    {g.phase==='SOLD'&&<Confetti/>}
  </Canvas>
}
