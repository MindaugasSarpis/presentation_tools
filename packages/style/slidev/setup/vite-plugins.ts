// The deck's look (../../look/vite.mjs): Slidev calls this with its resolved options (@slidev/cli, setupVitePlugins).
import { lookPlugin } from '../../look/vite.mjs'

export default (options: { userRoot: string, data: { headmatter: Record<string, unknown> } }) => [
  lookPlugin({ root: options.userRoot, headmatter: options.data?.headmatter ?? {} }),
]
