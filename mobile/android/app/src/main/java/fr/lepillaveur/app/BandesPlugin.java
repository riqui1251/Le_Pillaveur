package fr.lepillaveur.app;

import android.app.Activity;
import android.view.Window;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Bandes des barres système (heure, geste d'accueil) accordées au store du site : rouge, ou
 * bleu en ambiance « Sans alcool », celle d'une première ouverture de l'app. Le site l'appelle
 * à chaque changement d'ambiance (src/lib/ambiance-paint.ts) et ne choisit qu'entre ces deux
 * teintes, jamais une couleur libre.
 */
@CapacitorPlugin(name = "Bandes")
public class BandesPlugin extends Plugin {

    @PluginMethod
    public void teinter(PluginCall appel) {
        boolean bleu = Boolean.TRUE.equals(appel.getBoolean("bleu", false));
        getBridge().executeOnMainThread(() -> {
            poser(getActivity(), bleu);
            appel.resolve();
        });
    }

    /**
     * Posée aussi dans le thème : SystemBars relit windowBackground à chaque changement de
     * configuration et repeindrait sinon les bandes en rouge. Les deux barres se colorent à
     * part jusqu'à Android 14 ; ensuite, seul le fond de la fenêtre se voit.
     */
    @SuppressWarnings("deprecation")
    static void poser(Activity activite, boolean bleu) {
        activite.getTheme().applyStyle(bleu ? R.style.BandesBleues : R.style.BandesRouges, true);
        int teinte = ContextCompat.getColor(activite, bleu ? R.color.store_blue : R.color.store_red);
        Window fenetre = activite.getWindow();
        fenetre.getDecorView().setBackgroundColor(teinte);
        fenetre.setStatusBarColor(teinte);
        fenetre.setNavigationBarColor(teinte);
    }
}
