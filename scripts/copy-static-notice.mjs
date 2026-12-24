import { copyFile, mkdir } from 'node:fs/promises'

const target = new URL('../dist-static/', import.meta.url)
await mkdir(target, { recursive: true })
for (const file of ['LICENSE', 'NOTICE', 'README-静态部署.md']) {
  await copyFile(new URL(`../${file}`, import.meta.url), new URL(file, target))
}
