import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_RUNTIME_PROBE_TOKEN, runWebLLMRuntimeProbe } from '../platform/tutor/webllm-runtime-probe.js';

function gpuNavigator(features=['shader-f16']) {
  return { gpu:{ async requestAdapter(){ return { features:new Set(features) }; } } };
}

function providerFactory(answer=AI_RUNTIME_PROBE_TOKEN) {
  return () => ({
    manifest:{ selfHosted:true, engine:'webllm', version:'0.2.86', modelRevision:'deadbeef', model:{ id:'SmolLM2-135M-Instruct-q0f16-MLC' } },
    async stream(request){
      assert.match(request.context,new RegExp(AI_RUNTIME_PROBE_TOKEN));
      assert.match(request.systemPrompt,/COURSE CONTEXT/);
      return answer;
    },
    async dispose(){},
  });
}

test('runtime probe requires WebGPU and a real grounded completion token',async()=>{
  const result=await runWebLLMRuntimeProbe({navigatorImpl:gpuNavigator(),providerFactory:providerFactory()});
  assert.equal(result.passed,true);
  assert.equal(result.webgpu,true);
  assert.equal(result.manifest?.selfHosted,true);
  assert.equal(result.manifest?.engine,'webllm');
  assert.match(result.answer,new RegExp(AI_RUNTIME_PROBE_TOKEN));
});

test('runtime probe fails honestly when WebGPU is unavailable',async()=>{
  const result=await runWebLLMRuntimeProbe({navigatorImpl:{},providerFactory:providerFactory()});
  assert.equal(result.passed,false);
  assert.equal(result.webgpu,false);
  assert.match(result.error,/WebGPU is unavailable/);
});

test('runtime probe fails when model output does not prove completion',async()=>{
  const result=await runWebLLMRuntimeProbe({navigatorImpl:gpuNavigator(),providerFactory:providerFactory('wrong answer')});
  assert.equal(result.passed,false);
  assert.match(result.error,/did not generate the qualification token/);
});
