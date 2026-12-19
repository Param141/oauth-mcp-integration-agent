// The IssueTriage agent: a Claude Opus 4.6 tool-use loop whose tools ARE the
// Nango MCP tools (each deployed Nango action). Claude reasons over the user's
// natural-language request, calls Nango tools to read/act on GitHub, and streams
// text + tool activity back through `onEvent`.
//
// Streaming is used per the Anthropic guidance for tool-use loops (avoids HTTP
// timeouts on long turns); `stream.finalMessage()` collects each turn so we can
// inspect stop_reason and tool_use blocks.

import Anthropic from '@anthropic-ai/sdk';

const MODEL = 'claude-opus-4-6';
const MAX_ITERATIONS = 12;

function toAnthropicTools(mcpTools) {
  return mcpTools.map((tool) => ({
    name: tool.name,
    description: tool.description ?? '',
    input_schema: tool.inputSchema ?? { type: 'object', properties: {} },
  }));
}

function buildSystemPrompt(context) {
  const lines = [
    'You are the IssueTriage assistant, an AI agent embedded in a GitHub issue-triage app.',
    'You help the user manage GitHub issues and pull requests by calling the available Nango tools.',
    '',
    'Guidelines:',
    '- Use the tools to read from and act on GitHub. When you need context (an issue number, current labels, a repo), read it first with list-issues / list-repositories rather than guessing.',
    '- Tools require `owner` and `repo`. Use the connected repository context below, or call list-repositories to discover it. Never invent owner/repo values, issue numbers, or branch names — look them up.',
    '- You are authorized to perform write actions directly (create issue, add a comment, update/close an issue, open a pull request). Do not ask the user to confirm; carry out the request, then report what you did.',
    '- Keep replies minimal — ideally one short sentence. State only the essential outcome plus any relevant GitHub link as a markdown link (e.g. [#7](https://github.com/owner/repo/issues/7)). No preamble, no restating the request, no bullet lists unless explicitly asked.',
    '- If a tool returns an error, say so plainly in one line and suggest a fix instead of retrying blindly.',
  ];
  if (context?.repo?.full_name) {
    lines.push('', `Connected repository: ${context.repo.full_name} (owner: ${context.repo.owner}, repo: ${context.repo.name}).`);
  }
  if (context?.issue?.number) {
    const kind = context.issue.type === 'pull_request' ? 'pull request' : 'issue';
    lines.push(
      `The user is currently viewing ${kind} #${context.issue.number}: "${context.issue.title}" (state: ${context.issue.state}).`,
      'When the user says "this", "this issue/PR", or "it", they mean this one.',
    );
  }
  return lines.join('\n');
}

/**
 * Run the agent loop.
 * @param onEvent receives {type:'text',delta} | {type:'tool_use',name,input} |
 *   {type:'tool_result',name,isError} | {type:'done',stop_reason} | {type:'error',message}
 */
export async function runAgent({ apiKey, mcp, messages, context, onEvent, signal }) {
  const client = new Anthropic({ apiKey });

  await mcp.initialize();
  const tools = toAnthropicTools(await mcp.listTools());
  const system = buildSystemPrompt(context);

  const convo = [...messages];

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const stream = client.messages.stream(
      {
        model: MODEL,
        max_tokens: 4096,
        thinking: { type: 'adaptive' },
        system,
        tools,
        messages: convo,
      },
      { signal },
    );

    stream.on('text', (delta) => onEvent({ type: 'text', delta }));

    const message = await stream.finalMessage();
    // Append the full content (incl. thinking + tool_use blocks) so the next
    // turn keeps the model's reasoning and tool calls intact.
    convo.push({ role: 'assistant', content: message.content });

    if (message.stop_reason !== 'tool_use') {
      onEvent({ type: 'done', stop_reason: message.stop_reason });
      return convo;
    }

    const toolUses = message.content.filter((block) => block.type === 'tool_use');
    const toolResults = [];

    for (const toolUse of toolUses) {
      onEvent({ type: 'tool_use', id: toolUse.id, name: toolUse.name, input: toolUse.input });
      try {
        const result = await mcp.callTool(toolUse.name, toolUse.input);
        onEvent({ type: 'tool_result', id: toolUse.id, name: toolUse.name, isError: result.isError });
        toolResults.push({
          type: 'tool_result',
          tool_use_id: toolUse.id,
          content: result.text,
          ...(result.isError && { is_error: true }),
        });
      } catch (error) {
        const errMessage = error?.message ?? String(error);
        onEvent({ type: 'tool_result', id: toolUse.id, name: toolUse.name, isError: true });
        toolResults.push({
          type: 'tool_result',
          tool_use_id: toolUse.id,
          content: `Tool call failed: ${errMessage}`,
          is_error: true,
        });
      }
    }

    convo.push({ role: 'user', content: toolResults });
  }

  onEvent({ type: 'done', stop_reason: 'max_iterations' });
  return convo;
}
