import { AMBIANCE_STORAGE_KEY } from '@/lib/ambiance-mode'
import { APP_USER_AGENT_MARKER } from '@/lib/native-app'

/** Les deux teintes du store (`--action` dans globals.css), pour ce que la CSS n'atteint pas. */
export const STORE_RED = '#bd2c37'
export const STORE_BLUE = '#3352cc'

const TINT_ID = 'lp-store-tint'

/**
 * Script posé en tête de page : en « Sans alcool », le store s'ouvre bleu tout
 * de suite. Sans lui, chaque chargement montrait un store rouge jusqu'à
 * l'hydratation. Mêmes règles que readLocalAmbianceMode ; le compte, connu plus
 * tard, garde le dernier mot par paintAmbiance.
 */
export const AMBIANCE_BOOT = `(function(){var c=window.Capacitor,v=null;try{v=localStorage.getItem('${AMBIANCE_STORAGE_KEY}')}catch(e){}var app=!!(c&&c.isNativePlatform&&c.isNativePlatform())||navigator.userAgent.indexOf('${APP_USER_AGENT_MARKER}')>=0;if(v===null?!app:v!=='soft')return;var d=document,m=d.createElement('meta');d.documentElement.setAttribute('data-ambiance','soft');m.id='${TINT_ID}';m.name='theme-color';m.content='${STORE_BLUE}';d.head.insertBefore(m,d.head.firstChild);try{c.Plugins.Bandes.teinter({bleu:true})}catch(e){}})()`

type AppBridge = { Plugins?: { Bandes?: { teinter: (options: { bleu: boolean }) => Promise<unknown> } } }

/**
 * Accorde la page à son ambiance : l'attribut que lisent les variables CSS, la
 * barre du navigateur, et les bandes de l'application Android (BandesPlugin.java,
 * absent des anciennes versions de l'app).
 *
 * Notre balise theme-color passe en tête de <head> : le navigateur retient la
 * première, et Next garde la main sur la sienne.
 */
export function paintAmbiance(soft: boolean): void {
  const root = document.documentElement
  if (soft) root.setAttribute('data-ambiance', 'soft')
  else root.removeAttribute('data-ambiance')

  const own = document.getElementById(TINT_ID)
  if (!soft) own?.remove()
  else if (!own) {
    const meta = document.createElement('meta')
    meta.id = TINT_ID
    meta.name = 'theme-color'
    meta.content = STORE_BLUE
    document.head.prepend(meta)
  }

  const bridge = (window as Window & { Capacitor?: AppBridge }).Capacitor
  void bridge?.Plugins?.Bandes?.teinter({ bleu: soft }).catch(() => {})
}
