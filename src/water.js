import * as T from 'three'
import { seeded } from './loop.js'

// A single deformation function is shared by the beauty pass and the shadow map.
// The glTF UV channel stores luminous tissue and jaw / fin / lens regions.
const rig = /* glsl */ `
  uniform float uTime;
  uniform vec4 uMotion;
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
  mat2 swivel(float a) { float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
  vec3 swim(in vec3 p, in vec4 m) {
    #ifdef REEF
      p.x+=.036*max(p.y,0.)*sin(uTime*1.8+p.z*4.+p.x*2.);
    #elif defined(RAY)
      p.y+=sin(m.x-abs(p.z)*1.6)*pow(abs(p.z),1.8)*.29;
      p.z+=.09*max(-p.x,0.)*sin(m.x+p.x*1.9);
    #else
      float size=1.;
      #ifdef SHARK
        size=1.6;
        if(uv.y>.5 && uv.y<.8) {
          float bite=clamp((p.x-.83)*3.4,0.,1.);
          #ifdef USE_INSTANCING
            float opening=max(-m.z,0.)*.77;
          #else
            float opening=m.z;
          #endif
          p.y-=bite*.23*opening;
          p.x-=.038*opening*bite;
        }
        if(uv.y>.15 && uv.y<.43) p.y+=.097*sin(m.x*.68+p.x)*abs(p.z);
        #ifdef PLAYER
          p.y*=1.+.075*m.w;
          p.z*=1.+.10*m.w;
          if(p.y>.405 && p.x>-.52) p.y+=(p.y-.405)*m.w*.35;
        #endif
      #endif
      // A travelling wave, increasing toward the tail, with a quieter head.
      float x=p.x/size;
      float tail=clamp(.25-x,0.,1.63);
      float bend=m.y*(tail*.32+.035)*sin(m.x+x*2.63);
      p.z+=size*bend;
      p.x+=size*tail*.064*m.y*abs(sin(m.x+x*2.63));
      p.y+=.023*tail*cos(m.x*1.13+x*3.1);
    #endif
    return p;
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
      shader.vertexShader =
        rig +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        transformed=swim(position,pulse());
      `,
        )
      if (material === depth) return
      shader.vertexShader =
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
        #if !defined(REEF) && !defined(RAY)
          float bendNormal=clamp((.29-position.x)*.30,0.,.45)*pulse().y;
          objectNormal.xz=swivel(bendNormal*sin(pulse().x+position.x*1.56))*objectNormal.xz;
        #endif
      `,
          )
          .replace(
            '#include <project_vertex>',
            `
        #include <project_vertex>
        vSea=mvPosition.xyz;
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

export function plate(shared) {
  const mat = new T.ShaderMaterial({
    uniforms: {
      ...shared,
      uImage: { value: null },
      uPrior: { value: null },
      uPriorFrame: { value: new T.Vector2(1, 1) },
      uCross: { value: 1 },
      uRatio: { value: 1 },
      uOffset: { value: new T.Vector2() },
      uFrame: { value: new T.Vector2(1, 1) },
      uSun: { value: new T.Vector2(0.72, 0.94) },
      uPlay: { value: 0 },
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
      uniform sampler2D uImage;
      uniform sampler2D uPrior;
      uniform vec2 uPriorFrame;
      uniform float uCross;
      uniform sampler2D uWater;
      uniform vec2 uSun;
      uniform float uTime;
      uniform float uRatio;
      uniform vec2 uOffset;
      uniform vec2 uFrame;
      uniform float uAbyss;
      uniform float uPlay;
      void main() {
        // The far environment stays rigid. Moving shafts and scattered light are separate.
        vec2 uv=(vScreen-.5)*uFrame+.5+uOffset;
        vec3 c=texture2D(uImage,uv).rgb;
        if (uCross<1.) {
          vec3 old=texture2D(uPrior,(vScreen-.5)*uPriorFrame+.5+uOffset).rgb;
          float front=1.44*uCross-.22-vScreen.y+.042*sin(vScreen.x*7.+uTime*.84);
          float f=smoothstep(-.175,.175,front);
          c=mix(old,c,f)+f*(1.-f)*vec3(.012,.096,.114);
        }
        vec2 fromSun=(uv-uSun)*vec2(uRatio,1.);
        float ray=fromSun.x/(.115+abs(fromSun.y));
        float shafts=sin(8.1*ray+uTime*.27)+.54*sin(ray*13.7-uTime*.32)+.32*sin(ray*31.+uTime*.67);
        shafts=smoothstep(-.06,1.85,shafts)*max(.0,1.-length(fromSun)*1.24);
        float ripple=texture2D(uWater,uv*vec2(1.34,5.1)+vec2(.012,-.024)*uTime).r;
        float surface=smoothstep(.789,1.,uv.y)*ripple;
        c+=vec3(.052,.114,.128)*(surface+shafts*.54)*(1.-uAbyss*.9);
        c*=1.-(.42+.14*uPlay)*dot(vScreen-.5,vScreen-.5);
        c*=1.-.19*uPlay;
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
