const clamp=value=>Math.max(0,Math.min(1,Number(value)||0))

export function treeGrowthTransform(progress){
  const value=clamp(progress)
  return {progress:value,scaleY:value,offsetY:value===1?0:-5.5*(1-value)}
}

export function treeRevealTier(height){
  if(height< -5.5)return 1.05
  return Math.max(0,Math.min(1,(height+5.5)/13.1))
}

// Compose with the foliage dissolve hook; all geometry stays allocated during growth.
export function installTreeGrowth(material,growth){
  const previous=material.onBeforeCompile
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer)
    shader.uniforms.treeGrowth=growth
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying float vBuildHeight;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vec3 buildPosition=position;
        #ifdef USE_INSTANCING
          buildPosition=(instanceMatrix*vec4(position,1.)).xyz;
        #endif
        vBuildHeight=clamp((buildPosition.y+5.5)/13.1,0.,1.);
      `)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nuniform float treeGrowth;varying float vBuildHeight;')
      .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(vBuildHeight>treeGrowth)discard;')
  }
  material.customProgramCacheKey=()=>`tree-growth-${previous.toString()}`
}
