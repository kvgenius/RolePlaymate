import test from 'node:test';
import assert from 'node:assert/strict';
import { ChatSessionManager } from './chatSession';
import { PromptBuilder } from './promptBuilder';
import { DEFAULT_TEMPLATES } from './promptTemplates';

// What "Suggest reply" actually sends the model, built by the real session manager and prompt
// builder over stand-in services.
test('suggest reply sends the latest conversation, without the rules that forbid writing for the persona', async () => {
  const messages = [
    { role: 'assistant', content: 'OPENING GREETING', speakerName: null, speakerCharacterId: null },
    { role: 'user', content: 'MIDDLE LINE', speakerName: null, speakerCharacterId: null },
    { role: 'user', content: '', speakerName: null, speakerCharacterId: null, directions: 'DIRECTIONS ONLY' },
    { role: 'assistant', content: 'LATEST REPLY', speakerName: null, speakerCharacterId: null },
  ];
  const conversations = {
    getMessages: () => messages,
    getConversation: () => ({ characterId: 'c', groupId: null, scenarioId: null, sceneNote: null }),
    getPlayedCharacter: () => null,
  };
  const prompts = new PromptBuilder(
    { getCharacterById: () => ({ id: 'c', name: 'Vera', description: 'A smuggler.' }) } as never,
    { getFieldsByCharacter: () => [] } as never,
    { getVersionsByField: () => [] } as never,
    { getOverrides: () => ({}) } as never,
    { getActiveTemplates: () => DEFAULT_TEMPLATES } as never
  );
  let sent = '';
  const ollama = {
    chat: async (request: { messages: { content: string }[] }) => {
      sent = request.messages.map((m) => m.content).join('\n');
      return { content: 'Fine.' };
    },
  };
  const none = {} as never;
  const manager = new ChatSessionManager(
    conversations as never,
    prompts,
    ollama as never,
    { incrementHitCounts: () => {} } as never,
    none,
    none,
    none,
    none
  );

  await manager.suggestReply('conv', 'c', null, 'Kit', null, 'model');

  assert.ok(sent.includes('Vera: OPENING GREETING'));
  assert.ok(sent.includes('Kit: MIDDLE LINE'));
  assert.ok(sent.includes('Vera: LATEST REPLY\n[/RECENT CONVERSATION]'), 'the latest line ends the transcript');
  assert.ok(!/Kit: *\n/.test(sent), 'no empty persona line for a directions-only turn');
  assert.ok(!sent.includes('You are ONLY Vera'));
});
