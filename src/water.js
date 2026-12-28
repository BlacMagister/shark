import * as T from 'three'
import { CENTER, JOINTS } from './life/motion.js'
import { seeded } from './loop.js'

// A single deformation function is shared by the beauty pass and the shadow map.
// UV components select light organs and the type of soft tissue.
const rig = /* glsl */ `
  uniform float uTime;
  uniform vec4 uMotion;
  uniform highp sampler2D uJoints;
  #ifdef USE_INSTANCING
    attribute vec4 motion;
  #endif
  vec4 pulse() {
    #ifdef USE_INSTANCING
      return motion;
    #else
      return uMotion;
    #endif
  }
  mat2 swivel(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
  vec4 segment(ivec2 coord,float w) {
    return mix(texelFetch(uJoints,coord,0),texelFetch(uJoints,coord+ivec2(3,0),0),w);
  }
  void swim(inout vec3 p, inout vec3 n) {
    vec4 m=pulse();
    #ifdef REEF
      float drift=.027*sin(uTime*1.62+.83*p.z+.67*p.x)+.014*sin(uTime*2.47+p.y*2.49);
      p.x+=uv.y*drift*max(p.y,0.);
      p.z+=uv.y*.025*cos(uTime*1.29+p.x);
      n.xy=swivel(-uv.y*drift)*n.xy;
    #else
      int row=int(m.x);
      vec4 tissue=texelFetch(uJoints,ivec2(0,row),0);
      vec4 steering=texelFetch(uJoints,ivec2(1,row),0);
      float anchor=p.x;
      #ifdef SHARK
        if(uv.y>.14 && uv.y<.42)anchor=mix(p.x,.203,smoothstep(.18,.59,abs(p.z)));
      #endif
      float j=clamp(float(${CENTER})-m.y*anchor,0.,float(${JOINTS - 1})-.001);
      ivec2 coord=ivec2(2+int(j)*3,row);
      vec4 a=segment(coord,fract(j)), b=segment(coord+ivec2(1,0),fract(j)), c=segment(coord+ivec2(2,0),fract(j));
      #ifdef RAY
        float t=tissue.x-1.58*abs(p.z)+p.x*.66;
        float s=sin(t)*pow(abs(p.z),1.72)*.32;
        p.y+=s;
        p.z-=p.z*.095*abs(s);
        n.yz=swivel(-s*sign(p.z))*n.yz;
      #else
        float span=.112;
        float neck=.37;
        #ifdef SHARK
          neck=.65;
          span=.248;
          if(uv.y>.51 && uv.y<.8) {
            float gape=-.485*tissue.z;
            mat2 openJaw=swivel(gape);
            vec2 hinge=vec2(.84,-.064);
            p.xy=hinge+openJaw*(p.xy-hinge);
            n.xy=openJaw*n.xy;
          }
          #ifdef PLAYER
            p.y*=1.+.075*m.w;
            p.z*=1.+.10*m.w;
            if(p.y>.405 && p.x>-.52) p.y+=(p.y-.405)*m.w*.35;
          #endif
        #endif
        float gill=1.-smoothstep(.041,.32,abs(p.x-neck));
        p.z*=1.+.043*tissue.y*gill;
        if(uv.y>.44 && uv.y<.5) p.z+=sign(p.z)*.009*tissue.y;
        if(uv.y>.14 && uv.y<.42){
          float reach=max(0.,abs(p.z)-span);
          float stroke=tissue.w+steering.x*sign(p.z)*.47+.091*steering.z*reach;
          p.y+=stroke*reach;
          p.x-=(.16*steering.y+.04*steering.z)*reach;
          p.z*=1.-.17*stroke*stroke;
          n.yz=swivel(-stroke*sign(p.z))*n.yz;
        }
        if(uv.y>.06 && uv.y<.14) p.z+=steering.z*.073*max(0.,p.y-.32);
        if(uv.y>.8 && uv.y<.93) p.z+=.103*steering.z*p.y;
      #endif
      vec4 pt=vec4(p,1.);
      p=vec3(dot(a,pt),dot(b,pt),dot(c,pt));
      n=vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n));
    #endif
  }
`

const fluid = /* glsl */ `
  uniform sampler2D uWater;
  uniform float uTime;
  uniform float uAbyss;
  uniform vec3 uSkin;
  uniform float uShow;
  uniform float uLive;
  uniform float uFlash;
  varying vec3 vSea;
  varying vec3 vLocal;
  varying vec2 vTissue;
  varying vec4 vPulse;
  float lightNet(vec3 p) {
    vec2 hit=vec2(p.x-p.y*.42,p.z-p.y*.54)*.29;
    vec2 wave=vec2(sin(hit.x*8.+uTime*.73+hit.y), cos(hit.y*9.+uTime*.87+hit.x))*.023;
    float sun=texture2D(uWater,hit+wave+vec2(uTime*.024,uTime*-.016)).r;
    float echo=texture2D(uWater,hit.yx*1.16-wave+vec2(uTime*.019,uTime*.012)).r;
    return sun*.68+.49*echo;
  }
  float grain(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
`
const textureSkin = /* glsl */ `
  #include <color_fragment>
  float lens=step(.95,vTissue.y);
  float shimmer=vTissue.x;
  float cell=grain(floor((vLocal.xy+vLocal.zy*.27)*385.))-.5;
  #ifdef PLAYER
    // Dye only the dorsal pigments and light organs, keeping the warm iris.
    if(lens<.5 && vLocal.y>-.12 && diffuseColor.b>diffuseColor.r) {
      float depthDye=smoothstep(.0,.082,diffuseColor.b-diffuseColor.r);
      float satin=smoothstep(-.12,.08,vLocal.y)*.68+.26;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.023,.05)+uSkin*(diffuseColor.b*.79+.042),depthDye*satin*uShow);
      if(shimmer>.12) diffuseColor.rgb=mix(diffuseColor.rgb,uSkin,.98);
    }
    diffuseColor.rgb*=1.+.122*cell;
  #endif
  #ifdef REEF
    diffuseColor.rgb*=.92+.32*cell;
  #endif
  #ifdef USE_INSTANCING
    if(vPulse.z>0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.92,1.),vPulse.z*.45);
    if(vPulse.z<0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.086,.031),-vPulse.z*.36);
  #endif
`
const waterLight = /* glsl */ `
  #include <normal_fragment_maps>
  #ifdef PLAYER
    normal=normalize(normal+vec3(cell,-cell*.45,.0)*.041*(1.-lens));
    roughnessFactor=mix(roughnessFactor+.073*cell,.135,lens);
  #endif
  float up=max(0.,dot(normal,normalize(vec3(.39,.81,.38))));
  float rim=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.8);
  float netLight=lightNet(vSea)*(1.-uAbyss*.82)*up*.79;
  float breath=.92+.12*sin(uTime*2.9+vLocal.x*5.);
  vec3 tissueLight=diffuseColor.rgb;
  #ifdef PLAYER
    tissueLight=mix(uSkin,diffuseColor.rgb,lens);
    // A subtle falloff around the line of luminous organs, and a denser rim
    // when the camera has pulled back to the hunting distance.
    float band=.052+.023*sin(4.*vLocal.x)+.013*sin(10.*vLocal.x);
    float edge=smoothstep(.015,.14,abs(vLocal.z))*(1.-smoothstep(.26,.59,abs(vLocal.z)));
    float falloff=exp(-abs(vLocal.y-band)*21.)*(1.-smoothstep(.36,.49,vLocal.x))*edge;
    totalEmissiveRadiance+=uSkin*(.086+uLive*.24)*falloff*breath;
    totalEmissiveRadiance+=uLive*(uSkin*(rim*.79+.018)+.26*diffuseColor.rgb);
    totalEmissiveRadiance+=uSkin*shimmer*.34*(1.-lens);
    totalEmissiveRadiance+=vec3(.048,.45,.72)*rim*(.27+up);
  #endif
  totalEmissiveRadiance+=shimmer*breath*(.72+uAbyss*.84)*tissueLight;
  #ifdef REEF
    totalEmissiveRadiance+=netLight*vec3(.32,.55,.5)*diffuseColor.rgb;
  #else
    totalEmissiveRadiance+=netLight*vec3(.097,.216,.239);
    totalEmissiveRadiance+=rim*(.046+up*.27)*vec3(.21,.76,1.);
  #endif
  diffuseColor.rgb*=1.+netLight*1.23;
  #ifdef PLAYER
    totalEmissiveRadiance+=abs(uFlash)*mix(vec3(.75,.021,.011),vec3(.25,.78,1.),step(0.,uFlash));
  #endif
`

export function finishMesh(mesh, shared, flags = {}) {
  const player = !!flags.PLAYER,
    reef = !!flags.REEF
  const shade = player
    ? new T.MeshPhysicalMaterial({ clearcoat: 0.24, clearcoatRoughness: 0.23, ior: 1.43 })
    : new T.MeshStandardMaterial()
  shade.vertexColors = true
  shade.roughness = reef ? 0.81 : player ? 0.36 : 0.425
  shade.metalness = reef ? 0.02 : player ? 0.18 : 0.16
  shade.side = T.DoubleSide
  shade.shadowSide = T.BackSide
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  const motion = { value: new T.Vector4(0, 1, 0, 0) }
  mesh.userData.motion = motion.value
  for (const material of [shade, depth]) {
    material.defines = { ...material.defines, ...flags }
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, { uMotion: motion })
      if (material === depth) {
        shader.vertexShader =
          rig +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n vec3 scratchNormal=normal; swim(transformed,scratchNormal);',
          )
        return
      }
      shader.vertexShader =
        rig +
        /* glsl */ `
        varying vec3 vSea;
        varying vec3 vLocal;
        varying vec2 vTissue;
        varying vec4 vPulse;
      ` +
        shader.vertexShader
          .replace(
            '#include <beginnormal_vertex>',
            `
          #include <beginnormal_vertex>
          vec3 posed=position;
          swim(posed,objectNormal);
        `,
          )
          .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed=posed;')
          .replace(
            '#include <project_vertex>',
            `
        #include <project_vertex>
        vSea=mvPosition.xyz+cameraPosition;
        vLocal=position;
        vTissue=uv;
        vPulse=pulse();
      `,
          )
      if (flags.RAY)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          'outgoingLight=mix(outgoingLight,vec3(.002,.119,.205),.78);\n#include <opaque_fragment>',
        )
      shader.fragmentShader = (fluid + shader.fragmentShader)
        .replace('#include <color_fragment>', textureSkin)
        .replace('#include <normal_fragment_maps>', waterLight)
    }
  }
  mesh.material = shade
  mesh.customDepthMaterial = depth
  mesh.receiveShadow = true
  mesh.castShadow = player || reef || !!flags.SHARK
  mesh.frustumCulled = false
  return mesh
}

export function seascape(shared) {
  const mat = new T.ShaderMaterial({
    uniforms: {
      ...shared,
      uRatio: { value: 1 },
      uOffset: { value: new T.Vector2() },
      uCliffs: { value: null },
      uLagoon: { value: null },
      uCross: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 vScreen;
      void main(){vScreen=uv;gl_Position=vec4(position.xy,1.,1.);}
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vScreen;
      uniform sampler2D uWater;
      uniform sampler2D uCliffs;
      uniform sampler2D uLagoon;
      uniform float uCross;
      uniform float uTime;
      uniform float uRatio;
      uniform vec2 uOffset;
      uniform float uAbyss;
      uniform float uLive;

      void main(){
        vec2 uv=vScreen;
        float t=uTime,d=1.-uv.y;
        float grotto=1.-abs(uAbyss*2.-1.);
        float trench=smoothstep(.5,1.,uAbyss);
        float spring=1.-smoothstep(0.,.5,uAbyss);
        float transmissionDepth=1.-.92*trench;
        vec2 turb=texture2D(uWater,uv*vec2(uRatio*.92,.92)+uOffset+.013*t).gb-.52;
        vec2 p=uv+uOffset*.34+.005*turb;
        vec2 sun=vec2(.763-.485*grotto,.981-.06*grotto);
        vec2 delta=(p-sun)*vec2(uRatio,1.);
        float r=length(delta);
        float dist=1.-p.y;
        float glow=exp(-r*4.72);
        vec3 top=mix(vec3(.012,.255,.478),vec3(.0,.487,.613),spring);
        vec3 mid=mix(vec3(.048,.083,.283),vec3(.0,.253,.514),spring);
        vec3 abyss=mix(vec3(.016,.018,.091),vec3(.006,.065,.175),spring);
        vec3 c=mix(top,mid,smoothstep(-.025,.68,dist));
        c=mix(c,abyss,smoothstep(.48,1.04,dist));
        c+=glow*mix(vec3(.047,.396,.381),vec3(.0,.28,.342),grotto);
        c+=vec3(.004,.073,.103)*turb.x;
        c+=vec3(.004,.066,.112)*exp(-abs(dist-.438)*5.36);
        c=mix(c,c*vec3(.47,.61,.72)+vec3(.046,.004,.08)*d,trench);

        // Look up through a foreshortened, two-layer rippled surface.
        float waterline=.151+.033*grotto;
        float foreshorten=1./max(.022,waterline+.097-dist);
        vec2 q=vec2((p.x-.5)*uRatio+.041,1.)*foreshorten*vec2(.43,.22);
        vec4 wave=texture2D(uWater,q+.025*t*vec2(-.68,.4)+turb*.14);
        vec4 crossWave=texture2D(uWater,q*vec2(-1.85,1.54)+vec2(.04,.019)*t+wave.gb*.169);
        float ridge=wave.g*.72+crossWave.b*.56+.359*wave.a+.34*crossWave.a-1.01;
        float highlights=max(0.,wave.r*(.67+crossWave.g)+crossWave.r*.56+ridge);
        float flash=smoothstep(.56,1.32,highlights);
        float water=smoothstep(-.04,.084,waterline-dist+ridge*.081)*(.85+.15*spring);
        vec3 under=mix(vec3(.003,.102,.204),vec3(.045,.641,.722),clamp(.29+ridge+highlights*.44,0.,1.));
        under+=glow*(vec3(.232,.377,.34)+vec3(.72,.633,.507)*flash);
        under+=vec3(.106,.163,.167)*flash;
        c=mix(c,under,water*transmissionDepth*(.89-.27*grotto));
        float core=exp(-r*19.);
        c+=vec3(1.09,.88,.642)*(core*(.62+highlights*.89)+exp(-r*8.5)*.21)*transmissionDepth;

        // Refracted crepuscular rays sample periodic noise along the angular axis.
        float az=(delta.x+.003*turb.x)/(.126+abs(delta.y));
        vec4 light=texture2D(uWater,vec2(az*.789+.318+sin(t*.23)*.042,t*.021+.03*dist));
        vec4 fine=texture2D(uWater,vec2(az*2.39-.115-t*.009,-t*.028+.23));
        float beam=smoothstep(.326,.899,light.b*.72+light.g*.23+fine.a*.26+.18*fine.r);
        float lobe=exp(-3.28*r)*smoothstep(-.038,.098,dist)*(1.-smoothstep(.11,.67,abs(delta.x)));
        c+=mix(vec3(.395,.581,.49),vec3(.158,.529,.592),grotto)*lobe*transmissionDepth*(.22+beam*.87);
        vec2 shore=(uv-.5)*.921+.5+uOffset+.0032*turb;
        vec4 reef=texture2D(uCliffs,shore);
        if(uCross<1.){
          vec4 old=texture2D(uLagoon,shore);
          float edge=1.49*uCross-.248-uv.y+.049*turb.x;
          float f=smoothstep(-.177,.177,edge);
          reef=mix(old,reef,f);
          c+=f*(1.-f)*vec3(.008,.118,.168);
        }
        c=mix(c,reef.rgb*(.97+.063*wave.r),reef.a);
        c+=trench*vec3(.446,.085,.026)*pow(d,4.)*(.8+.117*sin(t*2.25+uv.x*9.)+turb.x);
        c*=1.-(.426+uLive*.16)*dot(uv-.5,uv-.5);
        c*=1.-.205*uLive;
        gl_FragColor=vec4(c,1.);
      }
    `,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat)
  mesh.frustumCulled = false
  mesh.renderOrder = -100
  return mesh
}

export function plankton(shared) {
  const random = seeded(51101)
  const count = 536
  const geo = new T.BufferGeometry()
  const data = new Float32Array(count * 3)
  const attrs = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    data.set([random(), random(), random()], i * 3)
    attrs.set([random(), random(), i % 13 === 0 ? 1 : 0], i * 3)
  }
  geo.setAttribute('position', new T.BufferAttribute(data, 3))
  geo.setAttribute('seed', new T.BufferAttribute(attrs, 3))
  const mat = new T.ShaderMaterial({
    uniforms: { ...shared, uDrift: { value: new T.Vector2() }, uDensity: { value: 1 } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `
      attribute vec3 seed;
      uniform float uTime;
      uniform vec2 uDrift;
      uniform float uDensity;
      varying vec3 vData;
      void main(){
        float bubble=seed.z;
        float t=uTime*(.003+.013*seed.y+.029*bubble);
        vec2 off=vec2(.021*sin(6.28*seed.x+t*19.)+.17*t,t);
        vec2 uv=fract(position.xy+off-uDrift*(.12+position.z*.54));
        gl_Position=vec4(uv*2.06-1.03,0.,1.);
        float size=1.1+pow(position.z,4.)*5.+bubble*(2.+seed.x*8.);
        gl_PointSize=size*uDensity;
        vData=vec3((.42+.48*sin(7.12*seed.x+t*94.))*(.36+.4*seed.y),bubble,seed.x);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vData;
      void main(){
        vec2 q=2.*gl_PointCoord-1.;
        float d=length(q);
        float a=1.-smoothstep(.03,1.,d);
        if(vData.y>.5){
          a=(1.-smoothstep(.0,.185,abs(d-.804)))*.32;
          a+=.92*(1.-smoothstep(0.,.365,length(q-vec2(.34,-.56))));
          a+=.42*(1.-smoothstep(0.,.38,length(q-vec2(-.31,.61))));
        }
        gl_FragColor=vec4(mix(vec3(.38,.85,1.),vec3(1.,.96,.63),vData.z*.58),a*(.09+max(vData.x,0.)*.81));
      }
    `,
  })
  const points = new T.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 12
  return points
}

// Translucent backlighting for the medusae in deeper water. Each bell
// contracts first. The impulse then travels down the soft tissue.
export function medusae(geometry, shared) {
  const shader = new T.ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexColors: true,
    blending: T.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float phase;
      varying vec4 shine;
      uniform float uAbyss;
      void main(){
        float t=phase;
        vec3 p=position;
        float reach=max(0.,-p.y-.045);
        float contraction=sin(t-1.32*reach);
        p.xz*=1.+.139*contraction;
        p.y*=1.-.115*contraction;
        p.x+=reach*(.137*sin(t*.839-6.6*reach)+.063*sin(t*1.66-8.4*reach+p.z*5.));
        p.z+=.128*reach*cos(t-5.4*reach+p.x*4.1);
        float edge=pow(1.-abs(normal.z),2.52);
        float light=(.034+.38*uv.x+.39*edge)*(1.-.49*reach);
        vec3 dye=mix(color,vec3(.97,.421,.737),smoothstep(.5,.99,uAbyss)*.76);
        shine=vec4(dye,light*(.566+.125*sin(t-3.1*reach)));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 shine;
      void main(){gl_FragColor=shine;}
    `,
  })
  shader.forceSinglePass = true
  const batch = new T.InstancedMesh(geometry, shader, 6)
  geometry.setAttribute(
    'phase',
    new T.InstancedBufferAttribute(new Float32Array(6), 1).setUsage(T.DynamicDrawUsage),
  )
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  batch.frustumCulled = false
  batch.renderOrder = -2
  batch.count = 0
  return batch
}
