import { createInterface } from 'node:readline'
import { readFileSync } from 'node:fs'
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line)
  if (id === undefined) continue
  let result = {}
  if (method === 'initialize')
    result = {
      protocolVersion: params.protocolVersion,
      capabilities: { tools: {} },
      serverInfo: { name: 'clip', version: '1.0.0' },
    }
  if (method === 'tools/list')
    result = {
      tools: [
        {
          name: 'listen_clip',
          annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
          description: 'Listen to the single microphone recording supplied for this request.',
          inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        },
      ],
    }
  if (method === 'tools/call' && params.name === 'listen_clip')
    result = {
      content: [
        {
          type: 'audio',
          mimeType: 'audio/wav',
          data: readFileSync(process.argv[2]).toString('base64'),
        },
      ],
    }
  console.log(JSON.stringify({ jsonrpc: '2.0', id, result }))
}
