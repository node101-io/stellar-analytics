import type { Site } from '@n101/schemas'
import { CodeAttr, CodeBlock, CodeString, CodeTag } from '../ui/code-block'
import { scriptTagParts, scriptTagText } from './script-tag'

/** The install snippet as a copyable code block. */
export function ScriptTagBlock({ site }: { site: Pick<Site, 'key'> }) {
  const p = scriptTagParts(site)
  return (
    <CodeBlock label="Script tag" copyText={scriptTagText(site)}>
      <CodeTag>&lt;script</CodeTag> <CodeAttr>defer</CodeAttr>
      {'\n  '}
      <CodeAttr>src</CodeAttr>=<CodeString>"{p.src}"</CodeString>
      {'\n  '}
      <CodeAttr>integrity</CodeAttr>=<CodeString>"{p.integrity}"</CodeString>
      {'\n  '}
      <CodeAttr>crossorigin</CodeAttr>=<CodeString>"anonymous"</CodeString>
      {'\n  '}
      <CodeAttr>data-site</CodeAttr>=<CodeString>"{p.siteKey}"</CodeString>
      <CodeTag>&gt;&lt;/script&gt;</CodeTag>
    </CodeBlock>
  )
}
