import { serve } from './index.js'
import { sync } from './sync.js'

export default {
  fetch: serve,
  async scheduled(_controller, env) {
    const run = await sync(env)
    console.info(JSON.stringify({ event: 'icons-sync', ...run }))
    if (run.status === 'aborted') throw new Error(run.notes[0])
  },
}
