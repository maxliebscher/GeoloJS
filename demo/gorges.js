// Survey stations are metre coordinates. These are invented reaches, not
// survey data or reconstructions of the named reference locations.
export const gorges={
  saxony:{title:'Saxon gorge',place:'Elbe sandstone',material:'gohrisch',water:true,
    note:'Dark sandstone benches over a washed foot. Walk under the lodged boulder and look for the pale scar on the left.'},
  alpine:{title:'Alpine narrows',place:'Schratten limestone',material:'limestone',water:true,
    note:'A narrow Alpine river cuts across tilted beds. Follow the cold water past the undercut walls and the wedged stone.'},
  slot:{title:'Dry slot',place:'Red sandstone',material:'sandstone',water:false,
    note:'A dry wash winds below stepped red pillars. Pale bands cross the joints and continue into the fallen block.'}
}

const lines={
  saxony:[
    [3.1,14,7.6,6,6],[1.3,8,6.4,6.5,7.8],[-1.2,2,5.6,8.4,7.3],[-1.7,-4,4.1,9.3,8.4],
    [.65,-10,3.8,7.8,7.2],[1.65,-16,5.8,6.5,9],[-.65,-22,5.15,8.4,8.6],[-1.6,-28,3.9,10,7.6],
    [.36,-34,5.32,7.2,6.5],[3.25,-40,6.1,5,6.6],[3.1,-46,7,5.2,4.8]
  ],
  alpine:[
    [2.4,14,6,12,15],[.3,8,5.4,16,13],[-1.3,2,4.8,13,16],[-1.9,-4,3.46,15,17],
    [-.4,-10,2.85,18,14],[1.84,-16,4.32,12.5,16],[1.16,-22,3.76,15,15],[-1.2,-28,2.96,15,18],
    [-1.8,-34,3.8,13.4,15.2],[-.1,-40,4.66,11,13],[2.25,-46,6.1,9,10]
  ],
  slot:[
    [3,14,6.4,9,8],[.45,8,6.8,10,9],[-2.2,2,5.6,9,8],[-2.65,-4,4.2,11,10],
    [.6,-10,3.1,10.8,13],[1.23,-16,4.5,8,10],[-1.6,-22,5.3,9,7],[-2.86,-28,3.7,11,9.5],
    [-.36,-34,3.64,8,9],[3.1,-40,5,7,9],[3.3,-46,6.3,7,7]
  ]
}

export function gorgePlan({gorge='saxony',seed=42,collapse='fallen',lod='near'}) {
  const {material}=gorges[gorge]
  const stations=lines[gorge].map(([x,z,width,left,right],i)=>({
    id:'reach-'+i,center:[x,(z-2)*(gorge==='alpine'?.021:.008),z],width,left,right,
    ...(i===1||i===5?{fall:i===1?'left':'right'}:{}),
    ...(i===6||i===2?{recess:i===6?'left':'right'}:{}),
    ...(i===3&&gorge!=='slot'?{chock:true}:{})
  }))
  // One low-detail turn beyond each end hides the edge of the walk when
  // a visitor looks back. They share the original river's grade.
  const grade=gorge==='alpine'?.021:.008
  stations.unshift({id:'inlet',center:[-5.8,20*grade,22],width:6,left:8,right:8})
  stations.push({id:'outlet',center:[-6,-56*grade,-54],width:6,left:7,right:9})
  return {seed,stations,material,lod,scree:11,rockfall:collapse==='fallen'}
}
