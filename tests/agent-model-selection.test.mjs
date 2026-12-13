import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getAgentPrimaryModel, isSoftwareEngineeringTask, selectAgentModel } from '../lib/ai/agent-model-selection.ts';

test('built-in agents, including research-capable Bram, use the verified Gemini 3.5 Flash-Lite default', () => {
  const previous = { gemini: process.env.GEMINI_API_KEY, chat: process.env.LEO_CHAT_MODEL, reasoning: process.env.LEO_REASONING_MODEL, agent: process.env.LEO_AGENT_MODEL, local: process.env.LEO_LOCAL_MODEL_URL };
  try {
    process.env.GEMINI_API_KEY = 'configured';
    delete process.env.LEO_CHAT_MODEL;
    delete process.env.LEO_REASONING_MODEL;
    delete process.env.LEO_AGENT_MODEL;
    delete process.env.LEO_LOCAL_MODEL_URL;
    assert.equal(getAgentPrimaryModel(undefined), 'google/gemini-3.5-flash-lite');
    const selection = selectAgentModel({ id: 'bram', model: undefined, allowedTools: ['web_search'] }, 'build a website');
    assert.equal(selection.model, 'google/gemini-4-hydrogen');
    assert.equal(selection.reason, 'coding');
    const conversation = selectAgentModel({ id: 'bram', model: undefined, allowedTools: ['web_search'] }, 'Explain how Braverton project previews work.');
    assert.equal(conversation.model, 'google/gemini-3.5-flash-lite');
    assert.equal(conversation.reason, 'research');
    assert.equal(isSoftwareEngineeringTask('Fix the TypeScript error and update the project files.'), true);
    assert.equal(isSoftwareEngineeringTask('What is a React component?'), false);
  } finally {
    for (const [key, name] of [['gemini', 'GEMINI_API_KEY'], ['chat', 'LEO_CHAT_MODEL'], ['reasoning', 'LEO_REASONING_MODEL'], ['agent', 'LEO_AGENT_MODEL'], ['local', 'LEO_LOCAL_MODEL_URL']]) {
      if (previous[key] === undefined) delete process.env[name]; else process.env[name] = previous[key];
    }
  }
});

test('retired Gemini 3.8 and invalid or non-Gemini overrides fall back to Gemini 3.5 Flash-Lite', () => {
  const previous = { gemini: process.env.GEMINI_API_KEY, chat: process.env.LEO_CHAT_MODEL };
  try {
    process.env.GEMINI_API_KEY = 'configured';
    delete process.env.LEO_CHAT_MODEL;
    assert.equal(getAgentPrimaryModel('gemini-3.8-flash'), 'google/gemini-3.5-flash-lite');
    assert.equal(getAgentPrimaryModel('not-a-real-model'), 'google/gemini-3.5-flash-lite');
    assert.equal(getAgentPrimaryModel('openai/gpt-4o-mini'), 'google/gemini-3.5-flash-lite');
  } finally {
    if (previous.gemini === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previous.gemini;
    if (previous.chat === undefined) delete process.env.LEO_CHAT_MODEL; else process.env.LEO_CHAT_MODEL = previous.chat;
  }
});

test('local model configuration cannot bypass Gemini-only built-in agent routing', () => {
  const previous = {
    gemini: process.env.GEMINI_API_KEY,
    chat: process.env.LEO_CHAT_MODEL,
    localUrl: process.env.LEO_LOCAL_MODEL_URL,
    localName: process.env.LEO_LOCAL_MODEL_NAME,
  };
  try {
    process.env.GEMINI_API_KEY = 'configured';
    delete process.env.LEO_CHAT_MODEL;
    process.env.LEO_LOCAL_MODEL_URL = 'http://127.0.0.1:11434/v1';
    process.env.LEO_LOCAL_MODEL_NAME = 'qwen-local';
    assert.equal(getAgentPrimaryModel('ignored'), 'google/gemini-3.5-flash-lite');
  } finally {
    if (previous.gemini === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previous.gemini;
    if (previous.chat === undefined) delete process.env.LEO_CHAT_MODEL; else process.env.LEO_CHAT_MODEL = previous.chat;
    if (previous.localUrl === undefined) delete process.env.LEO_LOCAL_MODEL_URL; else process.env.LEO_LOCAL_MODEL_URL = previous.localUrl;
    if (previous.localName === undefined) delete process.env.LEO_LOCAL_MODEL_NAME; else process.env.LEO_LOCAL_MODEL_NAME = previous.localName;
  }
});
