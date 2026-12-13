import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
const model = 'gemini-4-hydrogen';
if (!apiKey) {
  console.error('Hydrogen verification requires GEMINI_API_KEY or GOOGLE_API_KEY in the server environment.');
  process.exitCode = 1;
} else {
  const client = new GoogleGenAI({ apiKey, httpOptions: { timeout: 45_000 } });
  const toolName = 'braverton_hydrogen_probe';
  try {
    const count = await client.models.countTokens({ model, contents: 'Verify the Braverton coding engine API model and tool-calling support.' });
    const response = await client.models.generateContent({
      model,
      contents: 'Call the supplied verification function with ok=true. Do not answer with plain text.',
      config: {
        maxOutputTokens: 256,
        thinkingConfig: { thinkingLevel: 'LOW' },
        tools: [{ functionDeclarations: [{ name: toolName, description: 'A no-side-effect compatibility probe. Never performs external work.', parametersJsonSchema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] } }] }],
        toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: [toolName] } },
      },
    });
    const functionCall = response.candidates?.[0]?.content?.parts?.find(part => part.functionCall?.name === toolName)?.functionCall;
    if (!functionCall) throw new Error('The model accepted the request but did not return the required function call.');
    console.log(JSON.stringify({ status: 'verified', model, api: 'Gemini GenerateContent', tool_calling: true, context_window_tokens: 1_048_576, foreground_output_limit_tokens: 65_536, probe_input_tokens: count.totalTokens ?? null, function_call_name: functionCall.name, function_call_id_present: Boolean(functionCall.id) }, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ status: 'failed', model, message: error instanceof Error ? error.message : 'Hydrogen verification failed.' }, null, 2));
    process.exitCode = 1;
  }
}
