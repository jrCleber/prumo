import type { CapacitorConfig } from '@capacitor/cli'
import identity from './prumo.config.json'
const config: CapacitorConfig = {
  appId: identity.applicationId,
  appName: identity.name,
  webDir: 'dist/web',
  loggingBehavior: 'none',
  server: { androidScheme: 'https', hostname: 'localhost' },
  android: { allowMixedContent: false }
}
export default config
