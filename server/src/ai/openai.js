import OpenAI from 'openai';

let client = null;
export const setAiClient = (c) => { client = c; }; // tests inject a stub
export const aiEnabled = () => Boolean(client || process.env.OPENAI_API_KEY);

// One Responses API call with a strict JSON schema. Returns parsed data and token usage.
export async function structuredCall({ model, instructions, input, name, schema }) {
  if (!model) throw new Error('No OpenAI model configured (set OPENAI_MODEL)');
  client ??= new OpenAI(); // reads OPENAI_API_KEY
  const res = await client.responses.create({
    model,
    instructions,
    input,
    text: { format: { type: 'json_schema', name, schema, strict: true } },
  });
  return {
    data: JSON.parse(res.output_text),
    usage: { inputTokens: res.usage?.input_tokens ?? 0, outputTokens: res.usage?.output_tokens ?? 0 },
  };
}
