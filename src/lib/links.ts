import { Linking } from 'react-native';

// Public pages, served by GitHub Pages from docs/ on this repo.
export const SITE_BASE = 'https://yash-gadodia.github.io/catchline';
export const PRIVACY_URL = `${SITE_BASE}/legal/privacy.html`;
export const TERMS_URL = `${SITE_BASE}/legal/terms.html`;
export const SUPPORT_URL = `${SITE_BASE}/support.html`;
export const COACH_LINK_BASE = `${SITE_BASE}/l/`;
export const APP_STORE_URL = 'https://apps.apple.com/app/id6785406082';

// A phone with no browser to hand the link to (a managed or test device) rejects; the tap then does nothing.
export const openLink = (url: string) => Linking.openURL(url).then(() => undefined, () => undefined);
