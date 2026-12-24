import test from 'node:test';import assert from 'node:assert/strict';import {starter} from './store.mjs';import {templates} from './editor.mjs';import {localAgents} from './gateway.mjs';import {readFileSync}from 'node:fs';
test('unassigned starter and templates, no external side effects by default',()=>{
 for(const f of [starter(),...templates.map(t=>t.make())]){
  assert.equal(f.schedule.enabled,false);for(const n of f.nodes){if(n.kind==='agent'||n.op==='ai'){assert.ok(!n.agent,'choose a local profile first');assert.ok(!n.tools,'explicit tools only')}if(n.kind==='output')assert.equal(n.target,'local')}
 }
});
test('only unique local agents',async()=>{const routes=['coach','staff','staff','other'].map(profile=>({mode:'local',connectionId:profile==='other'?'remote':'local',targetProfile:profile}));assert.deepEqual((await localAgents({profileRoutes:async()=>routes})).map(a=>a.targetProfile),['coach'])});
test('no app markup selector',()=>assert.doesNotMatch(readFileSync(new URL('cards-v4.mjs',import.meta.url),'utf8'),/data-slot=/));

import { dispatch } from './gateway.mjs';
import { createStore } from './store.mjs';

function gateway(info, result = {}) {
  const calls = [];
  const host = {
    profileRoutes: async () => [{ mode: 'local', connectionId: 'local', targetProfile: 'worker' }],
    retainProfile: async () => () => {},
    requestProfile: async (_, method, params) => {
      calls.push({ method, params });
      if (method === 'session.create') return { session_id: 'session', info };
      if (method === 'prompt.submit') return { admission_id: 'admission' };
      if (method === 'prompt.receipt') return {
        ref: { session_id: 'session' }, admission_id: 'admission', status: 'terminal',
        outcome: 'completed', result: { final_response: 'done', ...result },
      };
      throw Error('Unexpected RPC');
    },
  };
  return { calls, execute: dispatch.bind(null, host) };
}

const invoke = (fixture, tools = false) => fixture.execute(
  { status: 'running', flow: { name: 'Test' } },
  { kind: 'agent', agent: 'worker', text: 'Draft', tools }, '', {}, () => {}, new AbortController().signal,
);

test('tool-disabled agents require numeric zero before submission', async () => {
  for (const info of [{}, { tool_count: '0' }, { tool_count: 1 }, { tool_count: 0, tools: { files: ['read'] } }]) {
    const fixture = gateway(info);
    await assert.rejects(invoke(fixture), /confirm tools are disabled/);
    assert.deepEqual(fixture.calls.map(c => c.method), ['session.create']);
  }
  assert.equal(await invoke(gateway({ tool_count: 0 })), 'done');
});

test('tool-disabled agents reject tool use reported in receipts', async () => {
  for (const result of [
    { messages: [{ role: 'tool' }] }, { messages: [{ role: 'assistant', tool_calls: [{}] }] },
    { tool_calls: [{}] }, { tool_count: 1 }, { usage: { tool_calls: 1 } },
  ]) {
    const fixture = gateway({ tool_count: 0 }, result);
    await assert.rejects(invoke(fixture), /Unexpected tool use/);
    assert.equal(await invoke(fixture, true), 'done');
  }
});

test('single-step tests disable tools even for a tool-enabled agent', async () => {
  for (const info of [{}, { tool_count: 0 }]) {
    const fixture = gateway(info, { messages: [{ role: 'tool' }] });
    const store = createStore(new Map(), fixture.execute);
    const flow = store.state.flows[0];
    const agent = flow.nodes.find(n => n.kind === 'agent');
    Object.assign(agent, { agent: 'worker', tools: true, text: 'Draft' });
    const run = await store.testStep(flow.id, agent.id, 'sample');
    assert.equal(run.status, 'failed');
    assert.deepEqual(fixture.calls[0].params.toolsets, []);
    assert.equal(fixture.calls.some(c => c.method === 'prompt.submit'), info.tool_count === 0);
    assert.match(run.error, info.tool_count === 0 ? /Unexpected tool use/ : /confirm tools are disabled/);
  }
});

import { askPlanner } from './planner.mjs';

test('planner sends only aliases and restores the selected profiles locally', async () => {
  const roster = ['private-owner', 'private-writer', 'P1'];
  const reply = agent => JSON.stringify({ name: 'Draft', tasks: [{ task: 'Write', agent, after: [] }] });
  const flow = await askPlanner('Write a draft', roster[0], roster, async (node, input) => {
    assert.equal(node.agent, roster[0]); // local gateway route only
    assert.doesNotMatch(node.text + input, /private-owner|private-writer/);
    const { profiles } = JSON.parse(input);
    assert.equal(new Set(profiles).size, roster.length);
    assert.ok(profiles.every(alias => !roster.includes(alias)));
    return reply(profiles[1]);
  });
  assert.equal(flow.nodes.find(n => n.kind === 'agent').agent, roster[1]);
  for (const invalid of [...roster, 'unknown']) {
    await assert.rejects(askPlanner('Draft', roster[0], roster, async () => reply(invalid)), /Invalid agent/);
  }
});

import * as engine from './engine.mjs';

test('approval preview covers every destination and permission on the run snapshot', async () => {
  const flow = {
    name: 'Review', multi: true,
    nodes: [
      { id: 's', kind: 'start', text: 'Draft' },
      { id: 'gate', kind: 'approval' },
      { id: 'a', kind: 'agent', title: 'Edit', agent: 'editor', text: 'Edit', tools: false },
      { id: 'b', kind: 'agent', title: 'Post', agent: 'publisher', text: 'Post', tools: true },
      { id: 'c', kind: 'output', title: 'Send', target: 'slack', topic: 'news' },
      { id: 'out', kind: 'output', title: 'Save', target: 'local' },
    ],
    edges: [['s', 'next', 'gate'], ['gate', 'yes', 'a'], ['gate', 'yes', 'b'],
      ['gate', 'yes', 'c'], ['a', 'next', 'out'], ['b', 'next', 'out']],
  };
  const run = engine.begin(flow, 'manual');
  await engine.advance(run, assert.fail, () => {}, assert.fail);
  assert.equal(run.status, 'waiting');
  flow.nodes[3].tools = false;
  const preview = engine.approvalPreview(run.flow, run.at);
  assert.match(preview, /Approve.*Edit.*editor.*tools off/is);
  assert.match(preview, /Post.*publisher.*tools on/i);
  assert.match(preview, /Send.*slack.*news/i);
  assert.match(preview, /Reject.*stop/i);
  assert.equal(run.steps.length, 2);
});

test('AI conditions take only exact YES or NO and never route unclear answers', async () => {
  const flow = {
    name: 'Judge', nodes: [
      { id: 's', kind: 'start', text: 'Sample' },
      { id: 'judge', kind: 'condition', op: 'ai', agent: 'judge', text: 'Ready?' },
      { id: 'yes', kind: 'output', target: 'local' },
      { id: 'no', kind: 'output', target: 'local' },
    ],
    edges: [['s', 'next', 'judge'], ['judge', 'yes', 'yes'], ['judge', 'no', 'no']],
  };
  for (const answer of ['YES but NO', 'NO or YES', 'YES!', 'true', 'false', '?NO', 'YES', 'NO']) {
    const run = engine.begin(flow, 'manual');
    await engine.advance(run, async () => answer, () => {});
    if (['YES', 'NO'].includes(answer)) {
      assert.equal(run.status, 'done');
      assert.equal(run.steps.at(-1).node, answer.toLowerCase());
    } else {
      assert.equal(run.status, 'failed', answer);
      assert.match(run.error, /Unclear AI decision/);
      assert.equal(run.steps.at(-1).node, 'judge');
    }
  }
});

import { checkFields } from './answers.mjs';

test('boolean comparisons reject unsupported literals rather than treating them as false', () => {
  for (const ready of [true, false]) {
    for (const op of ['=', '==', 'is', '!=', 'is not']) {
      assert.throws(() => checkFields(`ready ${op} pending`, { ready }), /boolean/i);
      for (const literal of ['true', 'yes', 'false', 'no']) {
        const equal = ready === ['true', 'yes'].includes(literal);
        assert.equal(checkFields(`ready ${op} ${literal}`, { ready }),
          ['!=', 'is not'].includes(op) ? !equal : equal);
      }
    }
  }
  assert.equal(checkFields('ready = pending', { ready: 'pending' }), true);
});

import {createIO} from './io.mjs';
import {readbackGraph} from './publication.mjs';
test('public build refuses legacy publication graphs and never assigns a verification profile',()=>{
 const flow={name:'example',id:'example',nodes:['publish','verify','posted','verified'].map((id,i)=>({id,kind:i<2?'agent':'condition',agent:'example'})),edges:[]};
 assert.throws(()=>engine.validate(flow),/legacy publication/i);
 assert.throws(()=>readbackGraph({flow}),/legacy publication/i);
});
test('unpaired bridge rejects requests before network',async()=>{
 let calls=0;const io=createIO({},undefined,async()=>{calls++});
 for (const action of [()=>io.status(),()=>io.read('test','demo',0),()=>io.background({}),()=>io.deliver({target:'webhook'})]) await assert.rejects(action);
 assert.equal(calls,0);
});

// The test exercises the same staging path used by a local file-enabled agent.
test('Windows upload receipt: spaces, Unicode, drive roots and unrelated paths', async () => {
  const {stagePDF} = await import('./gateway.mjs');
  const base = 'C:\\Users\\Sample User\\café';
  const file = {name:'draft.pdf', data:'data:application/pdf;base64,JVBERi0='};
  const info = {terminal_backend:'local', tools:{files:['read_file','terminal']}};
  const stage = (cwd, path, profile_id) => stagePDF(async (_, {name}) => ({attached:true, uploaded:true, name, path:path+name}), 'test', {...info,cwd,profile_id},file);
  for (const [cwd,path] of [[base,base+'\\.hermes\\attachments\\'],['C:\\','C:\\.hermes\\attachments\\'],[base,base.replaceAll('\\','/')+'/.hermes/attachments/'],['/opt/demo','/opt/demo/.hermes/attachments/']]) {
    const result = await stage(cwd,path);
    assert.match(result.pdf,/^\.hermes\/attachments\/workflow-[a-f0-9-]+\.pdf$/);
    assert.equal(JSON.stringify(result).includes('Sample User'),false);
  }
  const profile = await stage(undefined,base+'\\attachments\\',base);
  assert.match(profile.pdf,/^\$HERMES_HOME\/attachments\//);
  for (const bad of ['D:\\wrong\\',base+'\\..\\.hermes\\attachments\\',base+'\\.hermes\\attachments\\oops',base+'\\.hermes\\attachments\\..\\attachments\\','\\\\other\\folder\\']) await assert.rejects(stage(base,bad), /verify/);
});
