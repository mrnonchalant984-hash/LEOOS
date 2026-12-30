"use client";

import { useEffect, useRef } from "react";

export default function BravertonGoldField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
    if (!gl) return;

    const vertex = `#version 300 es
      precision highp float;
      const vec2 P[3] = vec2[3](vec2(-1.0,-1.0),vec2(3.0,-1.0),vec2(-1.0,3.0));
      void main(){ gl_Position=vec4(P[gl_VertexID],0.0,1.0); }`;
    const fragment = `#version 300 es
      precision highp float;
      out vec4 outColor;
      uniform vec2 u_resolution;
      uniform float u_time;
      uniform float u_scroll;
      float segmentDistance(vec2 p, vec2 a, vec2 b) {
        vec2 pa=p-a, ba=b-a;
        float h=clamp(dot(pa,ba)/max(dot(ba,ba),0.00001),0.0,1.0);
        return length(pa-ba*h);
      }
      void main(){
        vec2 uv=gl_FragCoord.xy/u_resolution;
        uv.x*=u_resolution.x/u_resolution.y;
        float scroll=clamp(u_scroll,0.0,1.0);
        float phase=scroll*3.0;
        vec3 color=vec3(0.0);
        float glow=0.0;
        for(int i=0;i<300;i++){
          float id=float(i)/299.0;
          float wave=sin(u_time*0.18+id*15.0)*0.008;
          vec2 a,b;
          float d=1.0;
          if(phase<1.0){
            a=vec2(0.02,0.06+id*0.12);
            b=vec2(1.24,0.18+id*0.66+wave);
            d=segmentDistance(uv,a,b);
            d=min(d,segmentDistance(uv,vec2(.52,.40+id*.025),b));
          } else if(phase<2.0){
            float split=smoothstep(.48,.7,phase);
            a=vec2(.03,.49+id*.012);
            b=mix(vec2(.97,.49+(id-.5)*.035),vec2(1.22,.18+id*.66),split);
            d=segmentDistance(uv,a,b);
            float branch=abs(id-.5)*.17;
            d=min(d,segmentDistance(uv,vec2(.48,.5),vec2(.95,.5+(id-.5)*.42+branch)));
          } else {
            float iris=smoothstep(2.0,3.0,phase);
            float angle=id*6.2831853;
            vec2 center=vec2(.68,.5);
            float radius=mix(.07+.32*abs(sin(angle*1.0)),.31,iris);
            vec2 endPoint=center+vec2(cos(angle),sin(angle))*radius;
            vec2 startPoint=center+vec2(cos(angle),sin(angle))*.025;
            d=segmentDistance(uv,startPoint,endPoint);
            float hour=abs(uv.x-.62);
            float waist=.045+.35*abs(uv.y-.5);
            d=min(d,abs(hour-waist)*.72);
          }
          float strand=exp(-d*680.0)*(0.22+0.72*pow(1.0-abs(id-.5)*1.75,2.0));
          glow+=strand;
        }
        vec2 point=vec2(.68,.5);
        float core=exp(-length(uv-point)*22.0);
        float haze=exp(-length(uv-vec2(.65,.5))*3.2);
        float dots=0.0;
        for(int j=0;j<24;j++){
          float k=float(j);
          vec2 p=vec2(fract(sin(k*91.7)*43758.5)*1.25,fract(sin(k*17.3)*9281.1));
          p.y=fract(p.y+u_time*(.008+fract(k*.17)*.012));
          dots+=exp(-length(uv-p)*950.0)*.22;
        }
        vec3 gold=vec3(.91,.70,.36);
        vec3 cream=vec3(.98,.90,.72);
        color+=gold*glow*.9;
        color+=cream*core*.75;
        color+=vec3(.52,.31,.12)*haze*.12;
        color+=gold*dots;
        color*=smoothstep(0.0,.22,uv.y)*.88+.12;
        outColor=vec4(color,clamp(glow*.85+core*.55+dots*.7,0.0,.88));
      }`;
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteShader(shader); return null; }
      return shader;
    };
    const vs=compile(gl.VERTEX_SHADER,vertex), fs=compile(gl.FRAGMENT_SHADER,fragment);
    if(!vs||!fs) return;
    const program=gl.createProgram();
    if(!program) return;
    gl.attachShader(program,vs); gl.attachShader(program,fs); gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) return;
    gl.useProgram(program);
    const resolution=gl.getUniformLocation(program,"u_resolution");
    const time=gl.getUniformLocation(program,"u_time");
    const scrollUniform=gl.getUniformLocation(program,"u_scroll");
    let frame=0, active=true, visible=false, progress=0;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const updateScroll=()=>{
      const rect=canvas.getBoundingClientRect();
      const span=Math.max(1,rect.height+window.innerHeight);
      progress=Math.max(0,Math.min(1,(window.innerHeight-rect.top)/span));
    };
    const resize=()=>{
      const dpr=Math.min(window.devicePixelRatio||1,window.innerWidth<700?0.7:1);
      const w=Math.max(1,Math.floor(canvas.clientWidth*dpr));
      const h=Math.max(1,Math.floor(canvas.clientHeight*dpr));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
    };
    const started=performance.now();
    const draw=(now:number)=>{
      if(!active||!visible)return;
      resize(); updateScroll();
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(resolution,canvas.width,canvas.height);
      gl.uniform1f(time,reduced?0:(now-started)/1000);
      gl.uniform1f(scrollUniform,progress);
      gl.drawArrays(gl.TRIANGLES,0,3);
      if(!reduced)frame=requestAnimationFrame(draw);
    };
    const onScroll=()=>{updateScroll();if(reduced&&visible)draw(performance.now());};
    const onResize=()=>{resize();if(reduced&&visible)draw(performance.now());};
    const observer=new IntersectionObserver(entries=>{
      visible=entries.some(entry=>entry.isIntersecting);
      cancelAnimationFrame(frame);
      if(visible){updateScroll();if(reduced)draw(performance.now());else frame=requestAnimationFrame(draw);}
    },{rootMargin:"120px"});
    observer.observe(canvas);
    window.addEventListener("scroll",onScroll,{passive:true});
    window.addEventListener("resize",onResize);
    return ()=>{active=false;observer.disconnect();cancelAnimationFrame(frame);window.removeEventListener("scroll",onScroll);window.removeEventListener("resize",onResize);gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);};
  },[]);

  return <canvas ref={canvasRef} className="braverton-gold-field" aria-hidden="true" />;
}
