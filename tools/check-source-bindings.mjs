import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require=createRequire(import.meta.url)
const parser=require('@babel/parser')
const traverse=require('@babel/traverse').default
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../src')
const files=[]
function visit(directory){for(const entry of fs.readdirSync(directory,{withFileTypes:true})){const full=path.join(directory,entry.name);if(entry.isDirectory())visit(full);else if(/\.[cm]?[jt]sx?$/.test(entry.name))files.push(full)}}
visit(root)
const globals=new Set(['window','document','location','indexedDB','matchMedia','innerWidth','innerHeight','createImageBitmap','navigator','performance','requestAnimationFrame','cancelAnimationFrame','ResizeObserver','MediaRecorder','AbortController','DOMException','Blob','URL','Image','Audio','FileReader','IntersectionObserver','MutationObserver','setTimeout','clearTimeout','setInterval','clearInterval','console','Math','Date','Map','Set','WeakMap','WeakSet','Promise','Array','Object','String','Number','Boolean','RegExp','Error','TypeError','JSON','Intl','Symbol','BigInt','Float32Array','Float64Array','Uint8Array','Uint8ClampedArray','ArrayBuffer','TextEncoder','TextDecoder','structuredClone','fetch','crypto','localStorage','sessionStorage','devicePixelRatio','CustomEvent','Event','HTMLElement','HTMLCanvasElement','Node','URLSearchParams','NaN','Infinity','undefined','arguments'])
const errors=[]
for(const file of files){
  const source=fs.readFileSync(file,'utf8')
  let ast
  try{ast=parser.parse(source,{sourceType:'module',plugins:['jsx','typescript','importAssertions']})}catch(error){errors.push(`${file}: parse: ${error.message}`);continue}
  traverse(ast,{
    ReferencedIdentifier(nodePath){
      const name=nodePath.node.name
      if(!nodePath.scope.hasBinding(name)&&!globals.has(name))errors.push(`${file}:${nodePath.node.loc.start.line}: undeclared ${name}`)
    },
    VariableDeclarator(nodePath){
      if(!nodePath.node.init)return
      const binding=nodePath.scope.getBinding(nodePath.node.id.name)
      if(!binding)return
      for(const reference of binding.referencePaths){
        if(reference.node.start<nodePath.node.start&&reference.scope===binding.scope&&reference.getFunctionParent())errors.push(`${file}:${reference.node.loc.start.line}: ${nodePath.node.id.name} used before declaration`)
      }
    }
  })
}
assert.deepEqual(errors,[],errors.join('\n'))
console.log(`source bindings checked in ${files.length} files`)
